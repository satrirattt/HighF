#!/usr/bin/env python3
"""FIRST BLOOD — Highlight Forge.

A local-first highlight cutter / shot editor / color-grading studio.
Flask + FFmpeg. No cloud, no accounts, source files stay on this machine.
"""

from __future__ import annotations

import atexit
import json
import math
import os
import re
import secrets
import shutil
import subprocess
import threading
import time
import uuid
import webbrowser
import zipfile
from array import array
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, Response, abort, jsonify, request, send_from_directory

try:  # audioop is deprecated in 3.13 but still the fastest stdlib option on 3.12
    import audioop  # type: ignore
except Exception:  # pragma: no cover
    audioop = None

try:
    import numpy as np
except Exception:  # pragma: no cover - kill scan falls back to audio-only peaks
    np = None


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("FB_DATA_DIR", BASE_DIR / "data")).resolve()
UPLOAD_DIR = DATA_DIR / "uploads"
CACHE_DIR = DATA_DIR / "cache"
EXPORT_DIR = DATA_DIR / "exports"
MUSIC_DIR = DATA_DIR / "music"

for folder in (DATA_DIR, UPLOAD_DIR, CACHE_DIR, EXPORT_DIR, MUSIC_DIR):
    folder.mkdir(parents=True, exist_ok=True)

MAX_UPLOAD_BYTES = 6 * 1024 * 1024 * 1024  # 6 GB
MAX_MUSIC_BYTES = 80 * 1024 * 1024  # 80 MB
ALLOWED_EXTENSIONS = {
    ".mp4", ".m4v", ".mov", ".mkv", ".webm", ".avi", ".mpg", ".mpeg",
    ".ts", ".mts", ".m2ts", ".wmv", ".flv", ".3gp",
}
ALLOWED_MUSIC_EXTENSIONS = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".opus", ".flac"}
JOB_TTL_SECONDS = 24 * 60 * 60
MIN_SHOT_SPEED = 0.25
MAX_SHOT_SPEED = 3.0
KILLSCAN_FPS = 4
KILLSCAN_WIDTH = 128
KILLSCAN_HEIGHT = 72


def find_ffmpeg() -> str:
    ffmpeg_name = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
    candidates = [BASE_DIR / "bin" / ffmpeg_name]
    configured_binary = os.environ.get("FFMPEG_BINARY")
    if configured_binary:
        candidates.append(Path(configured_binary))
    for candidate in candidates:
        try:
            if candidate and Path(candidate).is_file():
                return str(Path(candidate))
        except OSError:
            continue

    which = shutil.which("ffmpeg")
    if which:
        return which

    try:
        import imageio_ffmpeg  # type: ignore
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        pass
    return "ffmpeg"


FFMPEG = find_ffmpeg()
CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
APP_STARTED = time.time()


def ffmpeg_cmd(*args: str) -> list[str]:
    return [FFMPEG, *args]


def run_ffmpeg(args: list[str], *, timeout: float | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(
        ffmpeg_cmd(*args),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        creationflags=CREATE_NO_WINDOW,
    )


def ffmpeg_version() -> str:
    try:
        result = run_ffmpeg(["-hide_banner", "-version"], timeout=15)
        first = result.stdout.decode("utf-8", "replace").splitlines()[0]
        return first.replace("ffmpeg version ", "", 1)
    except Exception:
        return "not found"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def safe_float(value, default: float = 0.0) -> float:
    try:
        number = float(value)
        if math.isfinite(number):
            return number
    except (TypeError, ValueError):
        pass
    return default


def safe_int(value, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def video_folder(video_id: str) -> Path:
    if not re.fullmatch(r"[a-f0-9]{12}", video_id or ""):
        abort(404)
    folder = UPLOAD_DIR / video_id
    if not folder.is_dir():
        abort(404)
    return folder


def read_meta(video_id: str) -> dict:
    folder = video_folder(video_id)
    meta_file = folder / "meta.json"
    if not meta_file.is_file():
        abort(404)
    try:
        return json.loads(meta_file.read_text("utf-8"))
    except Exception:
        abort(404)


def music_folder(music_id: str) -> Path:
    if not re.fullmatch(r"[a-f0-9]{12}", music_id or ""):
        abort(404)
    folder = MUSIC_DIR / music_id
    if not folder.is_dir():
        abort(404)
    return folder


def read_music_meta(music_id: str) -> dict:
    folder = music_folder(music_id)
    meta_file = folder / "meta.json"
    if not meta_file.is_file():
        abort(404)
    try:
        return json.loads(meta_file.read_text("utf-8"))
    except Exception:
        abort(404)


def write_json(path: Path, payload: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), "utf-8")
    tmp.replace(path)


# ---------------------------------------------------------------------------
# Probing and upload


def probe_media(path: Path) -> dict:
    result = run_ffmpeg(["-hide_banner", "-i", str(path)], timeout=90)
    text = result.stderr.decode("utf-8", "replace")

    if "Video:" not in text:
        raise ValueError("ไฟล์นี้ไม่พบวิดีโอที่อ่านได้")

    duration = 0.0
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", text)
    if match:
        hours, minutes, seconds = match.groups()
        duration = int(hours) * 3600 + int(minutes) * 60 + float(seconds)
    if duration <= 0:
        raise ValueError("ไม่สามารถอ่านความยาวของวิดีโอได้")

    video_line = next((line for line in text.splitlines() if "Video:" in line and "Stream #" in line), "")
    if not video_line:
        raise ValueError("ไม่พบข้อมูลวิดีโอ")

    codec_match = re.search(r"Video:\s*([a-zA-Z0-9_]+)", video_line)
    video_codec = codec_match.group(1).lower() if codec_match else "unknown"

    width = height = 0
    for size_match in re.finditer(r"(\d{2,5})x(\d{2,5})", video_line):
        w, h = int(size_match.group(1)), int(size_match.group(2))
        if w >= 64 and h >= 64:
            width, height = w, h
            break

    fps = 30.0
    fps_match = re.search(r"(\d+(?:\.\d+)?)\s*fps", video_line) or re.search(r"(\d+(?:\.\d+)?)\s*tbr", video_line)
    if fps_match:
        fps = clamp(float(fps_match.group(1)), 1, 240)
    if not width or not height:
        raise ValueError("ไม่สามารถอ่านขนาดภาพได้")

    pix_match = re.search(r",\s*([a-z0-9_]+)(?:\([^)]*\))?(?:,\s*[a-z0-9_@]+)?", video_line)
    pix_fmt = ""
    known_pix = re.findall(r"\b(yuv[a-z0-9]+|nv12|nv21|rgb[a-z0-9]*|gray|gbrp)\b", video_line)
    if known_pix:
        pix_fmt = known_pix[0]

    audio_line = next((line for line in text.splitlines() if "Audio:" in line and "Stream #" in line), "")
    audio_match = re.search(r"Audio:\s*([a-zA-Z0-9_]+)", audio_line)
    audio_codec = audio_match.group(1).lower() if audio_match else ""
    has_audio = bool(audio_line)

    rotation = 0.0
    rot_match = re.search(r"rotation of\s*(-?\d+(?:\.\d+)?)", text)
    if rot_match:
        rotation = float(rot_match.group(1))
    if abs(round(rotation)) % 180 == 90:
        width, height = height, width

    return {
        "duration": round(duration, 3),
        "width": width,
        "height": height,
        "fps": round(fps, 3),
        "videoCodec": video_codec,
        "audioCodec": audio_codec,
        "hasAudio": has_audio,
        "pixelFormat": pix_fmt,
        "rotation": rotation,
    }


def probe_audio(path: Path) -> dict:
    result = run_ffmpeg(["-hide_banner", "-i", str(path)], timeout=60)
    text = result.stderr.decode("utf-8", "replace")
    if "Audio:" not in text:
        raise ValueError("ไฟล์นี้ไม่พบแทร็กเสียงที่อ่านได้")

    duration = 0.0
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", text)
    if match:
        hours, minutes, seconds = match.groups()
        duration = int(hours) * 3600 + int(minutes) * 60 + float(seconds)
    if duration <= 0:
        raise ValueError("ไม่สามารถอ่านความยาวของไฟล์เพลงได้")

    audio_line = next((line for line in text.splitlines() if "Audio:" in line and "Stream #" in line), "")
    codec_match = re.search(r"Audio:\s*([a-zA-Z0-9_]+)", audio_line)
    codec = codec_match.group(1).lower() if codec_match else "unknown"
    return {"duration": round(duration, 3), "audioCodec": codec}


def browser_playable(path: Path, meta: dict) -> bool:
    ext = path.suffix.lower()
    if ext not in {".mp4", ".m4v", ".webm"}:
        return False
    if meta["videoCodec"] not in {"h264", "vp8", "vp9", "av1"}:
        return False
    if meta["hasAudio"] and meta["audioCodec"] not in {"aac", "mp3", "opus", "vorbis"}:
        return False
    if meta["videoCodec"] == "h264" and meta["pixelFormat"] and meta["pixelFormat"] not in {
        "yuv420p", "yuvj420p", "nv12",
    }:
        return False
    return True


def make_preview(source: Path, folder: Path, meta: dict) -> str:
    output = folder / "preview.mp4"
    filters = []
    if meta["width"] > 1280 or meta["height"] > 720:
        filters.append("scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos")
    filters.append("format=yuv420p")

    args = [
        "-y", "-hide_banner", "-loglevel", "error", "-i", str(source),
        "-vf", ",".join(filters),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
        "-pix_fmt", "yuv420p", "-map", "0:v:0",
    ]
    if meta["hasAudio"]:
        args += ["-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-map", "0:a:0"]
    else:
        args += ["-an"]
    args += ["-movflags", "+faststart", str(output)]

    result = run_ffmpeg(args, timeout=60 * 30)
    if result.returncode != 0 or not output.is_file():
        error = result.stderr.decode("utf-8", "replace")[-800:]
        raise ValueError(f"สร้างพรีวิวไม่สำเร็จ: {error}")
    return output.name


app = Flask(__name__, static_folder=str(BASE_DIR / "static"), static_url_path="/static")
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES
app.config["JSON_AS_ASCII"] = False
AUTH_REQUIRED = os.environ.get("FB_REQUIRE_AUTH") == "1"
ACCESS_USERNAME = os.environ.get("FB_ACCESS_USERNAME", "highf")
ACCESS_PASSWORD = os.environ.get("FB_ACCESS_PASSWORD", "")

if AUTH_REQUIRED and not ACCESS_PASSWORD:
    raise RuntimeError("FB_ACCESS_PASSWORD is required when FB_REQUIRE_AUTH=1")


@app.before_request
def require_access_auth():
    if not AUTH_REQUIRED or request.endpoint == "health_check":
        return None

    credentials = request.authorization
    username = credentials.username if credentials else ""
    password = credentials.password if credentials else ""
    if secrets.compare_digest(
        username.encode("utf-8"), ACCESS_USERNAME.encode("utf-8")
    ) and secrets.compare_digest(password.encode("utf-8"), ACCESS_PASSWORD.encode("utf-8")):
        return None

    return Response(
        "Authentication required",
        401,
        {"WWW-Authenticate": 'Basic realm="HighF", charset="UTF-8"'},
    )


@app.get("/healthz")
def health_check():
    return "ok", 200


@app.get("/")
def index():
    return send_from_directory(BASE_DIR / "static", "index.html")


@app.get("/api/health")
def api_health():
    return jsonify({
        "ok": True,
        "ffmpeg": Path(FFMPEG).name,
        "ffmpegVersion": ffmpeg_version(),
        "ffmpegPath": FFMPEG,
        "version": "1.1.0",
        "uptime": round(time.time() - APP_STARTED, 1),
    })


@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": "ไฟล์ใหญ่เกินกำหนด (สูงสุด 6 GB)"}), 413


@app.errorhandler(404)
def not_found(_error):
    return jsonify({"error": "ไม่พบไฟล์หรือรายการที่ร้องขอ"}), 404


@app.errorhandler(500)
def server_error(error):
    return jsonify({"error": f"เซิร์ฟเวอร์ผิดพลาด: {error}"}), 500


@app.post("/api/upload")
def api_upload():
    upload = request.files.get("video")
    if upload is None or not upload.filename:
        return jsonify({"error": "ไม่พบไฟล์วิดีโอ"}), 400

    original_name = Path(upload.filename).name
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        return jsonify({"error": "ยังไม่รองรับไฟล์ประเภทนี้ กรุณาใช้ MP4, MOV, MKV, WEBM หรือ AVI"}), 415

    video_id = uuid.uuid4().hex[:12]
    folder = UPLOAD_DIR / video_id
    folder.mkdir(parents=True, exist_ok=False)
    source = folder / f"source{extension}"

    try:
        upload.save(source)
        if not source.is_file() or source.stat().st_size < 32:
            raise ValueError("ไฟล์วิดีโอว่างเปล่าหรือเสียหาย")

        meta = probe_media(source)
        playable = browser_playable(source, meta)
        if playable:
            preview_name = source.name
        else:
            preview_name = make_preview(source, folder, meta)

        size = source.stat().st_size
        payload = {
            "id": video_id,
            "filename": original_name,
            "size": size,
            "previewName": preview_name,
            "previewUrl": f"/api/media/{video_id}",
            "uploadedAt": now_iso(),
            **meta,
        }
        write_json(folder / "meta.json", payload)
        return jsonify({"video": payload})
    except subprocess.TimeoutExpired:
        shutil.rmtree(folder, ignore_errors=True)
        return jsonify({"error": "ใช้เวลาประมวลผลไฟล์นานเกินไป"}), 500
    except Exception as exc:
        shutil.rmtree(folder, ignore_errors=True)
        return jsonify({"error": str(exc)}), 400


@app.get("/api/media/<video_id>")
def api_media(video_id: str):
    meta = read_meta(video_id)
    folder = video_folder(video_id)
    preview = folder / meta.get("previewName", "")
    if not preview.is_file():
        preview = folder / f"source{Path(meta['filename']).suffix.lower()}"
    if not preview.is_file():
        abort(404)
    response = send_from_directory(folder, preview.name, conditional=True)
    response.headers["Cache-Control"] = "private, max-age=3600"
    response.headers["Accept-Ranges"] = "bytes"
    return response


@app.post("/api/music")
def api_music_upload():
    upload = request.files.get("music")
    if upload is None or not upload.filename:
        return jsonify({"error": "ไม่พบไฟล์เพลง"}), 400

    original_name = Path(upload.filename).name
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_MUSIC_EXTENSIONS:
        return jsonify({"error": "ยังไม่รองรับไฟล์เพลงประเภทนี้ กรุณาใช้ MP3, WAV, M4A, AAC, OGG, OPUS หรือ FLAC"}), 415

    music_id = uuid.uuid4().hex[:12]
    folder = MUSIC_DIR / music_id
    folder.mkdir(parents=True, exist_ok=False)
    source = folder / f"source{extension}"

    try:
        upload.save(source)
        if not source.is_file() or source.stat().st_size < 128:
            raise ValueError("ไฟล์เพลงว่างเปล่าหรือเสียหาย")
        size = source.stat().st_size
        if size > MAX_MUSIC_BYTES:
            raise ValueError("ไฟล์เพลงใหญ่เกิน 80 MB")
        meta = probe_audio(source)
        payload = {
            "id": music_id,
            "filename": original_name,
            "size": size,
            "duration": meta["duration"],
            "audioCodec": meta["audioCodec"],
            "url": f"/api/music/{music_id}",
            "uploadedAt": now_iso(),
        }
        write_json(folder / "meta.json", payload)
        return jsonify({"track": payload})
    except subprocess.TimeoutExpired:
        shutil.rmtree(folder, ignore_errors=True)
        return jsonify({"error": "ใช้เวลาประมวลผลไฟล์เพลงนานเกินไป"}), 500
    except Exception as exc:
        shutil.rmtree(folder, ignore_errors=True)
        return jsonify({"error": str(exc)}), 400


@app.get("/api/music/<music_id>")
def api_music_file(music_id: str):
    meta = read_music_meta(music_id)
    folder = music_folder(music_id)
    source = folder / f"source{Path(meta.get('filename', '')).suffix.lower()}"
    if not source.is_file():
        abort(404)
    response = send_from_directory(folder, source.name, conditional=True)
    response.headers["Cache-Control"] = "private, max-age=3600"
    response.headers["Accept-Ranges"] = "bytes"
    return response


@app.delete("/api/music/<music_id>")
def api_delete_music(music_id: str):
    meta = read_music_meta(music_id)
    shutil.rmtree(music_folder(music_id), ignore_errors=True)
    return jsonify({"ok": True, "deleted": music_id, "name": meta.get("filename")})


# ---------------------------------------------------------------------------
# Audio analysis and highlight detection


def analyze_audio(source: Path, meta: dict) -> dict:
    has_audio = bool(meta.get("hasAudio"))
    duration = float(meta.get("duration", 0))
    sample_rate = 8000
    window_seconds = 0.25
    window_samples = int(sample_rate * window_seconds)

    if not has_audio:
        return {
            "duration": duration,
            "window": window_seconds,
            "waveform": [0.0] * 600,
            "candidates": [],
            "hasAudio": False,
        }

    cmd = ffmpeg_cmd(
        "-hide_banner", "-loglevel", "error", "-i", str(source),
        "-vn", "-ac", "1", "-ar", str(sample_rate), "-f", "s16le", "pipe:1",
    )
    proc = subprocess.Popen(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        creationflags=CREATE_NO_WINDOW,
    )
    try:
        raw, err = proc.communicate(timeout=60 * 10)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.communicate()
        raise ValueError("อ่านเสียงนานเกินไป")
    if proc.returncode != 0:
        raise ValueError("อ่านเสียงจากวิดีโอไม่สำเร็จ: " + err.decode("utf-8", "replace")[-300:])

    samples = array("h")
    usable = len(raw) - (len(raw) % 2)
    samples.frombytes(raw[:usable])
    if os.name == "nt":  # WAV pipe is little-endian on both, explicit for clarity
        pass

    rms_values: list[float] = []
    for offset in range(0, len(samples) - window_samples + 1, window_samples):
        chunk = samples[offset:offset + window_samples]
        if audioop is not None:
            rms = audioop.rms(chunk, 2) / 32768.0
        else:
            if not chunk:
                rms = 0.0
            else:
                total = 0
                for value in chunk:
                    total += value * value
                rms = math.sqrt(total / len(chunk)) / 32768.0
        rms_values.append(rms)

    if not rms_values:
        return {
            "duration": duration, "window": window_seconds,
            "waveform": [0.0] * 600, "candidates": [], "hasAudio": True,
        }

    dbs = [20 * math.log10(max(value, 1e-5)) for value in rms_values]
    smoothed = moving_average(dbs, 5)
    percentile_values = sorted(smoothed)
    p15 = percentile(percentile_values, 0.15)
    p90 = percentile(percentile_values, 0.90)
    span = max(1.0, p90 - p15)

    levels = [clamp((value - p15) / span, 0, 1) for value in smoothed]
    diffs = [0.0]
    for index in range(1, len(smoothed)):
        diffs.append(max(0.0, smoothed[index] - smoothed[index - 1]))
    diff_sorted = sorted(diffs)
    diff_p95 = max(0.6, percentile(diff_sorted, 0.95))
    flux = [clamp(value / diff_p95, 0, 1) for value in diffs]

    combined = [0.66 * levels[i] + 0.34 * flux[i] for i in range(len(levels))]
    combined = moving_average(combined, 3)

    candidates: list[dict] = []
    radius = 3
    for index, score in enumerate(combined):
        if score < 0.38:
            continue
        low = max(0, index - radius)
        high = min(len(combined), index + radius + 1)
        if score < max(combined[low:high]):
            continue
        candidates.append({
            "index": index,
            "time": round(index * window_seconds, 3),
            "rawScore": score,
            "level": levels[index],
        })

    candidates.sort(key=lambda item: item["rawScore"], reverse=True)
    min_gap = max(3.2, min(8.0, duration * 0.025))
    picked: list[dict] = []
    for candidate in candidates:
        if all(abs(candidate["time"] - other["time"]) >= min_gap for other in picked):
            picked.append(candidate)
        if len(picked) >= 12:
            break

    if len(picked) < 3:
        for index in range(1, len(combined) - 1):
            if combined[index] < 0.22:
                continue
            if combined[index] < combined[index - 1] or combined[index] < combined[index + 1]:
                continue
            candidate = {
                "index": index,
                "time": round(index * window_seconds, 3),
                "rawScore": combined[index],
            }
            if all(abs(candidate["time"] - other["time"]) >= min_gap for other in picked):
                picked.append(candidate)
            if len(picked) >= 5:
                break

    picked.sort(key=lambda item: item["time"])
    result_candidates = []
    for candidate in picked:
        confidence = int(round(52 + 46 * clamp(candidate["rawScore"], 0, 1)))
        result_candidates.append({
            "time": round(candidate["time"], 2),
            "score": min(99, max(52, confidence)),
        })

    waveform = downsample_wave(rms_values, 1000)

    return {
        "duration": duration,
        "window": window_seconds,
        "waveform": waveform,
        "candidates": result_candidates,
        "hasAudio": True,
    }


def moving_average(values: list[float], radius: int) -> list[float]:
    if not values:
        return []
    result = []
    for index in range(len(values)):
        low = max(0, index - radius)
        high = min(len(values), index + radius + 1)
        result.append(sum(values[low:high]) / (high - low))
    return result


def percentile(sorted_values: list[float], fraction: float) -> float:
    if not sorted_values:
        return 0.0
    position = clamp(fraction, 0, 1) * (len(sorted_values) - 1)
    low = int(math.floor(position))
    high = int(math.ceil(position))
    if low == high:
        return sorted_values[low]
    weight = position - low
    return sorted_values[low] * (1 - weight) + sorted_values[high] * weight


def downsample_wave(values: list[float], target: int) -> list[float]:
    if not values:
        return [0.0] * target
    result = []
    length = len(values)
    for index in range(target):
        low = int(index * length / target)
        high = max(low + 1, int((index + 1) * length / target))
        chunk = values[low:high]
        peak = max(chunk)
        result.append(round(clamp(peak, 0, 1), 4))
    peak_value = max(result) or 1.0
    return [round(clamp(value / peak_value, 0, 1), 4) for value in result]


@app.get("/api/analyze/<video_id>")
def api_analyze(video_id: str):
    meta = read_meta(video_id)
    folder = video_folder(video_id)
    cache_file = CACHE_DIR / f"{video_id}_analysis_v1.json"
    try:
        source = folder / f"source{Path(meta['filename']).suffix.lower()}"
        if not source.is_file():
            source = folder / meta.get("previewName", "")
        if cache_file.is_file() and cache_file.stat().st_mtime >= source.stat().st_mtime:
            return jsonify(json.loads(cache_file.read_text("utf-8")))
        result = analyze_audio(source, meta)
        write_json(cache_file, result)
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


# ---------------------------------------------------------------------------
# Kill cut scan (audio transients + on-screen change)


def _killscan_norm(values, low: float = 5.0, high: float = 95.0):
    values = np.asarray(values, dtype=np.float32)
    if values.size == 0:
        return values
    lo = float(np.percentile(values, low))
    hi = float(np.percentile(values, high))
    if hi - lo < 1e-6:
        return np.zeros_like(values)
    return np.clip((values - lo) / (hi - lo), 0.0, 1.0)


def _killscan_peaks(score, min_gap: int, threshold: float) -> list[int]:
    score = np.asarray(score, dtype=np.float32)
    if score.size < 5:
        return []
    peaks: list[int] = []
    for index in range(2, len(score) - 2):
        value = float(score[index])
        if value < threshold:
            continue
        if value < float(score[index - 2:index + 3].max()):
            continue
        peaks.append(index)
    picked: list[int] = []
    for index in sorted(peaks, key=lambda i: float(score[i]), reverse=True):
        if all(abs(index - other) >= min_gap for other in picked):
            picked.append(index)
        if len(picked) >= 48:
            break
    return sorted(picked)


def _killscan_audio(source: Path):
    proc = subprocess.run(
        ffmpeg_cmd(
            "-v", "error", "-i", str(source), "-vn", "-ac", "1", "-ar", "16000",
            "-f", "s16le", "pipe:1",
        ),
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        timeout=60 * 10, creationflags=CREATE_NO_WINDOW,
    )
    if proc.returncode != 0:
        raise ValueError(proc.stderr.decode("utf-8", "replace")[-300:])
    samples = np.frombuffer(proc.stdout, dtype="<i2").astype(np.float32) / 32768.0
    sample_rate = 16000
    hop = 800
    win = 1024
    count = 1 + max(0, (samples.size - win) // hop)
    if count < 2:
        return None, None, None
    rms = np.zeros(count, dtype=np.float32)
    flux = np.zeros(count, dtype=np.float32)
    window = np.hanning(win).astype(np.float32)
    previous = None
    for index in range(count):
        offset = index * hop
        chunk = samples[offset:offset + hop]
        rms[index] = np.sqrt(np.mean(chunk * chunk) + 1e-12)
        segment = samples[offset:offset + win]
        if segment.size < win:
            segment = np.pad(segment, (0, win - segment.size))
        spectrum = np.abs(np.fft.rfft(segment * window))
        spectrum = np.log1p(spectrum * 8.0)
        if previous is not None:
            flux[index] = float(np.maximum(0.0, spectrum - previous).sum())
        previous = spectrum

    times = (np.arange(count) * hop + win / 2) / sample_rate
    db = 20 * np.log10(np.maximum(rms, 1e-6))
    flux_s = np.convolve(flux, np.ones(3) / 3, mode="same")
    db_s = np.convolve(db, np.ones(3) / 3, mode="same")
    flux_n = _killscan_norm(flux_s)
    level_n = _killscan_norm(db_s)
    audio_score = np.clip(0.60 * flux_n + 0.40 * level_n + 0.20 * np.minimum(flux_n, level_n), 0, 1)
    return times, audio_score, level_n


def _killscan_visual(source: Path):
    width, height = KILLSCAN_WIDTH, KILLSCAN_HEIGHT
    frame_size = width * height
    proc = subprocess.run(
        ffmpeg_cmd(
            "-v", "error", "-i", str(source), "-vf",
            f"fps={KILLSCAN_FPS},scale={width}:{height},format=gray",
            "-an", "-f", "rawvideo", "pipe:1",
        ),
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        timeout=60 * 10, creationflags=CREATE_NO_WINDOW,
    )
    if proc.returncode != 0:
        raise ValueError(proc.stderr.decode("utf-8", "replace")[-300:])
    count = len(proc.stdout) // frame_size
    if count < 3:
        return None, None
    frames = np.frombuffer(proc.stdout[:count * frame_size], dtype=np.uint8)
    frames = frames.reshape(count, height, width).astype(np.float32)

    gdiff = np.zeros(count, dtype=np.float32)
    tdiff = np.zeros(count, dtype=np.float32)
    top_edge = np.zeros(count, dtype=np.float32)
    top_rows = max(2, int(height * 0.34))
    for index in range(1, count):
        frame = frames[index]
        diff = np.abs(frame - frames[index - 1])
        gdiff[index] = float(diff.mean())
        tdiff[index] = float(diff[:top_rows].mean())
        gx = np.abs(np.diff(frame, axis=1))
        gy = np.abs(np.diff(frame, axis=0))
        top_edge[index] = float(gx[:top_rows].mean() + gy[:top_rows].mean())

    gdiff_s = np.convolve(gdiff, np.ones(3) / 3, mode="same")
    tdiff_s = np.convolve(tdiff, np.ones(3) / 3, mode="same")
    top_edge_s = np.convolve(top_edge, np.ones(3) / 3, mode="same")
    ratio = tdiff_s / (gdiff_s + 4.0)
    edge_base = np.convolve(top_edge_s, np.ones(9) / 9, mode="same")
    ratio_n = _killscan_norm(ratio)
    edge_n = _killscan_norm(top_edge_s - edge_base)
    visual_score = np.clip(0.45 * ratio_n + 0.55 * edge_n, 0, 1)
    times = np.arange(count) / KILLSCAN_FPS
    return times, visual_score


def detect_kill_events(source: Path, meta: dict) -> dict:
    duration = float(meta.get("duration", 0))
    has_audio = bool(meta.get("hasAudio"))

    if np is None:
        analysis = analyze_audio(source, meta)
        candidates = [
            {
                "time": item["time"],
                "score": round(item["score"] / 100.0, 3),
                "confidence": item["score"],
                "audio": round(item["score"] / 100.0, 3),
                "visual": 0.0,
                "kind": "audio",
            }
            for item in analysis.get("candidates", [])
        ]
        return {
            "duration": duration, "candidates": candidates, "count": len(candidates),
            "hasAudio": has_audio, "visual": False, "method": "audio",
        }

    audio_times = audio_score = level_score = None
    if has_audio:
        try:
            audio_times, audio_score, level_score = _killscan_audio(source)
        except Exception:
            has_audio = False

    visual_times = visual_score = None
    try:
        visual_times, visual_score = _killscan_visual(source)
    except Exception:
        pass

    audio_index: list[int] = []
    if audio_score is not None:
        audio_index = _killscan_peaks(
            audio_score, min_gap=8,
            threshold=float(np.percentile(audio_score, 76)),
        )
    visual_index: list[int] = []
    if visual_score is not None:
        visual_index = _killscan_peaks(
            visual_score, min_gap=3,
            threshold=float(np.percentile(visual_score, 80)),
        )

    events: list[tuple[float, float, float]] = []
    if audio_times is not None and audio_score is not None:
        for index in audio_index:
            point = float(audio_times[index])
            au = float(audio_score[index])
            vs = 0.0
            if visual_times is not None and visual_score is not None and visual_score.size:
                vi = int(round(point * KILLSCAN_FPS))
                lo, hi = max(0, vi - 2), min(visual_score.size, vi + 3)
                if hi > lo:
                    vs = float(visual_score[lo:hi].max())
            events.append((point, au, vs))

    if visual_times is not None and visual_score is not None:
        for index in visual_index:
            point = float(visual_times[index])
            vs = float(visual_score[index])
            au = 0.0
            if audio_times is not None and audio_score is not None and audio_score.size:
                ai = int(round(point * 20.0))  # 16000 Hz / 800 hop
                lo, hi = max(0, ai - 10), min(audio_score.size, ai + 11)
                if hi > lo:
                    au = float(audio_score[lo:hi].max())
            events.append((point, au, vs))

    fused: list[tuple[float, float, float, float]] = []
    for point, au, vs in events:
        if point >= duration - 0.18 or point < 0.12:
            continue
        if has_audio and au < 0.18 and vs < 0.82:
            continue
        if not has_audio and vs < 0.35:
            continue
        combined = 0.58 * au + 0.42 * vs
        if au >= 0.5 and vs >= 0.5:
            combined += 0.10
        combined = min(1.0, combined)
        if combined < 0.30:
            continue
        fused.append((point, combined, au, vs))

    fused.sort(key=lambda item: item[1], reverse=True)
    picked: list[tuple[float, float, float, float]] = []
    for item in fused:
        if all(abs(item[0] - other[0]) >= 0.65 for other in picked):
            picked.append(item)
        if len(picked) >= 12:
            break
    picked.sort(key=lambda item: item[0])

    candidates = []
    for point, combined, au, vs in picked:
        if au >= 0.45 and vs >= 0.45:
            kind = "audio+visual"
        elif au >= 0.45:
            kind = "audio"
        else:
            kind = "visual"
        candidates.append({
            "time": round(point, 2),
            "score": round(combined, 3),
            "confidence": int(round(52 + 46 * combined)),
            "audio": round(au, 3),
            "visual": round(vs, 3),
            "kind": kind,
        })

    return {
        "duration": duration,
        "candidates": candidates,
        "count": len(candidates),
        "hasAudio": has_audio,
        "visual": visual_score is not None,
        "method": "audio+visual" if has_audio and visual_score is not None else "audio" if has_audio else "visual",
    }


@app.get("/api/killscan/<video_id>")
def api_killscan(video_id: str):
    meta = read_meta(video_id)
    folder = video_folder(video_id)
    source = folder / f"source{Path(meta['filename']).suffix.lower()}"
    if not source.is_file():
        return jsonify({"error": "ไม่พบไฟล์ต้นฉบับ"}), 404

    cache_file = CACHE_DIR / f"{video_id}_killscan_v1.json"
    if cache_file.is_file() and cache_file.stat().st_mtime >= source.stat().st_mtime:
        return jsonify(json.loads(cache_file.read_text("utf-8")))
    try:
        result = detect_kill_events(source, meta)
    except subprocess.TimeoutExpired:
        return jsonify({"error": "สแกนจังหวะตายใช้เวลานานเกินไป"}), 504
    except Exception as exc:
        return jsonify({"error": f"สแกนจังหวะตายไม่สำเร็จ: {exc}"}), 500
    write_json(cache_file, result)
    return jsonify(result)


# ---------------------------------------------------------------------------
# Scene detection


@app.post("/api/scenes/<video_id>")
def api_scenes(video_id: str):
    meta = read_meta(video_id)
    folder = video_folder(video_id)
    source = folder / f"source{Path(meta['filename']).suffix.lower()}"
    if not source.is_file():
        return jsonify({"error": "ไม่พบไฟล์ต้นฉบับ"}), 404

    payload = request.get_json(silent=True) or {}
    threshold = clamp(safe_float(payload.get("threshold"), 0.32), 0.15, 0.8)
    duration = float(meta["duration"])
    cache_file = CACHE_DIR / f"{video_id}_scenes_{threshold:.2f}.json"
    if cache_file.is_file() and cache_file.stat().st_mtime >= source.stat().st_mtime:
        return jsonify(json.loads(cache_file.read_text("utf-8")))

    vf = f"fps=4,scale=320:-2,select='gt(scene,{threshold:.2f})',showinfo"
    args = [
        "-hide_banner", "-nostats", "-i", str(source),
        "-vf", vf, "-an", "-f", "null", "-",
    ]
    try:
        result = run_ffmpeg(args, timeout=60 * 8)
    except subprocess.TimeoutExpired:
        return jsonify({"error": "การตรวจจับฉากใช้เวลานานเกินไป"}), 504

    text = result.stderr.decode("utf-8", "replace")
    if result.returncode != 0:
        return jsonify({"error": "ตรวจจับฉากไม่สำเร็จ", "details": text[-500:]}), 500

    cuts = []
    for match in re.finditer(r"pts_time:([0-9]+(?:\.[0-9]+)?)", text):
        point = float(match.group(1))
        if 0.35 < point < duration - 0.35:
            if not cuts or point - cuts[-1] > 0.45:
                cuts.append(point)

    boundaries = [0.0] + cuts + [duration]
    scenes = []
    for index in range(len(boundaries) - 1):
        start, end = boundaries[index], boundaries[index + 1]
        if end - start < 0.55:
            continue
        scenes.append({"start": round(start, 3), "end": round(end, 3)})

    merged: list[dict] = []
    for scene in scenes:
        if merged and scene["end"] - scene["start"] < 0.8:
            merged[-1]["end"] = scene["end"]
        else:
            merged.append(dict(scene))
    if len(merged) > 1 and merged[-1]["end"] - merged[-1]["start"] < 0.8:
        merged[-2]["end"] = merged[-1]["end"]
        merged.pop()

    result_payload = {
        "duration": duration,
        "threshold": threshold,
        "scenes": merged,
        "count": len(merged),
    }
    write_json(cache_file, result_payload)
    return jsonify(result_payload)


# ---------------------------------------------------------------------------
# Render pipeline


GRADE_PRESETS = {
    "cinematic": {
        "eq": {"contrast": 1.13, "saturation": 1.06, "brightness": -0.012, "gamma_r": 1.015, "gamma_b": 0.975},
        "cb": {"rs": -0.055, "gs": 0.005, "bs": 0.075, "rm": 0.01, "gm": 0.0, "bm": -0.025,
               "rh": 0.09, "gh": 0.01, "bh": -0.065},
    },
    "golden": {
        "eq": {"contrast": 1.06, "saturation": 1.18, "brightness": 0.015, "gamma_r": 1.045, "gamma_b": 0.93},
        "cb": {"rs": 0.045, "gs": 0.015, "bs": -0.04, "rm": 0.02, "gm": 0.0, "bm": -0.02,
               "rh": 0.08, "gh": 0.025, "bh": -0.08},
    },
    "cyan": {
        "eq": {"contrast": 1.10, "saturation": 1.12, "brightness": -0.018, "gamma_r": 0.96, "gamma_b": 1.055},
        "cb": {"rs": -0.035, "gs": 0.0, "bs": 0.09, "rm": -0.015, "gm": 0.0, "bm": 0.04,
               "rh": -0.055, "gh": 0.025, "bh": 0.07},
    },
    "vivid": {
        "eq": {"contrast": 1.12, "saturation": 1.38, "brightness": 0.005, "gamma_r": 1.0, "gamma_b": 1.0},
        "cb": {"rs": 0.015, "gs": 0.0, "bs": -0.01, "rm": 0.0, "gm": 0.0, "bm": 0.0,
               "rh": 0.015, "gh": 0.0, "bh": -0.01},
    },
    "noir": {
        "eq": {"contrast": 1.20, "saturation": 0.0, "brightness": -0.026, "gamma_r": 1.0, "gamma_b": 1.0},
        "cb": {"rs": 0.01, "gs": 0.0, "bs": -0.015, "rm": 0.0, "gm": 0.0, "bm": 0.0,
               "rh": 0.025, "gh": 0.015, "bh": -0.015},
    },
    "retro": {
        "eq": {"contrast": 0.95, "saturation": 0.78, "brightness": 0.022, "gamma_r": 1.035, "gamma_b": 0.93},
        "cb": {"rs": 0.05, "gs": 0.022, "bs": -0.055, "rm": 0.025, "gm": 0.012, "bm": -0.02,
               "rh": 0.055, "gh": 0.02, "bh": -0.06},
    },
    "neon": {
        "eq": {"contrast": 1.15, "saturation": 1.32, "brightness": -0.015, "gamma_r": 1.01, "gamma_b": 1.04},
        "cb": {"rs": -0.04, "gs": -0.015, "bs": 0.075, "rm": 0.04, "gm": -0.02, "bm": 0.055,
               "rh": 0.02, "gh": -0.02, "bh": 0.06},
    },
    "bone": {
        "eq": {"contrast": 1.05, "saturation": 0.74, "brightness": 0.025, "gamma_r": 1.02, "gamma_b": 0.96},
        "cb": {"rs": 0.03, "gs": 0.025, "bs": -0.02, "rm": 0.012, "gm": 0.01, "bm": 0.0,
               "rh": 0.04, "gh": 0.022, "bh": -0.025},
    },
}

ASPECTS = {
    "9:16": (1080, 1920),
    "4:5": (1080, 1350),
    "1:1": (1080, 1080),
    "16:9": (1920, 1080),
}

KILL_ASSETS = {
    "stamp": BASE_DIR / "static" / "img" / "kill-stamp.png",
    "pulse": BASE_DIR / "static" / "img" / "kill-pulse.png",
    "tag": BASE_DIR / "static" / "img" / "kill-tag.png",
}
KILL_STAMP_SECONDS = 1.05


def build_grade(grade_id: str, strength: float) -> list[str]:
    preset = GRADE_PRESETS.get(grade_id)
    if not preset or strength <= 0.01:
        return []
    t = clamp(strength, 0, 1)
    eq = preset["eq"]
    cb = preset["cb"]

    def interp(value: float) -> float:
        return 1.0 + (value - 1.0) * t

    eq_values = [
        f"contrast={interp(eq['contrast']):.4f}",
        f"saturation={interp(eq['saturation']):.4f}",
        f"brightness={eq['brightness'] * t:.4f}",
        f"gamma_r={interp(eq['gamma_r']):.4f}",
        f"gamma_b={interp(eq['gamma_b']):.4f}",
    ]
    cb_values = [f"{key}={value * t:.4f}" for key, value in cb.items()]
    return [f"eq={':'.join(eq_values)}", f"colorbalance={':'.join(cb_values)}"]


def build_video_filter(
    *,
    shot: dict,
    width: int,
    height: int,
    fps: int,
    transition: str,
) -> str:
    start = safe_float(shot.get("start"))
    end = safe_float(shot.get("end"))
    speed = clamp(safe_float(shot.get("speed"), 1.0), MIN_SHOT_SPEED, MAX_SHOT_SPEED)
    duration = max(0.1, (end - start) / speed)
    intensity = clamp(safe_float(shot.get("intensity"), 0.62), 0, 1)
    color = str(shot.get("color") or "none").lower()
    effect = str(shot.get("effect") or "none").lower()
    overlays = shot.get("overlays") or {}

    parts = [
        "setpts=PTS-STARTPTS",
        f"scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos",
        f"crop={width}:{height}:(iw-ow)/2:(ih-oh)/2",
        "setsar=1",
    ]
    if abs(speed - 1.0) > 0.001:
        parts.append(f"setpts=PTS/{speed:.6f}")
    parts.append(f"fps={fps}")

    if effect == "punch":
        amount = 0.105 * intensity
        frames = max(2, int(duration * fps))
        rate = amount / max(1, frames - 1)
        parts.append(
            f"zoompan=z='min(1+{rate:.7f}*on,{1.0 + amount:.5f})'"
            f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            f":d=1:s={width}x{height}:fps={fps}"
        )
    elif effect == "shake":
        scale_w = int(round(width * 1.075))
        scale_h = int(round(height * 1.075))
        amp_x = max(1.0, width * 0.022 * intensity)
        amp_y = max(1.0, height * 0.016 * intensity)
        parts += [
            f"scale={scale_w}:{scale_h}:flags=lanczos",
            f"crop={width}:{height}"
            f":x='(iw-ow)/2+{amp_x:.2f}*sin(2*PI*t*7.7)'"
            f":y='(ih-oh)/2+{amp_y:.2f}*cos(2*PI*t*6.1)'",
        ]
    elif effect == "glitch":
        shift = max(1, int(round(5 * intensity)))
        parts += [
            f"rgbashift=rh={shift}:bh=-{shift}",
            f"noise=alls={max(2, int(round(12 * intensity)))}:allf=t+u",
        ]

    parts += build_grade(color, intensity)

    if overlays.get("grain"):
        strength = max(2, int(round(14 * intensity)))
        parts.append(f"noise=alls={strength}:allf=t+u")
    if overlays.get("vignette"):
        parts.append("vignette=angle=PI/4.6")
    if overlays.get("letterbox"):
        bar = int(round(height * 0.055))
        parts += [
            f"drawbox=x=0:y=0:w=iw:h={bar}:color=black:t=fill",
            f"drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black:t=fill",
        ]
    if overlays.get("scanlines"):
        parts.append("drawgrid=w=iw:h=4:t=1:c=black@0.22")

    fade_duration = min(0.25, duration / 3.5)
    if transition == "flash":
        parts.append(f"fade=t=in:st=0:d={min(0.16, duration / 4):.3f}:color=white")
    elif transition == "fade":
        out_start = max(0.0, duration - fade_duration)
        parts.append(f"fade=t=in:st=0:d={fade_duration:.3f}:color=black")
        parts.append(f"fade=t=out:st={out_start:.3f}:d={fade_duration:.3f}:color=black")

    parts.append("format=yuv420p")
    return ",".join(parts)


def atempo_chain(speed: float) -> str:
    speed = clamp(speed, MIN_SHOT_SPEED, MAX_SHOT_SPEED)
    if abs(speed - 1.0) < 0.001:
        return ""
    steps: list[str] = []
    remaining = speed
    while remaining < 0.5 - 1e-6:
        steps.append("atempo=0.5")
        remaining /= 0.5
    while remaining > 2.0 + 1e-6:
        steps.append("atempo=2.0")
        remaining /= 2.0
    steps.append(f"atempo={remaining:.6f}")
    return ",".join(steps)


def audio_filter(audio_boost: bool, speed: float = 1.0) -> str:
    parts = ["asetpts=PTS-STARTPTS"]
    if audio_boost:
        parts += [
            "highpass=f=55",
            "acompressor=threshold=-20dB:ratio=3.2:attack=8:release=160",
            "loudnorm=I=-14:TP=-1.5:LRA=9",
        ]
    tempo = atempo_chain(speed)
    if tempo:
        parts.append(tempo)
    return ",".join(parts)


def resolve_music_bed(raw) -> dict | None:
    if not isinstance(raw, dict):
        return None
    music_id = str(raw.get("id") or "")
    if not re.fullmatch(r"[a-f0-9]{12}", music_id):
        return None
    try:
        meta = read_music_meta(music_id)
        folder = music_folder(music_id)
    except Exception as exc:
        raise ValueError("ไม่พบไฟล์เพลงประกอบที่เลือก") from exc
    source = folder / f"source{Path(meta.get('filename', '')).suffix.lower()}"
    if not source.is_file():
        raise ValueError("ไม่พบไฟล์เพลงประกอบที่เลือก")
    mode = "replace" if raw.get("mode") == "replace" else "mix"
    volume = clamp(safe_float(raw.get("volume"), 0.35), 0, 1)
    return {
        "id": music_id,
        "filename": meta.get("filename") or source.name,
        "path": str(source),
        "duration": safe_float(meta.get("duration"), 0),
        "volume": round(volume, 3),
        "mode": mode,
    }


def validate_export(payload: dict) -> dict:
    video_id = str(payload.get("videoId") or "")
    meta = read_meta(video_id)
    source_duration = float(meta["duration"])
    raw_shots = payload.get("shots")
    if not isinstance(raw_shots, list) or not raw_shots:
        raise ValueError("ยังไม่มีช็อตสำหรับ export")
    if len(raw_shots) > 120:
        raise ValueError("มีช็อตมากเกินไป (สูงสุด 120 ช็อต)")

    settings = payload.get("settings") or {}
    aspect = str(settings.get("aspect") or "16:9")
    if aspect not in ASPECTS:
        aspect = "16:9"
    fps = 60 if safe_int(settings.get("fps"), 30) >= 60 else 30
    quality = "high" if settings.get("quality") == "high" else "balanced"
    transition = str(settings.get("transition") or "cut")
    if transition not in {"cut", "flash", "fade"}:
        transition = "cut"
    mode = "separate" if settings.get("mode") == "separate" else "combined"
    audio_boost = bool(settings.get("audioBoost", True))
    project_name = str(payload.get("projectName") or "first_blood_highlight").strip()[:80]
    kill_style = str(settings.get("killStyle") or "stamp").lower()
    if kill_style != "none" and kill_style not in KILL_ASSETS:
        kill_style = "stamp"

    kill_markers: list[float] = []
    raw_markers = payload.get("killMarkers") or []
    if isinstance(raw_markers, list):
        for raw_marker in raw_markers[:160]:
            marker_time = safe_float(raw_marker.get("time") if isinstance(raw_marker, dict) else raw_marker, -1)
            if 0 <= marker_time <= source_duration:
                if not kill_markers or abs(marker_time - kill_markers[-1]) > 0.2:
                    kill_markers.append(round(marker_time, 3))
    kill_markers.sort()

    shots = []
    total_duration = 0.0
    marker_count = 0
    for index, raw in enumerate(raw_shots):
        start = clamp(safe_float(raw.get("start")), 0, source_duration)
        end = clamp(safe_float(raw.get("end")), 0, source_duration)
        if end - start < 0.15:
            raise ValueError(f"ช็อตที่ {index + 1} สั้นเกินไป")
        if end <= start:
            raise ValueError(f"ช่วงเวลาช็อตที่ {index + 1} ไม่ถูกต้อง")
        overlays = raw.get("overlays") if isinstance(raw.get("overlays"), dict) else {}
        speed = clamp(safe_float(raw.get("speed"), 1.0), MIN_SHOT_SPEED, MAX_SHOT_SPEED)
        if abs(speed - 1.0) < 0.01:
            speed = 1.0
        shot = {
            "start": round(start, 3),
            "end": round(end, 3),
            "speed": round(speed, 3),
            "color": str(raw.get("color") or "none").lower(),
            "effect": str(raw.get("effect") or "none").lower(),
            "intensity": clamp(safe_float(raw.get("intensity"), 0.62), 0, 1),
            "overlays": {
                "grain": bool(overlays.get("grain")),
                "vignette": bool(overlays.get("vignette")),
                "letterbox": bool(overlays.get("letterbox")),
                "scanlines": bool(overlays.get("scanlines")),
            },
        }
        if shot["color"] not in GRADE_PRESETS:
            shot["color"] = "none"
        if shot["effect"] not in {"none", "punch", "shake", "glitch"}:
            shot["effect"] = "none"
        shot["outDuration"] = round((shot["end"] - shot["start"]) / speed, 3)
        shot["kills"] = [
            round((marker - start) / speed, 3) for marker in kill_markers
            if start - 0.01 <= marker <= end - 0.08
        ]
        marker_count += len(shot["kills"])
        total_duration += shot["outDuration"]
        shots.append(shot)

    if total_duration > 60 * 60:
        raise ValueError("ความยาวรวมเกิน 60 นาที")
    if total_duration < 0.2:
        raise ValueError("ความยาวรวมสั้นเกินไป")

    music_bed = resolve_music_bed(payload.get("music"))
    width, height = ASPECTS[aspect]
    return {
        "videoId": video_id,
        "meta": meta,
        "shots": shots,
        "settings": {
            "aspect": aspect, "width": width, "height": height, "fps": fps,
            "quality": quality, "transition": transition, "mode": mode,
            "audioBoost": audio_boost, "killStyle": kill_style,
        },
        "music": music_bed,
        "projectName": project_name,
        "totalDuration": round(total_duration, 3),
        "killMarkers": kill_markers,
        "killMarkerCount": marker_count,
    }


def clean_filename(name: str) -> str:
    value = re.sub(r"[^a-zA-Z0-9._-]+", "_", name).strip("._-")
    return (value or "first_blood_highlight")[:60]


def find_source(folder: Path, meta: dict) -> Path:
    source = folder / f"source{Path(meta['filename']).suffix.lower()}"
    if source.is_file():
        return source
    preview = folder / str(meta.get("previewName", ""))
    if preview.is_file():
        return preview
    raise FileNotFoundError("source file not found")


def render_shot(
    *,
    source: Path,
    meta: dict,
    shot: dict,
    index: int,
    settings: dict,
    output: Path,
) -> None:
    source_duration = max(0.1, shot["end"] - shot["start"])
    speed = clamp(safe_float(shot.get("speed"), 1.0), MIN_SHOT_SPEED, MAX_SHOT_SPEED)
    duration = max(0.1, source_duration / speed)
    width, height = settings["width"], settings["height"]
    fps = settings["fps"]
    crf = "17" if settings["quality"] == "high" else "21"
    preset = "veryfast"
    video_filter = build_video_filter(
        shot=shot, width=width, height=height, fps=fps,
        transition=settings["transition"],
    )

    kills = [safe_float(value) for value in (shot.get("kills") or [])]
    kills = sorted({round(value, 3) for value in kills if 0 <= value < duration - 0.05})
    kill_style = str(settings.get("killStyle") or "stamp").lower()
    kill_asset = None if kill_style == "none" else KILL_ASSETS.get(kill_style, KILL_ASSETS["stamp"])
    if kills and (not kill_asset or not kill_asset.is_file()):
        kills = []

    args = [
        "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{shot['start']:.3f}", "-t", f"{source_duration:.3f}",
        "-i", str(source),
    ]

    # Each kill stamp is a looping transparent PNG input. Fade its alpha, shift
    # it to the kill timestamp, then overlay it over the graded shot.
    for _kill in kills:
        args += [
            "-loop", "1", "-framerate", str(fps),
            "-t", f"{KILL_STAMP_SECONDS + 0.15:.3f}",
            "-i", str(kill_asset),
        ]

    if not meta.get("hasAudio"):
        args += [
            "-f", "lavfi", "-t", f"{duration:.3f}",
            "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
        ]

    if kills:
        graph: list[str] = [f"[0:v]{video_filter}[vbase]"]
        last = "vbase"
        icon_width = max(80, int(round(min(width, height) * 0.34)))
        for index, local_start in enumerate(kills):
            fade_duration = min(0.26, max(0.12, duration / 6))
            fade_out_start = max(0.1, KILL_STAMP_SECONDS - fade_duration)
            visible_end = min(duration - 0.02, local_start + KILL_STAMP_SECONDS)
            if visible_end - local_start < 0.1:
                continue
            graph.append(
                f"[{index + 1}:v]format=rgba,scale={icon_width}:-2:flags=lanczos,"
                f"trim=duration={KILL_STAMP_SECONDS:.3f},setpts=PTS-STARTPTS,"
                f"fade=t=in:st=0:d={fade_duration:.3f}:alpha=1,"
                f"fade=t=out:st={fade_out_start:.3f}:d={fade_duration:.3f}:alpha=1,"
                f"setpts=PTS-STARTPTS+{local_start:.3f}/TB[icon{index}]"
            )
            graph.append(
                f"[{last}][icon{index}]overlay=x=(W-w)/2:y=H*0.43-h/2:"
                f"format=auto:enable='between(t,{local_start:.3f},{visible_end:.3f})':"
                f"eof_action=pass[v{index}]"
            )
            last = f"v{index}"
        graph.append(f"[{last}]format=yuv420p[vout]")
        args += ["-filter_complex", ";".join(graph), "-map", "[vout]"]
    else:
        args += ["-vf", video_filter, "-map", "0:v:0"]

    if meta.get("hasAudio"):
        args += ["-map", "0:a:0", "-af", audio_filter(settings["audioBoost"], speed)]
    else:
        silent_index = 1 + len(kills)
        args += ["-map", f"{silent_index}:a:0", "-shortest"]

    args += [
        "-c:v", "libx264", "-preset", preset, "-crf", crf,
        "-pix_fmt", "yuv420p", "-profile:v", "high",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-t", f"{duration:.3f}",
        "-movflags", "+faststart",
        "-max_muxing_queue_size", "2048",
        str(output),
    ]
    result = run_ffmpeg(args, timeout=60 * 15)
    if result.returncode != 0 or not output.is_file() or output.stat().st_size < 1000:
        error = result.stderr.decode("utf-8", "replace")[-1600:]
        raise RuntimeError(f"render shot {index + 1} failed: {error}")


def concat_shots(shot_files: list[Path], output: Path, crf: str) -> None:
    list_file = output.parent / "concat.txt"
    lines = []
    for shot_file in shot_files:
        path = str(shot_file.resolve()).replace("\\", "/")
        path = path.replace("'", "'\\''")
        lines.append(f"file '{path}'")
    list_file.write_text("\n".join(lines), encoding="utf-8")

    copy_result = run_ffmpeg([
        "-y", "-hide_banner", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(list_file),
        "-c", "copy", "-movflags", "+faststart", str(output),
    ], timeout=60 * 8)
    if copy_result.returncode == 0 and output.is_file() and output.stat().st_size > 1000:
        return

    fallback = run_ffmpeg([
        "-y", "-hide_banner", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(list_file),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", crf,
        "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", str(output),
    ], timeout=60 * 20)
    if fallback.returncode != 0 or not output.is_file():
        error = fallback.stderr.decode("utf-8", "replace")[-1600:]
        raise RuntimeError(f"รวมช็อตไม่สำเร็จ: {error}")


def mix_music_bed(video_path: Path, output_path: Path, music: dict, duration: float) -> None:
    duration = max(0.2, float(duration))
    volume = clamp(safe_float(music.get("volume"), 0.35), 0, 1)
    mode = "replace" if music.get("mode") == "replace" else "mix"
    fade_in = min(0.6, max(0.15, duration * 0.08))
    fade_out = min(1.2, max(0.25, duration * 0.1))
    fade_out_start = max(0.0, duration - fade_out)
    music_chain = (
        f"[0:a]atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,volume={volume:.3f},"
        f"afade=t=in:st=0:d={fade_in:.3f},"
        f"afade=t=out:st={fade_out_start:.3f}:d={fade_out:.3f}"
    )
    if mode == "replace":
        graph = f"{music_chain}[aout]"
    else:
        graph = (
            f"{music_chain}[music];"
            f"[1:a]anull[game];"
            f"[music][game]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,"
            f"alimiter=limit=0.95[aout]"
        )

    args = [
        "-y", "-hide_banner", "-loglevel", "error",
        "-stream_loop", "-1", "-i", str(music["path"]),
        "-i", str(video_path),
        "-filter_complex", graph,
        "-map", "1:v:0", "-map", "[aout]",
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-t", f"{duration:.3f}",
        "-movflags", "+faststart",
        str(output_path),
    ]
    result = run_ffmpeg(args, timeout=60 * 20)
    if result.returncode != 0 or not output_path.is_file() or output_path.stat().st_size < 1000:
        error = result.stderr.decode("utf-8", "replace")[-1600:]
        raise RuntimeError(f"ผสมเพลงประกอบไม่สำเร็จ: {error}")


JOBS: dict[str, dict] = {}
JOBS_LOCK = threading.Lock()


def update_job(job_id: str, **changes) -> None:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if job:
            job.update(changes)
            job["updatedAt"] = now_iso()


def get_job(job_id: str) -> dict | None:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        return dict(job) if job else None


def export_worker(job_id: str, job_dir: Path, payload: dict) -> None:
    started = time.time()
    try:
        meta = payload["meta"]
        shots = payload["shots"]
        settings = payload["settings"]
        source = find_source(UPLOAD_DIR / payload["videoId"], meta)
        job_dir.mkdir(parents=True, exist_ok=True)
        shot_files: list[Path] = []
        count = len(shots)
        update_job(job_id, status="processing", stage="rendering", progress=1,
                   message=f"เรนเดอร์ช็อต 1 / {count}", shotsDone=0, shotsTotal=count)
        for index, shot in enumerate(shots):
            shot_file = job_dir / f"shot_{index + 1:03d}.mp4"
            render_shot(
                source=source, meta=meta, shot=shot, index=index,
                settings=settings, output=shot_file,
            )
            shot_files.append(shot_file)
            done = index + 1
            update_job(
                job_id,
                progress=round(2 + (done / count) * 84, 1),
                shotsDone=done,
                stage="rendering",
                message=f"เรนเดอร์ช็อต {done} / {count}",
            )

        slug = clean_filename(payload["projectName"])
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        music = payload.get("music")
        update_job(job_id, stage="packaging", progress=89, message="ประกอบไฟล์สุดท้าย")

        if settings["mode"] == "separate":
            if music:
                update_job(job_id, stage="mixing", progress=91, message="ผสมเพลงลงในแต่ละช็อต")
                for index, shot_file in enumerate(shot_files):
                    mixed = job_dir / f"mixed_{index + 1:03d}.mp4"
                    mix_music_bed(shot_file, mixed, music, shots[index]["outDuration"])
                    mixed.replace(shot_file)
                    update_job(
                        job_id,
                        progress=round(91 + ((index + 1) / count) * 5, 1),
                        message=f"ผสมเพลงช็อต {index + 1} / {count}",
                    )
            output_name = f"{slug}_{stamp}.zip"
            output_path = job_dir / output_name
            with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_STORED) as archive:
                for index, shot_file in enumerate(shot_files):
                    shot = shots[index]
                    speed_tag = f"_{shot['speed']:.2f}x" if abs(shot["speed"] - 1.0) > 0.001 else ""
                    arc_name = f"{index + 1:02d}_{slug}_{shot['start']:.1f}-{shot['end']:.1f}{speed_tag}.mp4"
                    archive.write(shot_file, arc_name)
                project_payload = {
                    "projectName": payload["projectName"],
                    "source": meta.get("filename"),
                    "settings": settings,
                    "shots": shots,
                    "music": (
                        {
                            "filename": music.get("filename"),
                            "volume": music.get("volume"),
                            "mode": music.get("mode"),
                        }
                        if music else None
                    ),
                    "createdAt": now_iso(),
                }
                archive.writestr("project.json", json.dumps(project_payload, ensure_ascii=False, indent=2))
                archive.writestr(
                    "README.txt",
                    "FIRST BLOOD — HIGHLIGHT FORGE\n"
                    "ไฟล์นี้ถูกเรนเดอร์ในเครื่องของคุณด้วย FFmpeg\n"
                    "แต่ละช็อตเรียงตามลำดับใน Shot Bin\n"
                    + ("มีเพลงประกอบผสมอยู่ในทุกไฟล์ (เริ่มใหม่ทุกช็อต)\n" if music else ""),
                )
            update_job(job_id, progress=97, stage="packaging", message="บีบอัดไฟล์ ZIP")
        else:
            output_name = f"{slug}_{settings['aspect'].replace(':', 'x')}_{stamp}.mp4"
            output_path = job_dir / output_name
            update_job(job_id, stage="joining", progress=91, message="รวมทุกช็อตเป็นคลิปเดียว")
            concat_shots(shot_files, output_path, "17" if settings["quality"] == "high" else "21")
            if music:
                update_job(job_id, stage="mixing", progress=95, message="ผสมเพลงประกอบเข้ากับไคล์แม็กซ์")
                mixed = job_dir / f"mixed_{output_name}"
                mix_music_bed(output_path, mixed, music, payload["totalDuration"])
                mixed.replace(output_path)
            # keep individual shots available in the background, but not exposed
            for shot_file in shot_files:
                try:
                    shot_file.unlink()
                except OSError:
                    pass

        size = output_path.stat().st_size if output_path.is_file() else 0
        if size <= 0:
            raise RuntimeError("ไม่พบไฟล์ผลลัพธ์")
        update_job(
            job_id,
            status="done", stage="done", progress=100,
            message="เรนเดอร์เสร็จแล้ว พร้อมดาวน์โหลด",
            outputUrl=f"/api/download/{job_id}",
            outputName=output_name,
            fileSize=size,
            sizeMB=round(size / (1024 * 1024), 1),
            finishedAt=now_iso(),
            elapsed=round(time.time() - started, 1),
            shotsDone=count,
        )
    except Exception as exc:
        update_job(
            job_id, status="error", stage="error", message="เรนเดอร์ไม่สำเร็จ",
            error=str(exc)[-2000:], finishedAt=now_iso(),
            elapsed=round(time.time() - started, 1),
        )


@app.post("/api/export")
def api_export():
    raw = request.get_json(silent=True) or {}
    try:
        payload = validate_export(raw)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400

    job_id = uuid.uuid4().hex[:12]
    job_dir = EXPORT_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    job = {
        "id": job_id,
        "status": "queued",
        "stage": "queued",
        "progress": 0,
        "message": "เตรียมคิวเรนเดอร์",
        "shotsDone": 0,
        "shotsTotal": len(payload["shots"]),
        "createdAt": now_iso(),
        "updatedAt": now_iso(),
        "projectName": payload["projectName"],
        "settings": payload["settings"],
        "totalDuration": payload["totalDuration"],
    }
    with JOBS_LOCK:
        JOBS[job_id] = job
    thread = threading.Thread(target=export_worker, args=(job_id, job_dir, payload), daemon=True)
    thread.start()
    return jsonify({"job": job})


@app.get("/api/jobs/<job_id>")
def api_job(job_id: str):
    if not re.fullmatch(r"[a-f0-9]{12}", job_id):
        abort(404)
    job = get_job(job_id)
    if not job:
        return jsonify({"error": "ไม่พบงานเรนเดอร์นี้"}), 404
    return jsonify({"job": job})


@app.get("/api/download/<job_id>")
def api_download(job_id: str):
    job = get_job(job_id)
    if not job or job.get("status") != "done":
        abort(404)
    job_dir = EXPORT_DIR / job_id
    output_name = job.get("outputName", "")
    if not output_name or not (job_dir / output_name).is_file():
        abort(404)
    return send_from_directory(
        job_dir, output_name, as_attachment=True, download_name=output_name,
        conditional=True,
    )


@app.delete("/api/video/<video_id>")
def api_delete_video(video_id: str):
    folder = video_folder(video_id)
    meta = read_meta(video_id)
    shutil.rmtree(folder, ignore_errors=True)
    for pattern in (f"{video_id}_*",):
        for cache in CACHE_DIR.glob(pattern):
            try:
                cache.unlink()
            except OSError:
                pass
    return jsonify({"ok": True, "deleted": video_id, "name": meta.get("filename")})


# ---------------------------------------------------------------------------
# Housekeeping and start-up


def cleanup_old_files() -> None:
    cutoff = time.time() - JOB_TTL_SECONDS
    if EXPORT_DIR.is_dir():
        for folder in EXPORT_DIR.iterdir():
            try:
                if folder.is_dir() and folder.stat().st_mtime < cutoff:
                    shutil.rmtree(folder, ignore_errors=True)
            except OSError:
                continue
    with JOBS_LOCK:
        for job_id in list(JOBS.keys()):
            job = JOBS[job_id]
            try:
                created = datetime.fromisoformat(job["createdAt"]).timestamp()
            except Exception:
                created = time.time()
            if created < cutoff:
                JOBS.pop(job_id, None)


def open_browser_later(port: int) -> None:
    def _open():
        time.sleep(1.15)
        try:
            webbrowser.open_new_tab(f"http://127.0.0.1:{port}")
        except Exception:
            pass
    threading.Thread(target=_open, daemon=True).start()


cleanup_old_files()
atexit.register(cleanup_old_files)


if __name__ == "__main__":
    port = safe_int(os.environ.get("FB_PORT"), 5000)
    host = os.environ.get("FB_HOST", "127.0.0.1")
    print("")
    print("  FIRST BLOOD // HIGHLIGHT FORGE")
    print(f"  FFmpeg : {ffmpeg_version()}")
    print(f"  Local  : http://{host}:{port}")
    print("  Stop   : Ctrl+C")
    print("")
    if os.environ.get("FB_NO_BROWSER", "0") != "1":
        open_browser_later(port)
    app.run(host=host, port=port, threaded=True, debug=False, use_reloader=False)

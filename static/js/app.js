'use strict';

/* ==========================================================================
   FIRST BLOOD — HIGHLIGHT FORGE
   Client app: local media ingest, highlight scan, shot bin, kill stamps,
   live look preview and FFmpeg export.
   ========================================================================== */

const GRADES = [
  { id: 'none', name: 'ORIGINAL', sub: 'RAW / CLEAN', filter: null, tint: null, tintOpacity: 0 },
  { id: 'cinematic', name: 'CINEMATIC', sub: 'TEAL / ORANGE', filter: { contrast: 1.10, saturate: 1.05, brightness: 0.98, sepia: 0.04, hue: -7 }, tint: 'linear-gradient(135deg, rgba(11,92,104,.58), rgba(255,104,34,.3))', tintOpacity: 0.52 },
  { id: 'golden', name: 'GOLDEN', sub: 'SUNSET', filter: { contrast: 1.03, saturate: 1.16, brightness: 1.02, sepia: 0.14, hue: -4 }, tint: 'linear-gradient(140deg, rgba(255,190,93,.35), rgba(112,61,17,.28))', tintOpacity: 0.48 },
  { id: 'cyan', name: 'CYAN', sub: 'NIGHTFALL', filter: { contrast: 1.08, saturate: 1.04, brightness: 0.96, sepia: 0, hue: 10 }, tint: 'linear-gradient(140deg, rgba(34,123,147,.45), rgba(10,24,37,.25))', tintOpacity: 0.5 },
  { id: 'vivid', name: 'VIVID', sub: 'PUNCH POP', filter: { contrast: 1.10, saturate: 1.35, brightness: 1.01, sepia: 0, hue: 0 }, tint: null, tintOpacity: 0 },
  { id: 'noir', name: 'NOIR', sub: 'MONO', filter: { contrast: 1.18, saturate: 0, brightness: 0.99, sepia: 0, hue: 0, grayscale: 1 }, tint: 'linear-gradient(135deg, rgba(255,255,255,.1), rgba(0,0,0,.2))', tintOpacity: 0.35 },
  { id: 'retro', name: 'RETRO', sub: 'FILM 85', filter: { contrast: 0.94, saturate: 0.82, brightness: 1.03, sepia: 0.32, hue: -2 }, tint: 'linear-gradient(140deg, rgba(186,146,88,.3), rgba(47,34,21,.34))', tintOpacity: 0.46 },
  { id: 'neon', name: 'NEON', sub: 'ELECTRIC', filter: { contrast: 1.11, saturate: 1.38, brightness: 1.0, sepia: 0, hue: -10 }, tint: 'linear-gradient(135deg, rgba(231,42,113,.3), rgba(17,185,201,.26))', tintOpacity: 0.5 },
];

const FXS = [
  { id: 'none', name: 'NONE', icon: 'i-none' },
  { id: 'punch', name: 'PUNCH', icon: 'i-punch' },
  { id: 'shake', name: 'SHAKE', icon: 'i-shake' },
  { id: 'glitch', name: 'GLITCH', icon: 'i-glitch' },
];

const KILL_STYLES = [
  { id: 'stamp', name: 'BLOOD STAMP', src: '/static/img/kill-stamp.png' },
  { id: 'pulse', name: 'TARGET', src: '/static/img/kill-pulse.png' },
  { id: 'tag', name: 'KILL TAG', src: '/static/img/kill-tag.png' },
];

const ASPECTS = [
  { id: '9:16', short: '9:16', tag: 'REELS', width: 1080, height: 1920 },
  { id: '4:5', short: '4:5', tag: 'FEED', width: 1080, height: 1350 },
  { id: '1:1', short: '1:1', tag: 'SQUARE', width: 1080, height: 1080 },
  { id: '16:9', short: '16:9', tag: 'YT', width: 1920, height: 1080 },
];

const SPEED_OPTIONS = [
  { value: 0.25, label: '0.25×', tag: 'ULTRA SLOW' },
  { value: 0.5, label: '0.5×', tag: 'SLOW MO' },
  { value: 0.75, label: '0.75×', tag: 'SOFT SLOW' },
  { value: 1, label: '1×', tag: 'REALTIME' },
  { value: 1.5, label: '1.5×', tag: 'FAST' },
  { value: 2, label: '2×', tag: 'DOUBLE' },
  { value: 3, label: '3×', tag: 'TRIPLE' },
];

const MUSIC_EXTENSIONS = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'flac'];
const MAX_MUSIC = 80 * 1024 * 1024;

const KILL_VISIBLE_SECONDS = 1.05;
const STORAGE_KEY = 'firstblood_highlight_project_v1';
const MAX_UPLOAD = 6 * 1024 * 1024 * 1024;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const refs = {
  brandHome: $('#brandHome'),
  newProjectBtn: $('#newProjectBtn'),
  topExportBtn: $('#topExportBtn'),
  helpBtn: $('#helpBtn'),
  projectNameInput: $('#projectNameInput'),
  sourceMetaChip: $('#sourceMetaChip'),
  landingContext: $('#landingContext'),
  editorContext: $('#editorContext'),

  landing: $('#landing'),
  editor: $('#editor'),
  heroPickBtn: $('#heroPickBtn'),
  resumeBtn: $('#resumeBtn'),
  dropzone: $('#dropzone'),
  pickBtn: $('#pickBtn'),
  fileInput: $('#fileInput'),
  engineStatus: $('#engineStatus'),

  uploadOverlay: $('#uploadOverlay'),
  uploadKicker: $('#uploadKicker'),
  uploadTitle: $('#uploadTitle'),
  uploadSub: $('#uploadSub'),
  uploadProgressBar: $('#uploadProgressBar'),
  uploadPercent: $('#uploadPercent'),
  uploadMeta: $('#uploadMeta'),
  cancelUploadBtn: $('#cancelUploadBtn'),

  scanBtn: $('#scanBtn'),
  sceneBtn: $('#sceneBtn'),
  killCutBtn: $('#killCutBtn'),
  addShotBtn: $('#addShotBtn'),
  clearShotsBtn: $('#clearShotsBtn'),
  shotList: $('#shotList'),
  shotSummary: $('#shotSummary'),
  shotCount: $('#shotCount'),

  stage: $('#stage'),
  previewShell: $('#previewShell'),
  video: $('#video'),
  gradeTint: $('#gradeTint'),
  bigPlayBtn: $('#bigPlayBtn'),
  addKillBtn: $('#addKillBtn'),
  previewResBadge: $('#previewResBadge'),
  previewAspectBadge: $('#previewAspectBadge'),
  stageSourceLabel: $('#stageSourceLabel'),
  previewShotTag: $('#previewShotTag'),
  previewToneTag: $('#previewToneTag'),
  previewFxTag: $('#previewFxTag'),
  previewTimecode: $('#previewTimecode'),
  killStampPreview: $('#killStampPreview'),
  killStampImage: $('#killStampImage'),
  flashOverlay: $('#flashOverlay'),
  noSourceImage: $('#previewNoSource'),

  playBtn: $('#playBtn'),
  prevShotBtn: $('#prevShotBtn'),
  nextShotBtn: $('#nextShotBtn'),
  stepBackBtn: $('#stepBackBtn'),
  stepFwdBtn: $('#stepFwdBtn'),
  loopBtn: $('#loopBtn'),
  muteBtn: $('#muteBtn'),
  markInBtn: $('#markInBtn'),
  markOutBtn: $('#markOutBtn'),
  splitBtn: $('#splitBtn'),
  currentTimeLabel: $('#currentTimeLabel'),
  durationLabel: $('#durationLabel'),
  inTimeLabel: $('#inTimeLabel'),
  outTimeLabel: $('#outTimeLabel'),

  inspectorTabs: $$('.inspector-tab'),
  stylePane: $('#stylePane'),
  exportPane: $('#exportPane'),
  noShotNotice: $('#noShotNotice'),
  styleControls: $('#styleControls'),
  selectedShotBadge: $('#selectedShotBadge'),
  gradeGrid: $('#gradeGrid'),
  fxGrid: $('#fxGrid'),
  speedGrid: $('#speedGrid'),
  speedLengthNote: $('#speedLengthNote'),
  strengthRange: $('#strengthRange'),
  strengthValue: $('#strengthValue'),
  overlayToggles: $('#overlayToggles'),
  resetStyleBtn: $('#resetStyleBtn'),
  applyAllBtn: $('#applyAllBtn'),
  killStyleGrid: $('#killStyleGrid'),
  killMarkerCount: $('#killMarkerCount'),
  killMarkerList: $('#killMarkerList'),
  addKillInlineBtn: $('#addKillInlineBtn'),

  aspectGrid: $('#aspectGrid'),
  dimsLabel: $('#dimsLabel'),
  fpsSegment: $('#fpsSegment'),
  qualitySegment: $('#qualitySegment'),
  transitionSegment: $('#transitionSegment'),
  audioBoostToggle: $('#audioBoostToggle'),
  musicEmpty: $('#musicEmpty'),
  musicTrack: $('#musicTrack'),
  musicAddBtn: $('#musicAddBtn'),
  musicSwapBtn: $('#musicSwapBtn'),
  musicInput: $('#musicInput'),
  musicName: $('#musicName'),
  musicMeta: $('#musicMeta'),
  musicPreviewBtn: $('#musicPreviewBtn'),
  musicPreviewUse: $('#musicPreviewUse'),
  musicRemoveBtn: $('#musicRemoveBtn'),
  musicVolumeRange: $('#musicVolumeRange'),
  musicVolumeValue: $('#musicVolumeValue'),
  musicModeSegment: $('#musicModeSegment'),
  musicNote: $('#musicNote'),
  deliveryOptions: $('#deliveryOptions'),
  sumShots: $('#sumShots'),
  sumDuration: $('#sumDuration'),
  sumSize: $('#sumSize'),
  exportBtn: $('#exportBtn'),
  exportForm: $('#exportForm'),
  jobPanel: $('#jobPanel'),
  jobStateLabel: $('#jobStateLabel'),
  jobElapsed: $('#jobElapsed'),
  jobPercent: $('#jobPercent'),
  jobTitle: $('#jobTitle'),
  jobMessage: $('#jobMessage'),
  jobProgressBar: $('#jobProgressBar'),
  jobShots: $('#jobShots'),
  jobSize: $('#jobSize'),
  jobError: $('#jobError'),
  downloadBtn: $('#downloadBtn'),
  jobBackBtn: $('#jobBackBtn'),
  jobRetryBtn: $('#jobRetryBtn'),

  tlRuler: $('#tlRuler'),
  tlBody: $('#tlBody'),
  tlShots: $('#tlShots'),
  tlKills: $('#tlKills'),
  tlPlayhead: $('#tlPlayhead'),
  tlHoverTime: $('#tlHoverTime'),
  filmCanvas: $('#filmCanvas'),
  waveCanvas: $('#waveCanvas'),
  timelineDuration: $('#timelineDuration'),
  timelineCount: $('#timelineCount'),
  timelineSource: $('#timelineSource'),

  busyOverlay: $('#busyOverlay'),
  busyKicker: $('#busyKicker'),
  busyTitle: $('#busyTitle'),
  busySub: $('#busySub'),
  busyCancelBtn: $('#busyCancelBtn'),
  modalRoot: $('#modalRoot'),
  toastRoot: $('#toastRoot'),
  globalDrop: $('#globalDrop'),
};

const state = {
  video: null,
  projectName: 'untitled_highlight',
  shots: [],
  selectedId: null,
  settings: {
    aspect: '16:9',
    fps: 30,
    quality: 'high',
    transition: 'flash',
    mode: 'combined',
    audioBoost: true,
    killStyle: 'stamp',
  },
  killMarkers: [],
  music: null,
  waveform: [],
  candidates: [],
  analysisLoaded: false,
  analysisPromise: null,
  isEditorOpen: false,
  playhead: 0,
  playing: false,
  muted: false,
  loopShot: true,
  activeTab: 'style',
  job: null,
  jobTimer: null,
  jobActive: false,
  uploadXhr: null,
  resumeData: null,
  filmstrip: [],
  dragShotId: null,
  trimDrag: null,
  scrubDrag: null,
  saveTimer: null,
  busy: false,
  modalOpen: false,
};

let thumbVideo = null;
let thumbCanvas = null;
let thumbReady = null;
const thumbCache = new Map();
let thumbQueue = Promise.resolve();
let filmRequestId = 0;

/* --------------------------------------------------------------------------
   Utilities
   -------------------------------------------------------------------------- */

function icon(name, className = 'icon') {
  return `<svg class="${className}" aria-hidden="true"><use href="#${name}"></use></svg>`;
}

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function uid(prefix = 's') {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function deepCopy(value) {
  return JSON.parse(JSON.stringify(value));
}

function formatClock(seconds, millis = true) {
  const safe = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const fraction = Math.floor((safe - Math.floor(safe)) * 1000);
  const tail = millis ? `.${String(fraction).padStart(3, '0')}` : '';
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}${tail}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}${tail}`;
}

function formatRuler(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function formatDuration(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  if (safe < 60) return `${safe.toFixed(1)}s`;
  const minutes = Math.floor(safe / 60);
  const secs = Math.round(safe % 60);
  return `${minutes}m ${String(secs).padStart(2, '0')}s`;
}

function formatSecondsShort(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  if (safe < 60) return `${safe.toFixed(1)}s`;
  return formatRuler(safe);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function formatTimecode(seconds, fps) {
  const safe = Math.max(0, seconds || 0);
  const totalFrames = Math.floor(safe * fps);
  const frames = totalFrames % fps;
  const totalSeconds = Math.floor(totalFrames / fps);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

function debounce(fn, wait = 300) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function distanceToRange(time, start, end) {
  if (time < start) return start - time;
  if (time > end) return time - end;
  return 0;
}

function shotAt(time, { tolerance = 0 } = {}) {
  return state.shots.find((shot) => time >= shot.start - tolerance && time <= shot.end + tolerance) || null;
}

function selectedShot() {
  return state.shots.find((shot) => shot.id === state.selectedId) || null;
}

function gradeById(id) {
  return GRADES.find((grade) => grade.id === id) || GRADES[0];
}

function fxById(id) {
  return FXS.find((fx) => fx.id === id) || FXS[0];
}

function killStyleById(id) {
  return KILL_STYLES.find((style) => style.id === id) || KILL_STYLES[0];
}

function aspectById(id) {
  return ASPECTS.find((aspect) => aspect.id === id) || ASPECTS[0];
}

function shotSpeed(shot) {
  return clamp(Number(shot?.speed) || 1, 0.25, 3);
}

function shotOutputDuration(shot) {
  return Math.max(0, (shot.end - shot.start) / shotSpeed(shot));
}

function formatSpeed(value) {
  const speed = shotSpeed({ speed: value });
  return Number.isInteger(speed) ? `${speed}×` : `${speed}×`;
}

function buildCssFilter(grade, strength) {
  if (!grade || !grade.filter) return 'none';
  const t = clamp(Number(strength) || 0, 0, 1);
  const f = grade.filter;
  const parts = [];
  const contrast = 1 + ((f.contrast ?? 1) - 1) * t;
  const saturate = 1 + ((f.saturate ?? 1) - 1) * t;
  const brightness = 1 + ((f.brightness ?? 1) - 1) * t;
  const sepia = (f.sepia ?? 0) * t;
  const grayscale = (f.grayscale ?? 0) * t;
  const hue = (f.hue ?? 0) * t;
  if (Math.abs(contrast - 1) > 0.001) parts.push(`contrast(${contrast.toFixed(3)})`);
  if (Math.abs(saturate - 1) > 0.001) parts.push(`saturate(${saturate.toFixed(3)})`);
  if (Math.abs(brightness - 1) > 0.001) parts.push(`brightness(${brightness.toFixed(3)})`);
  if (sepia > 0.001) parts.push(`sepia(${sepia.toFixed(3)})`);
  if (grayscale > 0.001) parts.push(`grayscale(${grayscale.toFixed(3)})`);
  if (Math.abs(hue) > 0.01) parts.push(`hue-rotate(${hue.toFixed(2)}deg)`);
  return parts.length ? parts.join(' ') : 'none';
}

function activeKillMarkerAt(time, tolerance = 0.001) {
  return state.killMarkers.find((marker) => time >= marker.time - tolerance && time <= marker.time + KILL_VISIBLE_SECONDS) || null;
}

function defaultShot(start = 0, end = 5) {
  return {
    id: uid(),
    start: clamp(start, 0, Math.max(0.2, state.video?.duration || 5)),
    end: clamp(end, 0.4, Math.max(0.4, state.video?.duration || 5)),
    speed: 1,
    color: 'none',
    effect: 'none',
    intensity: 0.62,
    overlays: { grain: false, vignette: false, letterbox: false, scanlines: false },
  };
}

function copyStyle(source, target) {
  target.color = source.color;
  target.effect = source.effect;
  target.intensity = source.intensity;
  target.overlays = { ...target.overlays, ...deepCopy(source.overlays) };
  return target;
}

function normalizeShot(raw) {
  const duration = state.video?.duration || 0;
  const start = clamp(Number(raw?.start) || 0, 0, Math.max(0, duration - 0.2));
  let end = clamp(Number(raw?.end) || start + 1, start + 0.2, duration);
  if (end - start < 0.2) end = Math.min(duration, start + 0.2);
  const overlays = raw?.overlays && typeof raw.overlays === 'object' ? raw.overlays : {};
  return {
    id: raw?.id || uid(),
    start,
    end,
    speed: clamp(Number(raw?.speed ?? 1) || 1, 0.25, 3),
    color: GRADES.some((grade) => grade.id === raw?.color) ? raw.color : 'none',
    effect: FXS.some((fx) => fx.id === raw?.effect) ? raw.effect : 'none',
    intensity: clamp(Number(raw?.intensity ?? 0.62), 0, 1),
    overlays: {
      grain: !!overlays.grain,
      vignette: !!overlays.vignette,
      letterbox: !!overlays.letterbox,
      scanlines: !!overlays.scanlines,
    },
  };
}

function isEditableElement(element) {
  if (!element) return false;
  const tag = element.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || element.isContentEditable;
}

/* --------------------------------------------------------------------------
   Toasts, modal shell, API
   -------------------------------------------------------------------------- */

function toast(message, type = 'info', duration = 3600) {
  const entry = document.createElement('div');
  entry.className = `toast ${type === 'info' ? '' : type}`.trim();
  const iconName = type === 'success' ? 'i-check' : type === 'warning' ? 'i-warning' : 'i-info';
  entry.innerHTML = `${icon(iconName)}<span>${esc(message)}</span>`;
  refs.toastRoot.appendChild(entry);
  const remove = () => {
    entry.classList.add('is-out');
    setTimeout(() => entry.remove(), 240);
  };
  const timer = setTimeout(remove, Math.max(1700, duration));
  entry.addEventListener('click', () => {
    clearTimeout(timer);
    remove();
  });
}

function closeModal() {
  if (!state.modalOpen) return;
  state.modalOpen = false;
  refs.modalRoot.classList.add('is-hidden');
  refs.modalRoot.innerHTML = '';
}

function openModal(markup, { onMount = null, onClose = null, dismissible = true } = {}) {
  closeModal();
  refs.modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-close="1"></div>${markup}`;
  refs.modalRoot.classList.remove('is-hidden');
  state.modalOpen = true;
  const closer = () => {
    const callback = onClose;
    closeModal();
    if (callback) callback();
  };
  refs.modalRoot.querySelector('.modal-backdrop')?.addEventListener('click', (event) => {
    if (!dismissible) return;
    if (event.target.dataset.modalClose) closer();
  });
  $$('[data-modal-close]', refs.modalRoot).forEach((button) => {
    button.addEventListener('click', closer);
  });
  if (onMount) onMount({ close: closer });
  setTimeout(() => {
    const focusable = refs.modalRoot.querySelector('button, input, [tabindex="0"]');
    if (focusable) focusable.focus({ preventScroll: true });
  }, 60);
  return closer;
}

async function api(url, options = {}) {
  const response = await fetch(url, options);
  let data = null;
  const type = response.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    try { data = await response.json(); } catch { data = null; }
  }
  if (!response.ok) {
    const message = data?.error || `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function postJSON(url, payload) {
  return api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

/* --------------------------------------------------------------------------
   Health + resume
   -------------------------------------------------------------------------- */

async function checkEngine() {
  try {
    const health = await api('/api/health');
    refs.engineStatus.textContent = 'FFMPEG READY';
    refs.engineStatus.classList.remove('is-error');
    refs.engineStatus.title = health.ffmpegVersion || 'FFmpeg ready';
  } catch (error) {
    refs.engineStatus.textContent = 'ENGINE OFFLINE';
    refs.engineStatus.classList.add('is-error');
    refs.engineStatus.title = error.message;
  }
}

function readSavedProject() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.video?.id || !Array.isArray(parsed.shots)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function checkSavedProject() {
  const saved = readSavedProject();
  if (!saved) return;
  try {
    const response = await fetch(saved.video.previewUrl || `/api/media/${saved.video.id}`, { method: 'HEAD' });
    if (!response.ok) throw new Error('media missing');
    state.resumeData = saved;
    refs.resumeBtn.classList.remove('is-hidden');
    const label = refs.resumeBtn.querySelector('span');
    if (label) label.textContent = `ทำต่อ: ${saved.projectName || saved.video.filename || 'โปรเจกต์ล่าสุด'}`;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function saveProjectNow() {
  if (!state.video) return;
  try {
    const payload = {
      version: 1,
      savedAt: new Date().toISOString(),
      projectName: state.projectName,
      video: state.video,
      shots: state.shots,
      selectedId: state.selectedId,
      settings: state.settings,
      killMarkers: state.killMarkers.slice(0, 160),
      music: state.music,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    if (refs.resumeBtn) {
      refs.resumeBtn.classList.remove('is-hidden');
      const label = refs.resumeBtn.querySelector('span');
      if (label) label.textContent = `ทำต่อ: ${state.projectName || state.video.filename}`;
    }
  } catch {
    // localStorage can be full or unavailable; the current session still works.
  }
}

const scheduleSave = debounce(saveProjectNow, 420);

/* --------------------------------------------------------------------------
   Upload / ingest
   -------------------------------------------------------------------------- */

function pickFile() {
  refs.fileInput.value = '';
  refs.fileInput.click();
}

function validateFile(file) {
  if (!file) return 'ไม่พบไฟล์';
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  const allowed = ['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'mpg', 'mpeg', 'ts', 'mts', 'm2ts', 'wmv', 'flv', '3gp'];
  if (!allowed.includes(extension) && !file.type.startsWith('video/')) {
    return 'ไฟล์นี้ไม่ใช่วิดีโอที่รองรับ';
  }
  if (file.size > MAX_UPLOAD) return 'ไฟล์ใหญ่เกิน 6 GB';
  if (file.size < 1024) return 'ไฟล์เล็กเกินไปหรือเสียหาย';
  return null;
}

function uploadFile(file) {
  const problem = validateFile(file);
  if (problem) {
    toast(problem, 'warning');
    return;
  }
  if (state.uploadXhr) {
    toast('กำลังนำเข้าไฟล์อื่นอยู่ กรุณารอสักครู่', 'warning');
    return;
  }

  refs.uploadKicker.textContent = 'FOOTAGE INTAKE / 01';
  refs.uploadTitle.textContent = 'กำลังรับไฟล์…';
  refs.uploadSub.textContent = `${file.name} · ${formatBytes(file.size)}`;
  refs.uploadProgressBar.style.width = '0%';
  refs.uploadProgressBar.parentElement.classList.remove('is-waiting');
  refs.uploadPercent.textContent = '0%';
  refs.uploadMeta.textContent = 'LOCAL TRANSFER';
  refs.cancelUploadBtn.disabled = false;
  refs.cancelUploadBtn.classList.remove('is-hidden');
  refs.uploadOverlay.classList.remove('is-hidden');

  const xhr = new XMLHttpRequest();
  state.uploadXhr = xhr;
  xhr.open('POST', '/api/upload', true);
  xhr.responseType = 'json';

  xhr.upload.onprogress = (event) => {
    if (!event.lengthComputable) return;
    const percent = Math.round((event.loaded / event.total) * 100);
    refs.uploadProgressBar.style.width = `${percent}%`;
    refs.uploadPercent.textContent = `${percent}%`;
    refs.uploadMeta.textContent = `${formatBytes(event.loaded)} / ${formatBytes(event.total)}`;
    if (percent >= 100) {
      refs.uploadPercent.textContent = 'UPLOADED';
      refs.uploadMeta.textContent = 'PREPARING PREVIEW';
    }
  };

  xhr.upload.onload = () => {
    refs.uploadKicker.textContent = 'MEDIA PREP / 02';
    refs.uploadTitle.textContent = 'กำลังเตรียมพรีวิว…';
    refs.uploadSub.textContent = 'FFmpeg กำลังตรวจสอบไฟล์และสร้างพรีวิวที่เล่นได้';
    refs.uploadPercent.textContent = 'PROCESSING';
    refs.uploadMeta.textContent = 'LOCAL FFMPEG ENGINE';
    refs.uploadProgressBar.parentElement.classList.add('is-waiting');
    refs.cancelUploadBtn.disabled = true;
  };

  xhr.onload = () => {
    state.uploadXhr = null;
    const data = xhr.response;
    if (xhr.status >= 200 && xhr.status < 300 && data?.video) {
      refs.uploadOverlay.classList.add('is-hidden');
      startProject(data.video);
      toast('นำเข้าคลิปเรียบร้อย — พร้อมตัดไฮไลท์', 'success');
      return;
    }
    refs.uploadOverlay.classList.add('is-hidden');
    toast(data?.error || 'นำเข้าไฟล์ไม่สำเร็จ', 'warning', 5200);
  };

  xhr.onerror = () => {
    state.uploadXhr = null;
    refs.uploadOverlay.classList.add('is-hidden');
    toast('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ระหว่างอัปโหลด', 'warning', 5200);
  };

  xhr.onabort = () => {
    state.uploadXhr = null;
    refs.uploadOverlay.classList.add('is-hidden');
    toast('ยกเลิกการนำเข้าแล้ว');
  };

  const form = new FormData();
  form.append('video', file);
  xhr.send(form);
}

function cancelUpload() {
  if (state.uploadXhr) state.uploadXhr.abort();
}

/* --------------------------------------------------------------------------
   Project lifecycle
   -------------------------------------------------------------------------- */

function showLanding() {
  if (state.jobActive) {
    toast('กำลังเรนเดอร์อยู่ — รอให้เสร็จก่อนเริ่มโปรเจกต์ใหม่', 'warning');
    return;
  }
  pauseVideo();
  stopMusicPreview();
  state.isEditorOpen = false;
  refs.landing.classList.remove('is-hidden');
  refs.editor.classList.add('is-hidden');
  refs.landingContext.classList.remove('is-hidden');
  refs.editorContext.classList.add('is-hidden');
  refs.newProjectBtn.classList.add('is-hidden');
  refs.topExportBtn.classList.add('is-hidden');
  document.title = 'FIRST BLOOD — Highlight Forge';
  if (state.video) {
    refs.resumeBtn.classList.remove('is-hidden');
    const label = refs.resumeBtn.querySelector('span');
    if (label) label.textContent = `ทำต่อ: ${state.projectName || state.video.filename}`;
    saveProjectNow();
  }
}

function showEditor() {
  state.isEditorOpen = true;
  refs.landing.classList.add('is-hidden');
  refs.editor.classList.remove('is-hidden');
  refs.landingContext.classList.add('is-hidden');
  refs.editorContext.classList.remove('is-hidden');
  refs.newProjectBtn.classList.remove('is-hidden');
  refs.topExportBtn.classList.remove('is-hidden');
}

function makeInitialShot(duration) {
  return normalizeShot({
    id: uid(),
    start: 0,
    end: duration,
    color: 'none',
    effect: 'none',
    intensity: 0.62,
    overlays: { grain: false, vignette: false, letterbox: false, scanlines: false },
  });
}

function startProject(video, saved = null) {
  stopJobPolling();
  state.video = video;
  state.waveform = [];
  state.candidates = [];
  state.analysisLoaded = false;
  state.analysisPromise = null;
  state.filmstrip = [];
  thumbCache.clear();
  state.dragShotId = null;
  state.trimDrag = null;
  state.scrubDrag = null;
  state.job = null;
  state.jobActive = false;
  stopMusicPreview();
  state.music = normalizeMusic(saved?.music);

  const savedSettings = saved?.settings || {};
  const width = Number(video.width) || 0;
  const height = Number(video.height) || 0;
  const defaultAspect = width >= height ? '16:9' : '9:16';
  state.settings = {
    aspect: ASPECTS.some((aspect) => aspect.id === savedSettings.aspect) ? savedSettings.aspect : defaultAspect,
    fps: Number(savedSettings.fps) >= 50 ? 60 : 30,
    quality: savedSettings.quality === 'balanced' ? 'balanced' : 'high',
    transition: ['cut', 'flash', 'fade'].includes(savedSettings.transition) ? savedSettings.transition : 'flash',
    mode: savedSettings.mode === 'separate' ? 'separate' : 'combined',
    audioBoost: savedSettings.audioBoost !== false,
    killStyle: KILL_STYLES.some((style) => style.id === savedSettings.killStyle) ? savedSettings.killStyle : 'stamp',
  };
  state.muted = false;
  state.loopShot = true;
  state.activeTab = 'style';
  state.playhead = 0;
  state.playing = false;

  state.shots = Array.isArray(saved?.shots)
    ? saved.shots.map(normalizeShot).filter(Boolean)
    : [makeInitialShot(Number(video.duration) || 5)];
  if (!state.shots.length) state.shots = [makeInitialShot(Number(video.duration) || 5)];
  state.shots.sort((a, b) => a.start - b.start);
  state.selectedId = state.shots.some((shot) => shot.id === saved?.selectedId)
    ? saved.selectedId
    : state.shots[0].id;

  state.killMarkers = Array.isArray(saved?.killMarkers)
    ? saved.killMarkers
      .map((marker) => ({
        id: marker.id || uid('k'),
        time: clamp(Number(marker.time ?? marker) || 0, 0, Number(video.duration) || 0),
      }))
      .filter((marker) => marker.time >= 0)
      .slice(0, 160)
      .sort((a, b) => a.time - b.time)
    : [];

  const rawName = (video.filename || 'highlight').replace(/\.[^.]+$/, '');
  state.projectName = String(saved?.projectName || `${rawName}_firstblood`).slice(0, 80);
  refs.projectNameInput.value = state.projectName;
  refs.video.src = video.previewUrl;
  refs.video.load();
  refs.video.muted = false;
  refs.video.volume = 0.9;
  refs.video.playbackRate = 1;
  refs.sourceMetaChip.textContent = `${video.width}×${video.height} · ${video.fps?.toFixed(0) || 30} FPS`;
  refs.stageSourceLabel.textContent = video.filename;
  refs.timelineSource.textContent = video.filename;
  refs.durationLabel.textContent = formatClock(video.duration);
  refs.timelineDuration.textContent = formatClock(video.duration);
  refs.noSourceImage?.classList.add('is-hidden');
  refs.previewShell.classList.remove('is-empty');
  refs.bigPlayBtn.disabled = false;
  refs.newProjectBtn.classList.remove('is-hidden');
  refs.topExportBtn.classList.remove('is-hidden');
  document.title = `${state.projectName} — FIRST BLOOD`;
  showEditor();
  closeModal();
  hideJobPanel();
  switchTab('style');
  buildOptionGrids();
  initThumbnailVideo();
  renderAll();
  renderMusicUI();
  verifySavedMusic();
  generateFilmstrip();
  requestAnimationFrame(() => {
    sizePreview();
    const shot = selectedShot();
    if (shot) seekTo(shot.start, { select: false });
    renderTimeline();
  });
  startSilentAnalysis();
  scheduleSave();
  toast('TIP: กด K ตอนตีตายเพื่อปั๊ม KILL STAMP', 'info', 5000);
}

function resumeProject() {
  if (!state.resumeData) return;
  startProject(state.resumeData.video, state.resumeData);
  state.resumeData = null;
}

/* --------------------------------------------------------------------------
   Option grids and pane switching
   -------------------------------------------------------------------------- */

function buildOptionGrids() {
  refs.gradeGrid.innerHTML = GRADES.map((grade) => `
    <button class="grade-card grade-${grade.id}" data-grade="${grade.id}" type="button" title="${esc(grade.name)} / ${esc(grade.sub)}">
      <span class="grade-visual"></span>
      <span class="grade-check">${icon('i-check')}</span>
      <span class="grade-info"><strong>${esc(grade.name)}</strong><em>${esc(grade.sub)}</em></span>
    </button>
  `).join('');

  refs.fxGrid.innerHTML = FXS.map((fx) => `
    <button class="fx-card" data-fx="${fx.id}" type="button" title="${esc(fx.name)}">
      ${icon(fx.icon)}
      <span>${esc(fx.name)}</span>
    </button>
  `).join('');

  refs.speedGrid.innerHTML = SPEED_OPTIONS.map((option) => `
    <button class="speed-card" data-speed="${option.value}" type="button" title="${esc(option.tag)}">
      <strong>${esc(option.label)}</strong>
      <small>${esc(option.tag)}</small>
    </button>
  `).join('');

  refs.killStyleGrid.innerHTML = KILL_STYLES.map((style) => `
    <button class="kill-style-card" data-kill-style="${style.id}" type="button" title="${esc(style.name)}">
      <img src="${style.src}" alt="${esc(style.name)}" loading="lazy">
      <span>${esc(style.name)}</span>
    </button>
  `).join('');

  refs.aspectGrid.innerHTML = ASPECTS.map((aspect) => `
    <button class="aspect-card ${state.settings.aspect === aspect.id ? 'is-active' : ''}" data-aspect="${aspect.id}" type="button">
      <span class="aspect-shape"></span>
      <span>${esc(aspect.short)} · ${esc(aspect.tag)}</span>
    </button>
  `).join('');
}

function switchTab(tab) {
  state.activeTab = tab === 'export' ? 'export' : 'style';
  refs.inspectorTabs.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === state.activeTab);
  });
  refs.stylePane.classList.toggle('is-hidden', state.activeTab !== 'style');
  refs.exportPane.classList.toggle('is-hidden', state.activeTab !== 'export');
  if (state.activeTab === 'export') updateExportSummary();
}

/* --------------------------------------------------------------------------
   Shot bin
   -------------------------------------------------------------------------- */

const GRADE_SWATCH = {
  none: '#77756e',
  cinematic: '#2a7d83',
  golden: '#c88a37',
  cyan: '#2f8ea8',
  vivid: '#d3452f',
  noir: '#c6c3bd',
  retro: '#a07b4b',
  neon: '#c92d76',
};

const thumbPending = new Set();

function shotKills(shot) {
  return state.killMarkers.filter((marker) => marker.time >= shot.start && marker.time <= shot.end);
}

function shotNumber(shot) {
  const index = state.shots.findIndex((entry) => entry.id === shot.id);
  return index >= 0 ? index + 1 : 0;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function renderShotList() {
  const count = state.shots.length;
  const total = state.shots.reduce((sum, shot) => sum + shotOutputDuration(shot), 0);
  refs.shotCount.textContent = pad2(count);
  refs.shotSummary.textContent = `${count} ช็อต · ${total.toFixed(1)}s`;
  refs.timelineCount.textContent = `${count} SHOT${count === 1 ? '' : 'S'}`;
  refs.topExportBtn.disabled = count === 0;

  if (!count) {
    refs.shotList.innerHTML = `
      <div class="shot-empty">
        <span class="shot-empty-icon">${icon('i-film')}</span>
        <h3>ยังไม่มีช็อต</h3>
        <p>กด AUTO HIGHLIGHT เพื่อสแกนไฮไลท์ หรือ ADD SHOT เพื่อเริ่มตัดเอง</p>
        <button class="text-btn" type="button" data-action="add-shot">+ เพิ่มช็อตแรก</button>
      </div>
    `;
    return;
  }

  refs.shotList.innerHTML = state.shots.map((shot, index) => {
    const grade = gradeById(shot.color);
    const fx = fxById(shot.effect);
    const kills = shotKills(shot).length;
    const finishCount = Object.values(shot.overlays).filter(Boolean).length;
    const selected = shot.id === state.selectedId;
    const tags = [
      `<span class="shot-tag look"><i class="tag-swatch" style="background:${GRADE_SWATCH[grade.id] || '#777'}"></i>${esc(grade.name)}</span>`,
    ];
    const speed = shotSpeed(shot);
    if (Math.abs(speed - 1) > 0.001) {
      tags.push(`<span class="shot-tag speed">${esc(formatSpeed(speed))} ${speed < 1 ? 'SLOW' : 'FAST'}</span>`);
    }
    if (fx.id !== 'none') tags.push(`<span class="shot-tag fx">${esc(fx.name)}</span>`);
    if (finishCount) tags.push(`<span class="shot-tag">+${finishCount} FINISH</span>`);

    return `
      <div class="shot-card ${selected ? 'is-selected' : ''}" data-shot-id="${shot.id}" draggable="true">
        <button class="drag-handle" type="button" data-action="drag" title="ลากเพื่อเรียงลำดับ" tabindex="-1">${icon('i-drag')}</button>
        <div class="shot-thumb is-loading" data-thumb-id="${shot.id}">
          <span class="shot-number">${pad2(index + 1)}</span>
          ${kills ? `<span class="shot-kill-badge">${icon('i-skull')}${kills}</span>` : ''}
          <span class="shot-duration" title="ความยาวหลังปรับสปีด">${shotOutputDuration(shot).toFixed(1)}s</span>
          <img alt="" hidden>
        </div>
        <div class="shot-copy">
          <div class="shot-title-row">
            <strong>SHOT ${pad2(index + 1)}</strong>
            <div class="shot-actions">
              <button class="shot-action" type="button" data-action="duplicate" data-id="${shot.id}" title="ทำสำเนาช็อต">${icon('i-copy')}</button>
              <button class="shot-action" type="button" data-action="delete" data-id="${shot.id}" title="ลบช็อต">${icon('i-trash')}</button>
            </div>
          </div>
          <div class="shot-times">${formatClock(shot.start)} → ${formatClock(shot.end)}</div>
          <div class="shot-tags">${tags.join('')}</div>
        </div>
      </div>
    `;
  }).join('');

  state.shots.forEach(hydrateShotThumb);
}

function hydrateShotThumb(shot) {
  const holder = refs.shotList.querySelector(`[data-thumb-id="${CSS.escape ? CSS.escape(shot.id) : shot.id}"]`);
  if (!holder) return;
  const key = `${Math.round(((shot.start + shot.end) / 2) * 50)}`;
  const image = holder.querySelector('img');
  if (!image) return;

  const apply = (url) => {
    holder.classList.remove('is-loading');
    if (!url) return;
    image.hidden = false;
    image.src = url;
  };

  if (thumbCache.has(key)) {
    apply(thumbCache.get(key));
    return;
  }
  if (thumbPending.has(key)) return;
  thumbPending.add(key);
  queueCapture((shot.start + shot.end) / 2, 176)
    .then((url) => {
      if (url) thumbCache.set(key, url);
      apply(url);
    })
    .finally(() => thumbPending.delete(key));
}

/* --------------------------------------------------------------------------
   Timeline rendering
   -------------------------------------------------------------------------- */

const FILM_SLOTS = 18;
const filmImages = new Map();

function niceTimeStep(raw) {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800];
  return steps.find((step) => step >= raw) || 3600;
}

function renderRuler() {
  if (!state.video) return;
  const duration = Math.max(0.2, state.video.duration || 0);
  const width = refs.tlRuler.clientWidth || 800;
  const target = clamp(Math.floor(width / 118), 4, 14);
  const step = niceTimeStep(duration / target);
  const fragments = [];
  for (let time = 0; time <= duration + 0.001; time += step) {
    const pct = clamp((time / duration) * 100, 0, 100);
    fragments.push(`<span class="tl-tick" style="left:${pct}%"><span>${formatRuler(time)}</span></span>`);
    if (step >= 2) {
      const mid = time + step / 2;
      if (mid < duration) {
        fragments.push(`<span class="tl-tick minor" style="left:${clamp((mid / duration) * 100, 0, 100)}%"></span>`);
      }
    }
  }
  refs.tlRuler.innerHTML = fragments.join('');
}

function renderTimelineShots() {
  if (!state.video) return;
  const duration = Math.max(0.2, state.video.duration || 0);
  refs.tlShots.innerHTML = state.shots.map((shot, index) => {
    const left = clamp((shot.start / duration) * 100, 0, 100);
    const width = Math.max(0.35, ((shot.end - shot.start) / duration) * 100);
    const selected = shot.id === state.selectedId;
    const kills = shotKills(shot).length;
    return `
      <div class="tl-shot ${selected ? 'is-selected' : ''}" data-tl-shot="${shot.id}" style="left:${left}%;width:${width}%" title="SHOT ${pad2(index + 1)} · ${formatClock(shot.start)} – ${formatClock(shot.end)} · ${formatSpeed(shotSpeed(shot))} · ${shotOutputDuration(shot).toFixed(1)}s">
        <span class="tl-shot-label">S${pad2(index + 1)}${kills ? ` · ${kills}K` : ''}</span>
        <span class="tl-shot-handle left" data-handle="start"></span>
        <span class="tl-shot-handle right" data-handle="end"></span>
      </div>
    `;
  }).join('');
}

function renderKillTimeline() {
  if (!state.video) return;
  const duration = Math.max(0.2, state.video.duration || 0);
  refs.tlKills.innerHTML = state.killMarkers.map((marker) => {
    const pct = clamp((marker.time / duration) * 100, 0.4, 99.6);
    return `<button class="tl-kill-marker" type="button" data-kill-id="${marker.id}" style="left:${pct}%" title="KILL STAMP · ${formatClock(marker.time)}">${icon('i-skull')}</button>`;
  }).join('');
}

function renderTimeline() {
  if (!state.video) return;
  renderRuler();
  renderTimelineShots();
  renderKillTimeline();
  refs.timelineDuration.textContent = formatClock(state.video.duration);
  refs.timelineSource.textContent = state.video.filename;
  updateTimeReadout();
  drawWaveform();
  drawFilmstrip();
}

function drawWaveform() {
  const canvas = refs.waveCanvas;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const duration = Math.max(0.2, state.video?.duration || 1);
  const values = state.waveform.length ? state.waveform : new Array(240).fill(0);
  const bars = Math.max(80, Math.min(340, Math.floor(width / 3)));
  const mid = height / 2;
  const barWidth = width / bars;
  const selected = selectedShot();

  for (let index = 0; index < bars; index++) {
    const startSample = Math.floor((index / bars) * values.length);
    const endSample = Math.max(startSample + 1, Math.floor(((index + 1) / bars) * values.length));
    let peak = 0;
    for (let sample = startSample; sample < endSample; sample++) {
      peak = Math.max(peak, values[sample] || 0);
    }
    const time = ((index + 0.5) / bars) * duration;
    const inShot = state.shots.some((shot) => time >= shot.start && time <= shot.end);
    const inSelected = selected && time >= selected.start && time <= selected.end;
    const amp = Math.max(0.8, peak * (height * 0.46));
    ctx.fillStyle = inSelected
      ? 'rgba(237, 74, 51, 0.66)'
      : inShot
        ? 'rgba(222, 212, 195, 0.30)'
        : 'rgba(150, 146, 138, 0.20)';
    ctx.fillRect(index * barWidth, mid - amp, Math.max(0.7, barWidth - 0.55), amp * 2);
  }

  ctx.fillStyle = 'rgba(236, 230, 219, 0.10)';
  ctx.fillRect(0, mid, width, 1);
}

function drawImageCover(ctx, image, x, y, width, height) {
  if (!image || !image.width || !image.height) return;
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
  ctx.restore();
}

function drawFilmstrip() {
  const canvas = refs.filmCanvas;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#101113';
  ctx.fillRect(0, 0, width, height);

  const slotWidth = width / FILM_SLOTS;
  for (let index = 0; index < FILM_SLOTS; index++) {
    const x = index * slotWidth;
    const url = state.filmstrip[index];
    const image = url ? filmImages.get(url) : null;
    if (image) {
      drawImageCover(ctx, image, x, 0, slotWidth, height);
    } else {
      const gradient = ctx.createLinearGradient(x, 0, x + slotWidth, height);
      gradient.addColorStop(0, '#17191c');
      gradient.addColorStop(1, '#0c0d0f');
      ctx.fillStyle = gradient;
      ctx.fillRect(x, 0, slotWidth, height);
    }
    ctx.fillStyle = 'rgba(8, 9, 10, 0.62)';
    ctx.fillRect(x, 0, 1, height);
  }

  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(6, 7, 8, 0.05)');
  shade.addColorStop(1, 'rgba(6, 7, 8, 0.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(6, 7, 8, 0.65)';
  ctx.fillRect(0, height - 1, width, 1);
}

async function generateFilmstrip() {
  if (!state.video) return;
  const token = ++filmRequestId;
  const duration = Math.max(0.2, state.video.duration || 0);
  state.filmstrip = new Array(FILM_SLOTS).fill(null);
  filmImages.clear();
  drawFilmstrip();
  for (let slot = 0; slot < FILM_SLOTS; slot++) {
    if (token !== filmRequestId || !state.video) return;
    const time = ((slot + 0.5) / FILM_SLOTS) * duration;
    const url = await queueCapture(time, 168);
    if (token !== filmRequestId || !state.video) return;
    if (url) {
      state.filmstrip[slot] = url;
      if (!filmImages.has(url)) {
        const image = new Image();
        image.src = url;
        filmImages.set(url, image);
      }
      drawFilmstrip();
    }
  }
}

/* --------------------------------------------------------------------------
   Inspector render + live look
   -------------------------------------------------------------------------- */

function renderStyleControls() {
  const shot = selectedShot();
  refs.noShotNotice.classList.toggle('is-hidden', !!shot);
  refs.styleControls.classList.toggle('is-hidden', !shot);
  refs.selectedShotBadge.textContent = shot ? `S${pad2(shotNumber(shot))} / ${(shot.end - shot.start).toFixed(1)}s` : '—';

  if (shot) {
    $$('.grade-card', refs.gradeGrid).forEach((card) => {
      card.classList.toggle('is-active', card.dataset.grade === shot.color);
    });
    $$('.fx-card', refs.fxGrid).forEach((card) => {
      card.classList.toggle('is-active', card.dataset.fx === shot.effect);
    });
    const speed = shotSpeed(shot);
    $$('.speed-card', refs.speedGrid).forEach((card) => {
      card.classList.toggle('is-active', Math.abs(Number(card.dataset.speed) - speed) < 0.001);
    });
    refs.speedLengthNote.textContent = `${formatSpeed(speed)} · ${shotOutputDuration(shot).toFixed(1)}s`;
    $$('input[data-overlay]', refs.overlayToggles).forEach((input) => {
      input.checked = !!shot.overlays[input.dataset.overlay];
    });
    const strength = Math.round(shot.intensity * 100);
    refs.strengthRange.value = String(strength);
    refs.strengthRange.style.setProperty('--range-fill', `${strength}%`);
    refs.strengthValue.textContent = `${strength}%`;
  } else {
    refs.speedLengthNote.textContent = '1×';
    $$('.speed-card', refs.speedGrid).forEach((card) => card.classList.remove('is-active'));
  }

  $$('.kill-style-card', refs.killStyleGrid).forEach((card) => {
    card.classList.toggle('is-active', card.dataset.killStyle === state.settings.killStyle);
  });
  const style = killStyleById(state.settings.killStyle);
  refs.killStampImage.src = style.src;
  refs.killStampImage.alt = style.name;
}

function currentLookShot() {
  const time = refs.video.currentTime || state.playhead || 0;
  return shotAt(time, { tolerance: 0.001 }) || selectedShot();
}

function applyPreviewLook() {
  const shot = currentLookShot();
  if (!shot) {
    refs.video.style.filter = 'none';
    refs.gradeTint.style.opacity = '0';
    refs.previewShell.classList.remove('is-vignette', 'is-grain', 'is-scanlines', 'is-letterbox', 'fx-glitch');
    refs.previewToneTag.textContent = 'ORIGINAL';
    refs.previewFxTag.textContent = 'NO FX';
    refs.previewShotTag.textContent = 'NO SHOT';
    return;
  }

  const grade = gradeById(shot.color);
  const fx = fxById(shot.effect);
  refs.video.style.filter = buildCssFilter(grade, shot.intensity);
  refs.gradeTint.style.background = grade.tint || 'none';
  refs.gradeTint.style.opacity = grade.tint ? String(grade.tintOpacity * shot.intensity) : '0';
  refs.previewShell.classList.toggle('is-vignette', !!shot.overlays.vignette);
  refs.previewShell.classList.toggle('is-grain', !!shot.overlays.grain);
  refs.previewShell.classList.toggle('is-scanlines', !!shot.overlays.scanlines);
  refs.previewShell.classList.toggle('is-letterbox', !!shot.overlays.letterbox);
  refs.previewShell.classList.toggle('fx-glitch', shot.effect === 'glitch');
  refs.previewShell.classList.toggle('fx-on', shot.effect !== 'none');
  const speed = shotSpeed(shot);
  refs.previewShotTag.textContent = `S${pad2(shotNumber(shot))}${Math.abs(speed - 1) > 0.001 ? ` · ${formatSpeed(speed)}` : ''} / ${shot.end > shot.start ? 'LIVE' : ''}`;
  refs.previewToneTag.textContent = `${grade.name} / ${Math.round(shot.intensity * 100)}%`;
  refs.previewFxTag.textContent = fx.id === 'none' ? 'NO FX' : fx.name;
}

function applyPreviewPlaybackRate() {
  if (!state.video) return;
  const shot = shotAt(refs.video.currentTime || 0, { tolerance: 0.001 });
  const rate = shot ? shotSpeed(shot) : 1;
  if (Math.abs((refs.video.playbackRate || 1) - rate) > 0.001) {
    try { refs.video.playbackRate = rate; } catch { /* noop */ }
  }
}

function renderKillMarkers() {
  refs.killMarkerCount.textContent = `${state.killMarkers.length} MARK${state.killMarkers.length === 1 ? '' : 'S'}`;
  if (!state.killMarkers.length) {
    refs.killMarkerList.innerHTML = '<div class="kill-markers-empty">ยังไม่มีมาร์ค — เลื่อนไปจุดที่ตีตายแล้วกด MARK KILL หรือคีย์ K</div>';
    return;
  }
  refs.killMarkerList.innerHTML = state.killMarkers.map((marker) => {
    const shot = shotAt(marker.time, { tolerance: 0.001 });
    const place = shot ? `S${pad2(shotNumber(shot))}` : 'OUTSIDE';
    return `
      <div class="kill-marker-row" data-kill-row="${marker.id}">
        ${icon('i-skull')}
        <time>${formatClock(marker.time)}</time>
        <span class="marker-place ${shot ? 'is-in' : ''}">${place}</span>
        <button type="button" data-kill-action="jump" data-id="${marker.id}" title="ไปที่มาร์ค">${icon('i-arrow-right')}</button>
        <button type="button" data-kill-action="delete" data-id="${marker.id}" title="ลบมาร์ค">${icon('i-trash')}</button>
      </div>
    `;
  }).join('');
}

function renderAspectUI() {
  const aspect = aspectById(state.settings.aspect);
  refs.aspectGrid.querySelectorAll('.aspect-card').forEach((card) => {
    card.classList.toggle('is-active', card.dataset.aspect === state.settings.aspect);
  });
  refs.dimsLabel.textContent = `${aspect.width} × ${aspect.height}`;
  refs.previewResBadge.textContent = `${aspect.width} × ${aspect.height}`;
  refs.previewAspectBadge.textContent = aspect.id;
  refs.fpsSegment.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('is-active', Number(button.dataset.value) === state.settings.fps);
  });
  refs.qualitySegment.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.value === state.settings.quality);
  });
  refs.transitionSegment.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.value === state.settings.transition);
  });
  refs.deliveryOptions.querySelectorAll('.delivery-card').forEach((card) => {
    card.classList.toggle('is-active', card.dataset.mode === state.settings.mode);
  });
  refs.audioBoostToggle.checked = state.settings.audioBoost;
  sizePreview();
}

function renderAll() {
  if (!state.video) return;
  renderShotList();
  renderTimeline();
  renderStyleControls();
  renderKillMarkers();
  renderAspectUI();
  updateExportSummary();
  updateTimeReadout();
  applyPreviewLook();
}

/* --------------------------------------------------------------------------
   Preview sizing + time readout
   -------------------------------------------------------------------------- */

function sizePreview() {
  if (!state.video || !state.isEditorOpen) return;
  const aspect = aspectById(state.settings.aspect);
  const stage = refs.stage;
  const wide = stage.clientWidth;
  const tall = stage.clientHeight;
  if (!wide || !tall) return;
  const paddingX = wide < 900 ? 46 : 92;
  const paddingY = tall < 560 ? 26 : 40;
  const availableW = Math.max(180, wide - paddingX);
  const availableH = Math.max(180, tall - paddingY);
  const ratio = aspect.width / aspect.height;
  let width = Math.min(availableW, availableH * ratio);
  let height = width / ratio;
  if (height > availableH) {
    height = availableH;
    width = height * ratio;
  }
  refs.previewShell.style.width = `${Math.round(width)}px`;
  refs.previewShell.style.height = `${Math.round(height)}px`;
  refs.previewShell.style.aspectRatio = `${aspect.width} / ${aspect.height}`;
}

function updateTimeReadout() {
  if (!state.video) return;
  const duration = state.video.duration || 0;
  const time = refs.video.currentTime || 0;
  const pct = clamp((time / Math.max(0.001, duration)) * 100, 0, 100);
  refs.tlPlayhead.style.left = `${pct}%`;
  refs.currentTimeLabel.textContent = formatClock(time);
  refs.durationLabel.textContent = formatClock(duration);
  refs.previewTimecode.textContent = formatTimecode(time, state.video.fps || 30);
  const shot = selectedShot();
  refs.inTimeLabel.textContent = shot ? formatSecondsShort(shot.start) : '--:--';
  refs.outTimeLabel.textContent = shot ? formatSecondsShort(shot.end) : '--:--';
}

/* --------------------------------------------------------------------------
   Export summary
   -------------------------------------------------------------------------- */

function updateExportSummary() {
  const count = state.shots.length;
  const duration = state.shots.reduce((sum, shot) => sum + shotOutputDuration(shot), 0);
  refs.sumShots.textContent = String(count);
  refs.sumDuration.textContent = duration >= 60 ? formatRuler(duration) : `${duration.toFixed(1)}s`;
  const aspect = aspectById(state.settings.aspect);
  const megapixels = (aspect.width * aspect.height) / (1920 * 1080);
  const baseBitrate = state.settings.quality === 'high' ? 13.5 : 8.2;
  const bitrate = baseBitrate * megapixels + 0.19;
  const bytes = duration > 0 ? (bitrate * 1_000_000 * duration) / 8 : 0;
  refs.sumSize.textContent = bytes > 0 ? `~${formatBytes(bytes)}` : '—';
  refs.exportBtn.disabled = count === 0 || state.jobActive;
}

/* --------------------------------------------------------------------------
   Music bed
   -------------------------------------------------------------------------- */

let musicAudio = null;
let musicAudioId = null;
let musicUploadXhr = null;

function normalizeMusic(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  return {
    id: String(raw.id),
    filename: String(raw.filename || 'music track'),
    size: Math.max(0, Number(raw.size) || 0),
    duration: Math.max(0, Number(raw.duration) || 0),
    url: String(raw.url || `/api/music/${raw.id}`),
    volume: clamp(Number(raw.volume ?? 0.35), 0, 1),
    mode: raw.mode === 'replace' ? 'replace' : 'mix',
  };
}

async function verifySavedMusic() {
  const music = state.music;
  if (!music) return;
  try {
    const response = await fetch(music.url, { method: 'HEAD' });
    if (!response.ok) throw new Error('music missing');
  } catch {
    if (state.music && state.music.id === music.id) {
      state.music = null;
      stopMusicPreview();
      renderMusicUI();
      scheduleSave();
      toast('ไม่พบไฟล์เพลงของโปรเจกต์นี้ — เพิ่มเพลงใหม่ได้', 'info', 4200);
    }
  }
}

function renderMusicUI() {
  const music = state.music;
  refs.musicEmpty.classList.toggle('is-hidden', !!music);
  refs.musicTrack.classList.toggle('is-hidden', !music);
  if (!music) {
    updateMusicPreviewIcon(false);
    return;
  }
  refs.musicName.textContent = music.filename;
  const metaParts = [];
  if (music.duration > 0) metaParts.push(formatDuration(music.duration));
  if (music.size > 0) metaParts.push(formatBytes(music.size));
  metaParts.push(music.mode === 'replace' ? 'MUSIC ONLY' : 'MIX');
  refs.musicMeta.textContent = metaParts.join(' · ');

  const pct = Math.round(music.volume * 100);
  refs.musicVolumeRange.value = String(pct);
  refs.musicVolumeRange.style.setProperty('--range-fill', `${pct}%`);
  refs.musicVolumeValue.textContent = `${pct}%`;
  refs.musicModeSegment.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.musicMode === music.mode);
  });
  const modeNote = music.mode === 'replace'
    ? 'ใช้เพลงแทนเสียงเกมทั้งหมด'
    : 'ผสมกับเสียงเกม — เกมยังได้ยินชัด';
  const deliveryNote = state.settings.mode === 'separate'
    ? ' · โหมดแยกช็อต: เพลงจะเริ่มใหม่ในทุกไฟล์'
    : ' · วนเพลงอัตโนมัติให้พอดีความยาวคลิป';
  refs.musicNote.textContent = `${modeNote}${deliveryNote}`;
  updateMusicPreviewIcon(!!musicAudio && !musicAudio.paused && musicAudioId === music.id);
}

function updateMusicPreviewIcon(playing) {
  refs.musicPreviewUse?.setAttribute('href', playing ? '#i-pause' : '#i-play');
  refs.musicPreviewBtn?.classList.toggle('is-playing', playing);
  if (refs.musicPreviewBtn) {
    refs.musicPreviewBtn.title = playing ? 'หยุดตัวอย่างเพลง' : 'ฟังตัวอย่างเพลง';
  }
}

function stopMusicPreview() {
  if (musicAudio) {
    try {
      musicAudio.pause();
      musicAudio.currentTime = 0;
    } catch { /* noop */ }
  }
  updateMusicPreviewIcon(false);
}

function toggleMusicPreview() {
  if (!state.music) return;
  if (!musicAudio) {
    musicAudio = new Audio();
    musicAudio.preload = 'auto';
    musicAudio.addEventListener('play', () => updateMusicPreviewIcon(true));
    musicAudio.addEventListener('pause', () => updateMusicPreviewIcon(false));
    musicAudio.addEventListener('ended', () => updateMusicPreviewIcon(false));
  }
  if (musicAudioId !== state.music.id) {
    musicAudio.pause();
    musicAudioId = state.music.id;
    musicAudio.src = state.music.url;
  }
  musicAudio.volume = clamp(state.music.volume, 0, 1);
  if (musicAudio.paused) {
    pauseVideo();
    musicAudio.play().catch(() => toast('เล่นไฟล์เพลงไม่ได้ — ไฟล์อาจเสียหรือ codec ไม่รองรับ', 'warning', 4200));
  } else {
    musicAudio.pause();
  }
}

function setMusicVolume(value) {
  if (!state.music) return;
  state.music.volume = clamp(Number(value) / 100, 0, 1);
  const pct = Math.round(state.music.volume * 100);
  refs.musicVolumeRange.style.setProperty('--range-fill', `${pct}%`);
  refs.musicVolumeValue.textContent = `${pct}%`;
  if (musicAudio) musicAudio.volume = state.music.volume;
  scheduleSave();
}

function setMusicMode(mode) {
  if (!state.music) return;
  state.music.mode = mode === 'replace' ? 'replace' : 'mix';
  renderMusicUI();
  scheduleSave();
}

function pickMusic() {
  if (state.jobActive) {
    toast('กำลังเรนเดอร์อยู่ — รอให้เสร็จก่อนเปลี่ยนเพลง', 'warning');
    return;
  }
  if (state.busy) return;
  refs.musicInput.value = '';
  refs.musicInput.click();
}

function validateMusicFile(file) {
  if (!file) return 'ไม่พบไฟล์เพลง';
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  if (!MUSIC_EXTENSIONS.includes(extension) && !file.type.startsWith('audio/')) {
    return 'ไฟล์นี้ไม่ใช่เสียงที่รองรับ (MP3 / WAV / M4A / OGG)';
  }
  if (file.size > MAX_MUSIC) return 'ไฟล์เพลงใหญ่เกิน 80 MB';
  if (file.size < 1024) return 'ไฟล์เพลงเล็กเกินไปหรือเสียหาย';
  return null;
}

function uploadMusic(file) {
  const problem = validateMusicFile(file);
  if (problem) {
    toast(problem, 'warning');
    return;
  }
  if (musicUploadXhr) {
    toast('กำลังนำเข้าเพลงอื่นอยู่ กรุณารอสักครู่', 'warning');
    return;
  }
  if (state.jobActive) {
    toast('กำลังเรนเดอร์อยู่ — รอให้เสร็จก่อนเปลี่ยนเพลง', 'warning');
    return;
  }

  showBusy('MUSIC BED / INGEST', 'กำลังนำเข้าเพลง…', `${file.name} · ${formatBytes(file.size)}`);
  const xhr = new XMLHttpRequest();
  musicUploadXhr = xhr;
  xhr.open('POST', '/api/music', true);
  xhr.responseType = 'json';
  xhr.upload.onprogress = (event) => {
    if (!event.lengthComputable) return;
    const percent = Math.round((event.loaded / event.total) * 100);
    refs.busySub.textContent = `${file.name} · ${percent}%`;
  };
  xhr.onload = () => {
    musicUploadXhr = null;
    hideBusy();
    const data = xhr.response;
    if (xhr.status >= 200 && xhr.status < 300 && data?.track) {
      const previous = state.music;
      state.music = normalizeMusic({
        ...data.track,
        volume: previous?.volume ?? 0.35,
        mode: previous?.mode ?? 'mix',
      });
      stopMusicPreview();
      renderMusicUI();
      scheduleSave();
      if (previous && previous.id !== state.music.id) {
        fetch(previous.url, { method: 'DELETE' }).catch(() => {});
      }
      toast('เพิ่มเพลงประกอบแล้ว — ตั้งระดับเสียงและโหมดได้เลย', 'success', 4000);
      return;
    }
    toast(data?.error || 'นำเข้าเพลงไม่สำเร็จ', 'warning', 5200);
  };
  xhr.onerror = () => {
    musicUploadXhr = null;
    hideBusy();
    toast('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ระหว่างนำเข้าเพลง', 'warning', 5200);
  };
  const form = new FormData();
  form.append('music', file);
  xhr.send(form);
}

function removeMusic() {
  if (!state.music) return;
  const old = state.music;
  stopMusicPreview();
  if (musicAudio) {
    musicAudio.removeAttribute('src');
    musicAudio.load();
  }
  musicAudioId = null;
  state.music = null;
  renderMusicUI();
  scheduleSave();
  fetch(old.url, { method: 'DELETE' }).catch(() => {});
  toast('เอาเพลงออกจากโปรเจกต์แล้ว', 'info', 2200);
}

/* --------------------------------------------------------------------------
   Local frame capture (thumbnails + filmstrip, no extra backend endpoint)
   -------------------------------------------------------------------------- */

function initThumbnailVideo() {
  if (thumbVideo) {
    try { thumbVideo.pause(); } catch { /* noop */ }
    thumbVideo.remove();
  }
  thumbVideo = null;
  thumbCanvas = null;
  thumbReady = null;
  ensureThumbVideo();
}

function ensureThumbVideo() {
  if (!state.video) return Promise.resolve(false);
  if (!thumbVideo) {
    thumbVideo = document.createElement('video');
    thumbVideo.muted = true;
    thumbVideo.playsInline = true;
    thumbVideo.preload = 'auto';
    thumbVideo.setAttribute('aria-hidden', 'true');
    thumbVideo.style.cssText = 'position:fixed;left:-4000px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
    document.body.appendChild(thumbVideo);
    thumbCanvas = document.createElement('canvas');
  }
  if (thumbVideo.dataset.videoId === state.video.id && thumbReady) return thumbReady;
  thumbVideo.dataset.videoId = state.video.id;
  thumbReady = new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    thumbVideo.addEventListener('loadeddata', () => done(true), { once: true });
    thumbVideo.addEventListener('error', () => done(false), { once: true });
    setTimeout(() => done(thumbVideo.readyState >= 2), 9000);
    thumbVideo.src = state.video.previewUrl;
    try { thumbVideo.load(); } catch { /* noop */ }
    if (thumbVideo.readyState >= 2) done(true);
  });
  return thumbReady;
}

function queueCapture(time, width = 176) {
  const run = () => captureFrame(time, width);
  const task = thumbQueue.then(run, run);
  thumbQueue = task.catch(() => null);
  return task;
}

async function captureFrame(time, width = 176) {
  if (!state.video) return null;
  const ready = await ensureThumbVideo();
  if (!ready || !thumbVideo || !thumbCanvas) return null;
  const duration = thumbVideo.duration || state.video.duration || 0;
  if (duration <= 0) return null;
  const target = clamp(Number(time) || 0, 0, Math.max(0, duration - 0.04));

  return new Promise((resolve) => {
    let finished = false;
    const finish = (ok) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      thumbVideo.removeEventListener('seeked', onSeeked);
      thumbVideo.removeEventListener('error', onError);
      if (!ok) {
        resolve(null);
        return;
      }
      try {
        const sourceWidth = thumbVideo.videoWidth || 1280;
        const sourceHeight = thumbVideo.videoHeight || 720;
        const canvasWidth = Math.max(32, Math.round(width));
        const canvasHeight = Math.max(18, Math.round(canvasWidth * (sourceHeight / sourceWidth)));
        thumbCanvas.width = canvasWidth;
        thumbCanvas.height = canvasHeight;
        const ctx = thumbCanvas.getContext('2d', { alpha: false });
        ctx.drawImage(thumbVideo, 0, 0, canvasWidth, canvasHeight);
        resolve(thumbCanvas.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve(null);
      }
    };
    const onSeeked = () => finish(true);
    const onError = () => finish(false);
    const timer = setTimeout(() => finish(false), 6000);
    thumbVideo.addEventListener('seeked', onSeeked);
    thumbVideo.addEventListener('error', onError);
    try {
      if (Math.abs(thumbVideo.currentTime - target) < 0.005 && thumbVideo.readyState >= 2) {
        requestAnimationFrame(() => finish(true));
      } else {
        thumbVideo.currentTime = target;
      }
    } catch {
      finish(false);
    }
  });
}

/* --------------------------------------------------------------------------
   Playback engine
   -------------------------------------------------------------------------- */

let frameLoopId = null;

function updatePlaybackFrame() {
  if (!state.video) return;
  const shot = selectedShot();
  if (!refs.video.paused && state.loopShot && shot) {
    if (refs.video.currentTime >= shot.end - 0.02) {
      refs.video.currentTime = shot.start + 0.001;
      state.playhead = shot.start;
    }
  }
  updateFrameUI();
}

function startFrameLoop() {
  if (frameLoopId) return;
  const tick = () => {
    frameLoopId = requestAnimationFrame(tick);
    updatePlaybackFrame();
  };
  frameLoopId = requestAnimationFrame(tick);
}

function stopFrameLoop() {
  if (!frameLoopId) return;
  cancelAnimationFrame(frameLoopId);
  frameLoopId = null;
}

function syncPlayState() {
  const playing = !!state.video && !refs.video.paused && !refs.video.ended;
  state.playing = playing;
  refs.previewShell.classList.toggle('is-playing', playing);
  refs.previewShell.classList.toggle('is-paused', !playing);
  const transport = refs.playBtn.closest('.transport');
  if (transport) transport.classList.toggle('is-playing', playing);
  updateExportSummary();
}

function playVideo() {
  if (!state.video) return;
  const shot = selectedShot();
  if (shot) {
    if (refs.video.currentTime < shot.start - 0.08 || refs.video.currentTime >= shot.end - 0.07) {
      refs.video.currentTime = shot.start + 0.001;
    }
  }
  applyPreviewPlaybackRate();
  refs.video.play().catch(() => toast('เล่นวิดีโอไม่ได้ — ไฟล์อาจไม่รองรับ', 'warning'));
}

function pauseVideo() {
  if (!state.video) return;
  refs.video.pause();
}

function togglePlay() {
  if (!state.video) return;
  if (refs.video.paused) {
    if (state.selectedId && !shotAt(refs.video.currentTime, { tolerance: 0.02 })) {
      const shot = selectedShot();
      if (shot) refs.video.currentTime = shot.start + 0.001;
    }
    playVideo();
  } else {
    pauseVideo();
  }
}

function seekTo(time, { select = true, announce = false } = {}) {
  if (!state.video) return;
  const limit = Math.max(0, (state.video.duration || 0) - 0.02);
  const target = clamp(Number(time) || 0, 0, limit);
  state.playhead = target;
  try { refs.video.currentTime = target; } catch { /* noop */ }
  if (select) {
    const hit = shotAt(target, { tolerance: 0.015 });
    if (hit && hit.id !== state.selectedId) {
      state.selectedId = hit.id;
      updateSelectionUI();
      renderStyleControls();
    }
  }
  updateTimeReadout();
  updateFrameUI();
  if (announce) toast(`PLAYHEAD ${formatClock(target)}`, 'info', 1500);
}

function selectShot(id, { seek = true, play = false } = {}) {
  const shot = state.shots.find((entry) => entry.id === id);
  if (!shot) return;
  state.selectedId = shot.id;
  updateSelectionUI();
  renderStyleControls();
  renderTimelineShots();
  applyPreviewLook();
  if (seek) seekTo(shot.start + 0.001, { select: false });
  if (play) playVideo();
  scheduleSave();
}

function updateSelectionUI() {
  $$('.shot-card', refs.shotList).forEach((card) => {
    card.classList.toggle('is-selected', card.dataset.shotId === state.selectedId);
  });
  $$('.tl-shot', refs.tlShots).forEach((bar) => {
    bar.classList.toggle('is-selected', bar.dataset.tlShot === state.selectedId);
  });
}

function stepFrame(direction) {
  if (!state.video) return;
  pauseVideo();
  const fps = state.video.fps || state.settings.fps || 30;
  seekTo((refs.video.currentTime || 0) + direction / fps);
}

function jumpShot(direction) {
  if (!state.shots.length) return;
  const sorted = state.shots;
  const index = Math.max(0, sorted.findIndex((shot) => shot.id === state.selectedId));
  const target = clamp(index + direction, 0, sorted.length - 1);
  selectShot(sorted[target].id, { seek: true });
}

function updateKillStampPreview(time) {
  const marker = state.killMarkers.find((entry) => {
    const owner = shotAt(entry.time + 0.001, { tolerance: 0.001 });
    const windowSeconds = KILL_VISIBLE_SECONDS * shotSpeed(owner);
    return time >= entry.time - 0.001 && time <= entry.time + windowSeconds;
  });
  if (!marker) {
    refs.killStampPreview.style.opacity = '0';
    refs.killStampPreview.style.transform = 'translate(-50%, -50%) scale(0.82)';
    return;
  }
  const owner = shotAt(marker.time + 0.001, { tolerance: 0.001 });
  const speed = shotSpeed(owner);
  const age = time - marker.time;
  const total = Math.max(0.2, KILL_VISIBLE_SECONDS * speed);
  const fadeIn = Math.min(0.16 * speed, total * 0.3);
  const fadeOut = Math.min(0.24 * speed, total * 0.35);
  const inT = clamp(age / fadeIn, 0, 1);
  const outT = clamp((total - age) / fadeOut, 0, 1);
  const opacity = Math.max(0, Math.min(inT, outT));
  const pop = inT < 1 ? 0.78 + 0.36 * easeOutBack(inT) : 1.06;
  const drift = 0.05 * clamp((age - 0.2) / total, 0, 1);
  const scale = clamp(pop - drift, 0.7, 1.2);
  const rotate = -5 + 9 * Math.min(1, inT);
  refs.killStampPreview.style.opacity = opacity.toFixed(3);
  refs.killStampPreview.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(2)}deg)`;
}

function applyMotionFX(time) {
  const shot = shotAt(time, { tolerance: 0.001 }) || selectedShot();
  let transform = '';
  if (shot && shot.effect === 'punch') {
    const age = time - shot.start;
    if (age >= 0 && age < 0.5) {
      const strength = 1 - age / 0.5;
      transform = `scale(${(1 + 0.045 * strength).toFixed(4)})`;
    }
  } else if (shot && shot.effect === 'shake') {
    const age = time - shot.start;
    if (age >= 0 && age < 0.62) {
      const strength = 1 - age / 0.62;
      const x = (Math.random() * 2 - 1) * 3.4 * strength;
      const y = (Math.random() * 2 - 1) * 2.6 * strength;
      transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 + 0.012 * strength).toFixed(3)})`;
    }
  }
  refs.video.style.transform = transform || 'none';
}

function updateFrameUI() {
  if (!state.video) return;
  const time = refs.video.currentTime || 0;
  state.playhead = time;
  applyPreviewPlaybackRate();
  updateTimeReadout();
  updateKillStampPreview(time);
  applyMotionFX(time);
  applyPreviewLook();
}

/* --------------------------------------------------------------------------
   Analysis (silent preload + highlight scan)
   -------------------------------------------------------------------------- */

function startSilentAnalysis() {
  if (!state.video || state.analysisLoaded || state.analysisPromise) return;
  const videoId = state.video.id;
  state.analysisPromise = api(`/api/analyze/${videoId}`)
    .then((data) => {
      if (!state.video || state.video.id !== videoId) return;
      state.analysisLoaded = true;
      state.waveform = Array.isArray(data.waveform) ? data.waveform : [];
      state.candidates = Array.isArray(data.candidates) ? data.candidates : [];
      drawWaveform();
    })
    .catch(() => {
      state.analysisPromise = null;
    });
}

function analyzeOnce({ force = false } = {}) {
  if (!state.video) return Promise.reject(new Error('ยังไม่มีคลิป'));
  if (state.analysisLoaded && !force) {
    return Promise.resolve({ waveform: state.waveform, candidates: state.candidates });
  }
  if (state.analysisPromise && !force) return state.analysisPromise;
  const videoId = state.video.id;
  state.analysisPromise = api(`/api/analyze/${videoId}`).then((data) => {
    if (state.video && state.video.id === videoId) {
      state.analysisLoaded = true;
      state.waveform = Array.isArray(data.waveform) ? data.waveform : [];
      state.candidates = Array.isArray(data.candidates) ? data.candidates : [];
      drawWaveform();
    }
    return data;
  }).catch((error) => {
    state.analysisPromise = null;
    throw error;
  });
  return state.analysisPromise;
}

function showBusy(kicker, title, sub, { cancelable = false } = {}) {
  state.busy = true;
  refs.busyKicker.textContent = kicker;
  refs.busyTitle.textContent = title;
  refs.busySub.textContent = sub;
  refs.busyCancelBtn.classList.toggle('is-hidden', !cancelable);
  refs.busyOverlay.classList.remove('is-hidden');
}

function hideBusy() {
  state.busy = false;
  refs.busyOverlay.classList.add('is-hidden');
}

/* --------------------------------------------------------------------------
   Kill stamps (project-wide markers)
   -------------------------------------------------------------------------- */

function punchStampPreview() {
  const el = refs.killStampPreview;
  try {
    el.animate([
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.72) rotate(-9deg)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.12) rotate(3deg)', offset: 0.28 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.03) rotate(0deg)', offset: 0.72 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(1.08) rotate(0deg)' },
    ], { duration: KILL_VISIBLE_SECONDS * 1000, easing: 'ease-out' });
    refs.flashOverlay.animate([{ opacity: 0.42 }, { opacity: 0 }], { duration: 230, easing: 'ease-out' });
  } catch {
    // Web Animations API unavailable: the frame loop still draws the stamp.
  }
}

function markKillAtPlayhead() {
  if (!state.video) {
    toast('อัปโหลดคลิปก่อน แล้วค่อยมาร์ค KILL', 'warning');
    return;
  }
  const time = refs.video.currentTime || 0;
  const duration = state.video.duration || 0;
  if (time < 0.03 || time > duration - 0.03) {
    toast('เลื่อน playhead ออกจากขอบคลิปก่อน', 'warning');
    return;
  }
  if (state.killMarkers.some((marker) => Math.abs(marker.time - time) < 0.2)) {
    toast('มี KILL STAMP ใกล้ตำแหน่งนี้แล้ว', 'warning');
    return;
  }
  state.killMarkers.push({ id: uid('k'), time: Math.round(time * 1000) / 1000 });
  state.killMarkers.sort((a, b) => a.time - b.time);
  renderKillMarkers();
  renderKillTimeline();
  renderShotList();
  renderTimelineShots();
  punchStampPreview();
  scheduleSave();
  toast(`KILL STAMP · ${formatClock(time)}`, 'success', 2200);
}

function deleteKillMarker(id) {
  const marker = state.killMarkers.find((entry) => entry.id === id);
  if (!marker) return;
  state.killMarkers = state.killMarkers.filter((entry) => entry.id !== id);
  renderKillMarkers();
  renderKillTimeline();
  renderShotList();
  renderTimelineShots();
  updateFrameUI();
  scheduleSave();
  toast(`ลบมาร์ค ${formatClock(marker.time)} แล้ว`, 'info', 2000);
}

function jumpToKill(id) {
  const marker = state.killMarkers.find((entry) => entry.id === id);
  if (!marker) return;
  pauseVideo();
  seekTo(marker.time + 0.001, { select: true });
}

/* --------------------------------------------------------------------------
   Shot editing actions
   -------------------------------------------------------------------------- */

function refreshShotVisuals() {
  renderShotList();
  renderTimelineShots();
  renderStyleControls();
  renderKillMarkers();
  applyPreviewLook();
  updateExportSummary();
  scheduleSave();
}

function addShot() {
  if (!state.video) return;
  const duration = state.video.duration || 0;
  let start = clamp(refs.video.currentTime || 0, 0, Math.max(0, duration - 0.25));
  let length = Math.min(4, Math.max(0.8, duration - start));
  if (length < 0.8) {
    length = Math.min(4, duration);
    start = Math.max(0, duration - length);
  }
  const shot = defaultShot(start, Math.min(duration, start + length));
  const reference = selectedShot();
  if (reference) copyStyle(reference, shot);
  state.shots.push(shot);
  state.shots.sort((a, b) => a.start - b.start);
  state.selectedId = shot.id;
  renderAll();
  seekTo(shot.start + 0.001, { select: false });
  scheduleSave();
  toast(`เพิ่ม SHOT ${pad2(shotNumber(shot))} แล้ว`, 'success', 2200);
}

function deleteShot(id) {
  const index = state.shots.findIndex((shot) => shot.id === id);
  if (index < 0) return;
  state.shots.splice(index, 1);
  if (state.selectedId === id) {
    const next = state.shots[Math.min(index, state.shots.length - 1)];
    state.selectedId = next ? next.id : null;
  }
  renderAll();
  if (state.selectedId) {
    const shot = selectedShot();
    if (shot) seekTo(shot.start + 0.001, { select: false });
  }
  scheduleSave();
  toast('ลบช็อตแล้ว', 'info', 1800);
}

function duplicateShot(id) {
  const shot = state.shots.find((entry) => entry.id === id);
  if (!shot) return;
  const clone = {
    ...deepCopy(shot),
    id: uid(),
    overlays: { ...shot.overlays },
  };
  const index = state.shots.indexOf(shot);
  state.shots.splice(index + 1, 0, clone);
  state.selectedId = clone.id;
  renderAll();
  scheduleSave();
  toast('ทำสำเนาช็อตแล้ว — ปรับ IN / OUT ได้เลย', 'success', 2300);
}

async function clearShots() {
  if (!state.shots.length) {
    toast('ยังไม่มีช็อตให้ล้าง', 'info');
    return;
  }
  const ok = await confirmDialog({
    kicker: 'CLEAR SEQUENCE',
    title: 'ล้างช็อตทั้งหมด?',
    message: `จะลบ <strong>${state.shots.length} ช็อต</strong> ออกจาก Shot Bin — KILL STAMP ที่มาร์คไว้ยังอยู่`,
    confirmLabel: 'ล้างช็อต',
    danger: true,
  });
  if (!ok) return;
  state.shots = [];
  state.selectedId = null;
  renderAll();
  scheduleSave();
  toast('ล้างช็อตทั้งหมดแล้ว', 'info');
}

function splitAtPlayhead() {
  if (!state.video) return;
  const time = refs.video.currentTime || 0;
  const shot = shotAt(time, { tolerance: 0.001 }) || selectedShot();
  if (!shot) {
    toast('ไม่มีช็อตที่ตำแหน่ง playhead', 'warning');
    return;
  }
  if (time <= shot.start + 0.24 || time >= shot.end - 0.24) {
    toast('เลื่อน playhead เข้ามาในช็อตก่อนแยก (ห่างขอบอย่างน้อย 0.25s)', 'warning');
    return;
  }
  const right = {
    ...deepCopy(shot),
    id: uid(),
    start: time,
    end: shot.end,
    overlays: { ...shot.overlays },
  };
  shot.end = time;
  const index = state.shots.indexOf(shot);
  state.shots.splice(index + 1, 0, right);
  state.selectedId = right.id;
  renderAll();
  scheduleSave();
  toast(`แยกช็อตที่ ${formatClock(time)} แล้ว`, 'success', 2200);
}

function setInPoint() {
  const shot = selectedShot();
  if (!shot || !state.video) {
    toast('เลือกช็อตก่อนตั้ง IN', 'warning');
    return;
  }
  const time = refs.video.currentTime || 0;
  if (time >= shot.end - 0.2) {
    toast('จุด IN ต้องอยู่ก่อน OUT อย่างน้อย 0.2s', 'warning');
    return;
  }
  shot.start = Math.round(clamp(time, 0, shot.end - 0.2) * 1000) / 1000;
  renderAll();
  scheduleSave();
  toast(`ตั้ง IN ที่ ${formatClock(shot.start)}`, 'success', 2000);
}

function setOutPoint() {
  const shot = selectedShot();
  if (!shot || !state.video) {
    toast('เลือกช็อตก่อนตั้ง OUT', 'warning');
    return;
  }
  const time = refs.video.currentTime || 0;
  if (time <= shot.start + 0.2) {
    toast('จุด OUT ต้องอยู่หลัง IN อย่างน้อย 0.2s', 'warning');
    return;
  }
  shot.end = Math.round(clamp(time, shot.start + 0.2, state.video.duration) * 1000) / 1000;
  renderAll();
  scheduleSave();
  toast(`ตั้ง OUT ที่ ${formatClock(shot.end)}`, 'success', 2000);
}

function setShotGrade(gradeId) {
  const shot = selectedShot();
  if (!shot) return;
  shot.color = GRADES.some((grade) => grade.id === gradeId) ? gradeId : 'none';
  renderStyleControls();
  renderShotList();
  applyPreviewLook();
  scheduleSave();
}

function setShotEffect(effectId) {
  const shot = selectedShot();
  if (!shot) return;
  shot.effect = FXS.some((fx) => fx.id === effectId) ? effectId : 'none';
  renderStyleControls();
  renderShotList();
  applyPreviewLook();
  updateFrameUI();
  scheduleSave();
}

function setShotSpeed(value, { quiet = false } = {}) {
  const shot = selectedShot();
  if (!shot) {
    toast('เลือกช็อตก่อนปรับสปีด', 'warning');
    return;
  }
  const next = clamp(Number(value) || 1, 0.25, 3);
  if (Math.abs(shotSpeed(shot) - next) < 0.001) return;
  shot.speed = next;
  renderStyleControls();
  renderShotList();
  renderTimelineShots();
  updateExportSummary();
  applyPreviewPlaybackRate();
  updateFrameUI();
  scheduleSave();
  if (!quiet) {
    toast(`SHOT ${pad2(shotNumber(shot))} · ${formatSpeed(next)}${next < 1 ? ' (สโลว์)' : next > 1 ? ' (เร่ง)' : ''}`, 'success', 1900);
  }
}

function cycleShotSpeed(direction) {
  const shot = selectedShot();
  if (!shot) return;
  const current = shotSpeed(shot);
  let nearest = 0;
  SPEED_OPTIONS.forEach((option, index) => {
    if (Math.abs(option.value - current) < Math.abs(SPEED_OPTIONS[nearest].value - current)) nearest = index;
  });
  const target = clamp(nearest + (direction < 0 ? -1 : 1), 0, SPEED_OPTIONS.length - 1);
  setShotSpeed(SPEED_OPTIONS[target].value);
}

function setShotOverlay(name, enabled) {
  const shot = selectedShot();
  if (!shot || !(name in shot.overlays)) return;
  shot.overlays[name] = !!enabled;
  renderShotList();
  applyPreviewLook();
  scheduleSave();
}

function setShotStrength(value) {
  const shot = selectedShot();
  if (!shot) return;
  shot.intensity = clamp(Number(value) / 100, 0, 1);
  refs.strengthValue.textContent = `${Math.round(shot.intensity * 100)}%`;
  refs.strengthRange.style.setProperty('--range-fill', `${Math.round(shot.intensity * 100)}%`);
  applyPreviewLook();
  scheduleSave();
}

function resetShotStyle() {
  const shot = selectedShot();
  if (!shot) return;
  shot.color = 'none';
  shot.effect = 'none';
  shot.intensity = 0.62;
  shot.overlays = { grain: false, vignette: false, letterbox: false, scanlines: false };
  refreshShotVisuals();
  toast('รีเซ็ตลุคช็อตนี้แล้ว', 'info', 1800);
}

function applyStyleToAll() {
  const source = selectedShot();
  if (!source) {
    toast('เลือกช็อตต้นแบบก่อน', 'warning');
    return;
  }
  state.shots.forEach((shot) => {
    if (shot.id !== source.id) copyStyle(source, shot);
  });
  refreshShotVisuals();
  toast(`ใช้ลุคนี้กับทั้ง ${state.shots.length} ช็อตแล้ว`, 'success');
}

function setKillStyle(styleId) {
  if (!KILL_STYLES.some((style) => style.id === styleId)) return;
  state.settings.killStyle = styleId;
  renderStyleControls();
  updateFrameUI();
  scheduleSave();
}

/* --------------------------------------------------------------------------
   Confirm dialog
   -------------------------------------------------------------------------- */

function confirmDialog({ kicker = 'CONFIRM', title = 'ยืนยัน?', message = '', confirmLabel = 'ยืนยัน', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const markup = `
      <div class="modal-card modal-small" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <div>
            <span class="modal-kicker">${esc(kicker)}</span>
            <h2>${esc(title)}</h2>
          </div>
          <button class="modal-close" type="button" data-modal-close aria-label="ปิด">${icon('i-close')}</button>
        </div>
        <div class="modal-body">
          <p class="confirm-message">${message}</p>
        </div>
        <div class="modal-foot">
          <span class="foot-note">LOCAL / NO CLOUD</span>
          <div class="modal-actions">
            <button class="btn btn-outline" type="button" data-confirm-cancel>ยกเลิก</button>
            <button class="btn ${danger ? 'btn-accent' : 'btn-bone'}" type="button" data-confirm-ok>${esc(confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;
    const closer = openModal(markup, {
      onMount: ({ close }) => {
        refs.modalRoot.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
          finish(false);
          close();
        });
        refs.modalRoot.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
          finish(true);
          close();
        });
      },
      onClose: () => finish(false),
    });
    void closer;
  });
}

/* --------------------------------------------------------------------------
   Highlight scan modal
   -------------------------------------------------------------------------- */

const SCAN_LENGTHS = {
  short: { pre: 1.0, post: 1.7, label: 'ช็อตสั้น' },
  standard: { pre: 1.4, post: 2.4, label: 'มาตรฐาน' },
  long: { pre: 1.9, post: 3.4, label: 'ช็อตยาว' },
};

async function scanHighlights() {
  if (!state.video) {
    toast('อัปโหลดคลิปก่อนสแกนไฮไลท์', 'warning');
    return;
  }
  showBusy('AUDIO IMPACT SCAN', 'กำลังฟังจังหวะพีค…', 'อ่านคลื่นเสียงและหา onset ที่น่าจะเป็นจังหวะตีตาย');
  try {
    const data = await analyzeOnce();
    hideBusy();
    openScanModal(data);
  } catch (error) {
    hideBusy();
    toast(`สแกนไม่สำเร็จ: ${error.message}`, 'warning', 5400);
  }
}

function openScanModal(data) {
  const candidates = (Array.isArray(data.candidates) ? data.candidates : []).slice(0, 14);
  const selected = new Set(candidates.map((_, index) => index));
  let lengthMode = 'standard';
  const duration = state.video?.duration || data.duration || 0;

  const rows = candidates.map((candidate, index) => `
    <label class="candidate-row is-selected" data-candidate="${index}">
      <input type="checkbox" checked tabindex="-1">
      <span class="candidate-rank">${pad2(index + 1)}</span>
      <span class="candidate-main">
        <span class="candidate-time-row">
          <span class="candidate-time">${formatClock(candidate.time, false)}</span>
          <span class="candidate-sub">IMPACT PEAK / ${Math.round(candidate.score)} CONF</span>
        </span>
        <span class="impact-line">
          <span class="impact-track"><i style="width:${clamp(candidate.score, 20, 100)}%"></i></span>
          <span class="impact-score">${Math.round(candidate.score)}</span>
        </span>
      </span>
      <span class="candidate-copy">
        <strong data-shot-length>${(SCAN_LENGTHS[lengthMode].pre + SCAN_LENGTHS[lengthMode].post).toFixed(1)}s</strong>
        <span>SHOT</span>
      </span>
    </label>
  `).join('');

  const body = candidates.length ? `
    <div class="scan-modal-layout">
      <div class="candidate-panel">
        <div class="candidate-toolbar">
          <span>SELECTED <b id="scanSelectedCount">${candidates.length}</b> / ${candidates.length}</span>
          <div class="candidate-tools">
            <button class="text-btn" type="button" data-scan-all>ALL</button>
            <button class="text-btn" type="button" data-scan-none>NONE</button>
          </div>
        </div>
        <div class="candidate-list">${rows}</div>
      </div>
      <aside class="scan-side">
        <div class="scan-side-card">
          <h3>SHOT LENGTH</h3>
          <div class="mini-segment" data-scan-length>
            <button type="button" data-length="short">SHORT</button>
            <button type="button" data-length="standard" class="is-active">STANDARD</button>
            <button type="button" data-length="long">LONG</button>
          </div>
          <p style="margin-top:9px">ช่วงก่อน/หลังจุดพีคที่ตัดเข้าช็อต — ปรับทีหลังด้วย IN / OUT ได้</p>
        </div>
        <div class="scan-side-card">
          <h3>PLACEMENT</h3>
          <label class="scan-toggle">
            <input type="checkbox" data-scan-replace ${state.shots.length ? 'checked' : ''}>
            <span><b>แทนที่ช็อตเดิม</b><br>เอาช็อตที่สแกนใหม่มาใช้แทนทั้ง bin</span>
          </label>
          <label class="scan-toggle">
            <input type="checkbox" data-scan-stamp>
            <span><b>ปั๊ม KILL STAMP ที่พีค</b><br>เพิ่มมาร์คทุกจุดที่เลือก (แก้ทีหลังได้)</span>
          </label>
        </div>
        <div class="scan-side-card">
          <h3>SCAN DATA</h3>
          <div class="scan-stats">
            <div class="scan-stat"><span>SOURCE LENGTH</span><b>${formatClock(duration, false)}</b></div>
            <div class="scan-stat"><span>PEAKS FOUND</span><b>${candidates.length}</b></div>
            <div class="scan-stat"><span>WINDOW</span><b>0.25s RMS</b></div>
            <div class="scan-stat"><span>ENGINE</span><b>LOCAL FFMPEG</b></div>
          </div>
        </div>
      </aside>
    </div>
  ` : `
    <div class="scan-empty">
      ${icon('i-warning')}
      <strong>ไม่พบจังหวะพีคที่ชัดเจน</strong>
      คลิปนี้อาจไม่มีเสียง หรือเสียงค่อนข้างเรียบตลอด<br>
      ลองใช้ AUTO SCENE SPLIT หรือตัดช็อตเองด้วย ADD SHOT
    </div>
  `;

  const footer = candidates.length ? `
    <span class="foot-note">วิเคราะห์ในเครื่อง · ไม่มีการอัปโหลด</span>
    <div class="modal-actions">
      <button class="btn btn-outline" type="button" data-modal-close>ยกเลิก</button>
      <button class="btn btn-accent" type="button" data-scan-create>เพิ่มช็อตที่เลือก</button>
    </div>
  ` : `
    <span class="foot-note">ไม่พบพีค</span>
    <div class="modal-actions">
      <button class="btn btn-outline" type="button" data-modal-close>ปิด</button>
    </div>
  `;

  openModal(`
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Auto highlight">
      <div class="modal-head">
        <div>
          <span class="modal-kicker">AUTO HIGHLIGHT / AUDIO IMPACT</span>
          <h2>เจอ ${candidates.length || 'ไม่มี'} จังหวะน่าสงสัย</h2>
          <p>เลือกช่วงที่จะตัดเป็นไฮไลท์ — ระบบใช้เสียงเป็นตัวชี้ แล้วคุณปรับกรอบเวลาเองได้ทุกช็อต</p>
        </div>
        <button class="modal-close" type="button" data-modal-close aria-label="ปิด">${icon('i-close')}</button>
      </div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot">${footer}</div>
    </div>
  `, {
    onMount: ({ close }) => {
      const countLabel = refs.modalRoot.querySelector('#scanSelectedCount');
      const syncCount = () => {
        if (countLabel) countLabel.textContent = String(selected.size);
        const createBtn = refs.modalRoot.querySelector('[data-scan-create]');
        if (createBtn) {
          createBtn.disabled = selected.size === 0;
          createBtn.textContent = selected.size
            ? `เพิ่ม ${selected.size} ช็อต`
            : 'ยังไม่ได้เลือก';
        }
      };
      refs.modalRoot.querySelectorAll('[data-candidate]').forEach((row) => {
        row.addEventListener('click', (event) => {
          event.preventDefault();
          const index = Number(row.dataset.candidate);
          if (selected.has(index)) selected.delete(index);
          else selected.add(index);
          row.classList.toggle('is-selected', selected.has(index));
          const input = row.querySelector('input');
          if (input) input.checked = selected.has(index);
          syncCount();
        });
      });
      refs.modalRoot.querySelector('[data-scan-all]')?.addEventListener('click', () => {
        candidates.forEach((_, index) => selected.add(index));
        refs.modalRoot.querySelectorAll('[data-candidate]').forEach((row) => {
          row.classList.add('is-selected');
          const input = row.querySelector('input');
          if (input) input.checked = true;
        });
        syncCount();
      });
      refs.modalRoot.querySelector('[data-scan-none]')?.addEventListener('click', () => {
        selected.clear();
        refs.modalRoot.querySelectorAll('[data-candidate]').forEach((row) => {
          row.classList.remove('is-selected');
          const input = row.querySelector('input');
          if (input) input.checked = false;
        });
        syncCount();
      });
      refs.modalRoot.querySelectorAll('[data-scan-length] button').forEach((button) => {
        button.addEventListener('click', () => {
          lengthMode = button.dataset.length in SCAN_LENGTHS ? button.dataset.length : 'standard';
          refs.modalRoot.querySelectorAll('[data-scan-length] button').forEach((other) => {
            other.classList.toggle('is-active', other === button);
          });
          const seconds = `${(SCAN_LENGTHS[lengthMode].pre + SCAN_LENGTHS[lengthMode].post).toFixed(1)}s`;
          refs.modalRoot.querySelectorAll('[data-shot-length]').forEach((label) => {
            label.textContent = seconds;
          });
        });
      });
      refs.modalRoot.querySelector('[data-scan-create]')?.addEventListener('click', () => {
        if (!selected.size) return;
        const replace = !!refs.modalRoot.querySelector('[data-scan-replace]')?.checked;
        const stamp = !!refs.modalRoot.querySelector('[data-scan-stamp]')?.checked;
        const timing = SCAN_LENGTHS[lengthMode];
        const additions = [];
        Array.from(selected).sort((a, b) => a - b).forEach((index) => {
          const candidate = candidates[index];
          if (!candidate) return;
          let start = clamp(candidate.time - timing.pre, 0, Math.max(0, duration - 0.5));
          let end = clamp(candidate.time + timing.post, start + 0.4, duration);
          if (end - start < 0.4) {
            start = clamp(end - 0.4, 0, Math.max(0, duration - 0.4));
            end = Math.min(duration, start + 0.4);
          }
          additions.push(normalizeShot({
            id: uid(),
            start,
            end,
            color: 'cinematic',
            effect: 'none',
            intensity: 0.62,
            overlays: { grain: false, vignette: true, letterbox: false, scanlines: false },
          }));
        });
        additions.sort((a, b) => a.start - b.start);
        const merged = [];
        additions.forEach((shot) => {
          const last = merged[merged.length - 1];
          if (last && shot.start < last.end - 0.05) {
            last.end = Math.max(last.end, shot.end);
          } else {
            merged.push(shot);
          }
        });
        if (!merged.length) {
          toast('ไม่สามารถสร้างช็อตจากตัวเลือกนี้ได้', 'warning');
          return;
        }
        if (stamp) {
          Array.from(selected).forEach((index) => {
            const candidate = candidates[index];
            if (!candidate) return;
            if (state.killMarkers.some((marker) => Math.abs(marker.time - candidate.time) < 0.2)) return;
            state.killMarkers.push({ id: uid('k'), time: Math.round(candidate.time * 1000) / 1000 });
          });
          state.killMarkers.sort((a, b) => a.time - b.time);
        }
        if (replace) state.shots = merged;
        else state.shots = state.shots.concat(merged).sort((a, b) => a.start - b.start);
        state.selectedId = merged[0].id;
        close();
        renderAll();
        seekTo(merged[0].start + 0.001, { select: false });
        scheduleSave();
        toast(`สร้าง ${merged.length} ช็อตไฮไลท์แล้ว`, 'success');
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Scene detection
   -------------------------------------------------------------------------- */

async function detectScenes() {
  if (!state.video) {
    toast('อัปโหลดคลิปก่อนตรวจจับฉาก', 'warning');
    return;
  }
  showBusy('SCENE DETECTION', 'กำลังหาจุดตัดฉาก…', 'สแกนการเปลี่ยนแปลงของภาพทั้งคลิปด้วย FFmpeg');
  try {
    const data = await postJSON(`/api/scenes/${state.video.id}`, { threshold: 0.32 });
    hideBusy();
    openSceneModal(data);
  } catch (error) {
    hideBusy();
    toast(`ตรวจจับฉากไม่สำเร็จ: ${error.message}`, 'warning', 5400);
  }
}

function openSceneModal(data) {
  const scenes = Array.isArray(data.scenes) ? data.scenes : [];
  const rows = scenes.map((scene, index) => `
    <div class="scene-row">
      <span class="scene-index">${pad2(index + 1)}</span>
      <span class="scene-time">${formatClock(scene.start)} → ${formatClock(scene.end)}</span>
      <span class="scene-length">${(scene.end - scene.start).toFixed(1)}s</span>
    </div>
  `).join('');

  openModal(`
    <div class="modal-card modal-medium" role="dialog" aria-modal="true" aria-label="Scene split">
      <div class="modal-head">
        <div>
          <span class="modal-kicker">SCENE SPLIT / IMAGE ANALYSIS</span>
          <h2>พบ ${scenes.length} ฉาก</h2>
          <p>ซอยตามการเปลี่ยนภาพ — เหมาะกับคลิปที่ไม่มีเสียงหรืออยากจัดช็อตตามฉากจริง</p>
        </div>
        <button class="modal-close" type="button" data-modal-close aria-label="ปิด">${icon('i-close')}</button>
      </div>
      <div class="modal-body">
        ${scenes.length ? `
          <div class="scene-summary">
            <span class="scene-count">${pad2(scenes.length)}</span>
            <div>
              <strong>ฉากที่ตรวจพบ</strong>
              <p>เพิ่มเป็นช็อตได้เลย แล้วค่อยปรับโทนสี/เอฟเฟกต์ทีละช็อต</p>
            </div>
          </div>
          <div class="scene-list">${rows}</div>
        ` : `
          <div class="scan-empty">
            ${icon('i-scan')}
            <strong>ไม่พบจุดตัดฉากที่ชัดเจน</strong>
            คลิปอาจเป็นภาพต่อเนื่องยาวหรือเปลี่ยนฉากน้อยมาก<br>
            ลองเพิ่มช็อตเองด้วย ADD SHOT แล้วกำหนด IN / OUT
          </div>
        `}
      </div>
      <div class="modal-foot">
        <span class="foot-note">${scenes.length ? 'ทุกฉากเรียงตามเวลาในคลิป' : 'ไม่มีข้อมูลฉาก'}</span>
        <div class="modal-actions">
          <button class="btn btn-outline" type="button" data-modal-close>ยกเลิก</button>
          ${scenes.length ? `
            <button class="btn btn-outline" type="button" data-scene-mode="append">เพิ่มต่อท้าย</button>
            <button class="btn btn-accent" type="button" data-scene-mode="replace">แทนที่ Shot Bin</button>
          ` : ''}
        </div>
      </div>
    </div>
  `, {
    onMount: ({ close }) => {
      refs.modalRoot.querySelectorAll('[data-scene-mode]').forEach((button) => {
        button.addEventListener('click', () => {
          const additions = scenes.map((scene) => normalizeShot({
            id: uid(),
            start: scene.start,
            end: scene.end,
            color: 'none',
            effect: 'none',
            intensity: 0.62,
            overlays: { grain: false, vignette: false, letterbox: false, scanlines: false },
          }));
          if (button.dataset.sceneMode === 'replace') state.shots = additions;
          else state.shots = state.shots.concat(additions).sort((a, b) => a.start - b.start);
          state.selectedId = additions[0]?.id || state.selectedId;
          close();
          renderAll();
          if (additions[0]) seekTo(additions[0].start + 0.001, { select: false });
          scheduleSave();
          toast(`${button.dataset.sceneMode === 'replace' ? 'แทนที่ด้วย' : 'เพิ่ม'} ${additions.length} ช็อตจากฉากแล้ว`, 'success');
        });
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Export + job polling
   -------------------------------------------------------------------------- */

let jobPollTimer = null;
let jobElapsedTimer = null;
let jobStartedAt = 0;

function stopJobPolling() {
  if (jobPollTimer) {
    clearTimeout(jobPollTimer);
    jobPollTimer = null;
  }
  if (jobElapsedTimer) {
    clearInterval(jobElapsedTimer);
    jobElapsedTimer = null;
  }
}

function resetJobPanel() {
  refs.jobPanel.classList.remove('is-error');
  refs.jobError.classList.add('is-hidden');
  refs.jobError.textContent = '';
  refs.downloadBtn.classList.add('is-hidden');
  refs.jobBackBtn.classList.add('is-hidden');
  refs.jobRetryBtn.classList.add('is-hidden');
  refs.jobStateLabel.textContent = 'STARTING';
  refs.jobPercent.textContent = '0';
  refs.jobProgressBar.style.width = '0%';
  refs.jobTitle.textContent = 'กำลังเตรียมเรนเดอร์…';
  refs.jobMessage.textContent = 'ตรวจสอบช็อตและส่งงานเข้าคิวในเครื่อง';
  refs.jobShots.textContent = `0 / ${state.shots.length} SHOTS`;
  refs.jobSize.textContent = 'LOCAL RENDER';
  refs.jobElapsed.textContent = '00:00';
}

function hideJobPanel() {
  state.jobActive = false;
  state.job = null;
  stopJobPolling();
  refs.jobPanel.classList.add('is-hidden');
  refs.exportForm.classList.remove('is-hidden');
  updateExportSummary();
}

function showJobError(message) {
  state.jobActive = false;
  stopJobPolling();
  refs.exportForm.classList.add('is-hidden');
  refs.jobPanel.classList.remove('is-hidden');
  refs.jobPanel.classList.add('is-error');
  refs.jobStateLabel.textContent = 'ERROR';
  refs.jobTitle.textContent = 'เรนเดอร์ไม่สำเร็จ';
  refs.jobMessage.textContent = 'ลองอีกครั้ง หรือกลับไปตรวจสอบช็อต';
  refs.jobPercent.textContent = '0';
  refs.jobProgressBar.style.width = '0%';
  refs.jobError.textContent = message || 'ไม่ทราบสาเหตุ';
  refs.jobError.classList.remove('is-hidden');
  refs.downloadBtn.classList.add('is-hidden');
  refs.jobBackBtn.classList.remove('is-hidden');
  refs.jobRetryBtn.classList.remove('is-hidden');
  refs.jobSize.textContent = 'FAILED';
}

async function startExport() {
  if (!state.video) {
    toast('อัปโหลดคลิปก่อน export', 'warning');
    return;
  }
  if (state.jobActive) {
    toast('กำลังเรนเดอร์งานเดิมอยู่', 'warning');
    return;
  }
  if (!state.shots.length) {
    toast('ยังไม่มีช็อต — เพิ่มช็อตก่อน render', 'warning');
    return;
  }

  const projectName = state.projectName.trim().slice(0, 80) || 'first_blood_highlight';
  state.projectName = projectName;
  refs.projectNameInput.value = projectName;

  const payload = {
    videoId: state.video.id,
    projectName,
    killMarkers: state.killMarkers.map((marker) => Math.round(marker.time * 1000) / 1000),
    shots: state.shots.map((shot) => ({
      start: Math.round(shot.start * 1000) / 1000,
      end: Math.round(shot.end * 1000) / 1000,
      speed: Math.round(shotSpeed(shot) * 1000) / 1000,
      color: shot.color,
      effect: shot.effect,
      intensity: shot.intensity,
      overlays: { ...shot.overlays },
    })),
    settings: {
      aspect: state.settings.aspect,
      fps: Number(state.settings.fps) >= 60 ? 60 : 30,
      quality: state.settings.quality,
      transition: state.settings.transition,
      mode: state.settings.mode,
      audioBoost: !!state.settings.audioBoost,
      killStyle: state.settings.killStyle,
    },
    music: state.music ? {
      id: state.music.id,
      volume: Math.round(state.music.volume * 1000) / 1000,
      mode: state.music.mode,
    } : null,
  };

  state.jobActive = true;
  refs.exportForm.classList.add('is-hidden');
  refs.jobPanel.classList.remove('is-hidden');
  resetJobPanel();
  updateExportSummary();

  try {
    const data = await postJSON('/api/export', payload);
    state.job = data.job;
    beginJobPolling(data.job.id);
    updateJobPanel(data.job);
  } catch (error) {
    showJobError(error.message);
  }
}

function beginJobPolling(jobId) {
  stopJobPolling();
  state.jobActive = true;
  jobStartedAt = Date.now();
  refs.jobElapsed.textContent = '00:00';
  jobElapsedTimer = setInterval(() => {
    if (!state.jobActive) return;
    const seconds = Math.max(0, Math.floor((Date.now() - jobStartedAt) / 1000));
    refs.jobElapsed.textContent = `${pad2(Math.floor(seconds / 60))}:${pad2(seconds % 60)}`;
  }, 1000);

  const poll = async () => {
    if (!state.jobActive) return;
    try {
      const data = await api(`/api/jobs/${jobId}`);
      state.job = data.job;
      updateJobPanel(data.job);
      if (data.job.status === 'done' || data.job.status === 'error') {
        if (data.job.status === 'error') showJobError(data.job.error || data.job.message);
        else {
          state.jobActive = false;
          stopJobPolling();
          if (refs.jobElapsed) {
            const seconds = Math.max(0, Math.round(Number(data.job.elapsed) || 0));
            refs.jobElapsed.textContent = `${pad2(Math.floor(seconds / 60))}:${pad2(seconds % 60)}`;
          }
        }
        return;
      }
      jobPollTimer = setTimeout(poll, 900);
    } catch (error) {
      if (!state.jobActive) return;
      jobPollTimer = setTimeout(poll, 1600);
    }
  };
  poll();
}

function updateJobPanel(job) {
  const progress = clamp(Number(job.progress) || 0, 0, 100);
  refs.jobPercent.textContent = String(Math.round(progress));
  refs.jobProgressBar.style.width = `${progress}%`;
  const stage = String(job.stage || job.status || 'processing').toUpperCase();
  refs.jobStateLabel.textContent = job.status === 'done' ? 'COMPLETE' : stage;
  if (job.message) refs.jobMessage.textContent = job.message;
  if (job.shotsTotal) {
    refs.jobShots.textContent = `${job.shotsDone || 0} / ${job.shotsTotal} SHOTS`;
  }

  if (job.status === 'done') {
    state.jobActive = false;
    state.job = job;
    refs.jobPanel.classList.remove('is-error');
    refs.jobTitle.textContent = 'ไฮไลท์พร้อมแล้ว';
    refs.jobMessage.textContent = job.message || 'เรนเดอร์เสร็จแล้ว พร้อมดาวน์โหลด';
    refs.jobSize.textContent = job.fileSize ? formatBytes(job.fileSize) : 'LOCAL FILE';
    refs.downloadBtn.classList.remove('is-hidden');
    refs.jobBackBtn.classList.remove('is-hidden');
    refs.jobRetryBtn.classList.add('is-hidden');
    refs.jobError.classList.add('is-hidden');
    if (!refs.downloadBtn.dataset.ready) {
      refs.downloadBtn.dataset.ready = '1';
      toast('เรนเดอร์เสร็จแล้ว — ดาวน์โหลดได้เลย', 'success', 5000);
    }
  } else if (job.status === 'error') {
    showJobError(job.error || job.message || 'เรนเดอร์ไม่สำเร็จ');
  } else {
    refs.jobTitle.textContent = 'กำลังเรนเดอร์…';
    refs.downloadBtn.classList.add('is-hidden');
    refs.jobBackBtn.classList.add('is-hidden');
    refs.jobRetryBtn.classList.add('is-hidden');
  }
  updateExportSummary();
}

function downloadJob() {
  const job = state.job;
  if (!job?.outputUrl) {
    toast('ยังไม่มีไฟล์ให้ดาวน์โหลด', 'warning');
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = job.outputUrl;
  anchor.download = job.outputName || 'first_blood_highlight.mp4';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/* --------------------------------------------------------------------------
   Misc actions: loop, mute, help, project
   -------------------------------------------------------------------------- */

function toggleLoop() {
  state.loopShot = !state.loopShot;
  refs.loopBtn.classList.toggle('is-active', state.loopShot);
  toast(state.loopShot ? 'เล่นวนช็อตที่เลือก' : 'เล่นต่อเนื่องทั้งคลิป', 'info', 1800);
}

function syncMuteUI() {
  const transport = refs.playBtn.closest('.transport');
  if (transport) transport.classList.toggle('is-muted', state.muted);
  refs.video.muted = state.muted;
}

function toggleMute() {
  state.muted = !state.muted;
  syncMuteUI();
  toast(state.muted ? 'ปิดเสียงพรีวิว' : 'เปิดเสียงพรีวิว', 'info', 1600);
}

function openHelpModal() {
  openModal(`
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Help">
      <div class="modal-head">
        <div>
          <span class="modal-kicker">FIELD MANUAL / V1.1</span>
          <h2>ตัดไฮไลท์ให้จบใน 4 ขั้น</h2>
          <p>ทุกอย่างทำงานในเครื่องคุณ — คลิปไม่ถูกส่งขึ้นคลาวด์ และไฟล์ export ไม่มี watermark</p>
        </div>
        <button class="modal-close" type="button" data-modal-close aria-label="ปิด">${icon('i-close')}</button>
      </div>
      <div class="modal-body">
        <div class="help-grid">
          <div class="help-section">
            <h3>WORKFLOW</h3>
            <div class="help-steps">
              <div class="help-step"><span>01</span><div><strong>INGEST</strong><p>ลากคลิปมาวาง หรือกด SELECT FOOTAGE รองรับ MP4 / MOV / MKV / WEBM สูงสุด 6 GB</p></div></div>
              <div class="help-step"><span>02</span><div><strong>FIND</strong><p>AUTO HIGHLIGHT สแกนจังหวะพีคจากเสียง หรือ AUTO SCENE SPLIT ซอยตามการเปลี่ยนฉาก</p></div></div>
              <div class="help-step"><span>03</span><div><strong>FORGE</strong><p>เลือกช็อต ปรับโทนสี เอฟเฟกต์ สโลว์/เร่งความเร็ว แล้วกด MARK KILL ตอนตีตายเพื่อปั๊มตรา KILL STAMP</p></div></div>
              <div class="help-step"><span>04</span><div><strong>DELIVER</strong><p>ใส่เพลงประกอบ เลือก 9:16 / 4:5 / 1:1 / 16:9 แล้ว render เป็นไฟล์เดียวหรือแยกช็อตใน ZIP</p></div></div>
            </div>
            <div class="help-tip"><b>KILL STAMP</b> ใช้มาร์คตามเวลาต้นฉบับ จึงขึ้นตรงจุดเดิมทั้งในพรีวิวและไฟล์จริง และเลือกได้ 3 ตรา — เพลงจะวนอัตโนมัติให้พอดีความยาวคลิป</div>
          </div>
          <div class="help-section">
            <h3>KEYBOARD</h3>
            <div class="shortcut-list">
              <div class="shortcut-row"><span>เล่น / หยุด</span><kbd>SPACE</kbd></div>
              <div class="shortcut-row"><span>ปั๊ม KILL STAMP</span><kbd>K</kbd></div>
              <div class="shortcut-row"><span>ตั้งจุด IN</span><kbd>I</kbd></div>
              <div class="shortcut-row"><span>ตั้งจุด OUT</span><kbd>O</kbd></div>
              <div class="shortcut-row"><span>แยกช็อตที่ playhead</span><kbd>S</kbd></div>
              <div class="shortcut-row"><span>ถอย / เดิน 1 เฟรม</span><kbd>← →</kbd></div>
              <div class="shortcut-row"><span>เล่นวนช็อต</span><kbd>L</kbd></div>
              <div class="shortcut-row"><span>สโลว์ / เร่งความเร็วช็อต</span><kbd>[ ]</kbd></div>
              <div class="shortcut-row"><span>ปิด / เปิดเสียง</span><kbd>M</kbd></div>
              <div class="shortcut-row"><span>ลบช็อตที่เลือก</span><kbd>DEL</kbd></div>
            </div>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <span class="foot-note">LOCAL-FIRST · FFMPEG INSIDE · NO WATERMARK</span>
        <div class="modal-actions">
          <button class="btn btn-bone" type="button" data-modal-close>เข้าใจแล้ว</button>
        </div>
      </div>
    </div>
  `);
}

async function intakeFile(file) {
  const problem = validateFile(file);
  if (problem) {
    toast(problem, 'warning');
    return;
  }
  if (state.jobActive) {
    toast('กำลังเรนเดอร์อยู่ — รอให้เสร็จก่อนนำเข้าคลิปใหม่', 'warning');
    return;
  }
  if (state.isEditorOpen && state.video) {
    const ok = await confirmDialog({
      kicker: 'NEW FOOTAGE',
      title: 'นำเข้าคลิปใหม่?',
      message: 'จะเริ่มโปรเจกต์ใหม่จากคลิปนี้ — โปรเจกต์ปัจจุบันถูกบันทึกไว้ให้ทำต่อจากหน้าแรกแล้ว',
      confirmLabel: 'นำเข้าและเริ่มใหม่',
    });
    if (!ok) return;
  }
  uploadFile(file);
}

function goHome() {
  if (state.jobActive) {
    toast('กำลังเรนเดอร์อยู่ — รอให้เสร็จก่อนกลับหน้าแรก', 'warning');
    return;
  }
  showLanding();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function newProject() {
  if (state.jobActive) {
    toast('กำลังเรนเดอร์อยู่ — รอให้เสร็จก่อนเริ่มโปรเจกต์ใหม่', 'warning');
    return;
  }
  const ok = await confirmDialog({
    kicker: 'NEW CUT',
    title: 'เริ่มโปรเจกต์ใหม่?',
    message: 'โปรเจกต์ปัจจุบันถูกบันทึกไว้ให้ทำต่อจากหน้าแรก — เลือกคลิปใหม่เพื่อเริ่มตัด',
    confirmLabel: 'เลือกคลิปใหม่',
  });
  if (!ok) return;
  showLanding();
  setTimeout(pickFile, 180);
}

/* --------------------------------------------------------------------------
   Timeline interaction helpers
   -------------------------------------------------------------------------- */

function timelineTimeFromX(clientX) {
  const rect = refs.tlBody.getBoundingClientRect();
  const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
  return ratio * (state.video?.duration || 0);
}

function updateTrimDom(shot) {
  const bar = refs.tlShots.querySelector(`[data-tl-shot="${shot.id}"]`);
  if (bar) {
    const duration = state.video?.duration || 1;
    bar.style.left = `${clamp((shot.start / duration) * 100, 0, 100)}%`;
    bar.style.width = `${Math.max(0.35, ((shot.end - shot.start) / duration) * 100)}%`;
    bar.title = `SHOT ${pad2(shotNumber(shot))} · ${formatClock(shot.start)} – ${formatClock(shot.end)}`;
  }
  const card = refs.shotList.querySelector(`[data-shot-id="${shot.id}"]`);
  if (card) {
    const times = card.querySelector('.shot-times');
    if (times) times.textContent = `${formatClock(shot.start)} → ${formatClock(shot.end)}`;
    const durationLabel = card.querySelector('.shot-duration');
    if (durationLabel) durationLabel.textContent = `${shotOutputDuration(shot).toFixed(1)}s`;
  }
  updateTimeReadout();
  updateExportSummary();
}

function bindTimelineEvents() {
  refs.tlBody.addEventListener('pointerdown', (event) => {
    if (!state.video) return;
    const kill = event.target.closest('.tl-kill-marker');
    if (kill) return;
    event.preventDefault();
    const handle = event.target.closest('.tl-shot-handle');
    const bar = event.target.closest('.tl-shot');

    try { refs.tlBody.setPointerCapture(event.pointerId); } catch { /* noop */ }

    if (handle && bar) {
      const shot = state.shots.find((entry) => entry.id === bar.dataset.tlShot);
      if (!shot) return;
      state.selectedId = shot.id;
      updateSelectionUI();
      renderStyleControls();
      pauseVideo();
      state.trimDrag = {
        shotId: shot.id,
        edge: handle.dataset.handle === 'start' ? 'start' : 'end',
        pointerId: event.pointerId,
      };
      return;
    }

    if (bar) {
      const shotId = bar.dataset.tlShot;
      if (shotId && shotId !== state.selectedId) {
        state.selectedId = shotId;
        updateSelectionUI();
        renderStyleControls();
      }
    }
    state.scrubDrag = { pointerId: event.pointerId };
    seekTo(timelineTimeFromX(event.clientX), { select: !bar });
  });

  refs.tlBody.addEventListener('pointermove', (event) => {
    if (!state.video) return;
    const time = timelineTimeFromX(event.clientX);
    const rect = refs.tlBody.getBoundingClientRect();
    refs.tlHoverTime.textContent = formatClock(time);
    refs.tlHoverTime.style.left = `${clamp(event.clientX - rect.left, 24, rect.width - 24)}px`;
    refs.tlHoverTime.classList.add('is-visible');

    if (state.trimDrag) {
      const shot = state.shots.find((entry) => entry.id === state.trimDrag.shotId);
      if (!shot) return;
      const minimum = 0.22;
      if (state.trimDrag.edge === 'start') {
        shot.start = Math.round(clamp(time, 0, shot.end - minimum) * 1000) / 1000;
      } else {
        shot.end = Math.round(clamp(time, shot.start + minimum, state.video.duration) * 1000) / 1000;
      }
      updateTrimDom(shot);
      seekTo(time, { select: false });
      return;
    }

    if (state.scrubDrag) {
      seekTo(time, { select: true });
    }
  });

  const finishDrag = (event) => {
    const wasTrimming = !!state.trimDrag;
    state.trimDrag = null;
    state.scrubDrag = null;
    try { refs.tlBody.releasePointerCapture(event.pointerId); } catch { /* noop */ }
    if (wasTrimming) {
      renderShotList();
      renderTimelineShots();
      renderKillMarkers();
      renderStyleControls();
      updateExportSummary();
      updateFrameUI();
      scheduleSave();
    }
  };
  refs.tlBody.addEventListener('pointerup', finishDrag);
  refs.tlBody.addEventListener('pointercancel', finishDrag);
  refs.tlBody.addEventListener('pointerleave', () => {
    if (!state.scrubDrag && !state.trimDrag) refs.tlHoverTime.classList.remove('is-visible');
  });

  refs.tlKills.addEventListener('click', (event) => {
    const button = event.target.closest('[data-kill-id]');
    if (!button) return;
    event.stopPropagation();
    jumpToKill(button.dataset.killId);
  });
}

/* --------------------------------------------------------------------------
   Event binding
   -------------------------------------------------------------------------- */

function hasDraggedFiles(event) {
  const types = event.dataTransfer?.types;
  return !!types && Array.from(types).includes('Files');
}

function bindEvents() {
  // Landing / upload ------------------------------------------------------
  refs.heroPickBtn.addEventListener('click', pickFile);
  refs.pickBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    pickFile();
  });
  refs.dropzone.addEventListener('click', pickFile);
  refs.dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pickFile();
    }
  });
  refs.fileInput.addEventListener('change', () => {
    const file = refs.fileInput.files?.[0];
    if (file) intakeFile(file);
  });
  refs.resumeBtn.addEventListener('click', resumeProject);
  refs.cancelUploadBtn.addEventListener('click', cancelUpload);
  refs.uploadOverlay.addEventListener('click', (event) => {
    if (event.target === refs.uploadOverlay) cancelUpload();
  });
  refs.busyOverlay.addEventListener('click', (event) => {
    if (event.target === refs.busyOverlay && !refs.busyCancelBtn.classList.contains('is-hidden')) hideBusy();
  });

  // Drag & drop everywhere ------------------------------------------------
  let dragDepth = 0;
  document.addEventListener('dragenter', (event) => {
    if (!hasDraggedFiles(event)) return;
    dragDepth += 1;
    refs.globalDrop.classList.remove('is-hidden');
  });
  document.addEventListener('dragover', (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (event) => {
    if (!hasDraggedFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) refs.globalDrop.classList.add('is-hidden');
    if (event.target === refs.dropzone) refs.dropzone.classList.remove('is-dragover');
  });
  document.addEventListener('drop', (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    refs.globalDrop.classList.add('is-hidden');
    refs.dropzone.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) intakeFile(file);
  });
  refs.dropzone.addEventListener('dragover', () => refs.dropzone.classList.add('is-dragover'));

  // Top bar ---------------------------------------------------------------
  refs.brandHome.addEventListener('click', goHome);
  refs.newProjectBtn.addEventListener('click', newProject);
  refs.helpBtn.addEventListener('click', openHelpModal);
  refs.topExportBtn.addEventListener('click', () => {
    switchTab('export');
    document.querySelector('.inspector-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
  });
  refs.projectNameInput.addEventListener('input', () => {
    state.projectName = refs.projectNameInput.value.slice(0, 80);
    document.title = `${state.projectName || 'untitled'} — FIRST BLOOD`;
    scheduleSave();
  });
  refs.projectNameInput.addEventListener('blur', () => {
    if (!refs.projectNameInput.value.trim()) {
      refs.projectNameInput.value = 'untitled_highlight';
      state.projectName = 'untitled_highlight';
      saveProjectNow();
    }
  });

  // Shot bin --------------------------------------------------------------
  refs.addShotBtn.addEventListener('click', addShot);
  refs.clearShotsBtn.addEventListener('click', clearShots);
  refs.scanBtn.addEventListener('click', scanHighlights);
  refs.sceneBtn.addEventListener('click', detectScenes);
  refs.killCutBtn.addEventListener('click', scanKillCuts);

  refs.shotList.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]');
    const card = event.target.closest('.shot-card');
    if (action) {
      event.stopPropagation();
      const kind = action.dataset.action;
      if (kind === 'delete') {
        deleteShot(action.dataset.id || card?.dataset.shotId);
        return;
      }
      if (kind === 'duplicate') {
        duplicateShot(action.dataset.id || card?.dataset.shotId);
        return;
      }
      if (kind === 'add-shot') {
        addShot();
        return;
      }
      if (kind === 'drag') return;
    }
    const cardId = event.target.closest('.shot-card')?.dataset.shotId;
    if (cardId) selectShot(cardId, { seek: true });
  });

  let dragShotId = null;
  refs.shotList.addEventListener('dragstart', (event) => {
    const card = event.target.closest('.shot-card');
    if (!card) return;
    dragShotId = card.dataset.shotId;
    state.dragShotId = dragShotId;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', dragShotId);
    }
    requestAnimationFrame(() => card.classList.add('is-dragging'));
  });
  refs.shotList.addEventListener('dragover', (event) => {
    if (!dragShotId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    $$('.shot-card', refs.shotList).forEach((card) => {
      card.classList.toggle('is-drop-target', card.dataset.shotId !== dragShotId && isInside(event, card));
    });
  });
  refs.shotList.addEventListener('drop', (event) => {
    event.preventDefault();
    const targetCard = event.target.closest('.shot-card');
    if (!dragShotId || !targetCard || targetCard.dataset.shotId === dragShotId) {
      cleanupShotDrag();
      return;
    }
    const from = state.shots.findIndex((shot) => shot.id === dragShotId);
    const to = state.shots.findIndex((shot) => shot.id === targetCard.dataset.shotId);
    if (from < 0 || to < 0) {
      cleanupShotDrag();
      return;
    }
    const [moved] = state.shots.splice(from, 1);
    state.shots.splice(to, 0, moved);
    cleanupShotDrag();
    renderShotList();
    renderTimelineShots();
    renderKillMarkers();
    scheduleSave();
  });
  refs.shotList.addEventListener('dragend', cleanupShotDrag);

  function isInside(event, element) {
    const rect = element.getBoundingClientRect();
    return event.clientY < rect.top + rect.height / 2;
  }
  function cleanupShotDrag() {
    dragShotId = null;
    state.dragShotId = null;
    $$('.shot-card', refs.shotList).forEach((card) => {
      card.classList.remove('is-dragging', 'is-drop-target');
    });
  }

  // Transport -------------------------------------------------------------
  refs.playBtn.addEventListener('click', togglePlay);
  refs.bigPlayBtn.addEventListener('click', togglePlay);
  refs.video.addEventListener('click', togglePlay);
  refs.prevShotBtn.addEventListener('click', () => jumpShot(-1));
  refs.nextShotBtn.addEventListener('click', () => jumpShot(1));
  refs.stepBackBtn.addEventListener('click', () => stepFrame(-1));
  refs.stepFwdBtn.addEventListener('click', () => stepFrame(1));
  refs.loopBtn.addEventListener('click', toggleLoop);
  refs.muteBtn.addEventListener('click', toggleMute);
  refs.markInBtn.addEventListener('click', setInPoint);
  refs.markOutBtn.addEventListener('click', setOutPoint);
  refs.splitBtn.addEventListener('click', splitAtPlayhead);

  // Inspector tabs + look controls ---------------------------------------
  refs.inspectorTabs.forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
  refs.gradeGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-grade]');
    if (card) setShotGrade(card.dataset.grade);
  });
  refs.fxGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-fx]');
    if (card) setShotEffect(card.dataset.fx);
  });
  refs.speedGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-speed]');
    if (card) setShotSpeed(Number(card.dataset.speed));
  });
  refs.overlayToggles.addEventListener('change', (event) => {
    const input = event.target.closest('input[data-overlay]');
    if (input) setShotOverlay(input.dataset.overlay, input.checked);
  });
  refs.strengthRange.addEventListener('input', () => setShotStrength(refs.strengthRange.value));
  refs.resetStyleBtn.addEventListener('click', resetShotStyle);
  refs.applyAllBtn.addEventListener('click', applyStyleToAll);
  refs.killStyleGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-kill-style]');
    if (card) setKillStyle(card.dataset.killStyle);
  });
  refs.addKillBtn.addEventListener('click', markKillAtPlayhead);
  refs.addKillInlineBtn.addEventListener('click', markKillAtPlayhead);
  refs.killMarkerList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-kill-action]');
    if (!button) return;
    if (button.dataset.killAction === 'delete') deleteKillMarker(button.dataset.id);
    else jumpToKill(button.dataset.id);
  });

  // Export controls -------------------------------------------------------
  refs.aspectGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-aspect]');
    if (!card) return;
    state.settings.aspect = card.dataset.aspect;
    renderAspectUI();
    scheduleSave();
  });
  refs.fpsSegment.addEventListener('click', (event) => {
    const button = event.target.closest('[data-value]');
    if (!button) return;
    state.settings.fps = Number(button.dataset.value) >= 60 ? 60 : 30;
    renderAspectUI();
    scheduleSave();
  });
  refs.qualitySegment.addEventListener('click', (event) => {
    const button = event.target.closest('[data-value]');
    if (!button) return;
    state.settings.quality = button.dataset.value === 'high' ? 'high' : 'balanced';
    renderAspectUI();
    updateExportSummary();
    scheduleSave();
  });
  refs.transitionSegment.addEventListener('click', (event) => {
    const button = event.target.closest('[data-value]');
    if (!button) return;
    state.settings.transition = ['cut', 'flash', 'fade'].includes(button.dataset.value) ? button.dataset.value : 'cut';
    renderAspectUI();
    scheduleSave();
  });
  refs.audioBoostToggle.addEventListener('change', () => {
    state.settings.audioBoost = refs.audioBoostToggle.checked;
    scheduleSave();
  });
  refs.musicAddBtn.addEventListener('click', pickMusic);
  refs.musicSwapBtn.addEventListener('click', pickMusic);
  refs.musicInput.addEventListener('change', () => {
    const file = refs.musicInput.files?.[0];
    if (file) uploadMusic(file);
  });
  refs.musicPreviewBtn.addEventListener('click', toggleMusicPreview);
  refs.musicRemoveBtn.addEventListener('click', removeMusic);
  refs.musicVolumeRange.addEventListener('input', () => setMusicVolume(refs.musicVolumeRange.value));
  refs.musicModeSegment.addEventListener('click', (event) => {
    const button = event.target.closest('[data-music-mode]');
    if (button) setMusicMode(button.dataset.musicMode);
  });
  refs.deliveryOptions.addEventListener('click', (event) => {
    const card = event.target.closest('[data-mode]');
    if (!card) return;
    state.settings.mode = card.dataset.mode === 'separate' ? 'separate' : 'combined';
    renderAspectUI();
    updateExportSummary();
    if (state.music) renderMusicUI();
    scheduleSave();
  });
  refs.exportBtn.addEventListener('click', startExport);
  refs.downloadBtn.addEventListener('click', downloadJob);
  refs.jobBackBtn.addEventListener('click', () => {
    hideJobPanel();
    switchTab('export');
  });
  refs.jobRetryBtn.addEventListener('click', () => {
    hideJobPanel();
    startExport();
  });

  // Video events ----------------------------------------------------------
  refs.video.addEventListener('play', () => {
    syncPlayState();
    startFrameLoop();
  });
  refs.video.addEventListener('pause', () => {
    stopFrameLoop();
    syncPlayState();
    updateFrameUI();
  });
  refs.video.addEventListener('timeupdate', () => {
    if (refs.video.paused) updateFrameUI();
  });
  refs.video.addEventListener('seeked', updateFrameUI);
  refs.video.addEventListener('loadedmetadata', () => {
    if (state.video) {
      refs.durationLabel.textContent = formatClock(state.video.duration);
      refs.timelineDuration.textContent = formatClock(state.video.duration);
    }
    updateTimeReadout();
  });
  refs.video.addEventListener('ended', () => {
    stopFrameLoop();
    syncPlayState();
    updateFrameUI();
  });
  refs.video.addEventListener('error', () => {
    if (state.video) toast('เล่นพรีวิวไม่ได้ — ไฟล์อาจเสียหรือ codec ไม่รองรับ', 'warning', 5000);
  });

  // Timeline --------------------------------------------------------------
  bindTimelineEvents();

  // Keyboard --------------------------------------------------------------
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.modalOpen) {
      refs.modalRoot.querySelector('[data-modal-close]')?.click();
      return;
    }
    if (isEditableElement(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!state.isEditorOpen || state.modalOpen || state.busy) return;

    if (event.code === 'Space') {
      event.preventDefault();
      togglePlay();
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'k') {
      event.preventDefault();
      markKillAtPlayhead();
    } else if (key === 'i') {
      setInPoint();
    } else if (key === 'o') {
      setOutPoint();
    } else if (key === 's') {
      splitAtPlayhead();
    } else if (key === 'l') {
      toggleLoop();
    } else if (key === 'm') {
      toggleMute();
    } else if (event.code === 'BracketLeft' || event.key === '[' || event.key === '{') {
      event.preventDefault();
      cycleShotSpeed(-1);
    } else if (event.code === 'BracketRight' || event.key === ']' || event.key === '}') {
      event.preventDefault();
      cycleShotSpeed(1);
    } else if (key === 'delete' || key === 'backspace') {
      if (state.selectedId) {
        event.preventDefault();
        deleteShot(state.selectedId);
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepFrame(event.shiftKey ? -10 : -1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepFrame(event.shiftKey ? 10 : 1);
    } else if (key === 'home') {
      event.preventDefault();
      seekTo(0);
    } else if (key === 'end') {
      event.preventDefault();
      seekTo((state.video?.duration || 0) - 0.05);
    }
  });

  // Responsive canvas / preview ------------------------------------------
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      sizePreview();
      renderRuler();
      drawWaveform();
      drawFilmstrip();
    });
    observer.observe(refs.stage);
    observer.observe(refs.tlBody);
  }
  window.addEventListener('resize', () => {
    sizePreview();
    renderRuler();
    drawWaveform();
    drawFilmstrip();
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.jobActive) {
      event.preventDefault();
      event.returnValue = 'กำลังเรนเดอร์อยู่ — ออกตอนนี้งานจะไม่เสร็จ';
    }
  });
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

function init() {
  bindEvents();
  syncMuteUI();
  checkEngine();
  checkSavedProject();
}

init();





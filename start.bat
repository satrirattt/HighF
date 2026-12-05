@echo off
chcp 65001 >nul
title FIRST BLOOD - Highlight Forge
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python not found in PATH. Install Python 3.10+ first.
  echo         https://www.python.org/downloads/
  pause
  exit /b 1
)

if not exist "bin\ffmpeg.exe" (
  echo [ERROR] bin\ffmpeg.exe is missing. Put the FFmpeg binary in the bin folder.
  pause
  exit /b 1
)

python -c "import flask" >nul 2>nul
if errorlevel 1 (
  echo [SETUP] Installing dependencies...
  python -m pip install -r requirements.txt
  if errorlevel 1 (
    echo [ERROR] pip install failed. Run: python -m pip install -r requirements.txt
    pause
    exit /b 1
  )
)

echo.
echo   Starting FIRST BLOOD Highlight Forge...
echo   Close this window or press Ctrl+C to stop.
echo.
python app.py
if errorlevel 1 pause

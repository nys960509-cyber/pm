@echo off
setlocal
cd /d "%~dp0.."
docker compose up --build -d --wait
if errorlevel 1 exit /b %errorlevel%
if not defined PM_PORT set "PM_PORT=8000"
echo Project Management MVP is running at http://localhost:%PM_PORT%

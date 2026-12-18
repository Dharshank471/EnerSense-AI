@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto missing
if not exist "frontend\dist\index.html" goto missing
echo Open http://127.0.0.1:8080/app once startup completes. Press Ctrl+C to stop.
".venv\Scripts\python.exe" -m uvicorn backend.app.deploy:app --host 127.0.0.1 --port 8080 --workers 1 --no-proxy-headers --no-access-log
exit /b %errorlevel%
:missing
echo Run setup.bat to install the dependencies and build the frontend.
exit /b 1

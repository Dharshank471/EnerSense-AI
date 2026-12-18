@echo off
cd /d "%~dp0"
where python >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing
if not exist ".venv\Scripts\python.exe" python -m venv .venv
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto missing
".venv\Scripts\python.exe" -m scripts.bootstrap || exit /b 1
call npm.cmd --prefix frontend ci || goto missing
call npm.cmd --prefix frontend run build || goto missing
exit /b 0
:missing
echo Setup failed. Check Python 3.13, Node 24, npm and network access.
exit /b 1

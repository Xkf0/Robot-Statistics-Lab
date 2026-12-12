@echo off
cd /d "%~dp0"
where python >nul 2>&1
if errorlevel 1 (
  echo Python 3.10-3.13 is required. Install Python and add it to PATH.
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe (
  python -m venv .venv
  if errorlevel 1 goto failed
)
.venv\Scripts\python.exe -c "import numpy,scipy,statsmodels,mistune" >nul 2>&1
if errorlevel 1 (
  .venv\Scripts\python.exe -m pip install -r requirements.txt
  if errorlevel 1 goto failed
)
start "" "http://127.0.0.1:8765"
.venv\Scripts\python.exe server.py
pause
exit /b 0
:failed
echo Setup failed. Check Python version and network access.
pause
exit /b 1

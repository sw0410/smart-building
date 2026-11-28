@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python tools\node_console.py --simulate --demo
) else (
  py -3 tools\node_console.py --simulate --demo
)
pause

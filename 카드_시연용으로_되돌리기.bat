@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  === 카드 시연용으로 되돌리기 (카드로만 열림) ===
echo  먼저 gateway\config.py 의 ACCESS_ALLOWED_UIDS 에 카드 UID를 넣고 저장하세요.
echo  Thonny와 웹의 A 연결은 꺼 주세요.
echo.
set PORT=COM6
set /p PORT=A 보드 포트 (그냥 Enter = COM6): 
where python >nul 2>nul && (set PY=python) || (set PY=py -3)
%PY% -m pip install -q mpremote
%PY% tools\upload_gateway.py --port %PORT%
pause

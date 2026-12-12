@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  === 키패드(ZRX-543)로 잠금 풀기 설정 ===
echo  Thonny는 먼저 꺼 주세요. 웹에서 A 연결도 끊어 주세요.
echo  키패드 선 7개는 docs\wiring\A-keypad.png 그림대로 꽂혀 있어야 해요.
echo.
set PORT=COM6
set /p PORT=A 보드 포트 (그냥 Enter = COM6): 
where python >nul 2>nul && (set PY=python) || (set PY=py -3)
%PY% -m pip install -q mpremote
echo.
echo  [1/3] A에 코드 올리는 중...
%PY% tools\upload_gateway.py --port %PORT%
if errorlevel 1 (
  echo  업로드 실패: Thonny가 켜져 있거나 포트가 다를 수 있어요.
  pause
  exit /b 1
)
timeout /t 3 >nul
echo.
echo  [2/3] 키 위치 학습: 화면에 나오는 키를 키패드에서 하나씩 눌렀다 떼세요.
%PY% -m mpremote connect %PORT% run tools\calibrate_keypad.py
%PY% -m mpremote connect %PORT% reset
echo.
echo  [3/3] 웹을 켭니다. 이 창은 끝날 때까지 켜 두세요.
echo  Chrome에서 A 보드 연결 - %PORT% 를 고른 뒤, 키패드로 1234 * 를 누르면 열려요. # 는 다시 잠금.
%PY% tools\run_access_web.py
pause

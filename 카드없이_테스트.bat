@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  === 카드 없이 테스트 (A가 늘 열린 상태) ===
echo  Thonny는 먼저 꺼 주세요. 웹에서 A 연결도 끊어 주세요.
echo.
set PORT=COM6
set /p PORT=A 보드 포트 (그냥 Enter = COM6): 
where python >nul 2>nul && (set PY=python) || (set PY=py -3)
%PY% -m pip install -q mpremote
%PY% tools\upload_gateway.py --port %PORT% --test-open
if errorlevel 1 (
  echo.
  echo  업로드 실패: Thonny가 켜져 있거나 포트가 다를 수 있어요.
  pause
  exit /b 1
)
echo.
echo  업로드 완료. 웹을 켭니다. 이 창은 테스트 끝날 때까지 켜 두세요.
echo  Chrome에서 A 보드 연결 - %PORT% 를 고르면 몇 초 뒤 '열림'이 됩니다.
%PY% tools\run_access_web.py
pause

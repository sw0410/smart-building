@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  === A·B·C 보드에 최신 코드 올리기 ===
echo  세 보드를 USB로 꽂고, Thonny와 웹의 A 연결은 꺼 주세요.
echo  포트 번호는 몰라도 돼요. 보드를 자동으로 찾아요.
echo.
set OPEN=
set /p OPEN=카드·키패드 없이 늘 열림으로 테스트할까요? (y = 예, Enter = 아니요): 
where python >nul 2>nul && (set PY=python) || (set PY=py -3)
%PY% -m pip install -q mpremote
if /i "%OPEN%"=="y" (
  %PY% tools\upload_all.py --test-open
) else (
  %PY% tools\upload_all.py
)
echo.
echo  웹을 켭니다. 이 창은 끝날 때까지 켜 두세요.
%PY% tools\run_access_web.py
pause

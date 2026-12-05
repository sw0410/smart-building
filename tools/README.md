# PC 시험·업로드 도구 · 남주현

승우 PC에서 처음 받았다면 [A 단독 시작 안내](../docs/A_START_HERE.md)와 [GPT 인계문](../docs/SEUNGWOO_GPT_HANDOFF.md)을 먼저 읽습니다.

모든 명령은 저장소 루트에서 실행합니다. Windows에서는 python3 대신 py를 사용할 수 있습니다.

```sh
python3 tools/node_console.py --simulate --demo
python3 tools/node_console.py --simulate
```

모의 콘솔: `set JAZZ 30`, `dial JAZZ 63`, `button JAZZ`, `off`, `status`, `quit`.
보드 없는 모의 실행은 외부 패키지 설치 없이 가능합니다.

실제 포트는 pyserial을 설치한 뒤 확인합니다.
`python3 tools/node_console.py --list`.
단일 B/C는 `--port 실제포트 --node JAZZ` 또는 `--node GARDEN`으로 USB_TEST합니다.

`upload_gateway.py`는 지정한 A 포트의 덮어쓸 기존 파일을 백업한 뒤 10개 Python 파일과 드라이버 라이선스를 업로드합니다. 기본 모드는 UART입니다. PC의 gateway/config.py가 장치 설정을 덮으므로 UID·PIN 설정을 원본에도 먼저 반영합니다. keypad_map.json은 보존합니다.
이 도구로 B/C에 A 코드를 올리지 마세요.

[현재 세 보드 설치·시험 안내](../docs/ABC_SETUP.md)

- `calibrate_keypad.py`: PC의 Thonny에서 열되 **A Pico MicroPython**으로 실행하여 A에 keypad_map.json을 저장합니다.
- `run_access_web.py`: **PC Local Python**으로 실행하여 같은 저장소 버전의 web을 엽니다. 보드에는 넣지 않습니다.
- `upload_gateway.py --port 실제포트 --mode UART --dry-run`: 장치 연결 없이 업로드 대상과 파일 존재를 확인합니다.

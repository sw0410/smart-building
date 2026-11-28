# PC 시험·업로드 도구 · 남주현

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

`upload_gateway.py`는 지정한 A 포트의 기존 6개 파일을 백업한 뒤 업로드합니다.
이 도구로 B/C에 A 코드를 올리지 마세요.

[상세 사용법](../docs/A_사용안내.md) · [호환 사항](../docs/A_연동안내_20261128.md)

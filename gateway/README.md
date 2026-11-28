# A 중앙 보드 · 남주현

JAZZ는 UART0(GP0/GP1), GARDEN은 UART1(GP4/GP5), 115200 baud로 연결합니다.
기본 설정은 `NODE_MODE="MOCK"`입니다. 실물 B/C 연결 시 `UART`로 전환합니다.

Pico 루트에 올릴 파일은 다음 6개입니다.
`main.py`, `config.py`, `protocol.py`, `router.py`, `mock_nodes.py`, `transport.py`.
`__init__.py`는 PC의 패키지 import용이며 보드에서는 필수가 아닙니다.

- 정상 state 기반 3초 연결 판정, USB↔UART 전달, 과거 명령 재생 없음.
- 버튼 step과 다이얼 `input/event:dial/value:0..100` 검증·전달.
- state.seq의 초기 null/0 모두 지원. SET의 seq는 비음수 정수.
- fading/done 사용. done에서 level==target 확인.
- A에는 버튼·LED 회로가 없고 빵판은 필수가 아닙니다.

[실행·배선 안내](../docs/A_사용안내.md) · [팀 연동 메모](../docs/A_연동안내_20261128.md)

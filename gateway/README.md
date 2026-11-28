# gateway/ — A 보드 중앙 통신 (담당: 주현)

넣을 파일 (작업지시서 3쪽): `main.py`, `router.py`, `mock_nodes.py`

- JAZZ → UART0 (GP0/GP1), GARDEN → UART1 (GP4/GP5), baudrate 115200
- 메시지는 `shared/protocol.md` 참고. 가변저항 `dial` 이벤트가 새로 제안됨 (node만 보고 넘기면 수정 없이 통과)

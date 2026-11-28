# nodes/common/ — B/C 공통 펌웨어 (담당: 인혜)

넣을 파일 (작업지시서 5쪽): `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py`

- 보드별 값은 `nodes/B/config.py`(JAZZ), `nodes/C/config.py`(GARDEN)에서 읽는다
- 새 제안 두 가지 (`shared/protocol.md`):
  - 가변저항 `dial` 이벤트 (GP26, 멈추면 마지막 값 꼭 전송)
  - `state`의 `phase`: 페이드 중 `fading`(0.1초마다), 도착하면 `done`
- 동작 예시: `nodes/B/sim/main.py` (Wokwi 연습 코드, 같은 형식으로 버튼·가변저항·페이드·상태 보고)

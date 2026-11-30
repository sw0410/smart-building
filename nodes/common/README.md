# nodes/common/ — B/C 공통 펌웨어 (담당: 인혜)

B(재즈바)와 C(옥상 정원)가 같은 코드를 쓰고, 보드마다 `config.py`만 다르다.

| 파일 | 하는 일 |
|---|---|
| `main.py` | 시작 코드 |
| `node_runtime.py` | `parse_line()` / `apply_set()` / `build_state()` / `main_loop()` |
| `io_devices.py` | 버튼(GP14, 디바운스), LED PWM 페이드(GP15) |
| `transport.py` | USB_TEST(PC 직접) / UART_RUN(A와 연결) 읽기·쓰기 |
| `rfid.py` | RC522 태그 읽기 (`RFID_CS`가 있을 때만), 한 번 찍으면 한 번 |
| `mfrc522.py` | RC522 드라이버 (MIT, danjperron/micropython-mfrc522 그대로) |

## 보드에 올리는 법 (Thonny)

Pico 안에 **7개 파일**을 맨 위 폴더에 저장한다.

1. 이 폴더의 `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py`, `rfid.py`, `mfrc522.py`
2. 보드에 맞는 설정 파일을 **`config.py` 이름으로**
   - B 보드: `nodes/B/config.py` (JAZZ)
   - C 보드: `nodes/C/config.py` (GARDEN)

개발 중에는 `config.py`의 `LINK_MODE = "USB_TEST"`, 통합할 때 `"UART_RUN"`으로 바꾼다.
공통 코드는 각자 고치지 않고, 수정이 필요하면 인혜에게 요청한다.

## 남은 것

- 가변저항 `dial`: 추가됨 (`DIAL_PIN`). RFID `tag`: 추가됨 (`RFID_CS`). 둘 다 설정이 없으면 꺼진다.
- 동작 예시: `nodes/B/sim/main.py` (Wokwi 연습 코드, 같은 메시지 형식)

# nodes/common/ — B/C 공통 펌웨어 (담당: 인혜)

B(트리, 노드 ID `JAZZ`)와 C(정원 조명, 노드 ID `GARDEN`)가 같은 코드를 쓰고, 보드마다 `config.py`만 다르다.
카드·키패드 인증은 **A 보드만 담당**한다. B/C는 조명과 버튼·가변저항 입력을 담당하며 RFID 리더기를 연결하지 않는다.

| 파일 | 하는 일 |
|---|---|
| `main.py` | 시작 코드 |
| `node_runtime.py` | `parse_line()` / `apply_set()` / `build_state()` / `main_loop()` |
| `io_devices.py` | 버튼(GP14, 디바운스), LED PWM 페이드(GP15), 선택적 가변저항 입력 |
| `transport.py` | USB_TEST(PC 직접) / UART_RUN(A와 연결) 읽기·쓰기 |

## 보드에 올리는 법 (Thonny)

Pico 안에 **5개 Python 파일**을 맨 위 폴더에 저장한다.

1. 이 폴더의 `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py`
2. 보드에 맞는 설정 파일을 **`config.py` 이름으로**
   - B 보드: `nodes/B/config.py` (JAZZ)
   - C 보드: `nodes/C/config.py` (GARDEN)

기본 `LINK_MODE = "UART_RUN"`은 A 보드와 UART로 연결하는 통합 모드다.
PC에서 보드 하나를 USB로 시험할 때만 `config.py`를 `LINK_MODE = "USB_TEST"`로 바꾸고, 통합 전에 `"UART_RUN"`으로 되돌린다.
통합 모드에서 USB는 전원·파일 전송용이며 `hello`/`state`는 USB Shell 대신 A로 전송된다.

이전 버전을 올렸던 B/C 보드는 Thonny에서 오래된 `rfid.py`, `mfrc522.py`, `mfrc522-LICENSE.txt`도 삭제한다.
새 파일을 복사해도 보드에 남아 있는 파일은 자동 삭제되지 않는다. 5개 파일을 모두 저장한 뒤 보드를 재시작한다.
공통 코드는 각자 고치지 않고, 수정이 필요하면 인혜에게 요청한다.

## 입력과 상태

- 버튼은 `input step`, 가변저항은 `input dial`을 A로 보낸다. A가 잠금을 확인한 뒤 보내는 `set` 명령으로 LED가 변한다.
- 가변저항은 `DIAL_PIN`으로 선택한다. B는 GP26, C는 기본 `None`(사용 안 함)이다.
- 조이스틱은 `JOY_X_PIN`, `JOY_Y_PIN`, `JOY_SW_PIN`이 있을 때만 `input joy` / `input wave`를 보낸다. C 설정에는 이 값이 없어서 동작이 바뀌지 않는다.
- 부팅 시 `hello`와 `state`, 이후 주기적인 `state` 및 밝기 변경 완료 상태를 보낸다.
- 동작 예시: `nodes/B/sim/main.py` (Wokwi 연습 코드, 같은 메시지 형식)

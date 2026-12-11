> A 카드 인증 버전: 리더기는 A에 있으며 모의 열쇠고리 `A1B2C3D4`를 임시 A 설정에만 등록합니다. 먼저 화면의 A 리더기에 태그해야 조작됩니다. B/C의 RFID 코드는 제거되었습니다. 실물 카드 등록과 배선은 [A 인계 문서](../docs/A_WIRING.md)를 보세요.

# rehearsal/ — 보드 없이 전체 리허설

웹 ⇄ A(`gateway/`) ⇄ UART ⇄ B·C(`nodes/common/` + 각 `config.py`)를 **PC에서 진짜 코드 그대로** 연결해 돌린다.
하드웨어(버튼, 가변저항, LED, UART 선)만 가짜로 바꾼다. 보드를 받기 전에 세 사람 코드가 맞물리는지 확인하는 용도.

```
브라우저 웹 ⇄ WebSocket ⇄ 허브(run.py) ⇄ A 코드 ⇄ 가짜 UART0 ⇄ B 펌웨어 (JAZZ)
                                              ⇄ 가짜 UART1 ⇄ C 펌웨어 (GARDEN)
```

## 실행

```
pip install -r rehearsal/requirements.txt
python rehearsal/run.py
```
브라우저(Chrome/Edge)에서 **http://localhost:8000/?rehearsal**

오른쪽 패널로 가짜 하드웨어를 움직인다. 판단은 전부 실제 보드 코드가 한다.

| 조작 | 실제로 일어나는 일 |
|---|---|
| 버튼 (스페이스 / G) | 펌웨어가 떨림 방지 후 `input step` → A → 웹이 다음 밝기 `set` → A → 펌웨어 페이드 → `state` |
| 가변저항 (JAZZ) | 펌웨어가 `dial` 규칙대로 보냄 → 웹은 눈의 양으로 표시 (밝기 `set` 아님) |
| 키패드 | `KEYPAD_ENABLED=False`. 화면 키패드는 꺼져 있고 등록 카드만 문을 연다 |
| 선 뽑기 | 그 보드의 UART만 끊김 → A가 3초 뒤 `link offline` → 웹 "확인 불가" |
| 재부팅 (B/C) | 펌웨어가 처음부터 다시 시작 → `hello` → LED 0부터 |
| A 재부팅 | 중앙이 다시 시작 → 잠시 두 구역 확인 불가 → 복구 |

옵션
- `--garden-dial`: 정원(C)에도 가변저항을 단 것처럼 (`DIAL_PIN=26`)
- `--web-port 8000 --ws-port 8770 --board-port 8771`: 포트 바꾸기
- `--no-web`: 웹은 따로 띄울 때

## 구성

| 파일 | 하는 일 |
|---|---|
| `run.py` | 리포 코드를 임시 폴더에 '보드에 올리듯' 복사(A는 `NODE_MODE="UART"`, B/C는 `LINK_MODE="UART_RUN"`만 바꿈), 보드 3개 실행, 선 연결, 웹 서버 |
| `boot.py` | 보드 한 대 시작. `time.ticks_ms` 등 MicroPython 함수를 채우고, A의 USB를 허브로 돌림 |
| `fake/machine.py` | 가짜 `Pin`, `PWM`, `ADC`, `UART` |

리포 코드는 바꾸지 않는다. 펌웨어를 고친 뒤 `run.py`를 다시 켜면 고친 코드로 돌아간다.
보드 코드에서 `print`하거나 오류가 나면 허브 창과 웹 기록창에 `[JAZZ] ...`처럼 보인다.

## 이걸로 확인 못 하는 것

실제 배선(GND 공통, TX↔RX 교차), 버튼 방향, 진짜 ADC 잡음, Web Serial 포트 선택, Thonny 포트 점유. 이건 보드로 확인한다.

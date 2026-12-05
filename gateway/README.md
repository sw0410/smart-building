# A 중앙 보드 · 남주현

A는 USB로 웹과 연결하고 JAZZ는 UART0(GP0 TX/GP1 RX), GARDEN은 UART1(GP4 TX/GP5 RX), 115200 baud로 연결합니다. 기본 `NODE_MODE="UART"`는 실물 B/C 통합용입니다. 혼자 통신을 모의 시험할 때만 `MOCK`로 바꿉니다. 두 모드 모두 A의 인증을 통과해야 제어할 수 있습니다.

Pico 루트에 다음 **Python 파일 11개**를 올립니다.

- `main.py`, `config.py`, `protocol.py`, `router.py`, `mock_nodes.py`, `transport.py`
- `access.py`, `access_reader.py`, `mfrc522.py`, `keypad.py`, `buzzer.py`

`mfrc522-LICENSE.txt`도 함께 보관합니다. `__init__.py`는 PC용이므로 보드에는 필요하지 않습니다. 키패드 사용 시 배선에 맞게 보정한 **`keypad_map.json`**을 Pico 루트에 추가합니다. 보정 도구 `tools/calibrate_keypad.py`를 PC의 Thonny에서 열고 **Pico의 MicroPython 인터프리터로 실행**합니다. 예시 맵을 실제 배선 확인 없이 복사하지 않습니다.

## 인증과 배선

- RC522는 SPI1: SCK→GP10, MOSI→GP11, MISO→GP12, SDA/CS→GP13, RST→GP9, 전원→3V3, 접지→GND입니다. 기존 UART 핀은 그대로입니다.
- 7선 수동 키패드는 `KEYPAD_PINS=(2,3,6,7,8,14,15)`에 연결합니다. 커넥터 순서는 보정 도구로 확인합니다. 맵이 없거나 잘못되면 PIN을 받을 수 없습니다.
- `ACCESS_ALLOWED_UIDS=()`는 미등록 상태입니다. 태그를 찍으면 웹 상태에 표시되는 대문자 UID를 확인해 `config.py`의 목록에 등록합니다. 등록 태그를 다시 찍으면 잠깁니다.
- `ACCESS_PIN="1234"`는 **공개 시연용**입니다. PIN은 숫자 4~8자리이며 `#`로 확인합니다. 잠긴 상태의 `*`는 입력 지우기, 열린 상태의 `*`는 잠그기입니다. 같은 PIN을 다시 입력하면 5분이 갱신됩니다.
- 틀린 PIN 3회는 PIN 입력만 30초 차단합니다. 그동안 등록 카드는 사용할 수 있습니다. 카드 리더 오류는 카드로 연 세션만, 키패드 오류는 PIN으로 연 세션만 잠급니다.
- 재부팅 시 잠기며, 해제 5분 뒤 다시 잠깁니다. `RFID_ENABLED=False`는 리더만 끄는 설정으로 인증을 우회하지 않습니다. 웹은 잠금·상태 요청만 가능하며 해제나 PIN 입력 명령은 받지 않습니다.

잠긴 상태에서는 웹 SET와 B/C 버튼·다이얼 입력을 차단하고 상태·연결 보고는 유지합니다. 잠금 자체가 이미 켜진 LED를 끄지는 않습니다. 과거 명령 재생은 없으며, `state.seq`의 초기 null/0과 `phase=fading/done`을 지원합니다. B/C 태그 이벤트는 거부합니다. 실제 카드·키패드·UART 배선은 실물에서 별도로 검증해야 합니다.

[최신 배선표](../docs/A_WIRING.md) · [세 보드 설치·시험](../docs/ABC_SETUP.md) · [부저 회로·설정](../docs/A_BUZZER.md)

부저 기본값은 `BUZZER_ENABLED=False`, `BUZZER_PIN=16`, `BUZZER_MODE="PASSIVE"`입니다. 부품 정격과 구동 회로 확인 후 활성화합니다. 수동은 성공 상승3음, 능동은 성공2회 짧은음, 거부는 경고3회입니다. 상태 보고로 반복 재생하지 않고 별도 대기 없이 인증 결과에만 반응합니다.

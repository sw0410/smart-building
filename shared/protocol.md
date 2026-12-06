# 통신 형식 (protocol.md)

웹 · 중앙 보드 A · 구역 보드 B/C가 주고받는 메시지 약속입니다.
**이 파일을 바꿀 때는 세 사람에게 함께 알리고, 아래 예시 메시지로 다시 시험합니다.**

## 기본

- JSON 한 줄 + 줄바꿈(`\n`). 받는 쪽은 줄바꿈이 올 때까지 모아서 처리한다. 한 번 읽은 데이터가 메시지 하나라고 가정하지 않는다.
- UART와 Web Serial 모두 baudrate **115200**.
- 실물 구역 ID: `JAZZ`(B 보드, A의 UART0) / `GARDEN`(C 보드, A의 UART1).
- 밝기: **0~100 정수**. 보드가 PWM 0~65535로 바꾼다.

## 메시지

| type | 보내는 쪽 → 받는 쪽 | 예시 | 의미 |
|---|---|---|---|
| `set` | 웹 → A → B/C | `{"type":"set","node":"JAZZ","seq":17,"level":30}` | 목표 밝기를 절대값으로 지정 |
| `state` | B/C → A → 웹 | `{"type":"state","node":"JAZZ","seq":17,"level":24,"target":30,"phase":"fading"}` | 현재 PWM 밝기(`level`), 목표(`target`), 단계(`phase`) |
| `input` (버튼) | B/C → A → 웹 | `{"type":"input","node":"GARDEN","event":"step"}` | 버튼 한 번. 웹이 다음 밝기를 정해 `set`을 보낸다. JAZZ는 트리, GARDEN은 스트링 라이트·가로등 |
| `input` (가변저항) | B/C → A → 웹 | `{"type":"input","node":"JAZZ","event":"dial","value":63}` | B10K 위치 0~100. JAZZ는 웹의 눈 양(밝기 `set` 아님). GARDEN에 가변저항을 달면 그 구역 밝기 |
| `input` (조이스틱) | B → A → 웹 | `{"type":"input","node":"JAZZ","event":"joy","x":-20,"y":60}` | 곰 이동. `x`,`y`는 -100..100 정수. 핀이 없으면 보내지 않음 |
| `input` (스틱 누름) | B → A → 웹 | `{"type":"input","node":"JAZZ","event":"wave"}` | 곰이 손을 흔듦. 누르는 순간 한 번 |
| `hello` | B/C → A → 웹 | `{"type":"hello","node":"GARDEN"}` | 부팅·연결 시작 알림. 웹은 이전 대기 명령을 버리고 새 `state`를 기다린다 |
| `link` | A → 웹 | `{"type":"link","node":"JAZZ","status":"offline","source":"UART"}` | A가 본 구역 연결 상태. 1초마다. `status`: `online`/`offline`(3초 무수신), `source`: `UART`(실물) / `MOCK`(A 안의 모의 노드) |

### state의 phase

- `fading`: 목표를 향해 페이드 중. 이때 `level`은 지금 실제 밝기.
- `done`: `level == target`, 도착함.
- 보고 간격: 변하는 중 **0.1초**, 가만히 있을 때 **1초**. 목표에 **도착한 순간 `done`을 바로 한 번** 보낸다.
- `seq`는 마지막으로 받은 `set`의 seq를 그대로 돌려준다 (아직 받은 적 없으면 `null`).

### 가변저항 `dial` 보내는 규칙 (팀 결정, `nodes/common/io_devices.py`에 구현)

- 배선: 양 끝 → **3V3(OUT, 물리 36번)**, **GND(물리 33번)** / 가운데 → **GP26(ADC0, 물리 31번)**. **5V(VBUS) 연결 금지.**
- 값: `ADC.read_u16()` 몇 번 평균 → `round(raw * 100 / 65535)`.
- 보드별 설정: `config.DIAL_PIN = 26` (B), 가변저항을 안 단 보드는 `None` (떠 있는 핀 잡음 방지).
- 돌리는 중: 마지막으로 보낸 값과 **2 이상** 차이 날 때만, **0.1초에 1번까지**.
- 손을 멈추면(**0.15초** 동안 변화 없음): 마지막 값을 **꼭** 보낸다. (안 그러면 80으로 돌려도 79에서 멈춤)
- 가만히 있을 때 **±1 잡음은 보내지 않는다.** 실제로 2 이상 돌린 뒤에만 마무리 값을 보낸다.
- **부팅할 때 위치는 보내지 않는다.** (켜자마자 밝기가 바뀌지 않게. 돌리는 순간 가변저항 위치가 이긴다)
- 보드는 가변저항 값을 직접 적용하지 않는다. 웹이 보낸 `set`으로만 밝기가 바뀐다.
- **웹에서 JAZZ `dial`은 눈의 양이다.** 0은 눈이 없고, 100은 많이 내린다. 트리 밝기로 `set`을 보내지 않는다. 눈 슬라이더도 같은 값을 바꾸며, 모의 모드(`?mock=1`)에서도 동작한다.
- GARDEN `dial`은 예전처럼 그 구역 밝기다. C의 기본 `DIAL_PIN`은 `None`이라 보내지 않는다.

### 조이스틱 `joy` / `wave` (B 보드, 2026-12-06)

곰을 움직인다. 공통 펌웨어는 `JOY_X_PIN`, `JOY_Y_PIN`, `JOY_SW_PIN`이 있을 때만 읽고, C처럼 이 값이 없으면 꺼져 있다.

- 배선: VRx → **GP27(ADC1, 물리 32)**, VRy → **GP28(ADC2, 물리 34)**, SW → **GP16(물리 21, 내부 풀업)**, 전원 **3V3**. **5V(VBUS) 금지.**
- `x`, `y`: 정수 **-100..100**. 양수 `x`는 오른쪽, 양수 `y`는 정원 안쪽(앞). `JOY_INVERT_X` / `JOY_INVERT_Y`로 축을 뒤집을 수 있다.
- 데드존 약 **±8**은 보드에서 0으로 만든다.
- 최대 약 **20Hz**(50ms에 한 번). 중앙에서 벗어나 있으면 값이 그대로여도 약 **0.2초**마다 다시 보낸다. 스틱을 놓으면 `{"x":0,"y":0}`을 **한 번** 보낸다. 부팅 때 중앙이면 보내지 않는다.
- `wave`는 스틱을 누르는 순간(풀업이 0이 되는 순간) 한 번.
- A는 **잠긴 동안에도** `joy`/`wave`를 웹으로 전달한다. `step`/`dial`은 예전처럼 잠금 중에는 전달하지 않는다.
- 웹: 곰은 문 밖 길에서 시작하고 항상 움직일 수 있다. 문이 잠기면 문턱을 넘지 못한다. 문이 열린 동안 들어갈 수 있다. 안에 있는 채로 잠기면 안에 남고, 문이 다시 열려야 나온다.
- 모의 모드에서는 방향키(또는 WASD)와 화면의 십자 버튼으로 `joy`를, E와 '손' 버튼으로 `wave`를 보낸다.

### A의 건물 전체 카드·PIN 인증 (2026-12-05)

RC522와 7선 키패드는 A에만 연결한다. B/C의 RFID 소스·설정·태그 전송은 제거했다. A도 B/C의 `input/tag`를 거부한다. 조명 `set/state/input(step·dial)` 형식과 UART 핀은 유지한다.

A → 웹: `{"type":"access","node":"A","required":true,"status":"locked","reason":"startup","remaining_ms":0,"reader":"ready"}`

- `status`: `locked` 또는 `unlocked`. `remaining_ms`는 남은 조작 가능 시간.
- `reason`: `startup`, `granted`, `locked`, `unregistered`, `unconfigured`, `expired`, `reader_error`, `status`.
- `reader`: `ready`, `unavailable`, `disabled`. 리더기가 없거나 꺼져 있어도 인증을 우회하지 않는다.
- 카드가 읽혔으면 `uid`에 대문자 16진수 번호를 보고한다. 웹은 이 번호를 표시하여 첫 등록을 돕는다.
- 변경 시 즉시, 이후 1초마다 보고한다. 웹은 access를 3초 동안 못 받으면 조작을 잠근다.
- 등록 목록은 A의 `ACCESS_ALLOWED_UIDS`, 기본은 빈 목록(잠김). 첫 태그를 자동 등록하지 않는다.
- 등록 태그는 문을 열고, 같은 등록 태그를 다시 대면 잠근다. 미등록 카드가 읽히면 잠긴다.
- `ACCESS_TIMEOUT_MS = 0`이면 **자동으로 다시 잠그지 않는다.** 그때 열린 `access`의 `remaining_ms`는 0이다. 0보다 크고 300000 이하인 값이면 그 밀리초 뒤에 `reason:"expired"`로 잠근다. 그 밖의 값은 예전 기본 300000(5분)으로 본다.
- 웹은 `status:"unlocked"`이고 `remaining_ms:0`이면 세션 시간을 재지 않는다. `remaining_ms > 0`이면 그 시간이 끝난 뒤 웹이 `action:"lock"`을 보낸다. 화면의 **다시 잠금** 버튼은 그대로다.
- 웹 → A: `{"type":"access","action":"lock"}` 또는 `{"type":"access","action":"status"}`만 허용. 웹 unlock 명령은 없다.
- lock 요청은 이미 잠겨 있어도 즉시 `status:"locked", reason:"locked"`를 응답한다. 새 웹 연결은 이 확인 전까지 잠김이다.
- A는 잠긴 상태의 `set` 및 버튼/다이얼 입력을 전달하지 않는다. 정상 state/link는 계속 전달한다. 이전 명령은 인증 후 재생하지 않는다.
- 웹은 트리·울타리 조명 조작판·음악과 B/C의 `step`/`dial`을 함께 잠근다. `joy`/`wave`와 눈 슬라이더는 잠금과 별개다. 문 표시는 GARDEN(정원 문)만 하고, JAZZ 문/자물쇠는 그리지 않는다. 1층 재즈바·2층 카페 건물은 없으며 정원은 지면에 있다. 노드 ID는 그대로 `JAZZ`, `GARDEN`이다.
- 재부팅은 잠김이다. 잠글 때 기존 조명 밝기를 강제로 소등하지 않는다.
- 물리 RC522의 UID 확인은 시연용 허용목록이며 카드 내부 암호 인증이 아니다.

### A의 키패드 PIN (카드와 OR 조건)

- 7선 4×3 키패드를 A의 GP2/3/6/7/8/14/15에 연결한다. 설정 도구로 실제 12키를 매핑하고 `keypad_map.json`을 A에 저장한다. 미설정 시 PIN 해제 불가.
- `KEYPAD_ENABLED = False`이면 A는 키패드 핀을 읽지 않는다. 코드와 배선은 남겨 둔다. 지금은 등록 카드만 문을 연다. 웹·모의·리허설의 가짜 키패드도 끈다. `True`로 되돌리면 아래 PIN 규칙이 다시 동작한다.
- `ACCESS_PIN="1234"`는 공개 시연 번호. 4~8자리 숫자를 설정할 수 있다. `*` 입력 지우기(열린 상태에서는 잠금), `#` 확인.
- 숫자 입력은 A 하드웨어에서만 받는다. 웹 USB PIN/unlock 요청은 지원하지 않는다.
- access에 `keypad`(ready/unconfigured/unavailable), `pin_configured`, `pin_length`(0..8), `attempts_left`(0..3), `pin_retry_ms`(0..30000), `method`(rfid/pin/null)를 추가한다. 숫자 내용은 전송하지 않는다.
- reason 확장: `pin_granted`, `pin_invalid`, `pin_locked_out`, `pin_cleared`, `pin_unconfigured`, `keypad_error`.
- PIN 3회 실패 시 PIN만 30초 제한. 카드 인증은 가능. 입력 9자리 이상은 앞 8자리로 잘라 인증하지 않고 실패로 처리.
- 한 방법이 고장 나도 다른 정상 방법으로 해제할 수 있다. 현재 세션을 연 방법이 고장 나면 잠근다.
- 모의/리허설 웹에만 가짜 키패드를 표시한다. 실제 모드 웹은 PIN 입력창 없이 실물 입력 상태만 표시한다.

### 인증 결과 표시

A는 기존 `access` 상태 메시지로 성공·거부를 웹에 표시합니다. 부저와 별도 소리 명령은 사용하지 않습니다.

## 지킬 규칙

1. **상태의 기준을 나눈다.** 웹은 목표를, 보드는 실제 PWM을 관리한다. 웹은 실물 구역을 `state`의 `phase:"done"`(그리고 같은 `seq`)을 받기 전에는 "적용 완료"로 표시하지 않는다.
2. **값과 구역을 검사한다.** 밝기 0~100 정수, 실물 구역은 JAZZ/GARDEN만. 잘못된 메시지는 무시하거나 기록만 하고 멈추지 않는다.
3. **같은 명령을 다시 받아도 결과가 같게 한다.** toggle 대신 `level=30` 같은 절대값. 재연결 때 쌓인 과거 명령을 재생하지 않는다.
4. **3초 무수신이면 확인 불가.** 웹은 그 구역을 회색·"확인 불가"로 표시하고 조작을 잠근다. 다시 소식이 오면 보드가 보고한 값부터 맞춘다.
   - "살아 있음"은 **올바른 `state`만** 인정한다. A의 `link`는 노드의 새 상태가 아니므로 3초 타이머를 갱신하지 않는다.
   - `link` `status:"offline"`을 받으면 3초를 기다리지 않고 바로 확인 불가로 바꾼다.
   - `link` `source:"MOCK"`이면 웹 화면에 "A: 모의 노드" 표시 (실물 B/C가 아님).
5. **버튼 다음 밝기:** 지금 **목표값(target)**보다 한 단계 위 (0 → 25 → 50 → 75 → 100 → 0). 가변저항으로 63이 됐으면 다음은 75. 페이드 중이어도 출력값이 아니라 목표값 기준.

## 회귀 시험용 예시 줄

보드에 USB_TEST로 한 줄씩 넣어 결과를 확인한다.

```
{"type":"set","node":"JAZZ","seq":1,"level":30}      → LED 30%, state seq 1 (fading… → done)
{"type":"set","node":"JAZZ","seq":2,"level":100}     → LED 100%, state seq 2
{"type":"set","node":"JAZZ","seq":3,"level":0}       → LED 꺼짐
{"type":"set","node":"GARDEN","seq":4,"level":50}    → JAZZ 보드는 무시
{"type":"set","node":"JAZZ","seq":5,"level":150}     → 무시 (범위 밖)
not json                                              → 무시, 멈추지 않음
```

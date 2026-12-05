# 승우 PC에서 A·B·C 연결하고 시험하기

**A 보드를 처음 넘겨받았다면 [A부터 안정화하는 안내](A_START_HERE.md)를 먼저 진행하세요.** 이 문서는 보드별 파일·설정과 전체 통합 시험의 상세 참고입니다. [GPT 복사용 프롬프트](SEUNGWOO_GPT_HANDOFF.md)도 함께 제공합니다.

**최신 `main`의 코드·웹을 함께 사용합니다.** A=중앙 통신+카드/PIN, B=재즈바 조명·버튼·다이얼, C=정원 조명·버튼입니다. 카드 리더기는 A에만 연결합니다. 실제 문 모터는 없고 인증 성공 시 웹의 문이 열립니다.

[A 배선 그림](A_WIRING.md) · [B 배선](../nodes/B/WIRING.md) · [C 배선](../nodes/C/README.md)

## 1. GitHub에서 최신 코드 받기

처음 받는 PC의 터미널에서:

```sh
git clone https://github.com/sw0410/smart-building.git
cd smart-building
```

이미 받은 폴더라면:

```sh
git status --short
git switch main
git pull --ff-only origin main
```

`git status`에 수정한 파일이 표시되면 자신의 변경을 먼저 커밋하거나 별도 보관하세요. `pull`이 실패하면 오류를 공유하고 강제 덮어쓰기는 하지 않습니다. 다른 브랜치에 작업 중이라면 새 폴더에 clone해서 통합 시험해도 됩니다.

필요한 프로그램은 **Git, Thonny, Chrome 또는 Edge**입니다. Arduino IDE는 쓰지 않습니다. PC에서 웹을 열 때는 Python 3가 있으면 됩니다. 별도 Python이 없으면 Thonny에서 인터프리터를 **Local Python 3**로 전환해 `tools/run_access_web.py`를 실행할 수도 있습니다.

## 2. 각자 자기 보드에 저장

Thonny에서 해당 Pico의 **MicroPython (Raspberry Pi Pico)** 인터프리터와 포트를 선택합니다. 이미 MicroPython이 실행된다면 다시 설치할 필요 없습니다. 최초 설치가 필요할 때만 Pico 2 W용 펌웨어를 선택합니다.

메뉴 **보기 → 파일**을 켜고, PC의 아래 파일들을 장치의 맨 위 폴더 `/`로 업로드합니다. 장치 안에 `gateway`나 `nodes` 폴더를 만들지 않습니다. 기존 보드 파일은 PC에 먼저 백업합니다.

| 보드 | PC에서 가져올 파일 | 개수 |
|---|---|---:|
| A / 주현 | `gateway/`의 `main.py`, `config.py`, `protocol.py`, `router.py`, `mock_nodes.py`, `transport.py`, `access.py`, `access_reader.py`, `keypad.py`, `mfrc522.py` | **10개 .py** |
| B / 승우 | `nodes/common/`의 `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py` + `nodes/B/config.py` | **5개 .py** |
| C / 인혜 | 위 공통 4개 + `nodes/C/config.py` | **5개 .py** |

- B와 C의 `config.py`를 뒤바꾸지 않습니다. 둘 다 장치에서는 이름이 `config.py`입니다.
- A 기본값은 `NODE_MODE="UART"`, B/C는 `LINK_MODE="UART_RUN"`으로 통합 준비되어 있습니다.
- B의 다이얼을 아직 연결하지 않았다면 B에서 `DIAL_PIN=None`으로 설정합니다. 연결했으면 기본 `26`을 사용합니다. C 기본은 `None`입니다.
- B/C 장치에 예전 `rfid.py`, `mfrc522.py`, `mfrc522-LICENSE.txt`가 남았다면 백업 후 해당 세 파일만 제거합니다. 새 런타임은 이 파일들을 사용하지 않습니다. **A의 mfrc522.py는 지우면 안 됩니다.**
- 이전 버전의 A에 `buzzer.py`가 남았다면 삭제해도 됩니다. 새 `main.py`는 이 파일을 사용하지 않습니다.
- A의 기존 `keypad_map.json`은 유지합니다. 새 키패드이거나 배선 순서가 달라졌으면 다음 학습을 다시 합니다.
- `web`, `tools`, `rehearsal`, `tests`, 문서, `__init__.py`는 보드에 넣지 않습니다. RC522 드라이버 라이선스는 GitHub의 `gateway/mfrc522-LICENSE.txt`에 있습니다.

A 자동 업로드 도구도 있습니다. 장치 포트를 명시하고 실행하며 PC의 `gateway/config.py`가 장치 설정을 덮어씁니다. 장치에만 등록한 UID/PIN은 먼저 PC 원본에도 옮겨 두세요. `keypad_map.json`은 보존됩니다.

```sh
python -m pip install -r requirements-upload.txt
python tools/upload_gateway.py --port COM5 --mode UART
```

`COM5`는 예시입니다. Mac은 Thonny에서 확인한 `/dev/cu.usbmodem…`을 사용합니다. Mac 명령은 필요하면 `python` 대신 `python3`를 씁니다. 업로드와 웹 연결이 같은 포트를 동시에 열 수 없으므로 다른 보드 연결 프로그램을 먼저 닫습니다.

## 3. A의 키패드 12키 학습

1. [A 배선표](A_WIRING.md)의 7가닥을 연결한 상태에서 A USB만 Thonny에 연결합니다.
2. Thonny 인터프리터가 **A Pico의 MicroPython**인지 확인합니다. PC의 Local Python으로 실행하면 안 됩니다.
3. 빨간 정지 버튼 또는 Shell의 `Ctrl+C`로 A의 `main.py`를 멈춥니다.
4. PC에 있는 `tools/calibrate_keypad.py`를 Thonny에서 열고 **F5**로 실행합니다. 파일을 보드의 `main.py`로 덮어쓰지 않습니다.
5. 안내하는 키를 한 번씩 누르고 뗍니다. 총 `1 2 3 4 5 6 7 8 9 * 0 #`를 학습합니다. 연속으로 누르거나 여러 키를 동시에 누르지 않습니다.
6. 성공하면 A 내부에 `keypad_map.json`이 생깁니다. PC에도 사본을 보관합니다. 실패하면 이전 설정은 유지되므로 선 순서와 접촉을 확인하고 다시 실행합니다.
7. Thonny를 종료하거나 Local Python으로 전환해 A 포트를 해제한 뒤 USB를 뺐다가 다시 꽂으면 A의 `main.py`가 시작됩니다. 정지 버튼만 누르면 포트가 계속 점유될 수 있습니다.

기본 시연 번호는 **1234**입니다. `1234#`로 해제, `*`로 입력 지우기 또는 재잠금입니다. 3회 틀리면 PIN만 30초 제한됩니다. 정상 카드 인증은 계속 가능합니다.

## 4. 실제 열쇠고리 등록

등록 UID는 실물 키마다 달라 미리 넣을 수 없습니다. 처음에는 빈 허용목록이라 모든 카드가 거절됩니다.

1. A 코드와 RC522 배선을 준비하고 Thonny의 보드 연결을 종료합니다.
2. 아래 5번처럼 로컬 웹을 열고 **A 보드 연결**을 누릅니다.
3. 키트 열쇠고리를 RC522 가까이 댑니다. 화면에 읽힌 **UID(카드 번호)**가 표시됩니다. 잠금은 아직 풀리지 않습니다.
4. 웹의 A 연결을 끊고 Thonny로 A에 연결합니다. `gateway/config.py`의 `ACCESS_ALLOWED_UIDS`에 읽은 번호를 넣고 A의 `config.py`에도 저장합니다.

```python
# 형식 예시일 뿐, A1B2C3D4를 실물 카드 번호로 사용하지 마세요.
ACCESS_ALLOWED_UIDS = ("여기에_실제로_읽힌_대문자_16진수_UID",)
```

설명 문자열을 그대로 저장하면 인증되지 않습니다. 예를 들어 웹에서 정확히 `04AB1234`를 읽었다면 `("04AB1234",)`처럼 저장합니다. 실제 등록값은 자신의 PC·Pico 설정에 반영하고 팀 공개 저장소에 개인 비밀번호를 넣지 않습니다.

5. Thonny 보드 연결 종료 → A USB 재연결 → 필요하면 PC 웹 서버 재실행 → 웹에서 A 다시 연결 → 잠김 확인 후 열쇠고리 인증 순서로 확인합니다.

## 5. 세 보드 통합 연결

1. 전원을 모두 빼고 [A↔B/C UART 6가닥](A_WIRING.md#3-a--bc)을 연결합니다.
2. **A USB는 승우 PC**, B/C USB는 전원이 유지되는 각자의 PC 또는 USB 전원에 연결합니다. 한 PC에 USB 3개를 모두 꽂을 필요 없습니다.
3. A 포트를 사용하는 Thonny·시리얼 프로그램을 닫습니다.
4. 승우 PC에서 저장소 루트 기준으로:

```sh
python tools/run_access_web.py
```

자동으로 열린 주소를 **Chrome/Edge**에서 사용합니다. 기본 브라우저가 Safari면 주소를 Chrome에 복사합니다. 서버 창은 계속 켜 둡니다. 또는 `python -m http.server 8000 --directory web` 후 `http://localhost:8000/`로 접속합니다.

5. 실제 시험 주소에는 **`mock`·`rehearsal` 매개변수 자체가 없어야 합니다.** `?mock=0`도 모의 모드입니다. ‘A 보드 연결’ 버튼에서 A 포트만 고릅니다.
6. B/JAZZ와 C/GARDEN 연결 상태가 뜨는지 확인합니다. A 모드가 `MOCK`면 실물 B/C 시험이 아닙니다.
7. 카드 또는 실물 키패드로 해제한 뒤 조작합니다. 웹 새 연결은 다시 잠기는 것이 정상입니다.

부저는 사용하지 않습니다. 카드·PIN 인증 결과는 웹 화면으로 확인합니다. 기존 PC 배경 음악 기능은 유지합니다.

## 6. 실제 시연 시험표

| 순서 | 행동 | 확인할 결과 |
|---:|---|---|
| 1 | 부팅·웹 연결 | 잠김, B/C 상태는 계속 수신 |
| 2 | 잠긴 상태에서 웹 밝기·B/C 버튼·다이얼 | 조명 제어 불가 |
| 3 | 등록 열쇠고리 태그 | 조작 해제, 3D 문 열림, 웹에 인증 성공 표시 |
| 4 | 재즈바 50%, 정원 75% | 각각의 실제 LED와 해당 웹 구역만 변경, fading → done |
| 5 | B 버튼과 B 다이얼 / C 버튼 | 해당 구역 밝기 변경, 다른 구역에 영향 없음 |
| 6 | `*`로 잠금 → `1234#` 입력 | PIN 해제, 웹에 인증 성공 표시, 카드 없이도 제어 가능 |
| 7 | `*`로 잠금 → `1111#` | 해제 안 됨, 웹에 잘못된 PIN 표시 |
| 8 | 미등록 카드 | 잠김, 웹에 미등록 카드 표시 |
| 9 | 잘못된 PIN 3회 | 30초 제한. 정상 카드 해제 가능 |
| 10 | 같은 등록 카드 재태그 또는 ‘다시 잠금’ | 조작 잠김. 조명이 강제로 꺼지지는 않음 |
| 11 | B USB 전원만 제거 | JAZZ 연결 끊김 표시, GARDEN은 유지. B 복구 시 다시 상태 확인 |
| 12 | A USB 전원 재연결 | 잠김으로 시작, 이전 인증 복원 안 됨 |

등록 카드 재태그는 카드가 리더기에서 **1.5초 이상 떨어진 뒤** 시험합니다. 올바른 PIN은 열린 상태에서도 해제 시간을 갱신합니다. **실물 문 모터를 작동시키는 기능은 없습니다.** 웹의 문 애니메이션과 조작 권한이 바뀝니다.

## 7. 안 되면 여기부터

| 증상 | 확인 |
|---|---|
| A는 연결됐는데 B/C 회색 | B/C 전원, UART_RUN, A UART, TX/RX 교차, GND |
| 키패드 미설정 | A의 keypad_map.json, 학습 실행 장치가 Pico인지 |
| 다른 숫자가 입력됨 | 학습 뒤 선 순서를 바꿨는지 → 다시 학습 |
| 카드 읽힘/해제 안 됨 | 실제 UID와 A의 허용목록 일치 여부 |
| 카드 리더기 준비 안 됨 | 3.3V, SPI 핀, SDA=CS, RST, 헤더 납땜 |
| A 포트 열기 실패 | Thonny 보드 연결 종료, 데이터 USB 케이블, A 포트 선택 |
| UART_RUN에서 B/C Shell 조용함 | 정상: 상태 보고는 USB가 아니라 A로 전송됨 |

실물 시험 결과는 이 표에 체크해서 공유합니다. 자동 리허설 통과가 실물 배선·동작 확인을 의미하지는 않습니다.

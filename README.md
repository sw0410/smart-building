# 미융소융 스마트 빌딩

Pico 2 W 세 대와 3D 웹으로 **빌딩 관제 → 옥상 크리스마스 정원**을 제어합니다. **A의 열쇠고리로 인증**하면 조작이 열립니다. 키패드는 꺼 두었고, 열린 문은 자동으로 다시 잠기지 않습니다. B(노드 ID `JAZZ`)는 1층 재즈바 LED·버튼·가변저항·조이스틱(리모컨), C(노드 ID `GARDEN`)는 옥상 정원 LED·버튼입니다.

## 시연 화면: 빌딩 관제 → 옥상 크리스마스 정원

웹은 **빌딩 관제** 화면으로 시작합니다. B 보드가 리모컨입니다. 조이스틱으로 층·구역을 고르고, 버튼과 가변저항이 고른 구역에 작동합니다.

| 입력 | 빌딩 관제 | 크리스마스 정원 |
|---|---|---|
| 조이스틱 ↑ ↓ | 층 이동 (1층 ↔ 2층 ↔ 옥상) | 곰 이동 |
| 조이스틱 ← → | 같은 층 구역 이동 (2층 거실 ↔ 부엌) | 곰 이동 |
| 조이스틱 누르기 | 그 구역 확대 · **옥상에서 누르면 정원으로 들어감** | 곰 인사 |
| B 버튼 | 고른 구역 조명 한 단계 | 트리 조명 |
| B 가변저항 | 구역 기능: 재즈바 음악 소리 · 거실 커튼 · 부엌 환기팬 · 옥상 눈 | 눈 |
| C 버튼 | 옥상 정원 조명 | 울타리·가로등 |

| 층 | 구역 | 실물 |
|---|---|---|
| 옥상 | 옥상 정원 | C 보드 LED |
| 2층 집 | 거실 · 부엌 | 가상 (화면만) |
| 1층 | 재즈바 | B 보드 LED |

- 옥상을 고르고 **B 버튼을 누르면 C 보드 LED가 켜집니다** (B → A → 웹 → A → C).
- 잠겨 있어도 조이스틱으로 층 이동은 됩니다. 조명·가변저항은 카드 인증 뒤에만 반영됩니다 (A가 버튼·가변저항을 막음).
- 웹 키: **1** 빌딩 관제, **2** 옥상 정원, **F** 무대 모드(빔프로젝터), **R** 시점 되돌리기, **H** 관제 패널 숨기기(녹화용). 모의 모드 키: **T** 카드, **Space** B 버튼, **G** C 버튼, **방향키** 조이스틱, **E** 조이스틱 누르기.
- 펌웨어는 바꾸지 않았습니다. 층 선택과 구역별 기능은 모두 웹(`web/building/`)이 처리합니다.

**배선: [넓게 꽂는 배선도 A·B·C](docs/wiring/README.md)** (60줄 빵판, 오른쪽 숫자 기준)

## 승우 PC에서 처음 이어받는다면

**[A부터 안정화하는 시작 안내](docs/A_START_HERE.md)**를 순서대로 따라갑니다. GPT와 진행하려면 **[복사용 인계 프롬프트](docs/SEUNGWOO_GPT_HANDOFF.md)**를 새 대화에 붙여 넣으세요.

`최신 main → A만 연결·백업 → 코드 10개 → 키패드 학습 → PIN 시험 → 카드 등록 → A 재부팅 확인 → B → C`

현재 기준은 **main의 A 10개 파일·부저 없음**입니다. 예전 6개 전달본이나 부저가 남은 작업 브랜치의 11개 안내를 사용하지 않습니다. A 단독 시험에서도 `UART`를 유지하며, 아직 연결하지 않은 B/C의 오프라인 표시는 정상입니다.

## 지금 사용할 안내

- **[넓게 꽂는 배선도 A·B·C (최신)](docs/wiring/README.md)**
- [주현 A 배선표 — 한 장 그림 + 상세 핀 번호](docs/A_WIRING.md)
- **[승우 PC에서 최신 코드 받기 → A/B/C 업로드 → 통합 시험](docs/ABC_SETUP.md)**
- [B 재즈바 배선](nodes/B/WIRING.md) · [C 정원 배선](nodes/C/README.md)
- [검증 결과](docs/A_ACCESS_검증_20261205.md)

![A 배선 한 장](docs/images/A_wiring.png)

## 역할

```text
키트 열쇠고리 → RC522 ─┐
7단자 숫자 키패드 ────┤
웹(승우 PC) ← USB →   A ← UART0 → B : 트리 LED·버튼·눈 다이얼·조이스틱
                     A ← UART1 → C : 울타리·가로등 LED·버튼
```

| 담당 | 보드·폴더 | 맡는 기능 |
|---|---|---|
| 주현 / A | `gateway/`, `tools/` | USB/UART 중앙 통신, 카드·PIN 인증 |
| 승우 / B | `nodes/B/`, `web/` | 트리 LED·버튼·눈 다이얼·조이스틱, 3D 정원 |
| 인혜 / C | `nodes/common/`, `nodes/C/` | B/C 공통 조명 펌웨어, 정원 LED·버튼 |

**B/C의 RFID 코드·설정·태그 전송은 제거했습니다.** 카드 리더기는 A에만 연결합니다. A는 B/C의 카드 메시지를 거부합니다.

## 보드에 저장할 파일

모두 장치의 맨 위 폴더 `/`에 저장합니다. 폴더째 올리지 않습니다.

| 보드 | 파일 | 기본 설정 |
|---|---|---|
| A · **10개 .py** | `gateway/`의 `main.py`, `config.py`, `protocol.py`, `router.py`, `mock_nodes.py`, `transport.py`, `access.py`, `access_reader.py`, `keypad.py`, `mfrc522.py` | `NODE_MODE="UART"` |
| B · **5개 .py** | `nodes/common/`의 `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py` + `nodes/B/config.py` | `LINK_MODE="UART_RUN"` |
| C · **5개 .py** | 같은 공통 4개 + `nodes/C/config.py` | `LINK_MODE="UART_RUN"` |

A의 실제 카드 UID 등록과 키패드 12키 학습은 [통합 안내](docs/ABC_SETUP.md)에 따라 한 번 진행합니다. 기본 시연 PIN은 `1234`, `#` 확인, `*` 입력 지우기/재잠금입니다.

**A에는 RC522와 키패드만 추가합니다.** 인증 결과는 웹 화면으로 표시합니다. 부저·부저용 저항·트랜지스터는 필요 없습니다. 기존 A/B/C 통신 배선과 조명 기능은 유지합니다.

## 웹 열기

저장소를 받은 PC에서:

```sh
python tools/run_access_web.py
```

Chrome/Edge를 사용합니다. A의 USB 포트를 쓰는 Thonny 연결은 먼저 종료합니다. 실제 보드 시험은 주소의 `mock`·`rehearsal` 매개변수를 모두 제거합니다(`?mock=0`도 모의 모드입니다). PC 서버는 계속 실행해 둡니다. Mac은 필요하면 `python3`를 사용합니다.

- 실물: 로컬 웹에서 **A 보드 연결** → A USB 포트 → 실제 열쇠고리 또는 키패드 인증
- 화면만 시험: 로컬 주소 뒤에 `?mock=1` → 가상 A 리더기/키패드
- 실제 세 사람 코드 리허설: [rehearsal/README.md](rehearsal/README.md)
- [공개 웹 모의 데모](https://sw0410.github.io/smart-building/web/?mock=1) · [공개 웹 실물 연결](https://sw0410.github.io/smart-building/web/)

공개 웹은 main의 Pages 배포가 끝나야 최신 변경이 보입니다. 통합 시험은 내려받은 코드와 같은 버전의 로컬 웹을 사용하면 됩니다. Three.js는 저장소에 포함되어 있습니다.

## 동작

- 부팅·웹 새 연결 시 잠김. 등록 카드로 문을 연다. 같은 카드로 다시 잠그고, 자동 재잠금은 없다.
- 잠김 동안 A는 조명 명령과 B/C 버튼·다이얼 입력을 차단. 상태 보고는 유지.
- 미등록 카드·틀린 PIN은 거부. PIN 3회 실패 시 30초 제한. 등록 카드 해제는 가능.
- 인증 성공·거부는 웹에 표시하며 별도 인증 소리는 내지 않음. 웹의 기존 배경 음악은 유지.
- 실제 문 모터는 없으며 웹의 3D 문과 조작 권한을 연동.
- 재잠금은 현재 조명 밝기를 유지하고 이후 조작을 차단.

## 개발·시험

```sh
python -m pip install -r requirements-upload.txt -r rehearsal/requirements.txt
python -m unittest discover -s tests -v
node --test tests/test_access_web.mjs
```

[통신 규약](shared/protocol.md) · [A 펌웨어](gateway/README.md) · [PC 도구](tools/README.md)

이전 날짜의 인계 파일보다 위 최신 배선·통합 안내를 우선합니다. 기존 Pico에 남은 B/C의 `rfid.py`, `mfrc522.py`, `mfrc522-LICENSE.txt`는 백업 후 제거합니다. A의 같은 이름 파일은 필요하므로 유지합니다.

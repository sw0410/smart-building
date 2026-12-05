# 미융소융 스마트 빌딩

Pico 2 W 세 대와 3D 웹으로 조명을 제어합니다. **A에서 열쇠고리 또는 숫자 키패드로 인증**하면 건물 조작이 열립니다. B는 재즈바, C는 옥상 정원의 실제 LED를 담당합니다. 카페는 웹의 가상 구역입니다.

## 지금 사용할 안내

- **[주현 A 배선표 — 한 장 그림 + 상세 핀 번호](docs/A_WIRING.md)**
- **[승우 PC에서 최신 코드 받기 → A/B/C 업로드 → 통합 시험](docs/ABC_SETUP.md)**
- **[A 부저 회로·성공음·경고음 설정](docs/A_BUZZER.md)**
- [B 재즈바 배선](nodes/B/WIRING.md) · [C 정원 배선](nodes/C/README.md)
- [검증 결과](docs/A_ACCESS_검증_20261205.md)

![A 배선 한 장](docs/images/A_wiring.png)

## 역할

```text
키트 열쇠고리 → RC522 ─┐
7단자 숫자 키패드 ────┤
                     A ── 부저 (해제/거부 알림)
웹(승우 PC) ← USB →   A ← UART0 → B : 재즈바 LED·버튼·다이얼
                     A ← UART1 → C : 정원 LED·버튼
```

| 담당 | 보드·폴더 | 맡는 기능 |
|---|---|---|
| 주현 / A | `gateway/`, `tools/` | USB/UART 중앙 통신, 카드·PIN 인증, 인증 부저 |
| 승우 / B | `nodes/B/`, `web/` | 재즈바 LED·버튼·다이얼, 3D 관제 웹 |
| 인혜 / C | `nodes/common/`, `nodes/C/` | B/C 공통 조명 펌웨어, 정원 LED·버튼 |

**B/C의 RFID 코드·설정·태그 전송은 제거했습니다.** 카드 리더기는 A에만 연결합니다. A는 B/C의 카드 메시지를 거부합니다.

## 보드에 저장할 파일

모두 장치의 맨 위 폴더 `/`에 저장합니다. 폴더째 올리지 않습니다.

| 보드 | 파일 | 기본 설정 |
|---|---|---|
| A · **11개 .py** | `gateway/`의 `main.py`, `config.py`, `protocol.py`, `router.py`, `mock_nodes.py`, `transport.py`, `access.py`, `access_reader.py`, `keypad.py`, `mfrc522.py`, `buzzer.py` | `NODE_MODE="UART"` |
| B · **5개 .py** | `nodes/common/`의 `main.py`, `node_runtime.py`, `io_devices.py`, `transport.py` + `nodes/B/config.py` | `LINK_MODE="UART_RUN"` |
| C · **5개 .py** | 같은 공통 4개 + `nodes/C/config.py` | `LINK_MODE="UART_RUN"` |

A의 실제 카드 UID 등록과 키패드 12키 학습은 [통합 안내](docs/ABC_SETUP.md)에 따라 한 번 진행합니다. 기본 시연 PIN은 `1234`, `#` 확인, `*` 입력 지우기/재잠금입니다.

**부저는 코드가 준비되어 있으나 기본은 `BUZZER_ENABLED=False`입니다.** 사용자의 2다리 부저 종류·정격과 구동 회로를 확인한 뒤 켭니다. 수동은 상승 3음 ‘띠리링’, 능동은 짧은 2회 성공음이며 실패는 경고 3회입니다. 부저 없이도 카드·PIN·조명 통합은 가능합니다.

## 웹 열기

저장소를 받은 PC에서:

```sh
python tools/run_access_web.py
```

Chrome/Edge를 사용합니다. A의 USB 포트를 쓰는 Thonny 연결은 먼저 종료합니다. 실제 보드 시험은 주소에 `?mock=1` 또는 `?rehearsal`을 붙이지 않습니다. PC 서버는 계속 실행해 둡니다. Mac은 필요하면 `python3`를 사용합니다.

- 실물: 로컬 웹에서 **A 보드 연결** → A USB 포트 → 실제 열쇠고리 또는 키패드 인증
- 화면만 시험: 로컬 주소 뒤에 `?mock=1` → 가상 A 리더기/키패드
- 실제 세 사람 코드 리허설: [rehearsal/README.md](rehearsal/README.md)
- [공개 웹 모의 데모](https://sw0410.github.io/smart-building/web/?mock=1) · [공개 웹 실물 연결](https://sw0410.github.io/smart-building/web/)

공개 웹은 main의 Pages 배포가 끝나야 최신 변경이 보입니다. 통합 시험은 내려받은 코드와 같은 버전의 로컬 웹을 사용하면 됩니다. Three.js는 저장소에 포함되어 있습니다.

## 동작

- 부팅·웹 새 연결 시 잠김. 카드 또는 PIN 중 하나로 5분 해제.
- 잠김 동안 A는 조명 명령과 B/C 버튼·다이얼 입력을 차단. 상태 보고는 유지.
- 미등록 카드·틀린 PIN은 거부. PIN 3회 실패 시 30초 제한. 등록 카드 해제는 가능.
- 인증 성공·거부 때만 A 부저를 재생. 주기적인 상태 보고가 소리를 반복하지 않음.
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

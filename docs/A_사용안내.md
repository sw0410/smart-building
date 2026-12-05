> 이전 버전의 개발 기록입니다. 현재 카드·키패드·부저 포함 설치는 [ABC_SETUP.md](ABC_SETUP.md), 핀 연결은 [A_WIRING.md](A_WIRING.md)를 사용하세요.

# 주현 담당 A: 스마트 빌딩 중앙 통신

**주현은 빵판을 조립하지 않습니다.** 지금 필요한 것은 Pico 2 W 한 대와 Micro USB 데이터 케이블, PC입니다. A가 화면의 조명 명령을 B(재즈바), C(옥상 정원)로 전달하고 결과를 PC로 돌려보냅니다. 버튼·LED 회로는 B/C 담당입니다.

이 폴더에는 A용 펌웨어, PC 시험 콘솔, 모의 노드, 자동 시험, 업로드 도구가 들어 있습니다. 승우의 3D 웹과 인혜의 B/C 공통 펌웨어는 각자 만든 것을 나중에 연결합니다. 핀·역할·조명 제어 흐름은 기존 공통 규칙 v3를 유지합니다.

**2026-11-28 공유본 보완:** 팀 저장소의 `input/event:dial/value:0..100` 메시지와 초기 `state.seq:null`을 수신하도록 맞췄습니다. `state.seq:0`도 지원합니다. 다이얼 센서의 ADC 입력 코드는 B/C 담당이며, 이 폴더에는 A의 검증·전달과 PC 시험 기능이 있습니다. 현재 웹은 JAZZ·CAFE·GARDEN 세 구역이고, CAFE는 웹 전용이라 A로 보내지 않습니다.

```text
승우의 3D 화면 또는 PC 시험 콘솔
              ↕ USB
       A 중앙 보드 · 주현
        ↙ UART0    UART1 ↘
 B 재즈바 조명          C 정원 조명
 버튼·LED              버튼·LED
```

## 1. 지금 바로: 보드 없이 코드부터 확인

Mac은 `보드없이_시연하기.command`, Windows는 `보드없이_시연하기.bat`를 실행하면 아래 모의 시연을 시작합니다. Python이 설치되어 있어야 합니다.

Python 3.9 이상에서 실행합니다. 터미널의 현재 폴더를 `gateway/`와 `tools/`가 있는 저장소 루트로 맞추세요. macOS에서는 `cd `를 입력하고 Finder의 이 폴더를 터미널로 끌어오면 경로가 들어갑니다. Windows에서는 아래 `python3` 대신 `py`를 사용해도 됩니다.

```sh
python3 tools/node_console.py --simulate --demo
```

외부 패키지 설치 없이 실행됩니다. 약 4초 동안 재즈바 30% → 50%, 정원 70%, 전체 소등을 시험하고 `Demo PASS (simulation only)`가 나옵니다. 실제 보드의 동작을 확인한 것은 아닙니다.

직접 명령을 입력하려면:

```sh
python3 tools/node_console.py --simulate
```

두 구역의 `ONLINE` 상태를 확인한 다음 한 줄씩 입력합니다.

```text
set JAZZ 30
set GARDEN 60
button JAZZ
status
off
quit
```

`button JAZZ`는 모의 버튼입니다. 최근 목표값 30에서 다음 단계 50으로 올라갑니다. 실제 A에는 버튼을 달지 않습니다. 이 단계에는 USB 케이블과 보드도 필요 없습니다.

## 2. 피코 A 한 대로 USB 시험

### 준비

1. 보드에 **Pico 2 W용 MicroPython**이 설치되어 있어야 합니다. 수업에서 이미 사용했다면 먼저 기존 환경을 사용합니다. 새로 설치할 때는 [Pico 2 W 공식 다운로드](https://micropython.org/download/RPI_PICO2_W/)의 정식 버전을 사용합니다.
2. USB 데이터 케이블로 A만 연결합니다. 이때 빵판·점퍼·B/C는 필요 없습니다.
3. PC 시험 도구에 필요한 패키지를 전용 가상환경에 설치합니다.

macOS / Linux:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-upload.txt
python tools/node_console.py --list
```

Windows PowerShell에서는 가상환경 활성화 없이 실행할 수 있습니다.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-upload.txt
.\.venv\Scripts\python.exe tools/node_console.py --list
```

아래 명령의 `실제_A_포트`를 목록에 나온 포트로 바꿉니다. 예를 들어 macOS는 `/dev/cu.usbmodem...`, Windows는 `COM...` 형태이며, 실제 번호는 직접 확인합니다. Thonny·다른 시리얼 창을 닫은 뒤 실행하세요.

```sh
python tools/upload_gateway.py --port "실제_A_포트" --mode MOCK
python tools/node_console.py --port "실제_A_포트" --demo
```

Windows에서는 위 두 명령의 `python`을 `.\.venv\Scripts\python.exe`로 바꾸면 됩니다. 업로드 도구는 덮어쓸 기존 파일을 PC의 `backups/`에 먼저 보관하고 A를 재시작합니다. `--dry-run`을 붙이면 보드를 열지 않고 작업 계획만 확인합니다.

**이 시험의 성공 범위:** PC↔A의 실제 USB 통신 + A 안의 모의 B/C. B/C의 실제 LED나 UART 배선은 아직 확인하지 않은 단계입니다. 출력의 `source=MOCK`으로 구분합니다.

### Thonny로 업로드하는 경우

Thonny에서 `gateway/` 안의 다음 **6개 파일**을 **Pico A의 루트**에 저장합니다. 보드 안에 `gateway` 폴더를 만드는 방식이 아닙니다.

```text
main.py
config.py
protocol.py
router.py
mock_nodes.py
transport.py
```

처음에는 `config.py`의 `NODE_MODE = "MOCK"`을 유지합니다. 저장 후 Thonny를 닫고 USB를 다시 연결합니다. F5 실행만으로 자동 부팅 확인을 대신하지 않습니다. `tools/`, `tests/`, `.venv/`는 PC용이므로 보드에 복사하지 않습니다.

## 3. 콘솔에서 할 수 있는 일

| 입력 | 동작 |
|---|---|
| `set JAZZ 30` | 재즈바 목표 밝기 30% |
| `set GARDEN 60` | 정원 목표 밝기 60% |
| `step JAZZ` | 현재 목표보다 큰 다음 단계: 0/25/50/75/100 |
| `off` | 선택한 모든 구역을 0%로 설정 |
| `status` | 연결, 목표, 마지막 PWM, 적용 완료 여부 확인 |
| `quit` | 콘솔 종료. 보드는 마지막 출력을 유지 |
| `button JAZZ` | PC 시뮬레이션에서 버튼 이벤트 발생 |
| `dial JAZZ 63` | PC 시뮬레이션에서 다이얼 63% 입력 후 SET 왕복 확인 |
| `mute GARDEN on` / `mute GARDEN off` | PC 시뮬레이션에서 정원 보고 중단 / 재개 |
| `delay GARDEN 4000` | PC 시뮬레이션에서 정원 상태 보고 지연 |

`button/dial/mute/delay`는 `--simulate` 전용 명령입니다. 실제 USB 포트로 연결한 A MOCK 모드는 `gateway/config.py`의 `MOCK_*` 설정으로 시험합니다. 실제 B/C의 dial은 A와 콘솔이 수신할 수 있으며, 자동 다이얼 이벤트 생성은 PC 시뮬레이션에서 제공합니다.

끊김·복구 시험: `mute GARDEN on` → 약 3초 후 OFFLINE → `set GARDEN 20` → `set GARDEN 70` → `mute GARDEN off`. 새 상태를 받은 뒤 최신 요청 70 하나만 전송되어야 합니다. 이후 `status`로 확인합니다. 조도 센서를 측정하는 값이 아니라 PWM 설정값입니다.

기록을 남기거나 같은 포트 재연결을 시도하려면:

```sh
python tools/node_console.py --port "실제_A_포트" --reconnect --log test_run.jsonl
```

콘솔과 3D 웹은 A의 같은 USB 포트를 동시에 열지 않습니다. 화면 시험을 시작할 때 콘솔을 종료하세요.

## 4. 팀원에게 줄 시험 도구

이 폴더를 통째로 전달하면 됩니다. 팀원은 자기 보드의 공통 펌웨어를 `USB_TEST`로 설정하고 다음처럼 확인합니다.

```sh
# 승우: B만 연결
python tools/node_console.py --port "실제_B_포트" --node JAZZ
# 인혜: C만 연결
python tools/node_console.py --port "실제_C_포트" --node GARDEN
```

단일 노드에서는 `set 30`, `step`, `off`도 됩니다. 실제 버튼을 누르면 콘솔이 `input`을 받아 다음 밝기 `set`을 회신합니다. 콘솔/웹이 없을 때 노드가 버튼만으로 목표 밝기를 바꾸는 방식은 현재 공통 규칙과 다릅니다.

**A용 `gateway/` 파일을 B나 C에 올리면 안 됩니다.** B/C는 인혜가 만든 공통 펌웨어와 각자의 `config.py`를 사용합니다.

## 5. 마지막에 합칠 때: A는 빵판 없이 6가닥 연결

전원을 끈 상태에서 아래 신호선을 연결합니다. GPIO 번호와 물리 핀 번호를 구분하세요.

| A의 핀 | 연결 상대 | 용도 |
|---|---|---|
| GP0, 물리 1 | B GP1, 물리 2 | A TX → B RX |
| GP1, 물리 2 | B GP0, 물리 1 | A RX ← B TX |
| GND, 물리 3 | B GND, 물리 3 | 공통 접지 |
| GP4, 물리 6 | C GP1, 물리 2 | A TX → C RX |
| GP5, 물리 7 | C GP0, 물리 1 | A RX ← C TX |
| GND, 물리 8 | C GND, 물리 3 | 공통 접지 |

A 헤더와 B/C 빵판을 연결하려면 **수-암 점퍼 6개**가 맞습니다. A에도 빵판을 사용한다면 수-수 점퍼로 구성할 수 있습니다. A의 핀 아래는 비전도성 받침에 둡니다.

세 보드는 각자의 USB로 전원을 공급하고, 보드 사이에는 위 신호선과 GND만 연결합니다. VBUS/VSYS/3V3 전원핀끼리는 연결하지 않습니다. USB 허브를 써도 PC의 데이터 연결은 A 하나입니다.

1. 인혜의 공통 코드로 B=`JAZZ`, C=`GARDEN`, 둘 다 `UART_RUN` 설정.
2. A에 `python tools/upload_gateway.py --port "실제_A_포트" --mode UART` 실행.
3. 우선 B만 연결하여 `--node JAZZ`로 0/30/100%와 실제 버튼 확인.
4. C를 추가하여 두 구역의 독립 제어·전체 소등 확인.
5. 전원·GND는 유지하고 C의 UART 신호만 분리하여 3초 후 OFFLINE 확인.
6. UART 복원 후 상태 동기화 확인. 마지막에 승우의 웹으로 연결해 같은 동작 확인.

세 사람 모두 모일 필요는 없습니다. 마지막에는 한 사람이 보드·회로 3세트를 받아 실제 연결을 시험하면 됩니다.

## 6. 파일별 역할과 시험

| 위치 | 역할 |
|---|---|
| `gateway/main.py` | Pico 부팅, USB·UART 반복 처리 |
| `gateway/config.py` | MOCK/UART 및 핀·시간 설정 |
| `gateway/router.py` | 구역별 전달, 상태 검증, 3초 연결 판정 |
| `gateway/protocol.py` | JSON 줄 파서·값 검증·공통 메시지 |
| `gateway/transport.py` | USB·UART 입출력, 출력 정체 시 작업량 제한 |
| `gateway/mock_nodes.py` | 실제 GPIO를 사용하지 않는 모의 노드 |
| `tools/node_console.py` | PC 실행 진입점 |
| `tools/console_state.py` | 목표값·버튼·새 연결·대기 요청 관리 |
| `tools/simulator.py` | PC에서 A 라우터와 모의 노드 실행 |
| `tools/upload_gateway.py` | 지정 포트의 A 파일 백업·업로드 |
| `shared/protocol.md` | 팀 통신 규칙 |
| `docs/A_연동안내_20261128.md` | 이번 호환 사항과 웹 담당 인계 |

```sh
python3 -m unittest discover -s tests -v
```

소프트웨어 시험 결과는 `docs/A_검증결과_20261128.txt`에 기록합니다. 실제 Pico/MicroPython, UART 핀·배선, 실제 버튼·LED, 3D 웹과의 전체 시연은 장치가 연결된 후 확인할 항목입니다.

## 구현에 참고한 공식 문서

- [MicroPython RP2 UART](https://docs.micropython.org/en/latest/rp2/quickref.html#uart-serial-bus)
- [MicroPython UART API](https://docs.micropython.org/en/latest/library/machine.UART.html)
- [MicroPython poll API](https://docs.micropython.org/en/latest/library/select.html)
- [mpremote 업로드 및 reset](https://docs.micropython.org/en/latest/reference/mpremote.html)
- [pySerial API](https://pyserial.readthedocs.io/en/latest/pyserial_api.html)
- [Pico 2 W 핀아웃](https://pip-assets.raspberrypi.com/categories/1088-raspberry-pi-pico-2-w/documents/RP-008305-DS-1-pico-2-w-pinout.pdf)

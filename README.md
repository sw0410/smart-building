# 미융소융 스마트 빌딩

3D 웹에서 건물 조명을 관제하고, 재즈바(B 보드)·옥상 정원(C 보드)의 실물 LED와 연동하는 프로젝트.

**A 카드·키패드 인증 추가 버전:** [배선·등록·웹 실행 안내](docs/A_RFID_인계.md). 이 변경을 main에 병합하기 전에는 아래 공개 웹 대신 이 버전의 로컬 웹을 사용합니다.

**기존 공개 웹 (main 배포):** https://sw0410.github.io/smart-building/web/?mock=1

```
웹(3D 관제) ⇄ USB ⇄ A 보드(중앙) ⇄ UART0 ⇄ B 보드 · JAZZ (재즈바)
                                ⇄ UART1 ⇄ C 보드 · GARDEN (옥상 정원)
```

## 빠른 시작 (보드 없이 5분)

1. 리포를 내려받는다: 초록색 **Code → Download ZIP** → 압축 풀기
2. `web` 폴더에서 터미널을 연다
   - Windows: `web` 폴더 빈 곳에서 **Shift + 오른쪽 클릭 → 터미널에서 열기** (또는 탐색기 주소창에 `cmd` 입력 후 Enter)
   - Mac: Finder에서 `web` 폴더를 오른쪽 클릭 → **폴더에서 새로운 터미널**
3. 서버를 켠다
   ```
   python -m http.server 8000
   ```
   `python`이 없다고 나오면 Windows는 `py -m http.server 8000`, Mac은 `python3 -m http.server 8000`
4. Chrome 또는 Edge에서 **http://localhost:8000/?mock=1** 열기
5. 먼저 모의 A 리더기의 **열쇠고리 찍기(T)**로 건물 조작을 해제한 뒤 해 보기
   - 오른쪽 가상 보드의 **버튼(스페이스 키)** → 1층 재즈바가 한 단계씩 밝아짐
   - **동그란 손잡이(가변저항)**를 드래그 → 원하는 밝기로 서서히 바뀜
   - 3D에서 방을 클릭하거나 아래 칩을 눌러 선택 → 조작판으로 밝기 조절
   - **선 뽑기** → 3초 뒤 그 구역이 회색 "확인 불가"
   - 아래 **RFID 리더기** 카드에서 **열쇠고리 찍기(T)** → 건물 전체 조작이 5분간 열림. 다시 찍으면 잠김. 미등록 태그 버튼은 거부 확인용
   - 위쪽 **소리 켜기** → 재즈바·정원 조명이 켜진 만큼 음악이 들림

터미널 창은 보는 동안 켜 둔다 (닫으면 서버도 꺼짐). 끄려면 터미널에서 `Ctrl + C`.

VS Code를 쓰면: **Live Server** 확장 설치 → `web/index.html` 열기 → 오른쪽 아래 **Go Live** → 열린 주소 뒤에 `?mock=1` 붙이기.

### 안 될 때

| 증상 | 원인과 해결 |
|---|---|
| "사이트에 연결할 수 없음" | 서버가 안 켜졌거나 터미널을 닫음 → 3번 다시 |
| 화면이 검게만 나옴 | `index.html`을 더블클릭해서 연 경우 (`file://`) → 반드시 `http://localhost` 로 열기 |
| 재즈바·정원이 회색 "확인 불가" | 주소에 `?mock=1`이 없음 → 실제 보드를 기다리는 정상 상태. 모의 모드로 보려면 붙이기 |
| `python`을 찾을 수 없음 | `py` 또는 `python3`로, 그래도 안 되면 python.org에서 설치하거나 VS Code Live Server 사용 |
| 다른 주소(8000)를 이미 쓰는 중 | `python -m http.server 8080` 으로 바꾸고 주소도 `:8080` |

## 구역

| 구역 | ID | 층 | 연동 |
|---|---|---|---|
| 재즈바 | JAZZ | 1F | 실물 (B 보드) |
| 카페 | CAFE | 2F | 가상 (웹만) |
| 옥상 정원 | GARDEN | 옥상 | 실물 (C 보드) |

구역을 바꾸려면 `web/spaces.js`만 고친다.

## 폴더와 담당

| 폴더 | 담당 | 내용 |
|---|---|---|
| `web/` | 승우 | 3D 관제 웹 |
| `nodes/B/` | 승우 | B 보드 설정(`config.py`), Wokwi 연습 코드(`sim/`) |
| `nodes/common/` | 인혜 | B/C 공통 펌웨어 |
| `nodes/C/` | 인혜 | C 보드 설정 |
| `gateway/` | 주현 | A 보드 중앙 통신 |
| `tools/` | 주현 | PC 시험 도구 |
| `rehearsal/` | 승우 | 보드 없이 전체 리허설 (A·B·C 진짜 코드 + 가짜 하드웨어) |
| `shared/protocol.md` | 셋 다 | 메시지 형식. **바꿀 때는 셋 다에게 알리기** |

## 웹 실행

`import`와 Web Serial 때문에 파일을 더블클릭해서 열면 안 되고, 작은 로컬 서버로 연다.

```
cd web
python -m http.server 8000
```

Chrome 또는 Edge에서:

- **모의 모드** (보드 없이): http://localhost:8000/?mock=1
  화면에 "모의 장치"가 뜨고 오른쪽에 가상 보드(JAZZ, GARDEN)가 나온다.
  스페이스 = 재즈바 버튼, G = 정원 버튼, 동그란 손잡이 = 가변저항, "선 뽑기" = 연결 끊김 시험.
- **리허설** (보드 없이 세 사람 코드를 함께): `python rehearsal/run.py` → http://localhost:8000/?rehearsal  ([rehearsal/README.md](rehearsal/README.md))
- **실제 모드** (A 보드 연결): http://localhost:8000/
  위쪽 "A 보드 연결" 버튼 → A 보드 포트 선택.

VS Code를 쓰면 Live Server 확장으로 `web/index.html`을 열어도 된다 (주소 뒤에 `?mock=1` 붙이기).

Three.js는 `web/lib/`에 들어 있어서 인터넷 없이도 뜬다.

## 보드에 넣을 파일

모든 파일은 Pico의 **맨 위 폴더(루트)**에 저장한다. 보드 안에 폴더를 만들지 않는다.
리포에서 최신 파일을 받아 올린다 (단톡방 파일 말고).

| 보드 | 넣을 파일 | 개수 | 설정 |
|---|---|---|---|
| **A (중앙)** | `gateway/`의 `main.py` `config.py` `protocol.py` `router.py` `mock_nodes.py` `transport.py` `access.py` `access_reader.py` `keypad.py` `mfrc522.py` | 10 | `config.py`의 `NODE_MODE`: 혼자 시험 `"MOCK"` → 통합 `"UART"` |
| **B (재즈바)** | `nodes/common/`의 `main.py` `node_runtime.py` `io_devices.py` `transport.py` `rfid.py` `mfrc522.py` + `nodes/B/config.py` | 7 | `LINK_MODE`: 혼자 시험 `"USB_TEST"` → 통합 `"UART_RUN"` |
| **C (정원)** | `nodes/common/`의 같은 6개 + `nodes/C/config.py` | 7 | `LINK_MODE`: 혼자 시험 `"USB_TEST"` → 통합 `"UART_RUN"` |

- RC522는 이제 A에 연결한다. B에서 리더기를 뗐다면 B의 `RFID_CS = None`. A의 `ACCESS_ALLOWED_UIDS`에 실제 열쇠고리 번호를 등록한다.
- B와 C는 공통 파일이 같고 **`config.py`만 다르다.** 보드에는 이름 그대로 `config.py`로 저장한다.
- C에도 같은 6개를 넣는다. `rfid.py`는 **꼭 필요**(없으면 시작할 때 오류), `mfrc522.py`는 C에선 안 쓰지만 B와 똑같이 맞춰 두면 헷갈리지 않는다.
- A는 `tools/upload_gateway.py --port 포트 --mode MOCK|UART`로 올려도 된다 (기존 파일 백업 후 업로드).
- 넣지 않는 것: `README.md`, `WIRING.md`, `mfrc522-LICENSE.txt`, `sim/`, `tests/`, `tools/`, `rehearsal/`, `web/`
- 웹은 보드에 넣지 않고 PC에서 연다: Pages 링크 또는 `web/`에서 로컬 서버.
- 올린 뒤 Thonny를 닫고 USB를 다시 꽂아야 웹이 포트를 열 수 있다.

## 웹 파일 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 틀 |
| `main.js` | 시작점. `?mock=1`이면 `mock.js`, 아니면 `serial.js`로 연결 |
| `spaces.js` | 구역 목록 |
| `scene.js` | 3D 건물 그리기만 (통신 모름) |
| `control.js` | 구역 상태, 조작판, 메시지 처리 (규칙은 `shared/protocol.md`) |
| `serial.js` | 실제 연결 (Web Serial, 줄 단위로 모으기) |
| `mock.js` | 가상 보드 (펌웨어 동작 흉내) |
| `rehearsal.js` | 리허설 허브 연결 + 가짜 하드웨어 패널 |
| `reader_panel.js` | 모의·리허설용 A 카드 인증 리더기 |
| `audio.js` | 재즈바·정원 음악 (브라우저 합성음, `web/audio/jazz.mp3` 등이 있으면 그 파일) |
| `log.js` | 아래 기록창 |

`serial.js`, `mock.js`, `rehearsal.js`는 똑같은 모양(`send(line)`, `onLine`)이라 `control.js`는 셋을 구분하지 않는다.

## 시연 체크리스트

- [ ] 시연 PC에서 `python -m http.server` 실행, Chrome/Edge로 http://localhost:8000/
- [ ] **Thonny 닫기** (포트를 잡고 있으면 웹이 연결 못 함)
- [ ] A 보드 USB 연결 → "A 보드 연결" 버튼 → 포트 선택
- [ ] B/C 보드 `LINK_MODE = "UART_RUN"`, UART 배선, **GND 공통**, (+) 전원 레일은 서로 연결하지 않기
- [ ] 재즈바·정원이 "연결됨"이 되는지 (1초 안에)
- [ ] A의 등록 열쇠고리 → 건물 조작 해제, 미등록 태그/다시 잠금은 차단
- [ ] 버튼 → 웹에 input 도착 → set 회신 → LED와 3D 같이 밝아짐
- [ ] JAZZ 명령이 GARDEN을 바꾸지 않는지
- [ ] 한 보드의 TX/RX만 빼서 "확인 불가" 표시, 다시 꽂으면 복구
- [ ] F11 전체 화면, "자동으로 천천히 둘러보기" 켜기

## 팀 규칙

- 자기 폴더만 고친다. 남의 폴더에 필요한 수정은 담당자에게 요청한다.
- 올리는 방법: 주현은 리포에 직접 올린다 (협업자). 인혜는 폴더째 zip을 승우에게 보내면 승우가 `nodes/common/`, `nodes/C/`에 올린다.
- 보드 코드 원본은 PC에 저장 → 리포에 올리기 → 리포에서 받아 보드에 업로드. 최신 코드는 단톡방 파일이 아니라 리포에서 받는다.
- 공통 펌웨어는 인혜가 관리하고, B는 `config.py`만 바꿔 쓴다. 각자 다른 사본을 두지 않는다.
- `shared/protocol.md`를 바꾸면 셋 다에게 알리고, 파일 아래의 예시 메시지로 다시 시험한다.
- "각자 개발 완료"와 "전체 통합 완료"는 따로 기록한다.

## GitHub에 파일 올리기 (Git을 안 써 봤다면)

1. GitHub 리포 페이지에서 **Add file → Upload files**
2. 자기 폴더의 파일을 끌어다 놓기 (폴더째 끌어도 경로가 유지된다)
3. 아래 칸에 무엇을 바꿨는지 한 줄 쓰고 **Commit changes**

GitHub Pages가 켜져 있어서 `main`에 올리면 1~2분 뒤 https://sw0410.github.io/smart-building/web/?mock=1 에 자동 반영된다. 실제 보드 연결도 이 주소(https)에서 동작한다.

# 미융소융 스마트 빌딩

Pico 2 W 보드 세 대로 3D 빌딩을 조작하는 프로젝트예요. 카드를 찍어 잠금을 풀고, 조이스틱으로 층을 옮겨 다니다가, 옥상에서 크리스마스 정원으로 들어가요.

![빌딩 관제 화면](docs/preview/6-building-stage.jpg)

## 1. 코드 받기

처음이면:

```sh
git clone https://github.com/sw0410/smart-building.git
```

이미 받아 두었으면 그 폴더에서:

```sh
git checkout main
git pull
```

## 2. 보드 없이 화면만 보기

```sh
python tools/run_access_web.py
```

화면에 나온 주소 뒤에 `?mock=1`을 붙여서 Chrome으로 열면 돼요. (Mac은 `python3`)

| 키보드 | 하는 일 |
|---|---|
| T | 카드 찍기 |
| 방향키 | 조이스틱 |
| E | 조이스틱 누르기 |
| Space | B 버튼 |
| F | 발표용 전체 화면 |

## 3. 실물 보드로 하기

1. **배선**: 그림대로 꽂아요. → [A](docs/wiring/A-final.png) · [B](docs/wiring/B-final.png) · [C](docs/wiring/C-final.png)
2. **파일 올리기**: Thonny로 각 보드 맨 위 폴더(`/`)에 올려요.
   - A: `gateway/` 안의 `.py` 10개 (`__init__.py`는 빼고)
   - B: `nodes/common/` 안의 4개 + `nodes/B/config.py`
   - C: `nodes/common/` 안의 4개 + `nodes/C/config.py`
3. **웹 열기**: `python tools/run_access_web.py` → 나온 주소를 Chrome으로 열기 (`?mock=1` 없이)
4. **연결**: Thonny를 끄고, 웹에서 **A 보드 연결**을 눌러 A의 USB 포트를 골라요.
5. **카드 찍기**: A의 카드 리더에 카드를 대면 잠금이 풀려요.

## 4. 조작법

| B 보드 | 빌딩 화면 | 정원 화면 |
|---|---|---|
| 조이스틱 위아래 | 층 이동 | 곰 이동 |
| 조이스틱 좌우 | 같은 층에서 구역 이동 | 곰 이동 |
| 조이스틱 누르기 | 확대 · 옥상에서는 정원으로 | 곰 인사 |
| 버튼 | 고른 곳 조명 | 트리 조명 |
| 가변저항 | 음악 · 커튼 · 환기팬 · 눈 | 눈 |

## 5. 세 보드가 하는 일

```text
웹(PC) ←USB→ A ←선 3개→ B (버튼 · 가변저항 · 조이스틱)
              └←선 3개→ C (버튼 · 옥상 정원)
A: 카드 인증 + 메시지 전달
```

| 담당 | 보드 | 폴더 |
|---|---|---|
| 주현 | A | `gateway/` |
| 승우 | B · 웹 | `nodes/B/` · `web/` |
| 인혜 | C · 공통 코드 | `nodes/common/` · `nodes/C/` |

## 더 자세한 내용

- [배선도 모음](docs/wiring/README.md)
- [자세한 설명 (예전 README)](docs/README_자세히.md)
- [통신 규칙](shared/protocol.md)

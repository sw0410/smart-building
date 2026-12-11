# 웹 디자인 · 무대 모드 미리보기

브랜치 `design/christmas-stage`에서 바뀐 화면입니다. 기능과 메시지 형식은 그대로이고 모양과 시연용 화면만 바뀌었어요.

| | |
|---|---|
| ![조작 화면](1-operator.jpg) 조작 화면 (따뜻한 디자인) | ![시작 표지](2-stage-title.jpg) 무대 모드 시작 표지 |
| ![문 열림](3-stage-gate-open.jpg) 카드로 문 열림 + 반짝이 | ![눈과 캐럴](4-stage-snow-carol.jpg) 눈 · 캐럴 |
| ![4:3](5-stage-4x3.jpg) 4:3 프로젝터에서 | |

## 직접 열어 보기

1. 이 브랜치를 받는다: GitHub에서 브랜치를 `design/christmas-stage`로 바꾼 뒤 **Code → Download ZIP**
2. `web` 폴더에서 `python -m http.server 8000`
3. Chrome에서 http://localhost:8000/?mock=1
4. **F** = 무대 모드 (Enter로 시작, Esc로 나가기)
   - 모의 모드 키: **T** 카드 찍기, **Space** 트리 버튼, **G** 울타리 버튼, **방향키** 곰, **E** 인사
   - 눈은 오른쪽 아래 가상 보드의 손잡이를 돌린다

## 의견 주는 법

PR에 댓글로 "어느 화면의 무엇을 어떻게"만 적어 주세요. 예: "곰 말풍선 글씨 조금 작게", "문 열림 알림 문구 바꾸기".
곰 말풍선과 알림 문구는 `web/stage_mode.js` 맨 위 `LINES`에 모여 있어요.

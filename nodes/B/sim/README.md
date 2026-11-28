# nodes/B/sim/ — Wokwi 연습용 (담당: 승우)

실제 보드에는 공통 펌웨어(`nodes/common`)가 올라간다. 이 코드는 연습용이자 메시지 형식 예시.

1. wokwi.com → New Project → Raspberry Pi Pico → MicroPython
2. `diagram.json` 내용을 Wokwi의 `diagram.json`에 붙여 넣기 (버튼 GP14, LED GP15+330Ω, 가변저항 GP26)
3. `main.py` 내용을 Wokwi의 `main.py`에 붙여 넣고 실행
4. 시리얼 창: 버튼·가변저항을 움직이면 `input` 줄, `{"type":"set","node":"JAZZ","seq":1,"level":30}` 입력하면 LED 페이드와 `state` 줄

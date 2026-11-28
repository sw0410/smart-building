# B 보드(재즈바) 설정 — 담당: 승우
# 공통 코드(nodes/common, 담당: 인혜)가 이 값을 읽는다.
# 이름·형식은 인혜의 공통 코드에 맞춰 조정할 것. 공통 코드는 복사본을 따로 고치지 않는다.

NODE_ID = "JAZZ"

# 개발 중: "USB_TEST" (PC와 USB로 직접) / 통합 때: "UART_RUN" (A 보드와 UART로)
LINK_MODE = "USB_TEST"

BUTTON_PIN = 14     # GP14, 물리 19번. PULL_UP, 누르면 0
LED_PIN = 15        # GP15, 물리 20번. PWM
DIAL_PIN = 26       # GP26(ADC0), 물리 31번. B10K 가변저항 가운데 다리 (제안, protocol.md 참고)

UART_ID = 0         # UART0
UART_TX_PIN = 0     # GP0, 물리 1번 → A의 RX
UART_RX_PIN = 1     # GP1, 물리 2번 ← A의 TX
BAUDRATE = 115200

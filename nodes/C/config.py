# 스마트빌딩 공통 구역 환경 설정
# C 담당 - 옥상 정원

NODE_ID = "GARDEN"

# 개별 개발 모드
LINK_MODE = "USB_TEST"

# LED 및 버튼 핀 설정
LED_PIN = 15
BUTTON_PIN = 14

# UART 통신 핀 설정
UART_ID = 0
UART_TX = 0
UART_RX = 1
UART_BAUDRATE = 115200

# LED 설정
PWM_FREQ = 1000
FADE_INTERVAL_MS = 20

# 버튼 중복 입력 방지
DEBOUNCE_MS = 50

# 상태 보고 주기
STATE_INTERVAL_MS = 1000
ACTIVE_STATE_INTERVAL_MS = 100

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

# 가변저항(B10K) 가운데 다리 ADC 핀. 정원에 가변저항을 달면 26으로 바꾼다 (물리 31번).
# None이면 가변저항 기능을 끈다 (안 단 상태로 켜면 떠 있는 핀 잡음이 밝기를 바꿀 수 있음)
DIAL_PIN = None

# RFID 리더기(RC522). 정원에는 달지 않으므로 None (B 설정 참고)
RFID_CS = None

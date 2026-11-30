# 스마트빌딩 공통 구역 환경 설정
# B 담당 - 재즈바 (승우)
# 공통 코드(nodes/common, 담당: 인혜)가 읽는 값. 이름은 nodes/C/config.py와 같게 맞춘다.

NODE_ID = "JAZZ"

# 개별 개발 모드: "USB_TEST" (PC와 USB로 직접) / 통합: "UART_RUN" (A 보드와 UART로)
LINK_MODE = "USB_TEST"

# LED 및 버튼 핀 설정
LED_PIN = 15        # GP15, 물리 20번
BUTTON_PIN = 14     # GP14, 물리 19번

# UART 통신 핀 설정 (A의 UART0과 연결)
UART_ID = 0
UART_TX = 0         # GP0, 물리 1번 → A의 RX
UART_RX = 1         # GP1, 물리 2번 ← A의 TX
UART_BAUDRATE = 115200

# LED 설정
PWM_FREQ = 1000
FADE_INTERVAL_MS = 20

# 버튼 중복 입력 방지
DEBOUNCE_MS = 50

# 상태 보고 주기
STATE_INTERVAL_MS = 1000
ACTIVE_STATE_INTERVAL_MS = 100

# 가변저항(B10K) 가운데 다리: GP26(ADC0), 물리 31번
# 제안 단계라 공통 코드에서 아직 쓰지 않음 (shared/protocol.md의 dial 참고)
DIAL_PIN = 26

# RFID 리더기(RC522) — SPI1. 배선은 nodes/B/WIRING.md
# RC522는 3.3V 전용 (5V 연결 금지)
RFID_SPI_ID = 1
RFID_SCK = 10       # GP10, 물리 14번 → RC522 SCK
RFID_MOSI = 11      # GP11, 물리 15번 → RC522 MOSI
RFID_MISO = 12      # GP12, 물리 16번 → RC522 MISO
RFID_CS = 13        # GP13, 물리 17번 → RC522 SDA(SS)
RFID_RST = 9        # GP9,  물리 12번 → RC522 RST

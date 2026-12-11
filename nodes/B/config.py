# 스마트빌딩 공통 구역 환경 설정
# B 담당 - 트리 조명·눈·조이스틱 (승우). 노드 ID는 JAZZ.
# 공통 코드(nodes/common, 담당: 인혜)가 읽는 값. 이름은 nodes/C/config.py와 같게 맞춘다.

NODE_ID = "JAZZ"

# 기본값은 A 보드와 UART 통합. PC에서 개별 시험할 때만 "USB_TEST"로 바꾼다.
LINK_MODE = "UART_RUN"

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
# 공통 코드에서 input/dial 이벤트로 A에 전송한다. 웹은 이 값을 눈의 양으로 쓴다.
DIAL_PIN = 26

# 아날로그 조이스틱. 핀이 None 이면 공통 코드가 조이스틱을 켜지 않는다.
# VRx GP27(ADC1, 물리 32), VRy GP28(ADC2, 물리 34), SW GP16(물리 21, 내부 풀업).
# 전원은 3V3(OUT). 5V(VBUS)에 연결하지 않는다.
JOY_X_PIN = 27
JOY_Y_PIN = 28
JOY_SW_PIN = 16
JOY_INVERT_X = False
JOY_INVERT_Y = False
JOY_DEADZONE = 8

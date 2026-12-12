"""A only. UART is the physical A/B/C setup; MOCK is an explicit test option."""
NODE_MODE = "UART"
BAUDRATE = 115200
UART_JAZZ_ID = 0
UART_JAZZ_TX = 0
UART_JAZZ_RX = 1
UART_GARDEN_ID = 1
UART_GARDEN_TX = 4
UART_GARDEN_RX = 5
OFFLINE_MS = 3000
LINK_INTERVAL_MS = 1000
MAX_LINE_BYTES = 512
RX_BYTES_PER_TICK = 256
TX_BYTES_PER_TICK = 128
LOOP_SLEEP_MS = 2

# MOCK deliberately has no GPIO output. These values emulate the node contract.
MOCK_FADE_MS = 500
MOCK_REPORT_MS = 100
MOCK_STATE_MS = 1000
MOCK_DELAY_MS = 0
MOCK_SILENT_NODES = ()       # e.g. ("GARDEN",) to emulate no response
MOCK_BUTTON_INTERVAL_MS = 0 # e.g. 5000: emit a JAZZ button event every 5 seconds

# Access is always required, including MOCK. Empty UID allowlist grants no RFID
# access. Scan a tag, copy its uppercase UID from the web status, then configure.
ACCESS_ALLOWED_UIDS = ()
# 0 = stay unlocked until the card is tapped again or the web relock button.
# A positive value (max 300000) is the old auto-relock timer.
ACCESS_TIMEOUT_MS = 0
# 테스트용 임시 열림: True면 카드 없이 늘 열린 상태. 카드 시연 전에는 False로 되돌린다.
ACCESS_TEST_OPEN = False
ACCESS_REPORT_MS = 1000
# Public classroom demonstration PIN; change it before a real installation.
ACCESS_PIN = "1234"
# 1234 다음 * 로 열기, # 로 입력 지우기 / 다시 잠금
ACCESS_PIN_ENTER = "*"
ACCESS_PIN_CLEAR = "#"
ACCESS_PIN_RETRY_MS = 30000
ACCESS_PIN_ATTEMPTS = 3

# Reader enable only: False disables RFID hardware, never bypasses access.
RFID_ENABLED = True
RFID_SPI_ID = 1
RFID_SCK = 10
RFID_MOSI = 11
RFID_MISO = 12
RFID_CS = 13
RFID_RST = 9
RFID_BAUDRATE = 1000000
RFID_POLL_MS = 100
RFID_RELEASE_MS = 1500
RFID_RETRY_MS = 2000
RFID_HEALTH_MS = 1000

# False leaves the keypad wired and the scanner code in place, but A does not
# read it. RFID is the only way to open or lock the gate. Set True to scan again.
KEYPAD_ENABLED = True
# Seven-wire keypad layout must be calibrated before PIN can be entered.
# These pins do not overlap either UART or RC522 SPI1.
KEYPAD_PINS = (2, 3, 6, 7, 8, 14, 15)
KEYPAD_MAP_FILE = "keypad_map.json"

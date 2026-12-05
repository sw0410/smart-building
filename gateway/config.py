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
ACCESS_TIMEOUT_MS = 300000
ACCESS_REPORT_MS = 1000
# Public classroom demonstration PIN; change it before a real installation.
ACCESS_PIN = "1234"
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

# Seven-wire keypad layout must be calibrated before PIN can be entered.
# These pins do not overlap either UART or RC522 SPI1.
KEYPAD_PINS = (2, 3, 6, 7, 8, 14, 15)
KEYPAD_MAP_FILE = "keypad_map.json"

# Keep disabled until the two-pin buzzer type/current and drive circuit are
# confirmed. GP16 = physical pin 21. PASSIVE plays notes; ACTIVE pulses HIGH.
BUZZER_ENABLED = False
BUZZER_PIN = 16
BUZZER_MODE = "PASSIVE"      # "PASSIVE" or high-trigger "ACTIVE"
BUZZER_DUTY_U16 = 32768      # 50% PWM for PASSIVE; ignored by ACTIVE

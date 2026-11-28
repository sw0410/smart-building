"""A only. Start in MOCK; change NODE_MODE to UART for the final wiring test."""
NODE_MODE = "MOCK"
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

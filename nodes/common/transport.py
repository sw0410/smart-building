import sys
import select
import json
from machine import UART, Pin
import config

# 수신 데이터 임시 저장 공간
rx_buffer = ""

uart = None
poll = None

# 통신 모드 설정
if config.LINK_MODE == "USB_TEST":

    poll = select.poll()
    poll.register(sys.stdin, select.POLLIN)

elif config.LINK_MODE == "UART_RUN":

    uart = UART(
        config.UART_ID,
        baudrate=config.UART_BAUDRATE,
        tx=Pin(config.UART_TX),
        rx=Pin(config.UART_RX)
    )

else:
    raise ValueError("Invalid LINK_MODE")


# 명령 수신
def read_lines():
    global rx_buffer

    lines = []

    # USB 통신
    if config.LINK_MODE == "USB_TEST":

        while poll.poll(0):
            char = sys.stdin.read(1)

            if not char:
                break

            rx_buffer += char

    # UART 통신
    elif config.LINK_MODE == "UART_RUN":

        if uart.any():
            data = uart.read()

            if data:
                rx_buffer += data.decode("utf-8")

    # 줄바꿈을 기준으로 메시지 분리
    while "\n" in rx_buffer:

        line, rx_buffer = rx_buffer.split("\n", 1)
        line = line.strip()

        if line:
            lines.append(line)

    return lines


# 상태 및 이벤트 전송
def send_message(message):

    data = json.dumps(message) + "\n"

    if config.LINK_MODE == "USB_TEST":

        sys.stdout.write(data)

    elif config.LINK_MODE == "UART_RUN":

        uart.write(data.encode("utf-8"))

"""Upload this and the other gateway modules to Pico A's root as main.py."""


def run():
    import time
    import config
    from protocol import NODES
    from router import Router
    from mock_nodes import MockNodes
    from transport import USBTransport, UARTTransport

    if config.NODE_MODE not in ("MOCK", "UART"):
        raise ValueError("config.NODE_MODE must be MOCK or UART")
    usb = USBTransport(config.MAX_LINE_BYTES)
    ports = {}
    mock = None
    if config.NODE_MODE == "UART":
        ports["JAZZ"] = UARTTransport(config.UART_JAZZ_ID, config.UART_JAZZ_TX,
            config.UART_JAZZ_RX, config.BAUDRATE, config.MAX_LINE_BYTES)
        ports["GARDEN"] = UARTTransport(config.UART_GARDEN_ID, config.UART_GARDEN_TX,
            config.UART_GARDEN_RX, config.BAUDRATE, config.MAX_LINE_BYTES)
    else:
        mock = MockNodes(config.MOCK_FADE_MS, config.MOCK_REPORT_MS,
                         config.MOCK_STATE_MS, time.ticks_diff)
        for node in NODES:
            mock.nodes[node].delay_ms = config.MOCK_DELAY_MS
            mock.nodes[node].silent = node in config.MOCK_SILENT_NODES

    def send_node(node, message):
        if mock is not None:
            return mock.send(node, message, time.ticks_ms())
        return ports[node].send(message)

    router = Router(send_node, usb.send, config.NODE_MODE, config.OFFLINE_MS,
                    config.LINK_INTERVAL_MS, time.ticks_diff)
    last_button = time.ticks_ms()
    try:
        while True:
            for message in usb.read_messages(config.RX_BYTES_PER_TICK):
                router.route_command(message)
            now = time.ticks_ms()
            if mock is not None:
                interval = config.MOCK_BUTTON_INTERVAL_MS
                if interval and time.ticks_diff(now, last_button) >= interval:
                    mock.nodes["JAZZ"].button()
                    last_button = now
                for node, message in mock.poll(now):
                    router.handle_node_message(node, message, now)
            else:
                for node in NODES:
                    for message in ports[node].read_messages(config.RX_BYTES_PER_TICK):
                        router.handle_node_message(node, message, now)
            router.check_timeout(now)
            usb.flush(config.TX_BYTES_PER_TICK)
            time.sleep_ms(config.LOOP_SLEEP_MS)
    finally:
        for port in ports.values():
            port.close()


if __name__ == "__main__":
    run()

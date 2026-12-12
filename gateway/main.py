"""Upload this and the other gateway modules to Pico A's root as main.py."""


def run():
    import time
    import config
    from protocol import NODES
    from router import Router
    from access import AccessController
    from access_reader import AccessReader
    from keypad import KeypadReader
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

    access = AccessController(usb.send,
        allowed_uids=config.ACCESS_ALLOWED_UIDS,
        timeout_ms=config.ACCESS_TIMEOUT_MS, report_ms=config.ACCESS_REPORT_MS,
        diff=time.ticks_diff, now_ms=time.ticks_ms, pin=config.ACCESS_PIN,
        pin_retry_ms=config.ACCESS_PIN_RETRY_MS,
        pin_attempts=config.ACCESS_PIN_ATTEMPTS,
        enter_key=getattr(config, "ACCESS_PIN_ENTER", "#"),
        clear_key=getattr(config, "ACCESS_PIN_CLEAR", "*"))
    reader = AccessReader(config, diff=time.ticks_diff)
    keypad = KeypadReader(config, diff=time.ticks_diff) if getattr(config, "KEYPAD_ENABLED", True) else None
    router = Router(send_node, usb.send, config.NODE_MODE, config.OFFLINE_MS,
                    config.LINK_INTERVAL_MS, time.ticks_diff, access=access)
    access.tick(time.ticks_ms())
    usb.flush(config.MAX_LINE_BYTES)  # Start the boot-locked report before later updates.
    last_button = time.ticks_ms()
    test_open = getattr(config, "ACCESS_TEST_OPEN", False)
    try:
        while True:
            observation = reader.poll(time.ticks_ms())
            now = time.ticks_ms()  # A hardware poll may take measurable time.
            access.set_reader(observation['reader'], now)
            if observation['uid'] is not None:
                access.on_uid(observation['uid'], now, observation['new_tap'])
            if keypad is not None:
                keys = keypad.poll(time.ticks_ms())
                now = time.ticks_ms()
                access.set_keypad(keys['keypad'], now)
                if keys['cancel']:
                    access.cancel_pin(now)
                elif keys['key'] is not None:
                    access.on_key(keys['key'], now)
            else:
                access.note_keypad_disabled(time.ticks_ms())
            access.tick(time.ticks_ms())
            for message in usb.read_messages(config.RX_BYTES_PER_TICK):
                router.route_command(message, time.ticks_ms())
            if test_open and access.status != 'unlocked':
                # 테스트용: 웹의 잠금 확인에는 먼저 응답한 뒤 다시 연다. 발표 전 False로.
                access._grant('rfid', time.ticks_ms())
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
        reader.close()
        if hasattr(keypad, "close"):
            keypad.close()
        for port in ports.values():
            port.close()


if __name__ == "__main__":
    run()

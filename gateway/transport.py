"""Bounded USB line I/O and UART transport. Hardware imports are lazy."""
try:
    from .protocol import LineDecoder, encode
except ImportError:
    from protocol import LineDecoder, encode


class USBTransport:
    def __init__(self, max_line=512, stdin=None, stdout=None, select_module=None,
                 now_ms=None, diff=None):
        import sys
        import time
        if select_module is None:
            import select as select_module
        self.select = select_module
        self.now_ms = now_ms or getattr(time, "ticks_ms", lambda: int(time.monotonic()*1000))
        self.diff = diff or getattr(time, "ticks_diff", lambda a,b: a-b)
        self.input = stdin if stdin is not None else getattr(sys.stdin, "buffer", sys.stdin)
        self.output = stdout if stdout is not None else getattr(sys.stdout, "buffer", sys.stdout)
        self.poll_in = select_module.poll()
        self.poll_out = select_module.poll()
        self.poll_in.register(self.input, select_module.POLLIN)
        self.poll_out.register(self.output, select_module.POLLOUT)
        self.decoder = LineDecoder(max_line)
        self.pending = []
        self.active = b""
        self.offset = 0
        self.active_started = 0
        self.active_ttl = 1500
        self.dropped = 0
        self.errors = 0

    def read_messages(self, budget=256):
        chunk = bytearray()
        try:
            for _ in range(budget):
                events = self.poll_in.poll(0)
                if not events or not (events[0][1] & self.select.POLLIN):
                    break
                byte = self.input.read(1)
                if not byte:
                    break
                if isinstance(byte, str):
                    byte = byte.encode("utf-8")
                chunk.extend(byte)
        except OSError:
            self.errors += 1
        return self.decoder.feed(chunk)

    def send(self, message):
        key = (message["type"], message.get("node"))
        frame = encode(message)
        # Latest unsent reports replace older reports. Input events stay distinct.
        if key[0] != "input":
            for i, (old_key, _, _) in enumerate(self.pending):
                if key == old_key:
                    self.pending[i] = (key, frame, self.now_ms())
                    return
        if len(self.pending) >= 24:
            self.pending.pop(0)
            self.dropped += 1
        self.pending.append((key, frame, self.now_ms()))

    def flush(self, budget=128):
        # Poll for each byte: do not issue a large write merely because there
        # was room for at least one byte. Delivery still requires node STATE.
        for _ in range(budget):
            now = self.now_ms()
            if self.active and self.diff(now, self.active_started) >= self.active_ttl:
                # Invalidate a partly transmitted stale JSON, even if only its
                # LF was missing. A bare LF might otherwise commit an old click.
                self.active = b"!\n"
                self.offset = 0
                self.active_started = now
                self.active_ttl = 1500
                self.dropped += 1
            events = self.poll_out.poll(0)
            if not events or not (events[0][1] & self.select.POLLOUT):
                return
            if not self.active:
                while self.pending:
                    key, frame, created = self.pending.pop(0)
                    ttl = 500 if key[0] == "input" else 1500
                    if self.diff(now, created) < ttl:
                        self.active = frame
                        self.active_started = created
                        self.active_ttl = ttl
                        break
                    self.dropped += 1
                if not self.active:
                    return
                self.offset = 0
            try:
                count = self.output.write(self.active[self.offset:self.offset+1])
            except OSError:
                self.errors += 1
                return
            if not count:
                return
            self.offset += count
            if self.offset >= len(self.active):
                self.active = b""


class UARTTransport:
    def __init__(self, uart_id, tx, rx, baudrate=115200, max_line=512):
        from machine import UART, Pin
        self.uart = UART(uart_id, baudrate=baudrate, bits=8, parity=None, stop=1,
                         tx=Pin(tx), rx=Pin(rx), timeout=0, timeout_char=0,
                         rxbuf=1024, txbuf=512)
        self.decoder = LineDecoder(max_line)
        self.errors = 0

    def read_messages(self, budget=256):
        try:
            available = self.uart.any()
            if available:
                return self.decoder.feed(self.uart.read(min(available, budget)))
        except OSError:
            self.errors += 1
        return []

    def send(self, message):
        frame = encode(message)
        try:
            count = self.uart.write(frame)
            if count == len(frame):
                return True
            # Discard the failed command; terminate a possible partial frame.
            self.uart.write(b"\n")
        except OSError:
            pass
        self.errors += 1
        return False

    def close(self):
        self.uart.deinit()

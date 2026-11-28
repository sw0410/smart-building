"""Two simulated nodes, for A without B/C. No machine/Pin/PWM imports."""
try:
    from .protocol import NODES, valid_set, integer
except ImportError:
    from protocol import NODES, valid_set, integer


def elapsed(now, before):
    return now - before


class MockNode:
    def __init__(self, node, fade_ms=500, report_ms=100, state_ms=1000, diff=elapsed):
        self.node = node
        self.fade_ms = fade_ms
        self.report_ms = report_ms
        self.state_ms = state_ms
        self.diff = diff
        self.level = 0
        self.target = 0
        self.seq = 0
        self.start_level = 0
        self.started = None
        self.last_report = None
        self.first = True
        self.dirty = False
        self.silent = False
        self.delay_ms = 0
        self.delayed = None
        self.buttons = 0
        self.accepted = []
        self.dial_value = None

    def state(self):
        return {"type": "state", "node": self.node, "seq": self.seq,
                "level": self.level, "target": self.target,
                "phase": "fading" if self.started is not None else "done"}

    def _advance(self, now):
        if self.started is not None:
            age = self.diff(now, self.started)
            if age >= self.fade_ms or self.fade_ms <= 0:
                self.level = self.target
                self.started = None
                self.dirty = True
            else:
                self.level = self.start_level + int((self.target-self.start_level)*age/self.fade_ms)

    def accept(self, message, now):
        if not valid_set(message) or message["node"] != self.node:
            return False
        self._advance(now)
        self.seq = message["seq"]
        self.target = message["level"]
        self.start_level = self.level
        self.started = now if self.level != self.target and self.fade_ms > 0 else None
        if self.started is None:
            self.level = self.target
        self.dirty = True
        # Capture acceptance immediately, even if another SET arrives before
        # the next polling cycle. A delayed/silent test deliberately suppresses it.
        if not self.silent and not self.delay_ms:
            if len(self.accepted) >= 32:
                self.accepted.pop(0)
            self.accepted.append(self.state())
        return True

    def button(self):
        # A button only sends an input event. The PC chooses its next target.
        self.buttons = min(self.buttons + 1, 16)

    def dial(self, value):
        if not integer(value, 0, 100):
            raise ValueError("dial value must be an integer from 0 to 100")
        # Like hardware input: report intent; the controller sends the SET.
        self.dial_value = value

    def poll(self, now):
        self._advance(now)
        output = []
        if self.first:
            if not self.silent:
                output.append({"type": "hello", "node": self.node})
            self.first = False
        if self.silent:
            self.delayed = None
            self.buttons = 0
            self.accepted = []
            self.dial_value = None
            return output
        output.extend(self.accepted)
        self.accepted = []
        if self.dial_value is not None:
            output.append({"type": "input", "node": self.node, "event": "dial", "value": self.dial_value})
            self.dial_value = None
        while self.buttons:
            output.append({"type": "input", "node": self.node, "event": "step"})
            self.buttons -= 1
        # Delay the next snapshot, coalescing to current state rather than a
        # historical report queue. Useful for timeout/recovery experiments.
        if self.delayed is not None and self.diff(now, self.delayed) >= self.delay_ms:
            output.append(self.state())
            self.delayed = None
            self.last_report = now
            self.dirty = False
        interval = self.report_ms if self.started is not None else self.state_ms
        due = self.dirty or self.last_report is None or self.diff(now, self.last_report) >= interval
        if due and self.delayed is None:
            if self.delay_ms:
                self.delayed = now
            else:
                output.append(self.state())
                self.last_report = now
                self.dirty = False
        return output


class MockNodes:
    def __init__(self, fade_ms=500, report_ms=100, state_ms=1000, diff=elapsed):
        self.nodes = {node: MockNode(node, fade_ms, report_ms, state_ms, diff) for node in NODES}

    def send(self, node, message, now):
        return self.nodes[node].accept(message, now)

    def poll(self, now):
        output = []
        for node in NODES:
            for message in self.nodes[node].poll(now):
                output.append((node, message))
        return output

"""Interface v3, shared by MicroPython firmware and the desktop test tools."""
try:
    import ujson as json
except ImportError:
    import json

NODES = ("JAZZ", "GARDEN")


def integer(value, low=0, high=None):
    # bool is an int subclass on Python: reject True/False explicitly.
    return type(value) is int and value >= low and (high is None or value <= high)


def valid_uid(value):
    # Local A RFID tag id: upper-case hex, 4..10 bytes.
    return (isinstance(value, str) and 8 <= len(value) <= 20 and len(value) % 2 == 0
            and all(ch in "0123456789ABCDEF" for ch in value))


def valid_set(message):
    return (isinstance(message, dict) and message.get("type") == "set"
            and message.get("node") in NODES and integer(message.get("seq"))
            and integer(message.get("level"), 0, 100))


def valid_access_command(message):
    # Host commands cannot provide credentials or spoof an access-state frame.
    return (isinstance(message, dict) and set(message) == {'type', 'action'}
            and message.get('type') == 'access'
            and message.get('action') in ('lock', 'status'))


def valid_node_message(message, node):
    if not isinstance(message, dict) or node not in NODES or message.get("node") != node:
        return False
    kind = message.get("type")
    if kind == "hello":
        return True
    if kind == "input":
        event = message.get("event")
        if event == "step" or event == "wave":
            return True
        if event == "dial" and integer(message.get("value"), 0, 100):
            return True
        if event == "joy":
            return integer(message.get("x"), -100, 100) and integer(message.get("y"), -100, 100)
        return False
    if kind != "state":
        return False
    # The team's web protocol uses null before the first SET; v3 used zero.
    # Preserve either on the wire. SET still requires a non-negative integer.
    return ("seq" in message and (message["seq"] is None or integer(message["seq"]))
            and integer(message.get("level"), 0, 100)
            and integer(message.get("target"), 0, 100)
            and message.get("phase") in ("fading", "done")
            and (message["phase"] != "done" or message["level"] == message["target"]))


def clean(message):
    if message["type"] == "input" and message.get("event") == "dial":
        return {key: message[key] for key in ("type", "node", "event", "value")}
    if message["type"] == "input" and message.get("event") == "joy":
        return {key: message[key] for key in ("type", "node", "event", "x", "y")}
    fields = {
        "set": ("type", "node", "seq", "level"),
        "state": ("type", "node", "seq", "level", "target", "phase"),
        "input": ("type", "node", "event"),
        "hello": ("type", "node"),
        "link": ("type", "node", "status", "source"),
    }
    return {key: message[key] for key in fields[message["type"]]}


def encode(message):
    return (json.dumps(message) + "\n").encode("utf-8")


def next_level(target):
    if not integer(target, 0, 100):
        raise ValueError("target must be an integer from 0 to 100")
    for level in (0, 25, 50, 75, 100):
        if level > target:
            return level
    return 0


class LineDecoder:
    """Bounded line buffer. Oversized frames are discarded through their LF."""

    def __init__(self, max_length=512):
        self.max_length = max_length
        self.buffer = bytearray()
        self.discarding = False
        self.errors = 0

    def feed(self, data):
        messages = []
        if not data:
            return messages
        if isinstance(data, str):
            data = data.encode("utf-8")
        for byte in data:
            if byte == 10:
                if not self.discarding and self.buffer:
                    try:
                        message = json.loads(bytes(self.buffer).decode("utf-8").strip())
                        if isinstance(message, dict):
                            messages.append(message)
                        else:
                            self.errors += 1
                    except (ValueError, UnicodeError):
                        self.errors += 1
                self.buffer = bytearray()
                self.discarding = False
            elif not self.discarding:
                if len(self.buffer) >= self.max_length:
                    self.errors += 1
                    self.buffer = bytearray()
                    self.discarding = True
                else:
                    self.buffer.append(byte)
        return messages

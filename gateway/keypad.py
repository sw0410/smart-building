"""Seven-wire passive 4x3 keypad; connector order is learned, never assumed.

All terminals idle as inputs with pull-ups. During a scan only one terminal
is driven LOW; no terminal is ever driven HIGH. A calibrated map is required.
"""

KEY_ORDER = tuple("123456789*0#")
DEFAULT_PINS = (2, 3, 6, 7, 8, 14, 15)


def elapsed(now, before):
    return now - before


def validate_pins(pins):
    if (not isinstance(pins, (tuple, list)) or len(pins) != 7
            or any(type(pin) is not int or not 0 <= pin <= 28 for pin in pins)
            or len(set(pins)) != 7):
        raise ValueError("KEYPAD_PINS must contain seven distinct GPIO numbers")
    return tuple(pins)


def validate_map(data, pins):
    """Return pair -> key after validating GPIOs and the labeled 4x3 matrix."""
    pins = validate_pins(pins)
    if (not isinstance(data, dict) or type(data.get("version")) is not int
            or data["version"] != 1 or data.get("pins") != list(pins)):
        raise ValueError("keypad map version/pins do not match this board")
    keys = data.get("keys")
    if not isinstance(keys, dict) or set(keys) != set(KEY_ORDER):
        raise ValueError("keypad map must contain all twelve keys")
    pairs, reverse = {}, {}
    for key in KEY_ORDER:
        pair = keys[key]
        if (not isinstance(pair, (list, tuple)) or len(pair) != 2
                or any(type(pin) is not int or pin not in pins for pin in pair)
                or pair[0] == pair[1]):
            raise ValueError("invalid GPIO pair for key " + key)
        pair = tuple(sorted(pair))
        if pair in reverse:
            raise ValueError("two keys share one GPIO pair")
        pairs[key] = set(pair)
        reverse[pair] = key

    rows, columns = [], []
    for group in ("123", "456", "789", "*0#", "147*", "2580", "369#"):
        common = set(pairs[group[0]])
        for key in group[1:]:
            common.intersection_update(pairs[key])
        if len(common) != 1:
            raise ValueError("keypad pairs do not form the labeled 4x3 matrix")
        (rows if len(group) == 3 else columns).append(next(iter(common)))
    if (len(set(rows)) != 4 or len(set(columns)) != 3
            or set(rows) & set(columns) or set(rows + columns) != set(pins)):
        raise ValueError("keypad map must use four rows and three columns")
    for index, key in enumerate(KEY_ORDER):
        if pairs[key] != set((rows[index // 3], columns[index % 3])):
            raise ValueError("keypad map has an invalid matrix connection")
    return reverse


def load_map_file(path):
    try:
        import ujson as json
    except ImportError:
        import json
    with open(path, "r") as stream:
        return json.load(stream)


class PairScanner:
    """Read connected unordered GPIO pairs, including multi-key/ghost paths."""

    def __init__(self, pins, pin_factory=None):
        self.numbers = validate_pins(pins)
        if pin_factory is None:
            from machine import Pin
            pin_factory = Pin
        self.Pin = pin_factory
        self.pins = []
        try:
            for number in self.numbers:
                self.pins.append(pin_factory(number, pin_factory.IN, pin_factory.PULL_UP))
        except Exception:
            self.close()
            raise

    def _release(self):
        error = None
        for pin in self.pins:
            try:
                pin.init(self.Pin.IN, self.Pin.PULL_UP)
            except Exception as exc:
                error = exc
        return error

    def close(self):
        self._release()

    def scan(self):
        found = set()
        try:
            for index, pin in enumerate(self.pins):
                try:
                    pin.init(self.Pin.OUT, value=0)
                    for other, sense in enumerate(self.pins):
                        if other != index and sense.value() == 0:
                            found.add(tuple(sorted((self.numbers[index], self.numbers[other]))))
                finally:
                    pin.init(self.Pin.IN, self.Pin.PULL_UP)
        finally:
            error = self._release()
            if error is not None:
                raise error
        return tuple(sorted(found))


class DebouncedPairs:
    """Require stable release at startup and after each press or ambiguity."""

    def __init__(self, diff=elapsed, debounce_ms=40):
        self.diff = diff
        self.debounce_ms = debounce_ms
        self.reset()

    def reset(self):
        self.candidate = None
        self.since = None
        self.armed = False

    def update(self, pairs, now):
        if len(pairs) > 1:
            self.reset()
            return None, True
        candidate = pairs[0] if pairs else None
        if self.since is None or candidate != self.candidate:
            self.candidate, self.since = candidate, now
            return None, False
        if self.diff(now, self.since) < self.debounce_ms:
            return None, False
        if candidate is None:
            self.armed = True
        elif self.armed:
            self.armed = False
            return candidate, False
        return None, False


class KeypadReader:
    """poll(now) -> {keypad: ready/unconfigured/unavailable, key, cancel}.

    Missing/invalid maps never generate keys. Read failures reset the press
    latch; recovery requires a stable release before accepting another key.
    """

    def __init__(self, config, pin_factory=None, load_map=None, diff=None):
        if diff is None:
            import time
            diff = getattr(time, "ticks_diff", elapsed)
        self.diff = diff
        self.pin_factory = pin_factory
        self.load_map = load_map or load_map_file
        self.map_file = getattr(config, "KEYPAD_MAP_FILE", "keypad_map.json")
        self.enabled = getattr(config, "KEYPAD_ENABLED", True) is True
        self.status = "unconfigured"
        self.scanner = None
        self.mapping = {}
        self.last_poll = None
        self.last_attempt = None
        self.poll_ms = getattr(config, "KEYPAD_POLL_MS", 10)
        self.retry_ms = getattr(config, "KEYPAD_RETRY_MS", 1000)
        debounce = getattr(config, "KEYPAD_DEBOUNCE_MS", 40)
        self.settings_valid = True
        try:
            self.pins = validate_pins(getattr(config, "KEYPAD_PINS", DEFAULT_PINS))
            if (not isinstance(self.map_file, str) or not self.map_file
                    or type(self.poll_ms) is not int or not 1 <= self.poll_ms <= 1000
                    or type(self.retry_ms) is not int or not 40 <= self.retry_ms <= 60000
                    or type(debounce) is not int or not 40 <= debounce <= 1000):
                raise ValueError("invalid keypad timing or map path")
        except (ValueError, TypeError):
            self.settings_valid = False
            self.pins = ()
        self.gate = DebouncedPairs(diff, debounce if self.settings_valid else 40)

    def close(self):
        if self.scanner is not None:
            self.scanner.close()
        self.scanner = None
        self.gate.reset()

    def _connect(self, now):
        self.last_attempt = now
        self.gate.reset()
        try:
            self.mapping = validate_map(self.load_map(self.map_file), self.pins)
        except Exception:
            self.status = "unconfigured"
            return
        try:
            self.scanner = PairScanner(self.pins, self.pin_factory)
        except Exception:
            self.status = "unavailable"
            return
        self.status = "ready"

    def poll(self, now):
        key, cancel = None, False
        if not self.enabled or not self.settings_valid:
            return {"keypad": "unconfigured", "key": None, "cancel": True}
        if self.scanner is None:
            if self.last_attempt is None or self.diff(now, self.last_attempt) >= self.retry_ms:
                self._connect(now)
            if self.scanner is None:
                return {"keypad": self.status, "key": None, "cancel": True}
            self.last_poll = None
        if self.last_poll is not None and self.diff(now, self.last_poll) < self.poll_ms:
            return {"keypad": self.status, "key": None, "cancel": False}
        self.last_poll = now
        try:
            pairs = self.scanner.scan()
            if len(pairs) == 1 and pairs[0] not in self.mapping:
                self.gate.reset()
                cancel = True
            else:
                pair, cancel = self.gate.update(pairs, now)
                key = self.mapping.get(pair)
        except Exception:
            self.close()
            self.last_attempt = now
            self.status = "unavailable"
            cancel = True
        return {"keypad": self.status, "key": key, "cancel": cancel}

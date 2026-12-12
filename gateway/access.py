"""Fail-closed local access policy. Neither USB nor B/C can grant access."""
try:
    from .protocol import valid_uid, valid_access_command
except ImportError:
    from protocol import valid_uid, valid_access_command


def elapsed(now, before):
    return now - before


def clock_ms():
    import time
    if hasattr(time, 'ticks_ms'):
        return time.ticks_ms()
    return int(time.monotonic() * 1000)


class AccessController:
    def __init__(self, send_host, allowed_uids=(), timeout_ms=300000,
                 report_ms=1000, diff=elapsed, now_ms=None, pin='1234',
                 pin_retry_ms=30000, pin_attempts=3, enter_key='#', clear_key='*'):
        self.send_host = send_host
        # 확인 키와 지우기/다시 잠금 키 (서로 달라야 하고 숫자가 아니어야 함)
        ok = enter_key in ('#', '*') and clear_key in ('#', '*') and enter_key != clear_key
        self.enter_key, self.clear_key = (enter_key, clear_key) if ok else ('#', '*')
        self.diff = diff
        self.clock = now_ms or clock_ms
        # 0 means the grant never expires. Any other non-positive or oversized value
        # stays on the historical 5-minute default so a bad config cannot unlock forever.
        self.timeout_ms = timeout_ms if type(timeout_ms) is int and 0 <= timeout_ms <= 300000 else 300000
        self.report_ms = report_ms if type(report_ms) is int and report_ms > 0 else 1000
        # A malformed allowlist never partially enables access.
        self.allowed_uids = tuple(allowed_uids) if isinstance(allowed_uids, (list, tuple)) and all(valid_uid(u) for u in allowed_uids) else ()
        self._pin = pin if isinstance(pin, str) and 4 <= len(pin) <= 8 and all(c in '0123456789' for c in pin) else None
        self.pin_retry_ms = pin_retry_ms if type(pin_retry_ms) is int and 0 < pin_retry_ms <= 30000 else 30000
        self.pin_attempts = pin_attempts if type(pin_attempts) is int and 1 <= pin_attempts <= 3 else 3
        self.status = 'locked'
        self.reason = 'startup'
        self.method = None
        self.reader = 'unavailable'
        self.keypad = 'unconfigured'
        self.uid = None
        self._granted_at = None
        self._last_report = None
        self._pin_buffer = ''
        self._pin_overflow = False
        self._pin_failures = 0
        self._pin_blocked_at = None

    def _now(self, now):
        return self.clock() if now is None else now

    def _clear_pin(self):
        self._pin_buffer = ''
        self._pin_overflow = False

    def _remaining(self, now):
        if self.status != 'unlocked' or self._granted_at is None or self.timeout_ms == 0:
            return 0
        return max(0, min(self.timeout_ms, self.timeout_ms - self.diff(now, self._granted_at)))

    def _retry_remaining(self, now):
        if self._pin_blocked_at is None:
            return 0
        return max(0, min(self.pin_retry_ms, self.pin_retry_ms - self.diff(now, self._pin_blocked_at)))

    def _message(self, now, reason=None):
        message = {'type': 'access', 'node': 'A', 'required': True,
                   'status': self.status, 'reason': reason or self.reason,
                   'remaining_ms': self._remaining(now), 'reader': self.reader,
                   'keypad': self.keypad, 'method': self.method,
                   'pin_configured': self._pin is not None,
                   'pin_length': len(self._pin_buffer),
                   'attempts_left': max(0, self.pin_attempts - self._pin_failures),
                   'pin_retry_ms': self._retry_remaining(now)}
        if self.uid is not None:
            message['uid'] = self.uid
        return message

    def _emit(self, now, reason=None):
        self.send_host(self._message(now, reason))
        self._last_report = now

    def _lock(self, reason, now, force=False):
        changed = self.status != 'locked' or self.reason != reason or self.method is not None or bool(self._pin_buffer)
        self.status, self.reason, self.method = 'locked', reason, None
        self._granted_at = None
        self._clear_pin()
        if changed or force:
            self._emit(now)

    def _grant(self, method, now):
        self.status, self.method = 'unlocked', method
        self.reason = 'granted' if method == 'rfid' else 'pin_granted'
        self._granted_at = now
        self._clear_pin()
        self._emit(now)

    def tick(self, now=None):
        now = self._now(now)
        if self._pin_blocked_at is not None and self.diff(now, self._pin_blocked_at) >= self.pin_retry_ms:
            self._pin_blocked_at = None
            self._pin_failures = 0
            if self.reason == 'pin_locked_out':
                self.reason = 'status'
            self._emit(now, 'status')
        if (self.status == 'unlocked' and self.timeout_ms > 0
                and self.diff(now, self._granted_at) >= self.timeout_ms):
            self._lock('expired', now)
        if self._last_report is None or self.diff(now, self._last_report) >= self.report_ms:
            self._emit(now)

    def can_control(self, now=None):
        now = self._now(now)
        self.tick(now)
        return self.status == 'unlocked'

    def note_keypad_disabled(self, now=None):
        """KEYPAD_ENABLED is off: report the keypad as unused without a fault reason.

        PIN-granted sessions still end, because that method can no longer be watched.
        An RFID session is left untouched. Repeated calls do not flood the host.
        """
        now = self._now(now)
        if self.keypad == 'unavailable' and self.method != 'pin' and not self._pin_buffer:
            return
        self.keypad = 'unavailable'
        self._clear_pin()
        if self.method == 'pin':
            self._lock('keypad_error', now)
        else:
            self._emit(now, 'status')

    def set_reader(self, state, now=None):
        now = self._now(now)
        self.tick(now)
        if state not in ('ready', 'unavailable', 'disabled'):
            state = 'unavailable'
        changed = self.reader != state
        self.reader = state
        if state != 'ready':
            if self.method == 'rfid':
                self._lock('reader_error', now)
            elif changed or self.reason == 'startup':
                self.reason = 'reader_error'
                self._emit(now)
        elif changed:
            if self.reason == 'reader_error':
                self.reason = 'status'
            self._emit(now, 'status')

    def set_keypad(self, state, now=None):
        now = self._now(now)
        self.tick(now)
        if state not in ('ready', 'unconfigured', 'unavailable'):
            state = 'unavailable'
        changed = self.keypad != state
        self.keypad = state
        if state != 'ready':
            had_buffer = bool(self._pin_buffer)
            self._clear_pin()
            reason = 'pin_unconfigured' if state == 'unconfigured' else 'keypad_error'
            if self.method == 'pin':
                self._lock(reason, now)
            elif changed or had_buffer:
                self.reason = reason
                self._emit(now)
        elif changed:
            if self.reason in ('keypad_error', 'pin_unconfigured'):
                self.reason = 'status'
            self._emit(now, 'status')

    def on_uid(self, uid, now=None, new_tap=True):
        now = self._now(now)
        self.tick(now)
        if not valid_uid(uid):
            self.set_reader('unavailable', now)
            return False
        uid_changed = self.uid != uid
        self.uid = uid
        if self.reader != 'ready':
            self._emit(now, 'reader_error')
            return False
        if not self.allowed_uids:
            if uid_changed or new_tap:
                self._lock('unconfigured', now, force=True)
            return False
        if uid not in self.allowed_uids:
            # A newly observed unknown card locks once. Holding that card must
            # not continuously revoke a later successful independent PIN grant.
            if uid_changed or new_tap:
                self._lock('unregistered', now, force=True)
            return False
        if not new_tap:
            return False
        if self.status == 'unlocked':
            self._lock('locked', now, force=True)
        else:
            self._grant('rfid', now)
        return True

    def cancel_pin(self, now=None, force=False):
        now = self._now(now)
        self.tick(now)
        changed = bool(self._pin_buffer) or self._pin_overflow
        self._clear_pin()
        # An unconfigured keypad may cancel on every poll; avoid USB flooding
        # and preserve a meaningful reader/keypad error until it changes.
        if changed or force:
            self.reason = 'pin_cleared'
            self._emit(now)

    def on_key(self, key, now=None):
        now = self._now(now)
        self.tick(now)
        if not isinstance(key, str) or len(key) != 1 or key not in '0123456789*#':
            return False
        if self.keypad != 'ready':
            self._clear_pin()
            self._emit(now, 'pin_unconfigured' if self.keypad == 'unconfigured' else 'keypad_error')
            return False
        # The local clear key can always lock, including while PIN submissions are blocked.
        if key == self.clear_key:
            if self.status == 'unlocked':
                self._lock('locked', now, force=True)
            else:
                self.cancel_pin(now, force=True)
            return True
        if self._retry_remaining(now):
            self._clear_pin()
            self._emit(now, 'pin_locked_out')
            return False
        if self._pin is None:
            self._clear_pin()
            self._emit(now, 'pin_unconfigured')
            return False
        if key != self.enter_key:
            if len(self._pin_buffer) < 8:
                self._pin_buffer += key
            else:
                self._pin_overflow = True
            self._emit(now, 'status')
            return True
        matches = not self._pin_overflow and self._pin_buffer == self._pin
        self._clear_pin()
        if matches:
            self._pin_failures = 0
            self._grant('pin', now)
            return True
        self._pin_failures += 1
        if self._pin_failures >= self.pin_attempts:
            self._pin_blocked_at = now
            if self.method == 'pin':
                self._lock('pin_locked_out', now, force=True)
            else:
                self.reason = 'pin_locked_out'
                self._emit(now)
        else:
            self.reason = 'pin_invalid'
            self._emit(now)
        return False

    def handle_command(self, message, now=None):
        if not valid_access_command(message):
            return False
        now = self._now(now)
        self.tick(now)
        if message['action'] == 'lock':
            # Explicit acknowledgement is required even if already locked.
            self._lock('locked', now, force=True)
        else:
            self._emit(now, 'status')
        return True

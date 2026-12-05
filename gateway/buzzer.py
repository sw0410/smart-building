"""Short, nonblocking local authentication sounds; no queued/replayed events.

PASSIVE drives a PWM signal. ACTIVE drives a high-trigger on/off signal.
Electrical drive circuitry must be confirmed before enabling either mode.
"""

SUCCESS = ((1047, 100), (0, 30), (1319, 100), (0, 30), (1568, 160))
DENIED = ((440, 120), (0, 80), (440, 120), (0, 80), (440, 200))
# An active buzzer has a fixed pitch: two short pulses distinguish success.
ACTIVE_SUCCESS = ((1, 100), (0, 80), (1, 100))


def elapsed(now, before):
    return now - before


class Buzzer:
    def __init__(self, config, pin_factory=None, pwm_factory=None, diff=elapsed):
        self.diff = diff
        self._pin_factory = pin_factory
        self._pwm_factory = pwm_factory
        self.enabled = getattr(config, 'BUZZER_ENABLED', False) is True
        self.mode = getattr(config, 'BUZZER_MODE', 'PASSIVE')
        self.pin_number = getattr(config, 'BUZZER_PIN', 16)
        self.duty = getattr(config, 'BUZZER_DUTY_U16', 32768)
        self.status = 'disabled' if not self.enabled else 'unavailable'
        self.errors = 0
        self.last_error = None
        self._pin = self._pwm = None
        self._kind = None
        self._pattern = ()
        self._started = None
        self._index = -1
        self._failed_at = None
        self._retry_ms = 2000
        self._closed = False
        self._settings_valid = (self.mode in ('PASSIVE', 'ACTIVE')
            and type(self.pin_number) is int and self.pin_number == 16
            and type(self.duty) is int and 1 <= self.duty <= 32768)
        if self.enabled and self._settings_valid:
            # Initialisation never emits a tone. Default disabled imports no
            # hardware and leaves GPIO untouched until the module is confirmed.
            self._open(None)
        elif self.enabled:
            self.errors += 1
            self.last_error = 'InvalidConfig'

    def _release(self):
        pwm, pin = self._pwm, self._pin
        self._pwm = self._pin = None
        if pwm is not None:
            try:
                pwm.duty_u16(0)
            except Exception:
                pass
            try:
                if hasattr(pwm, 'deinit'):
                    pwm.deinit()
            except Exception:
                pass
        if pin is not None:
            # Restore GPIO mux as well as the output latch after PWM deinit.
            try:
                pin.init(self._pin_factory.OUT, value=0)
            except Exception:
                try:
                    pin.value(0)
                except Exception:
                    pass

    def _fail(self, error, now):
        self.errors += 1
        self.last_error = type(error).__name__
        self._failed_at = now
        self._kind, self._pattern = None, ()
        self._started, self._index = None, -1
        self.status = 'unavailable'
        self._release()

    def _open(self, now):
        try:
            if self._pin_factory is None:
                from machine import Pin
                self._pin_factory = Pin
            if self.mode == 'PASSIVE' and self._pwm_factory is None:
                from machine import PWM
                self._pwm_factory = PWM
            self._pin = self._pin_factory(self.pin_number, self._pin_factory.OUT, value=0)
            if self.mode == 'PASSIVE':
                self._pwm = self._pwm_factory(self._pin, freq=1047, duty_u16=0)
                self._pwm.duty_u16(0)
            self.status = 'ready'
            self._failed_at = None
            return True
        except Exception as error:
            self._fail(error, now)
            return False

    def _output(self, frequency):
        if self.mode == 'ACTIVE':
            self._pin.value(1 if frequency else 0)
        else:
            self._pwm.duty_u16(0)
            if frequency:
                self._pwm.freq(frequency)
                self._pwm.duty_u16(self.duty)

    def play(self, outcome, now):
        if (outcome not in ('success', 'denied') or not self.enabled
                or not self._settings_valid or self._closed):
            return False
        if self.status != 'ready':
            # Retry only for a new explicit outcome, never replay a failed one.
            if self._failed_at is not None and self.diff(now, self._failed_at) < self._retry_ms:
                return False
            if not self._open(now):
                return False
        # The most recent result wins in both directions. No pending melody.
        self._kind = outcome
        if outcome == 'success':
            self._pattern = ACTIVE_SUCCESS if self.mode == 'ACTIVE' else SUCCESS
        else:
            self._pattern = DENIED
        self._started, self._index = now, -1
        self.tick(now)
        return self.status == 'ready'

    def tick(self, now):
        if self._kind is None or self.status != 'ready' or self._closed:
            return
        passed = max(0, self.diff(now, self._started))
        total = 0
        index = len(self._pattern)
        for candidate, (_, duration) in enumerate(self._pattern):
            total += duration
            if passed < total:
                index = candidate
                break
        if index == self._index:
            return
        try:
            if index == len(self._pattern):
                # A late tick skips past notes rather than stretching/replaying.
                self._output(0)
                self._kind, self._pattern = None, ()
                self._started, self._index = None, -1
            else:
                self._output(self._pattern[index][0])
                self._index = index
        except Exception as error:
            self._fail(error, now)

    def close(self):
        self._closed = True
        self._kind, self._pattern = None, ()
        self._started, self._index = None, -1
        self._release()
        self.status = 'disabled'

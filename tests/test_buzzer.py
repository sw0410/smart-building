import unittest
from types import SimpleNamespace
from gateway.buzzer import Buzzer
from gateway.access import AccessController


class FakePin:
    OUT = 1
    made = []
    def __init__(self, number, mode=None, value=None):
        self.number = number
        self.events = []
        self.level = None
        self.init(mode, value=value)
        self.made.append(self)
    def init(self, mode=None, value=None):
        self.events.append(('init', mode, value))
        if value is not None:
            self.level = value
    def value(self, value):
        self.events.append(('value', value))
        self.level = value


class FakePWM:
    made = []
    def __init__(self, pin, freq=0, duty_u16=0):
        self.pin = pin
        self.events = [('create', freq, duty_u16)]
        self.frequency = freq
        self.duty = duty_u16
        self.closed = False
        self.fail = None
        self.made.append(self)
    def freq(self, value):
        if self.fail == 'freq':
            raise OSError('frequency failure')
        self.frequency = value
        self.events.append(('freq', value))
    def duty_u16(self, value):
        if self.fail == 'duty':
            raise OSError('duty failure')
        self.duty = value
        self.events.append(('duty', value))
    def deinit(self):
        if self.fail == 'deinit':
            raise OSError('deinit failure')
        self.closed = True
        self.events.append(('deinit',))


def config(**kwargs):
    fields = dict(BUZZER_ENABLED=True, BUZZER_PIN=16,
                  BUZZER_MODE='PASSIVE', BUZZER_DUTY_U16=32768)
    fields.update(kwargs)
    return SimpleNamespace(**fields)


class BuzzerTests(unittest.TestCase):
    def setUp(self):
        FakePin.made.clear()
        FakePWM.made.clear()

    def make(self, **kwargs):
        return Buzzer(config(**kwargs), FakePin, FakePWM)

    def test_default_disabled_has_no_hardware_side_effect(self):
        buzzer = Buzzer(SimpleNamespace(), lambda *_: self.fail('pin created'))
        self.assertFalse(buzzer.play('success', 0))
        buzzer.tick(100)
        buzzer.close()
        self.assertEqual(buzzer.status, 'disabled')
        self.assertFalse(FakePWM.made)

    def test_enabled_initializes_low_zero_duty_and_no_tone(self):
        buzzer = self.make()
        pin, pwm = FakePin.made[-1], FakePWM.made[-1]
        self.assertEqual(pin.events[0], ('init', FakePin.OUT, 0))
        self.assertEqual(pwm.events[0], ('create', 1047, 0))
        self.assertEqual(pwm.duty, 0)
        self.assertEqual(buzzer.status, 'ready')
        self.assertIsNone(buzzer._kind)

    def test_passive_melody_notes_gaps_and_end_are_clock_driven(self):
        buzzer = self.make()
        pwm = FakePWM.made[-1]
        self.assertTrue(buzzer.play('success', 0))
        self.assertEqual((pwm.frequency, pwm.duty), (1047, 32768))
        for now, frequency, duty in ((99,1047,32768),(100,1047,0),
                                     (130,1319,32768),(230,1319,0),
                                     (260,1568,32768),(419,1568,32768),
                                     (420,1568,0)):
            buzzer.tick(now)
            self.assertEqual((pwm.frequency,pwm.duty),(frequency,duty))
        self.assertIsNone(buzzer._kind)

    def test_late_tick_finishes_instead_of_replaying_missed_notes(self):
        buzzer = self.make()
        pwm = FakePWM.made[-1]
        buzzer.play('success', 10)
        buzzer.tick(10000)
        self.assertEqual(pwm.duty, 0)
        self.assertEqual([e for e in pwm.events if e[0]=='freq'], [('freq',1047)])
        previous = list(pwm.events)
        buzzer.tick(20000)
        self.assertEqual(pwm.events, previous)

    def test_warning_interrupts_success_and_new_success_interrupts_warning(self):
        buzzer = self.make()
        pwm = FakePWM.made[-1]
        buzzer.play('success', 0)
        buzzer.play('denied', 10)
        self.assertEqual((buzzer._kind, pwm.frequency), ('denied',440))
        buzzer.play('success', 20)
        self.assertEqual((buzzer._kind, pwm.frequency), ('success',1047))
        buzzer.tick(440)
        self.assertIsNone(buzzer._kind)
        self.assertEqual(pwm.duty, 0)
        buzzer.tick(700)
        self.assertEqual(pwm.duty, 0)  # No old warning is queued behind success.

    def test_new_explicit_same_outcome_restarts_once_without_queue(self):
        buzzer = self.make()
        buzzer.play('denied', 0)
        buzzer.play('denied', 500)
        buzzer.tick(1099)
        self.assertEqual(buzzer._kind, 'denied')
        buzzer.tick(1100)
        self.assertIsNone(buzzer._kind)

    def test_active_uses_pin_patterns_without_importing_or_creating_pwm(self):
        buzzer = Buzzer(config(BUZZER_MODE='ACTIVE'), FakePin,
                        lambda *_a, **_k: self.fail('PWM created'))
        pin = FakePin.made[-1]
        buzzer.play('denied', 0)
        self.assertEqual(pin.level, 1)
        for now, level in ((120,0),(200,1),(320,0),(400,1),(600,0)):
            buzzer.tick(now)
            self.assertEqual(pin.level, level)
        self.assertFalse(FakePWM.made)
        buzzer.close()
        self.assertEqual(pin.level, 0)

    def test_active_success_is_two_short_pulses_distinct_from_three_warnings(self):
        buzzer = self.make(BUZZER_MODE='ACTIVE')
        pin = FakePin.made[-1]
        buzzer.play('success', 0)
        for now, level in ((0,1),(100,0),(180,1),(280,0)):
            buzzer.tick(now)
            self.assertEqual(pin.level, level)
        self.assertIsNone(buzzer._kind)
        self.assertFalse(FakePWM.made)

    def test_clock_wrap_ends_at_correct_duration(self):
        diff = lambda a,b: ((a-b+4096)%8192)-4096
        buzzer = Buzzer(config(), FakePin, FakePWM, diff)
        buzzer.play('success', 8000)
        buzzer.tick(228)
        self.assertIsNone(buzzer._kind)
        self.assertEqual(FakePWM.made[-1].duty, 0)

    def test_invalid_settings_and_unknown_outcome_do_not_drive(self):
        for fields in ({'BUZZER_MODE':'UNKNOWN'}, {'BUZZER_PIN':True},
                       {'BUZZER_PIN':0}, {'BUZZER_DUTY_U16':65535},
                       {'BUZZER_DUTY_U16':True}):
            buzzer = self.make(**fields)
            self.assertFalse(buzzer.play('success', 0))
        self.assertFalse(FakePin.made)
        buzzer = self.make()
        self.assertFalse(buzzer.play('unlock', 0))
        self.assertEqual(FakePWM.made[-1].duty, 0)

    def test_init_failure_does_not_raise_and_new_event_can_retry(self):
        attempts = []
        def factory(*args, **kwargs):
            attempts.append(1)
            if len(attempts) < 3:
                raise OSError('PWM unavailable')
            return FakePWM(*args, **kwargs)
        buzzer = Buzzer(config(), FakePin, factory)
        self.assertEqual(buzzer.status, 'unavailable')
        self.assertEqual(FakePin.made[-1].level, 0)
        self.assertFalse(buzzer.play('success', 0))
        self.assertFalse(buzzer.play('success', 100))
        self.assertEqual(len(attempts), 2)
        buzzer.tick(5000)
        self.assertEqual(len(attempts), 2)  # Failed event is never replayed.
        self.assertTrue(buzzer.play('denied', 5000))
        self.assertEqual(FakePWM.made[-1].frequency, 440)

    def test_runtime_output_errors_silence_without_raising(self):
        for failure in ('freq','duty'):
            buzzer = self.make()
            pwm, pin = FakePWM.made[-1], FakePin.made[-1]
            pwm.fail = failure
            self.assertFalse(buzzer.play('success', 0))
            self.assertEqual(buzzer.status, 'unavailable')
            self.assertEqual(pin.level, 0)
            self.assertTrue(pwm.closed)
            buzzer.tick(1000)
            self.assertIsNone(buzzer._kind)

    def test_close_handles_missing_or_broken_deinit_and_restores_gpio_low(self):
        for variant in ('missing','broken'):
            buzzer = self.make()
            pwm, pin = FakePWM.made[-1], FakePin.made[-1]
            buzzer.play('success', 0)
            if variant == 'missing':
                pwm.deinit = None
            else:
                pwm.fail = 'deinit'
            buzzer.close()
            buzzer.close()
            self.assertEqual(pin.events[-1], ('init',FakePin.OUT,0))
            self.assertEqual(pin.level, 0)
            self.assertFalse(buzzer.play('success', 1))


class OutcomeTests(unittest.TestCase):
    def setUp(self):
        self.events = []
        self.access = AccessController(lambda _:None, ('00ABCDEF',),
            on_outcome=lambda kind,now:self.events.append((kind,now)))
        self.access.set_reader('ready', 0)
        self.access.set_keypad('ready', 0)

    def keys(self, text, now):
        for key in text:
            self.access.on_key(key, now)

    def test_rfid_and_pin_success_emit_one_event_each(self):
        self.access.on_uid('00ABCDEF', 10)
        self.access.on_uid('00ABCDEF', 11, new_tap=False)
        self.access.on_uid('00ABCDEF', 12)  # Registered tag relock is silent.
        self.keys('1234#', 20)
        self.keys('1234#', 30)  # Explicit PIN refresh is a new success.
        self.assertEqual(self.events, [('success',10),('success',20),('success',30)])

    def test_unknown_tag_warns_on_observation_change_or_fresh_tap_only(self):
        self.access.on_uid('DEADBEEF', 10)
        self.access.on_uid('DEADBEEF', 11, new_tap=False)
        self.access.on_uid('01234567', 12, new_tap=False)
        self.access.on_uid('01234567', 13, new_tap=False)
        self.access.on_uid('01234567', 14, new_tap=True)
        self.assertEqual(self.events, [('denied',10),('denied',12),('denied',14)])

    def test_wrong_pin_warns_only_at_submit_including_lockout(self):
        self.keys('0000', 1)
        self.assertFalse(self.events)
        self.keys('#', 2)
        self.keys('0000#', 3)
        self.keys('0000#', 4)
        self.keys('1234', 5)  # Still blocked: digits do not beep.
        self.keys('#', 6)
        self.assertEqual(self.events, [('denied',2),('denied',3),('denied',4),('denied',6)])

    def test_periodic_reports_web_lock_status_clear_and_expiry_are_silent(self):
        self.keys('12*', 1)
        self.access.handle_command({'type':'access','action':'status'}, 2)
        self.access.handle_command({'type':'access','action':'lock'}, 3)
        self.access.tick(1000)
        self.assertFalse(self.events)
        self.keys('1234#', 1001)
        self.access.tick(301001)
        self.access.set_reader('unavailable', 301002)
        self.access.set_keypad('unavailable', 301003)
        self.assertEqual(self.events, [('success',1001)])

    def test_unconfigured_tag_and_pin_submit_warn_but_faults_are_silent(self):
        self.access.allowed_uids = ()
        self.access.on_uid('DEADBEEF', 1)
        self.access.on_uid('DEADBEEF', 2, new_tap=False)
        self.access._pin = None
        self.keys('1234#', 3)
        self.access.on_uid('malformed', 4)
        self.assertEqual(self.events, [('denied',1),('denied',3)])

    def test_failing_feedback_callback_cannot_break_grant_or_denial(self):
        def broken(*_):
            raise OSError('No buzzer')
        self.access.on_outcome = broken
        self.keys('1234#', 1)
        self.assertTrue(self.access.can_control(1))
        self.access.on_uid('DEADBEEF', 2)
        self.assertFalse(self.access.can_control(2))
        self.assertEqual(self.access.outcome_errors, 2)


if __name__ == '__main__':
    unittest.main()

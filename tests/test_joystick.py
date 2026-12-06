"""Board B joystick events. Pins left unset (board C) must stay silent."""
import types
import unittest
from pathlib import Path
import sys
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]


def load_io(pins, adc, clock, *, joy=True, invert_x=False, dial=None):
    module = types.ModuleType("io_devices")
    config = types.SimpleNamespace(
        LED_PIN=15, BUTTON_PIN=14, PWM_FREQ=1000, FADE_INTERVAL_MS=20, DEBOUNCE_MS=50,
        DIAL_PIN=dial,
        JOY_X_PIN=27 if joy else None, JOY_Y_PIN=28 if joy else None,
        JOY_SW_PIN=16 if joy else None, JOY_INVERT_X=invert_x, JOY_INVERT_Y=False,
        JOY_DEADZONE=8, JOY_MIN_MS=50, JOY_HOLD_MS=200,
    )

    class Pin:
        IN = 0
        PULL_UP = 1

        def __init__(self, number, *args):
            self.number = number

        def value(self):
            return pins.get(self.number, 1)

    class PWM:
        def __init__(self, pin):
            self.pin = pin

        def freq(self, value):
            pass

        def duty_u16(self, value):
            pass

    class ADC:
        def __init__(self, number):
            self.number = number
            adc["made"].append(number)

        def read_u16(self):
            return adc["raw"].get(self.number, 32768)

    machine = types.SimpleNamespace(Pin=Pin, PWM=PWM, ADC=ADC)
    with patch.dict(sys.modules, {"config": config, "machine": machine, "time": clock}):
        source = (ROOT / "nodes" / "common" / "io_devices.py").read_text()
        exec(compile(source, "io_devices.py", "exec"), module.__dict__)
    return module


class Clock:
    def __init__(self):
        self.now = 0

    def ticks_ms(self):
        return self.now

    def ticks_diff(self, current, previous):
        return current - previous


class JoystickTests(unittest.TestCase):
    def setUp(self):
        self.pins = {14: 1, 16: 1}
        self.adc = {"raw": {27: 32768, 28: 32768}, "made": []}
        self.clock = Clock()
        self.io = load_io(self.pins, self.adc, self.clock)

    def events(self, ms):
        self.clock.now = ms
        return list(self.io.read_joy_events())

    def test_center_is_silent_until_release_from_a_real_deflection(self):
        self.assertEqual(self.events(10), [])
        self.adc["raw"][27] = 32768 + 2000  # about 6, inside the ±8 deadzone
        self.adc["raw"][28] = 32768 - 1800
        self.assertEqual(self.events(20), [])
        self.adc["raw"][27] = 65535
        self.adc["raw"][28] = 0
        first = self.events(30)
        self.assertEqual(first, [{"event": "joy", "x": 100, "y": -100}])
        self.assertEqual(self.events(70), [])  # unchanged and inside the 0.2 s hold
        self.assertEqual(self.events(90), [])
        self.assertEqual(self.events(230), [{"event": "joy", "x": 100, "y": -100}])  # held resend
        self.adc["raw"][27] = 32768
        self.adc["raw"][28] = 32768
        self.assertEqual(self.events(260), [])  # release waits for the 20 Hz gap
        self.assertEqual(self.events(290), [{"event": "joy", "x": 0, "y": 0}])
        self.assertEqual(self.events(800), [])

    def test_stick_press_waves_once_per_press(self):
        self.pins[16] = 0
        self.clock.now = 10
        self.assertEqual(list(self.io.read_joy_events()), [])  # debounce not finished
        self.clock.now = 70
        self.assertEqual(list(self.io.read_joy_events()), [{"event": "wave"}])
        self.clock.now = 120
        self.assertEqual(list(self.io.read_joy_events()), [])
        self.pins[16] = 1
        self.clock.now = 130
        self.io.read_joy_events()
        self.clock.now = 200
        self.assertEqual(list(self.io.read_joy_events()), [])
        self.pins[16] = 0
        self.clock.now = 210
        self.io.read_joy_events()
        self.clock.now = 270
        self.assertEqual(list(self.io.read_joy_events()), [{"event": "wave"}])

    def test_invert_x_flips_only_that_axis(self):
        io = load_io(self.pins, self.adc, self.clock, invert_x=True)
        self.adc["raw"][27] = 65535
        self.adc["raw"][28] = 65535
        self.clock.now = 50
        self.assertEqual(io.read_joy_events(), [{"event": "joy", "x": -100, "y": 100}])

    def test_unconfigured_board_does_not_open_the_joystick(self):
        adc = {"raw": {}, "made": []}
        io = load_io(self.pins, adc, Clock(), joy=False)
        self.assertEqual(adc["made"], [])
        self.assertEqual(io.read_joy_events(), ())


if __name__ == "__main__":
    unittest.main()

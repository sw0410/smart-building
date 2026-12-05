import copy
import json
import os
import tempfile
import unittest
from types import SimpleNamespace

from gateway.keypad import (DEFAULT_PINS, KEY_ORDER, DebouncedPairs, KeypadReader,
                            PairScanner, validate_map)
from tools.calibrate_keypad import collect_map, save_map


def mapping(pins=DEFAULT_PINS):
    return {"version": 1, "pins": list(pins),
            "keys": {key: sorted((pins[index // 3], pins[4 + index % 3]))
                     for index, key in enumerate(KEY_ORDER)}}


def fake_pin_type():
    """Electrical connectivity graph: a LOW travels through every held key."""
    class FakePin:
        IN, OUT, PULL_UP = 0, 1, 2
        devices, connections, writes = {}, set(), []
        fail_reads = False

        def __init__(self, number, mode, pull=None):
            self.number, self.mode = number, self.IN
            self.devices[number] = self
            self.init(mode, pull)

        def init(self, mode, pull=None, value=None):
            if mode == self.OUT:
                if value != 0:
                    raise AssertionError("must never drive a keypad line HIGH")
                if any(pin.mode == self.OUT for pin in self.devices.values()
                       if pin is not self):
                    raise AssertionError("must only drive one line at a time")
            elif pull != self.PULL_UP:
                raise AssertionError("idle lines require pull-up inputs")
            self.mode, self.pull = mode, pull
            self.writes.append((self.number, mode, value))

        def value(self):
            if self.fail_reads:
                raise OSError("disconnected input")
            reachable, pending = {self.number}, [self.number]
            while pending:
                current = pending.pop()
                for pair in self.connections:
                    if current in pair:
                        for other in pair:
                            if other not in reachable:
                                reachable.add(other)
                                pending.append(other)
            return 0 if any(self.devices[pin].mode == self.OUT
                            for pin in reachable) else 1
    return FakePin


class MapTests(unittest.TestCase):
    def test_connector_permutations_and_reversed_pairs(self):
        for pins in (DEFAULT_PINS, (15, 6, 14, 2, 7, 3, 8)):
            data = mapping(pins)
            data["keys"]["1"].reverse()
            reverse = validate_map(data, pins)
            self.assertEqual(len(reverse), 12)
            self.assertEqual(reverse[tuple(sorted(data["keys"]["1"]))], "1")

    def test_invalid_maps_and_non_matrix_graphs_rejected(self):
        cases = []
        for update in ({"version": True}, {"version": 2}, {"pins": [2] * 7},
                       {"keys": {}}, {"pins": list(reversed(DEFAULT_PINS))}):
            data = mapping()
            data.update(update)
            cases.append(data)
        data = mapping(); data["keys"]["2"] = data["keys"]["1"][:]; cases.append(data)
        data = mapping(); data["keys"]["2"] = [2, 2]; cases.append(data)
        data = mapping(); data["keys"]["2"] = [True, 14]; cases.append(data)
        data = mapping(); data["keys"]["2"] = [2, 28]; cases.append(data)
        data = mapping(); data["keys"]["2"] = [3, 6]; cases.append(data)
        data = mapping()
        data["keys"]["1"], data["keys"]["5"] = data["keys"]["5"], data["keys"]["1"]
        cases.append(data)
        for data in cases:
            with self.subTest(data=data), self.assertRaises(ValueError):
                validate_map(data, DEFAULT_PINS)


class ReaderTests(unittest.TestCase):
    def setUp(self):
        self.Pin = fake_pin_type()
        self.data = mapping()
        self.reader = KeypadReader(SimpleNamespace(KEYPAD_PINS=DEFAULT_PINS),
                                   pin_factory=self.Pin, load_map=lambda _: self.data)

    def hold(self, *keys):
        self.Pin.connections = {tuple(self.data["keys"][key]) for key in keys}

    def poll(self, now):
        result = self.reader.poll(now)
        self.assertTrue(all(pin.mode == self.Pin.IN and pin.pull == self.Pin.PULL_UP
                            for pin in self.Pin.devices.values()))
        return result

    def test_initial_hold_requires_release_and_held_key_never_repeats(self):
        self.hold("1")
        for now in (0, 40, 100, 500):
            self.assertIsNone(self.poll(now)["key"])
        self.hold()
        self.poll(510); self.poll(550)
        self.hold("1")
        self.assertIsNone(self.poll(560)["key"])
        self.assertIsNone(self.poll(590)["key"])
        self.assertEqual(self.poll(600)["key"], "1")
        for now in (640, 1000, 10000):
            self.assertIsNone(self.poll(now)["key"])

    def test_all_keys_in_arbitrary_connector_order(self):
        pins = (15, 6, 14, 2, 7, 3, 8)
        self.data = mapping(pins)
        self.reader = KeypadReader(SimpleNamespace(KEYPAD_PINS=pins),
                                   pin_factory=self.Pin, load_map=lambda _: self.data)
        now = 0
        for key in KEY_ORDER:
            self.hold(); self.poll(now); self.poll(now + 40)
            self.hold(key); self.poll(now + 50)
            self.assertEqual(self.poll(now + 90)["key"], key)
            now += 100

    def test_bouncing_press_and_release_need_full_stable_intervals(self):
        self.poll(0); self.poll(40)
        self.hold("5"); self.poll(50)
        self.hold(); self.poll(70)
        self.hold("5"); self.poll(80)
        self.assertIsNone(self.poll(110)["key"])
        self.assertEqual(self.poll(120)["key"], "5")
        self.hold(); self.poll(130)
        self.hold("5"); self.poll(150)
        self.assertIsNone(self.poll(200)["key"])
        self.hold(); self.poll(210); self.poll(250)
        self.hold("5"); self.poll(260)
        self.assertEqual(self.poll(300)["key"], "5")

    def test_two_keys_and_ghosting_cancel_until_all_keys_released(self):
        self.poll(0); self.poll(40)
        self.hold("1", "2")
        self.assertTrue(self.poll(50)["cancel"])
        self.assertGreater(len(self.reader.scanner.scan()), 1)
        self.hold("1")
        self.poll(60)
        self.assertIsNone(self.poll(100)["key"])
        self.hold(); self.poll(110); self.poll(150)
        self.hold("1"); self.poll(160)
        self.assertEqual(self.poll(200)["key"], "1")
        self.hold("1", "2", "4")
        self.assertTrue(self.poll(210)["cancel"])

    def test_unmapped_short_cancels_and_needs_release(self):
        self.poll(0); self.poll(40)
        self.Pin.connections = {(2, 3)}
        self.assertTrue(self.poll(50)["cancel"])
        self.hold("2"); self.poll(60)
        self.assertIsNone(self.poll(100)["key"])

    def test_hardware_failure_recovers_but_held_key_does_not_become_new(self):
        self.poll(0); self.poll(40)
        self.hold("3"); self.poll(50)
        self.assertEqual(self.poll(90)["key"], "3")
        self.Pin.fail_reads = True
        self.assertEqual(self.poll(100), {"keypad": "unavailable", "key": None, "cancel": True})
        self.Pin.fail_reads = False
        self.assertEqual(self.poll(1090)["keypad"], "unavailable")
        self.assertEqual(self.poll(1100)["keypad"], "ready")
        self.assertIsNone(self.poll(1140)["key"])
        self.hold(); self.poll(1150); self.poll(1190)
        self.hold("3"); self.poll(1200)
        self.assertEqual(self.poll(1240)["key"], "3")

    def test_missing_map_never_opens_pins_and_can_recover(self):
        calls = []
        def load(_):
            calls.append(1)
            if len(calls) == 1:
                raise OSError("not calibrated")
            return self.data
        self.reader.load_map = load
        self.assertEqual(self.poll(0)["keypad"], "unconfigured")
        self.assertEqual(self.Pin.devices, {})
        self.assertEqual(self.poll(990)["keypad"], "unconfigured")
        self.assertEqual(len(calls), 1)
        self.assertEqual(self.poll(1000)["keypad"], "ready")
        self.assertIsNone(self.poll(1040)["key"])

    def test_disabled_and_malformed_settings_fail_without_gpio(self):
        for settings in ({"KEYPAD_ENABLED": False}, {"KEYPAD_ENABLED": 1},
                         {"KEYPAD_PINS": (2,)}, {"KEYPAD_DEBOUNCE_MS": True},
                         {"KEYPAD_POLL_MS": 0}, {"KEYPAD_MAP_FILE": None}):
            self.reader = KeypadReader(SimpleNamespace(**settings),
                                       pin_factory=self.Pin, load_map=lambda _: self.data)
            self.assertEqual(self.poll(0)["keypad"], "unconfigured")
            self.assertEqual(self.Pin.devices, {})

    def test_ticks_wrap_preserves_debounce_and_polling(self):
        diff = lambda a, b: ((a - b + 512) % 1024) - 512
        self.reader = KeypadReader(SimpleNamespace(KEYPAD_PINS=DEFAULT_PINS),
                                   pin_factory=self.Pin, load_map=lambda _: self.data, diff=diff)
        self.poll(950); self.poll(990)
        self.hold("0"); self.poll(1000)
        self.assertIsNone(self.poll(6)["key"])
        self.assertEqual(self.poll(16)["key"], "0")

    def test_close_restores_every_gpio_to_input(self):
        self.poll(0)
        self.reader.close()
        self.assertTrue(all(pin.mode == self.Pin.IN for pin in self.Pin.devices.values()))

    def test_ctrl_c_during_scan_releases_every_gpio(self):
        scanner = PairScanner(DEFAULT_PINS, self.Pin)
        def interrupt(_):
            raise KeyboardInterrupt()
        self.Pin.value = interrupt
        with self.assertRaises(KeyboardInterrupt):
            scanner.scan()
        self.assertTrue(all(pin.mode == self.Pin.IN and pin.pull == self.Pin.PULL_UP
                            for pin in self.Pin.devices.values()))


class CalibrationTests(unittest.TestCase):
    def test_collects_twelve_keys_rejects_duplicates_and_multikey(self):
        data = mapping()
        samples = [()] * 5
        for index, key in enumerate(KEY_ORDER):
            if index == 1:
                samples += [(tuple(data["keys"]["1"]),)] * 5 + [()] * 5
                samples += [(tuple(data["keys"]["1"]), tuple(data["keys"]["2"]))] * 5 + [()] * 5
            samples += [(tuple(data["keys"][key]),)] * 5 + [()] * 5
        class Scanner:
            def scan(self):
                if not samples:
                    raise AssertionError("calibration did not finish after all releases")
                return samples.pop(0)
        now = [0]
        def sleep(ms):
            now[0] += ms
        output = []
        result = collect_map(Scanner(), DEFAULT_PINS, lambda: now[0], lambda a, b: a-b,
                             sleep, output.append)
        self.assertEqual(result, data)
        self.assertTrue(any("이미 배정" in line for line in output))
        self.assertTrue(any("여러 키" in line for line in output))

    def test_atomic_save_preserves_existing_map_on_rename_failure(self):
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(directory, "keypad_map.json")
            with open(path, "w") as stream:
                stream.write("previous calibration")
            def fail_rename(*_):
                raise OSError("write interrupted")
            with self.assertRaises(OSError):
                save_map(mapping(), path, rename=fail_rename)
            with open(path) as stream:
                self.assertEqual(stream.read(), "previous calibration")
            self.assertFalse(os.path.exists(path + ".tmp"))
            save_map(mapping(), path)
            with open(path) as stream:
                self.assertEqual(json.load(stream), mapping())

    def test_invalid_map_does_not_touch_existing_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(directory, "keypad_map.json")
            with open(path, "w") as stream:
                stream.write("previous calibration")
            invalid = copy.deepcopy(mapping())
            invalid["keys"]["2"] = invalid["keys"]["1"]
            with self.assertRaises(ValueError):
                save_map(invalid, path)
            with open(path) as stream:
                self.assertEqual(stream.read(), "previous calibration")


if __name__ == "__main__":
    unittest.main()

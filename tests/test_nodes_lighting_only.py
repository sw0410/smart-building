"""Run B/C's actual lighting loop with fake pins, ADC, UART and clock."""
import ast
import json
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
COMMON = ROOT / "nodes" / "common"


def load_module(name, path):
    module = types.ModuleType(name)
    exec(compile(path.read_text(), str(path), "exec"), module.__dict__)
    return module


class EndOfRun(Exception):
    pass


class NodeRig:
    def __init__(self, board):
        self.config = load_module("config", ROOT / "nodes" / board / "config.py")
        self.now = 0
        self.messages = []
        self.adc_pins = []
        self.pwm = None
        self.uart_args = None
        self.command = json.dumps({
            "type": "set", "node": self.config.NODE_ID, "seq": 7, "level": 3,
        }).encode() + b"\n"
        rig = self

        class Pin:
            IN = 0
            PULL_UP = 1

            def __init__(self, number, *args):
                self.number = number

            def value(self):
                # The lighting button is GP14. Other inputs (joystick switch) stay released.
                # Press once at 20 ms, then hold: debounce must emit only once.
                if self.number != 14:
                    return 1
                return int(rig.now < 20)

        class PWM:
            def __init__(self, pin):
                self.pin = pin
                self.duty = None
                rig.pwm = self

            def freq(self, value):
                self.frequency = value

            def duty_u16(self, value):
                self.duty = value

        class ADC:
            def __init__(self, number):
                self.number = number
                rig.adc_pins.append(number)

            def read_u16(self):
                # Joystick axes sit at center. Only the dial pin moves 50 → 80.
                if self.number != 26:
                    return 32768
                return round((50 if rig.now < 20 else 80) * 65535 / 100)

        class UART:
            def __init__(self, uart_id, **kwargs):
                rig.uart_args = (uart_id, kwargs)

            def any(self):
                return len(rig.command)

            def read(self):
                data, rig.command = rig.command, b""
                return data

            def write(self, data):
                rig.messages.extend(json.loads(line) for line in data.decode().splitlines())
                return len(data)

        self.machine = types.SimpleNamespace(Pin=Pin, PWM=PWM, ADC=ADC, UART=UART)
        self.time = types.SimpleNamespace(
            ticks_ms=lambda: self.now,
            ticks_diff=lambda current, previous: current - previous,
            sleep_ms=self.advance,
        )

    def advance(self, _delay):
        self.now += 20
        if self.now >= 1200:
            raise EndOfRun

    def run(self):
        with patch.dict(sys.modules, {
            "config": self.config, "machine": self.machine, "time": self.time,
        }):
            io = load_module("io_devices", COMMON / "io_devices.py")
            transport = load_module("transport", COMMON / "transport.py")
            with patch.dict(sys.modules, {"io_devices": io, "transport": transport}):
                runtime = load_module("node_runtime", COMMON / "node_runtime.py")
                try:
                    runtime.main_loop()
                except EndOfRun:
                    pass
        return self.messages


class LightingOnlyNodeTests(unittest.TestCase):
    def test_node_code_has_no_rfid_driver_import_call_or_tag_event(self):
        self.assertEqual(
            {path.name for path in COMMON.glob("*.py")},
            {"main.py", "node_runtime.py", "io_devices.py", "transport.py"},
        )
        for name in ("rfid.py", "mfrc522.py", "mfrc522-LICENSE.txt"):
            self.assertFalse((COMMON / name).exists())
        for path in (ROOT / "nodes").rglob("*.py"):
            with self.subTest(path=str(path.relative_to(ROOT))):
                tree = ast.parse(path.read_text())
                for node in ast.walk(tree):
                    if isinstance(node, ast.Import):
                        names = [alias.name for alias in node.names]
                    elif isinstance(node, ast.ImportFrom):
                        names = [node.module or ""]
                    elif isinstance(node, ast.Name):
                        names = [node.id]
                    elif isinstance(node, ast.Attribute):
                        names = [node.attr]
                    else:
                        names = []
                    self.assertFalse(any("rfid" in name.lower() or "mfrc522" in name.lower()
                                         or name == "read_tag_event" for name in names))
                    if isinstance(node, ast.Constant):
                        self.assertNotEqual(node.value, "tag")

    def test_b_and_c_default_to_uart_and_keep_existing_pins(self):
        for board, node_id, dial in (("B", "JAZZ", 26), ("C", "GARDEN", None)):
            with self.subTest(board=board):
                config = NodeRig(board).config
                self.assertEqual(config.NODE_ID, node_id)
                self.assertEqual(config.LINK_MODE, "UART_RUN")
                self.assertEqual((config.LED_PIN, config.BUTTON_PIN, config.DIAL_PIN), (15, 14, dial))
                self.assertEqual((config.UART_ID, config.UART_TX, config.UART_RX,
                                  config.UART_BAUDRATE), (0, 0, 1, 115200))
                if board == "B":
                    self.assertEqual((config.JOY_X_PIN, config.JOY_Y_PIN, config.JOY_SW_PIN), (27, 28, 16))
                else:
                    self.assertIsNone(getattr(config, "JOY_X_PIN", None))
                    self.assertIsNone(getattr(config, "JOY_SW_PIN", None))

    def assert_lighting_loop(self, board):
        rig = NodeRig(board)
        messages = rig.run()
        node_id = rig.config.NODE_ID
        self.assertEqual(messages[0], {"type": "hello", "node": node_id})
        self.assertTrue(all(message["node"] == node_id for message in messages))
        steps = [message for message in messages if message.get("event") == "step"]
        self.assertEqual(steps, [{"type": "input", "node": node_id, "event": "step"}])
        states = [message for message in messages if message["type"] == "state"]
        self.assertEqual((states[0]["level"], states[0]["target"], states[0]["phase"]), (0, 0, "done"))
        self.assertTrue(any(state["seq"] == 7 and state["target"] == 3
                            and state["phase"] == "fading" for state in states))
        done = {"type": "state", "node": node_id, "seq": 7, "level": 3,
                "target": 3, "phase": "done"}
        self.assertGreaterEqual(states.count(done), 2)  # completion and periodic report
        self.assertEqual(rig.pwm.pin.number, 15)
        self.assertEqual(rig.pwm.duty, int(3 * 65535 / 100))
        uart_id, kwargs = rig.uart_args
        self.assertEqual((uart_id, kwargs["baudrate"], kwargs["tx"].number,
                          kwargs["rx"].number), (0, 115200, 0, 1))
        return rig, messages

    def test_b_button_dial_uart_and_state_continue_without_reader(self):
        rig, messages = self.assert_lighting_loop("B")
        self.assertEqual(rig.adc_pins, [26, 27, 28])
        self.assertEqual([message for message in messages if message.get("event") == "dial"], [
            {"type": "input", "node": "JAZZ", "event": "dial", "value": 80},
        ])
        self.assertFalse(any(message.get("event") in ("joy", "wave") for message in messages))

    def test_c_button_uart_and_state_continue_without_reader_or_adc(self):
        rig, messages = self.assert_lighting_loop("C")
        self.assertEqual(rig.adc_pins, [])
        self.assertFalse(any(message.get("event") in ("dial", "joy", "wave") for message in messages))


if __name__ == "__main__":
    unittest.main()

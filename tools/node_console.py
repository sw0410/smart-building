#!/usr/bin/env python3
"""Interactive PC console for A or a single B/C USB_TEST node.

Examples:
    python tools/node_console.py --simulate --demo
    python tools/node_console.py --list
    python tools/node_console.py --port COM5 --reconnect --log run.jsonl
    python tools/node_console.py --port /dev/cu.usbmodem123 --node JAZZ

pySerial is needed only for physical ports: python -m pip install pyserial
"""

import argparse
import json
from pathlib import Path
import queue
import shlex
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from gateway.protocol import LineDecoder, NODES, encode
from tools.console_state import ConsoleState


HELP = """Commands:
  set JAZZ 30       set an explicit target (0..100)
  set 30           single --node only
  step JAZZ        next target: 0/25/50/75/100/0
  off              set all selected nodes to 0
  status           report target / last PWM / source / pending
  quit             exit; current board output is retained
  help
Simulation only:
  button JAZZ      simulate one physical button input
  dial JAZZ 63     simulate a dial position (0..100)
  mute JAZZ on     stop simulated node replies (off restores replies)
  delay JAZZ 500   simulated message delay in milliseconds
"""


class JsonLog:
    def __init__(self, path):
        self.file = open(path, "a", encoding="utf-8") if path else None

    def write(self, now_ms, event, **details):
        if self.file:
            self.file.write(json.dumps({"at_ms": now_ms, "event": event, **details}, ensure_ascii=False) + "\n")
            self.file.flush()

    def close(self):
        if self.file:
            self.file.close()


def load_serial():
    try:
        import serial
        from serial.tools import list_ports
    except ImportError as exc:
        raise RuntimeError("Install pySerial first: python -m pip install pyserial") from exc
    return serial, list_ports


def command_messages(line, state, now_ms, simulator=None):
    """Parse one user command. Return (SET messages, action)."""
    words = shlex.split(line)
    if not words:
        return [], None
    command, args = words[0].lower(), words[1:]
    selected = tuple(state.nodes)

    def selected_node(value):
        value = value.upper()
        if value not in selected:
            raise ValueError("select one of: " + ", ".join(selected))
        return value

    if command in ("help", "status", "quit", "exit"):
        if args:
            raise ValueError(command + " takes no arguments")
        return [], "quit" if command == "exit" else command
    if command == "off":
        if args:
            raise ValueError("off takes no arguments")
        result = []
        for node in selected:
            result.extend(state.request_set(node, 0, now_ms))
        return result, None
    if command in ("set", "step"):
        expected = 2 if command == "set" else 1
        if len(args) == expected - 1 and len(selected) == 1:
            args.insert(0, selected[0])
        if len(args) != expected:
            raise ValueError("use set NODE LEVEL or step NODE")
        node = selected_node(args[0])
        if command == "step":
            return state.request_step(node, now_ms), None
        try:
            level = int(args[1])
        except ValueError as exc:
            raise ValueError("level must be a whole number from 0 to 100") from exc
        return state.request_set(node, level, now_ms), None
    if command in ("button", "dial", "mute", "delay"):
        if simulator is None:
            raise ValueError(command + " is only available with --simulate")
        expected = 1 if command == "button" else 2
        if len(args) != expected:
            raise ValueError("use button NODE, dial NODE VALUE, mute NODE on|off, or delay NODE MS")
        node = selected_node(args[0])
        if command == "button":
            simulator.button(node, now_ms)
        elif command == "dial":
            try:
                value = int(args[1])
            except ValueError as exc:
                raise ValueError("dial value must be an integer from 0 to 100") from exc
            if not 0 <= value <= 100:
                raise ValueError("dial value must be between 0 and 100")
            simulator.dial(node, value, now_ms)
        elif command == "mute":
            if args[1].lower() not in ("on", "off"):
                raise ValueError("mute requires on or off")
            simulator.mute(node, args[1].lower() == "on")
        else:
            try:
                delay_ms = int(args[1])
            except ValueError as exc:
                raise ValueError("delay must be an integer number of milliseconds") from exc
            if not 0 <= delay_ms <= 60000:
                raise ValueError("delay must be between 0 and 60000 ms")
            simulator.delay(node, delay_ms)
        return [], None
    raise ValueError("unknown command; enter help")


def print_status(state):
    for node, s in state.snapshot().items():
        link = "ONLINE" if s["online"] else "OFFLINE / last report is stale"
        if s["pending"] is not None:
            result = "pending=%s" % s["pending"]
        elif s["complete"]:
            result = "PWM setting done"
        elif s["awaiting_seq"] is not None:
            result = "awaiting seq=%s" % s["awaiting_seq"]
        else:
            result = "unconfirmed"
        print("%s | %s | source=%s | target=%s PWM=%s phase=%s | %s" % (
            node, link, s["source"], s["target"], s["level"], s["phase"], result
        ), flush=True)


def _read_commands(inbox):
    # A daemon thread keeps stdin portable while serial processing stays responsive.
    try:
        for line in sys.stdin:
            inbox.put(line.rstrip("\r\n"))
    except (OSError, ValueError):
        pass
    inbox.put(None)


def _signature(state):
    return tuple((node, s["online"], s["source"], s["target"], s["phase"],
                  s["complete"], s["pending"], s["awaiting_seq"])
                 for node, s in state.snapshot().items())


def run(args):
    selected = NODES if args.node == "ALL" else (args.node,)
    state = ConsoleState(selected)
    log = JsonLog(args.log)
    simulator = None
    serial_module = None
    connection = None
    decoder = LineDecoder(max_length=512)
    started = time.monotonic()
    next_open_ms = 0
    last_signature = None
    demo_start = None
    demo_index = 0
    demo_active = None
    demo_next_ms = 0
    demo_script = (
        ("set %s 30" % selected[0], {selected[0]: 30}),
        ("step %s" % selected[0], {selected[0]: 50}),
        ("set %s 70" % selected[-1], {selected[-1]: 70}),
        ("off", {node: 0 for node in selected}),
    )
    inbox = queue.Queue()

    try:
        if args.simulate:
            from tools.simulator import Simulator
            simulator = Simulator()
            for s in state.nodes.values():
                s.source = "MOCK"
            print("SIMULATION: no physical B/C board is being verified.", flush=True)
        else:
            serial_module, _ = load_serial()
            print("USB console. Close Thonny/other serial clients first.\n"
                  "A source=MOCK still means simulated B/C nodes.", flush=True)
        if not args.demo:
            print(HELP, flush=True)
            threading.Thread(target=_read_commands, args=(inbox,), daemon=True).start()

        def send_all(messages, now_ms):
            for message in messages:
                if simulator:
                    simulator.send(message, now_ms)
                elif connection:
                    payload = encode(message)
                    if connection.write(payload) != len(payload):
                        raise OSError("serial write was incomplete")
                else:
                    raise OSError("serial connection is closed")
                log.write(now_ms, "tx", message=message)
                print("TX " + json.dumps(message, separators=(",", ":")), flush=True)

        def finish_demo(passed, now_ms, reason=None):
            has_mock_nodes = any(s.source == "MOCK" for s in state.nodes.values())
            if not passed and demo_active is not None:
                log.write(now_ms, "demo_checkpoint", passed=False,
                          checkpoint=demo_index + 1, command=demo_active["line"],
                          expected=demo_active["commands"], reason=reason,
                          snapshot=state.snapshot())
            print_status(state)
            log.write(now_ms, "demo_result", passed=passed,
                      checkpoints_passed=demo_index, reason=reason,
                      simulated=bool(simulator) or has_mock_nodes,
                      transport="PC_SIMULATION" if simulator else "SERIAL",
                      snapshot=state.snapshot())
            if reason:
                print("Demo failed: " + reason, file=sys.stderr, flush=True)
            suffix = " (simulation only)" if simulator else (
                " (MOCK nodes; physical B/C not verified)" if has_mock_nodes else "")
            print("Demo %s%s" % ("PASS" if passed else "FAIL", suffix), flush=True)
            return 0 if passed else 1

        while True:
            now_ms = int((time.monotonic() - started) * 1000)
            if not simulator and connection is None and now_ms >= next_open_ms:
                try:
                    connection = serial_module.Serial(
                        args.port, baudrate=115200, timeout=0, write_timeout=0.5,
                        xonxoff=False, rtscts=False, dsrdtr=False,
                    )
                    decoder = LineDecoder(max_length=512)
                    state.disconnect()
                    log.write(now_ms, "connected", port=args.port)
                    print("Connected; waiting for fresh STATE reports.", flush=True)
                except (OSError, serial_module.SerialException) as exc:
                    connection = None
                    log.write(now_ms, "connect_error", error=str(exc))
                    if not args.reconnect:
                        print("Connection failed: " + str(exc), file=sys.stderr)
                        if args.demo:
                            return finish_demo(False, now_ms, "serial connection failed")
                        return 2
                    print("Connection unavailable; retrying in 1 second: " + str(exc), flush=True)
                    next_open_ms = now_ms + 1000

            try:
                if simulator:
                    received = simulator.read_messages(now_ms)
                elif connection:
                    errors_before = decoder.errors
                    received = decoder.feed(connection.read(min(max(connection.in_waiting, 1), 4096)))
                    if decoder.errors != errors_before:
                        log.write(now_ms, "invalid_json_lines", count=decoder.errors - errors_before)
                else:
                    received = []
                for message in received:
                    log.write(now_ms, "rx", message=message)
                    send_all(state.handle(message, now_ms), now_ms)
                state.tick(now_ms)

                if args.demo:
                    if demo_start is None and all(s.online for s in state.nodes.values()):
                        demo_start = now_ms
                        demo_next_ms = now_ms + 200
                    if demo_start is None and now_ms > 10000:
                        return finish_demo(False, now_ms, "selected nodes did not provide fresh STATE")
                    if demo_active is not None:
                        verified = True
                        for command in demo_active["commands"]:
                            s = state.nodes[command["node"]]
                            verified = verified and (
                                s.online and s.complete and s.seq == command["seq"]
                                and s.level == command["level"]
                                and s.reported_target == command["level"]
                                and s.target == command["level"] and s.phase == "done"
                                and s.pending is None and s.awaiting_seq is None
                            )
                        if verified:
                            log.write(now_ms, "demo_checkpoint", passed=True,
                                      checkpoint=demo_index + 1, command=demo_active["line"],
                                      expected=demo_active["commands"], snapshot=state.snapshot())
                            print("Checkpoint %s/%s PASS: %s" % (
                                demo_index + 1, len(demo_script), demo_active["line"]), flush=True)
                            demo_index += 1
                            demo_active = None
                            demo_next_ms = now_ms + 200
                            if demo_index == len(demo_script):
                                return finish_demo(True, now_ms)
                        elif now_ms - demo_active["started_ms"] >= 5000:
                            return finish_demo(False, now_ms,
                                               "checkpoint %s did not receive matching seq/done/level within 5 seconds"
                                               % (demo_index + 1))
                    if demo_start is not None and demo_active is None and now_ms >= demo_next_ms:
                        line, expected_levels = demo_script[demo_index]
                        print("DEMO> " + line, flush=True)
                        messages, _ = command_messages(line, state, now_ms, simulator)
                        demo_active = {"line": line, "commands": messages, "started_ms": now_ms}
                        actual_levels = {m["node"]: m["level"] for m in messages}
                        if actual_levels != expected_levels or len(messages) != len(expected_levels):
                            return finish_demo(False, now_ms,
                                               "checkpoint %s could not issue the expected online command(s)"
                                               % (demo_index + 1))
                        send_all(messages, now_ms)
                else:
                    # Bound the work per tick so pasted commands cannot starve serial reads.
                    for _ in range(20):
                        try:
                            line = inbox.get_nowait()
                        except queue.Empty:
                            break
                        if line is None:
                            return 0
                        log.write(now_ms, "command", text=line)
                        try:
                            messages, action = command_messages(line, state, now_ms, simulator)
                        except ValueError as exc:
                            print("Command error: " + str(exc), flush=True)
                            continue
                        send_all(messages, now_ms)
                        if action == "quit":
                            return 0
                        if action == "help":
                            print(HELP, flush=True)
                        if action == "status":
                            print_status(state)

            except OSError as exc:
                if simulator:
                    raise
                print("Serial disconnected: " + str(exc), flush=True)
                log.write(now_ms, "disconnected", error=str(exc))
                state.disconnect()
                if connection:
                    connection.close()
                connection = None
                next_open_ms = now_ms + 1000
                if not args.reconnect:
                    if args.demo:
                        return finish_demo(False, now_ms, "serial disconnected before the demonstration finished")
                    return 2

            signature = _signature(state)
            if signature != last_signature:
                print_status(state)
                log.write(now_ms, "status", snapshot=state.snapshot())
                last_signature = signature
            # Demo mode is bounded even if a physical port repeatedly disconnects.
            if args.demo and now_ms >= 30000:
                return finish_demo(False, now_ms, "overall 30-second timeout")
            time.sleep(0.01)
    except KeyboardInterrupt:
        print("\nStopped. Existing board output is retained.", flush=True)
        if args.demo:
            return finish_demo(False, int((time.monotonic() - started) * 1000), "interrupted")
        return 0
    finally:
        if connection:
            connection.close()
        log.close()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--list", action="store_true", help="list serial ports and exit")
    transport = parser.add_mutually_exclusive_group()
    transport.add_argument("--port", help="A USB port, or one node in USB_TEST mode")
    transport.add_argument("--simulate", action="store_true", help="run PC simulation; no pySerial needed")
    parser.add_argument("--node", choices=("ALL",) + tuple(NODES), default="ALL")
    parser.add_argument("--demo", action="store_true", help="run a short target/step/off demonstration and exit")
    parser.add_argument("--reconnect", action="store_true", help="retry the same physical port every second")
    parser.add_argument("--log", metavar="JSONL", help="append received/sent frames and status to this file")
    args = parser.parse_args(argv)
    try:
        if args.list:
            _, ports = load_serial()
            found = sorted(ports.comports())
            for port in found:
                print("%s | %s | %s" % (port.device, port.description, port.hwid))
            if not found:
                print("No serial ports found.")
            return 0
        if not args.simulate and not args.port:
            parser.error("choose --simulate or --port (or --list)")
        return run(args)
    except (RuntimeError, OSError) as exc:
        print("Error: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

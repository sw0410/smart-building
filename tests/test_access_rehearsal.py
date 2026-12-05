"""Real A/B/C Python modules over fake hardware, without touching a USB device."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import signal
import socket
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]


def free_ports():
    sockets = [socket.socket() for _ in range(2)]
    try:
        for sock in sockets:
            sock.bind(("127.0.0.1", 0))
        return [sock.getsockname()[1] for sock in sockets]
    finally:
        for sock in sockets:
            sock.close()


@unittest.skipUnless(os.name == "posix" and importlib.util.find_spec("websockets"),
                     "requires POSIX and rehearsal/requirements.txt")
class AccessRehearsalTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_gateway_blocks_then_routes_after_a_keychain(self):
        import websockets
        ws_port, board_port = free_ports()
        process = await asyncio.create_subprocess_exec(
            sys.executable, "-u", "rehearsal/run.py", "--no-web",
            "--ws-port", str(ws_port), "--board-port", str(board_port),
            cwd=ROOT, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
        ws = None
        tones = []
        try:
            for _ in range(60):
                if process.returncode is not None:
                    self.fail((await process.stdout.read()).decode())
                try:
                    ws = await websockets.connect("ws://127.0.0.1:%d" % ws_port)
                    break
                except OSError:
                    await asyncio.sleep(.1)
            self.assertIsNotNone(ws, "rehearsal did not start")

            async def send(obj):
                await ws.send(json.dumps(obj))

            async def command(obj):
                await send({"kind": "line", "line": json.dumps(obj)})

            async def until(predicate, timeout=6):
                deadline = asyncio.get_running_loop().time() + timeout
                while True:
                    left = deadline - asyncio.get_running_loop().time()
                    if left <= 0:
                        self.fail("missing expected A report")
                    event = json.loads(await asyncio.wait_for(ws.recv(), left))
                    if event.get("kind") == "buzzer":
                        tones.append(event)
                    if event.get("kind") == "line":
                        try:
                            msg = json.loads(event["line"])
                        except ValueError:
                            continue
                        if predicate(msg):
                            return msg

            async def assert_no_target(seq, seconds=1.2):
                deadline = asyncio.get_running_loop().time() + seconds
                while (left := deadline - asyncio.get_running_loop().time()) > 0:
                    try:
                        event = json.loads(await asyncio.wait_for(ws.recv(), left))
                    except asyncio.TimeoutError:
                        break
                    if event.get("kind") == "buzzer":
                        tones.append(event)
                    if event.get("kind") == "line":
                        msg = json.loads(event["line"])
                        self.assertFalse(msg.get("type") == "state" and msg.get("seq") == seq,
                                         "locked command reached a physical node")

            await until(lambda m: m.get("type") == "access" and m.get("status") == "locked")
            await until(lambda m: m.get("type") == "state" and m.get("node") == "JAZZ")
            await command({"type": "set", "node": "JAZZ", "seq": 101, "level": 80})
            await command({"type": "access", "action": "unlock"})  # forbidden software unlock
            await command({"type": "access", "action": "status"})
            report = await until(lambda m: m.get("type") == "access" and m.get("reason") == "status")
            self.assertEqual(report["status"], "locked")
            await assert_no_target(101)

            # A real gateway sees the fake RC522 driver; the test doesn't fake an access report.
            await send({"kind": "tag", "node": "A", "uid": "A1B2C3D4"})
            granted = await until(lambda m: m.get("type") == "access" and m.get("status") == "unlocked")
            self.assertEqual(granted["uid"], "A1B2C3D4")
            await command({"type": "set", "node": "JAZZ", "seq": 102, "level": 63})
            done = await until(lambda m: m.get("type") == "state" and m.get("seq") == 102 and m.get("phase") == "done")
            self.assertEqual((done["node"], done["level"]), ("JAZZ", 63))
            self.assertEqual([t["frequency"] for t in tones if t["duty"]], [1047, 1319, 1568])
            self.assertEqual(tones[-1]["duty"], 0)
            garden = await until(lambda m: m.get("type") == "state" and m.get("node") == "GARDEN")
            self.assertEqual(garden["level"], 0)

            tones.clear()
            await send({"kind": "tag", "node": "A", "uid": "DEADBEEF"})
            denied = await until(lambda m: m.get("type") == "access" and m.get("reason") == "unregistered")
            self.assertEqual(denied["status"], "locked")
            await command({"type": "set", "node": "GARDEN", "seq": 103, "level": 100})
            await assert_no_target(103)
            self.assertEqual([t["frequency"] for t in tones if t["duty"]], [440, 440, 440])
            self.assertEqual(tones[-1]["duty"], 0)
            await command({"type": "access", "action": "lock"})
            await until(lambda m: m.get("type") == "access" and m.get("reason") == "locked")

            # Feed passive keypad contacts through fake machine.Pin; no USB PIN API.
            await asyncio.sleep(.6)
            tones.clear()
            for key in "1234#":
                await send({"kind": "key", "key": key})
                await asyncio.sleep(.3)
            pin = await until(lambda m: m.get("type") == "access" and m.get("reason") == "pin_granted")
            self.assertEqual(pin["method"], "pin")
            self.assertEqual(pin["pin_length"], 0)
            self.assertNotIn("1234", json.dumps(pin))
            await command({"type": "set", "node": "GARDEN", "seq": 104, "level": 75})
            done = await until(lambda m: m.get("type") == "state" and m.get("seq") == 104 and m.get("phase") == "done")
            self.assertEqual((done["node"], done["level"]), ("GARDEN", 75))
            self.assertEqual([t["frequency"] for t in tones if t["duty"]], [1047, 1319, 1568])
            self.assertEqual(tones[-1]["duty"], 0)
            await send({"kind": "key", "key": "*"})
            await until(lambda m: m.get("type") == "access" and m.get("status") == "locked" and m.get("reason") == "locked")

            await asyncio.sleep(.4)
            tones.clear()
            for key in "1111#":
                await send({"kind": "key", "key": key})
                await asyncio.sleep(.3)
            await until(lambda m: m.get("type") == "access" and m.get("reason") == "pin_invalid")
            await assert_no_target(103, seconds=1)
            self.assertEqual([t["frequency"] for t in tones if t["duty"]], [440, 440, 440])
            self.assertEqual(tones[-1]["duty"], 0)

            # A restart must not retain a grant; earlier rejected commands cannot replay.
            await send({"kind": "reboot", "role": "A"})
            boot = await until(lambda m: m.get("type") == "access" and m.get("status") == "locked")
            self.assertEqual(boot["status"], "locked")
            await assert_no_target(103)
        finally:
            if ws is not None:
                await ws.close()
            if process.returncode is None:
                process.send_signal(signal.SIGINT)
            try:
                output, _ = await asyncio.wait_for(process.communicate(), 5)
            except asyncio.TimeoutError:
                process.kill()
                output, _ = await process.communicate()
            if process.returncode not in (0, 130, -signal.SIGINT):
                self.fail(output.decode(errors="replace"))

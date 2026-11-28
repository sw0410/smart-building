"""POSIX pseudo-terminal integration; validates pySerial, NOT physical USB."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

from gateway.protocol import LineDecoder, encode
from tools.simulator import Simulator

ROOT = Path(__file__).resolve().parents[1]


@unittest.skipUnless(os.name == "posix" and importlib.util.find_spec("serial"),
                     "requires POSIX pseudo-terminal and pyserial")
class SerialIntegrationTests(unittest.TestCase):
    def test_cli_over_real_pyserial_and_fragmented_pty(self):
        import pty
        import select
        import tty
        master, slave = pty.openpty()
        tty.setraw(slave)
        path = os.ttyname(slave)
        decoder = LineDecoder()
        simulator = Simulator()
        pending = bytearray()
        process = None
        try:
            with tempfile.TemporaryDirectory() as temp:
                log = Path(temp)/"serial.jsonl"
                process = subprocess.Popen([sys.executable, "tools/node_console.py", "--port", path,
                                            "--demo", "--log", str(log)], cwd=ROOT,
                                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                start = time.monotonic()
                while process.poll() is None and time.monotonic()-start < 12:
                    now = int((time.monotonic()-start)*1000)
                    if select.select([master], [], [], 0)[0]:
                        for message in decoder.feed(os.read(master, 4096)):
                            simulator.send(message, now)
                    for message in simulator.read_messages(now):
                        pending.extend(encode(message))
                    # Intentionally split JSON frames across serial reads.
                    if pending:
                        sent = os.write(master, pending[:19])
                        del pending[:sent]
                    time.sleep(.002)
                stdout, stderr = process.communicate(timeout=2)
                self.assertEqual(process.returncode,0,stdout+stderr)
                self.assertIn("Demo PASS",stdout)
                records = [json.loads(line) for line in log.read_text().splitlines()]
                result = [r for r in records if r["event"]=="demo_result"][-1]
                self.assertTrue(result["passed"])
                self.assertTrue(all(s["source"]=="MOCK" for s in result["snapshot"].values()))
                targets = {(r["message"]["node"],r["message"]["level"])
                           for r in records if r["event"]=="tx"}
                self.assertTrue({("JAZZ",30),("JAZZ",50),("GARDEN",70),
                                 ("JAZZ",0),("GARDEN",0)} <= targets, repr(targets)+"\n"+stdout)
        finally:
            if process is not None and process.poll() is None:
                process.kill()
                process.communicate()
            os.close(master)
            os.close(slave)


if __name__ == "__main__":
    unittest.main()

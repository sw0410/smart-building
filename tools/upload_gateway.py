#!/usr/bin/env python3
"""Back up the A firmware files, upload the gateway and RFID modules, then reset A."""
import argparse
from datetime import datetime
import importlib.util
import json
import re
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
FILES = ("config.py", "protocol.py", "router.py", "mock_nodes.py", "transport.py",
         "access.py", "access_reader.py", "keypad.py", "mfrc522.py", "mfrc522-LICENSE.txt", "main.py")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", required=True, help="actual A serial port; no auto-selection")
    parser.add_argument("--mode", choices=("MOCK", "UART"), default="UART")
    parser.add_argument("--dry-run", action="store_true", help="show plan without opening a device")
    parser.add_argument("--test-open", action="store_true",
                        help="upload with ACCESS_TEST_OPEN = True (no card needed, test only)")
    args = parser.parse_args()
    config = (ROOT/"gateway/config.py").read_text(encoding="utf-8")
    pattern = r'^NODE_MODE\s*=\s*"(?:MOCK|UART)"\s*$'
    config, count = re.subn(pattern, 'NODE_MODE = "%s"' % args.mode, config, flags=re.M)
    if count != 1:
        parser.error('gateway/config.py must contain one NODE_MODE assignment')
    if args.test_open:
        config, count = re.subn(r'^ACCESS_TEST_OPEN\s*=.*$', 'ACCESS_TEST_OPEN = True', config, flags=re.M)
        if count != 1:
            parser.error('gateway/config.py must contain one ACCESS_TEST_OPEN assignment')
        print("TEST OPEN: A stays unlocked without a card. Upload again without --test-open before the card demo.")
    missing = [name for name in FILES if not (ROOT/"gateway"/name).is_file()]
    if missing:
        parser.error('Missing firmware files: ' + ', '.join(missing))
    print("Target: %s | NODE_MODE=%s | Pico A only" % (args.port, args.mode))
    print("Files: " + ", ".join(FILES))
    print("config.py is replaced by the PC copy. Save your UID/PIN settings there first; keypad_map.json is preserved.")
    if args.dry_run:
        print("DRY RUN: list board files -> back up matching files -> upload -> hard reset. No device opened.")
        return 0
    if importlib.util.find_spec("mpremote") is None:
        parser.error("Install upload tools first: python -m pip install -r requirements-upload.txt")
    base = [sys.executable, "-m", "mpremote", "connect", args.port]

    def run(*arguments):
        result = subprocess.run(base + list(arguments), capture_output=True, text=True, timeout=60)
        if result.returncode:
            raise RuntimeError(result.stderr.strip() or result.stdout.strip() or "mpremote command failed")
        return result.stdout

    try:
        listing = run("exec", "import os,json; print(json.dumps(os.listdir('/')))")
        existing = None
        for line in listing.splitlines():
            try:
                value = json.loads(line)
                if isinstance(value, list):
                    existing = value
            except ValueError:
                pass
        if existing is None:
            raise RuntimeError("Could not read the board's root directory; upload cancelled")
        backup = ROOT/"backups"/datetime.now().strftime("%Y%m%d_%H%M%S_%f")
        backup.mkdir(parents=True, exist_ok=False)
        (backup/"device.txt").write_text("port=%s\nmode=%s\n" % (args.port,args.mode))
        for name in FILES:
            if name in existing:
                run("fs", "cp", ":/"+name, str(backup/name))
        print("Existing matching files backed up: " + str(backup))
        with tempfile.TemporaryDirectory(prefix="pico_a_upload_") as temp:
            stage = Path(temp)
            for name in FILES:
                data = (ROOT/"gateway"/name).read_bytes()
                if name == "config.py":
                    data = config.encode("utf-8")
                (stage/name).write_bytes(data)
            run("fs", "cp", *(str(stage/name) for name in FILES), ":/")
        run("reset")
        print("Upload finished. Reopen the console and verify STATE; hardware operation is not yet proven.")
        return 0
    except (RuntimeError, subprocess.TimeoutExpired, OSError) as exc:
        print("Upload stopped: " + str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

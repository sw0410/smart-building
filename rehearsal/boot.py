"""보드 한 대를 PC에서 띄우는 시작 파일. run.py가 보드마다 하나씩 실행한다.

사용: python boot.py ROLE BOARD_DIR   (ROLE = A / JAZZ / GARDEN)
BOARD_DIR에는 보드에 올릴 파일 그대로(main.py, config.py, ...)가 들어 있다.
여기서 하는 일: MicroPython 전용 함수(time.ticks_ms 등)를 채우고, A는 USB(stdin/stdout)를 허브로 돌린 뒤 main.py 실행.
"""
import os
import runpy
import sys
import time
import types

role, board_dir = sys.argv[1], os.path.abspath(sys.argv[2])
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, board_dir)
sys.path.insert(0, os.path.join(here, "fake"))   # 가짜 machine·mfrc522가 보드 폴더의 진짜 드라이버보다 먼저

# MicroPython에만 있는 time 함수
_t0 = time.monotonic()
time.ticks_ms = lambda: int((time.monotonic() - _t0) * 1000)
time.ticks_diff = lambda a, b: a - b
time.ticks_add = lambda a, b: a + b
time.sleep_ms = lambda ms: time.sleep(ms / 1000)
time.sleep_us = lambda us: time.sleep(us / 1000000)

import machine  # noqa: E402  (허브에 접속)

if role == "A":
    # A의 USB = PC(웹)와의 연결. stdin/stdout과 select.poll을 허브로 돌린다.
    class FakeIn:
        def read(self, n=1):
            machine.pump()
            data = bytes(machine.usb_rx[:n])
            del machine.usb_rx[:n]
            return data

    class FakeOut:
        def __init__(self):
            self.buf = bytearray()

        def write(self, b):
            if isinstance(b, str):
                b = b.encode("utf-8")
            self.buf.extend(b)
            if b"\n" in self.buf:                 # 줄 단위로 허브에 보냄
                cut = self.buf.rindex(b"\n") + 1
                machine.send({"t": "usb", "data": bytes(self.buf[:cut]).decode("latin-1")})
                del self.buf[:cut]
            return len(b)

        def flush(self):
            pass

    fake_in, fake_out = FakeIn(), FakeOut()
    select = types.ModuleType("select")
    select.POLLIN, select.POLLOUT = 1, 4

    class _Poll:
        def __init__(self):
            self.items = []

        def register(self, obj, mask=5):
            self.items.append((obj, mask))

        def poll(self, timeout=0):
            machine.pump()
            ready = []
            for obj, mask in self.items:
                if mask & select.POLLIN and obj is fake_in and machine.usb_rx:
                    ready.append((obj, select.POLLIN))
                if mask & select.POLLOUT and obj is fake_out:
                    ready.append((obj, select.POLLOUT))
            return ready

    select.poll = _Poll
    sys.modules["select"] = select
    sys.stdin, sys.stdout = fake_in, fake_out

os.chdir(board_dir)
runpy.run_path(os.path.join(board_dir, "main.py"), run_name="__main__")

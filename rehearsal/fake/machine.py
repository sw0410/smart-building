"""리허설용 가짜 machine 모듈.

보드 코드(gateway, nodes/common)가 `from machine import Pin, PWM, ADC, UART`를 하면 이 파일이 불린다.
하드웨어 대신 리허설 허브(rehearsal/run.py)와 TCP로 이야기한다.
  - Pin.value()      : 허브가 알려 준 버튼 상태 (기본 1 = 안 눌림, PULL_UP)
  - PWM.duty_u16(d)  : LED 밝기를 허브에 알림 → 웹 패널의 LED
  - ADC.read_u16()   : 허브가 알려 준 가변저항 위치
  - UART             : 허브가 다른 보드의 UART와 이어 줌 (선 뽑기 = 허브가 끊음)
"""
import json
import os
import socket

ROLE = os.environ["REHEARSAL_ROLE"]
PORT = int(os.environ["REHEARSAL_PORT"])

_sock = socket.create_connection(("127.0.0.1", PORT))
_sock.sendall((json.dumps({"t": "hello", "role": ROLE}) + "\n").encode())
_sock.setblocking(False)

_buf = b""
_uart_rx = {}
_pins = {}
_adc = {}
usb_rx = bytearray()          # A의 USB로 들어온 바이트 (boot.py의 가짜 stdin이 읽음)
_tag = [None]                 # 지금 리더기에 대고 있는 태그 번호 (가짜 mfrc522가 읽음)
_key_pairs = []               # passive keypad switches, each joins two GPIOs
_modes, _outputs = {}, {}


def send(obj):
    data = (json.dumps(obj) + "\n").encode()
    _sock.setblocking(True)
    try:
        _sock.sendall(data)
    finally:
        _sock.setblocking(False)


def pump():
    """허브에서 온 것을 모두 읽어 상태에 반영 (기다리지 않음)."""
    global _buf, _key_pairs
    while True:
        try:
            chunk = _sock.recv(65536)
        except (BlockingIOError, InterruptedError):
            break
        except OSError:
            os._exit(0)
        if not chunk:
            os._exit(0)           # 허브가 꺼지면 보드도 끝
        _buf += chunk
    while b"\n" in _buf:
        line, _buf = _buf.split(b"\n", 1)
        m = json.loads(line)
        t = m["t"]
        if t == "uart":
            _uart_rx.setdefault(m["id"], bytearray()).extend(m["data"].encode("latin-1"))
        elif t == "pin":
            _pins[m["pin"]] = m["value"]
        elif t == "adc":
            _adc[m["pin"]] = m["value"]
        elif t == "usb":
            usb_rx.extend(m["data"].encode("latin-1"))
        elif t == "tag":
            _tag[0] = m["uid"]
        elif t == "keypad":
            _key_pairs = m["pairs"]


def current_tag():
    pump()
    return _tag[0]


def _pin_no(p):
    return p.pin if isinstance(p, Pin) else p


class Pin:
    IN = 0
    OUT = 1
    PULL_UP = 1
    PULL_DOWN = 2

    def __init__(self, pin, *args, **kwargs):
        self.pin = _pin_no(pin)
        self.init(*args, **kwargs)

    def init(self, mode=None, pull=None, value=None):
        if mode is not None:
            _modes[self.pin] = mode
        if value is not None:
            _outputs[self.pin] = value

    def value(self, v=None):
        pump()
        if v is not None:
            _outputs[self.pin] = v
            return
        if ROLE == "A":
            connected = {self.pin}
            changed = True
            while changed:
                changed = False
                for pair in _key_pairs:
                    if connected.intersection(pair) and not set(pair) <= connected:
                        connected.update(pair)
                        changed = True
            if any(_modes.get(p) == self.OUT and _outputs.get(p, 1) == 0 for p in connected):
                return 0
        return _pins.get(self.pin, 1)


class PWM:
    def __init__(self, pin, *args, **kwargs):
        self.pin = _pin_no(pin)
        self.d = None
        self.f = 1000

    def freq(self, f=None):
        if f is not None:
            self.f = int(f)
        return self.f

    def duty_u16(self, d=None):
        if d is None:
            return self.d or 0
        d = int(d)
        if d != self.d:
            self.d = d
            send({"t": "pwm", "pin": self.pin, "duty": d})

    def deinit(self):
        pass


class ADC:
    def __init__(self, pin, *args, **kwargs):
        self.pin = _pin_no(pin)

    def read_u16(self):
        pump()
        # Joystick axes rest at mid-scale until the hub says otherwise.
        # The dial pin stays at 0 so a boot reading does not look like a turn.
        if self.pin not in _adc:
            return 32768 if self.pin in (27, 28) else 0
        return int(_adc[self.pin])


class UART:
    def __init__(self, uart_id, *args, **kwargs):
        self.id = uart_id

    def any(self):
        pump()
        return len(_uart_rx.get(self.id, b""))

    def read(self, n=None):
        pump()
        buf = _uart_rx.setdefault(self.id, bytearray())
        if not buf:
            return None
        n = len(buf) if n is None else n
        data = bytes(buf[:n])
        del buf[:n]
        return data

    def write(self, data):
        if isinstance(data, str):
            data = data.encode("utf-8")
        data = bytes(data)
        send({"t": "uart", "id": self.id, "data": data.decode("latin-1")})
        return len(data)

    def deinit(self):
        pass

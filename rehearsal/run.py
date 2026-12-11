"""보드 없이 전체 리허설: 웹 ⇄ A(gateway) ⇄ UART ⇄ B/C(nodes/common) 를 PC에서 진짜 코드로 연결한다.

    pip install -r rehearsal/requirements.txt
    python rehearsal/run.py
    → 브라우저에서 http://localhost:8000/?rehearsal

하는 일
  1. 리포의 gateway/, nodes/common/ + nodes/B·C/config.py 를 임시 폴더에 '보드에 올리듯' 복사
     (A는 NODE_MODE="UART", B/C는 LINK_MODE="UART_RUN" 으로만 바꿈)
  2. 보드마다 python 프로그램을 하나씩 띄움 (rehearsal/boot.py)
  3. UART 선을 이어 줌: A UART0 ⇄ JAZZ, A UART1 ⇄ GARDEN  (웹에서 '선 뽑기'로 끊을 수 있음)
  4. 웹 페이지(web/)를 http://localhost:8000 으로 열어 주고, 웹과 A의 USB를 WebSocket(8770)으로 이어 줌
"""
import argparse
import asyncio
import functools
import http.server
import json
import os
import re
import shutil
import sys
import tempfile
import threading

try:
    import websockets
except ImportError:
    sys.exit("websockets가 필요합니다: pip install -r rehearsal/requirements.txt")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, "rehearsal")
NODES = ("JAZZ", "GARDEN")
A_UART_OF = {"JAZZ": 0, "GARDEN": 1}            # gateway/config.py: UART_JAZZ_ID=0, UART_GARDEN_ID=1
NODE_OF_A_UART = {v: k for k, v in A_UART_OF.items()}
KEYPAD_PINS = (2, 3, 6, 7, 8, 14, 15)
KEYPAD_KEYS = "123456789*0#"
# Only the rehearsal has this known virtual connector order. Real units calibrate.
KEYPAD_MAP = {key: [KEYPAD_PINS[i // 3], KEYPAD_PINS[4 + i % 3]]
              for i, key in enumerate(KEYPAD_KEYS)}


def set_value(text, key, value):
    """config.py의 KEY = ... 한 줄을 바꾼다 (줄바꿈 형식 유지)."""
    new, n = re.subn(rf"^({key}\s*=\s*).*?(\r?)$", lambda m: f"{m.group(1)}{value}{m.group(2)}", text, flags=re.M)
    if n != 1:
        sys.exit(f"config에서 {key}를 찾지 못했습니다")
    return new


def build_boards(tmp, garden_dial):
    dirs, info = {}, {}
    a = os.path.join(tmp, "A"); os.makedirs(a)
    for f in os.listdir(os.path.join(ROOT, "gateway")):
        if f.endswith(".py") and f != "__init__.py":
            shutil.copy(os.path.join(ROOT, "gateway", f), a)
    cfg = open(os.path.join(a, "config.py"), newline="").read()
    cfg = set_value(cfg, "NODE_MODE", '"UART"')
    # This UID belongs only to the on-screen fake keychain, never to the real kit.
    cfg = set_value(cfg, "ACCESS_ALLOWED_UIDS", '("A1B2C3D4",)')
    open(os.path.join(a, "config.py"), "w", newline="").write(cfg)
    with open(os.path.join(a, "keypad_map.json"), "w") as f:
        json.dump({"version": 1, "pins": KEYPAD_PINS, "keys": KEYPAD_MAP}, f)
    dirs["A"] = a
    for node, sub in (("JAZZ", "B"), ("GARDEN", "C")):
        d = os.path.join(tmp, node); os.makedirs(d)
        for f in os.listdir(os.path.join(ROOT, "nodes", "common")):
            if f.endswith(".py"):
                shutil.copy(os.path.join(ROOT, "nodes", "common", f), d)
        cfg = open(os.path.join(ROOT, "nodes", sub, "config.py"), newline="").read()
        cfg = set_value(cfg, "LINK_MODE", '"UART_RUN"')
        if node == "GARDEN" and garden_dial:
            cfg = set_value(cfg, "DIAL_PIN", "26")
        open(os.path.join(d, "config.py"), "w", newline="").write(cfg)
        num = lambda k, default: int(m.group(1)) if (m := re.search(rf"^{k}\s*=\s*(\d+)", cfg, re.M)) else default
        info[node] = {"led": num("LED_PIN", 15), "button": num("BUTTON_PIN", 14), "dial": num("DIAL_PIN", None),
                      "joy_x": num("JOY_X_PIN", None), "joy_y": num("JOY_Y_PIN", None), "joy_sw": num("JOY_SW_PIN", None)}
        dirs[node] = d
    return dirs, info


class Hub:
    def __init__(self, dirs, info, board_port):
        self.dirs, self.info, self.board_port = dirs, info, board_port
        self.boards = {}                       # role → StreamWriter
        self.procs = {}
        self.wire = {n: True for n in NODES}   # UART 선 연결 여부
        self.button = {n: 1 for n in NODES}
        self.dial = {n: 0.0 for n in NODES}
        self.led = {n: 0 for n in NODES}
        self.clients = set()
        self.usb_buf = b""
        self.key_release = None

    # ───── 웹 쪽 ─────
    async def broadcast(self, obj):
        msg = json.dumps(obj)
        for ws in list(self.clients):
            try:
                await ws.send(msg)
            except Exception:
                self.clients.discard(ws)

    def boards_msg(self):
        return {"kind": "boards", "boards": {n: {"dial": self.info[n]["dial"] is not None,
                "wire": self.wire[n],
                "alive": n in self.boards, "led": self.led[n], "knob": self.dial[n]} for n in NODES},
                "a_alive": "A" in self.boards, "a_reader": True, "a_keypad": True}

    async def ws_handler(self, ws):
        self.clients.add(ws)
        await ws.send(json.dumps(self.boards_msg()))
        try:
            async for raw in ws:
                m = json.loads(raw)
                k = m.get("kind")
                if k == "line":
                    await self.to_board("A", {"t": "usb", "data": m["line"] + "\n"})
                elif k == "button" and m["node"] in NODES:
                    self.button[m["node"]] = 0 if m["pressed"] else 1
                    await self.to_board(m["node"], {"t": "pin", "pin": self.info[m["node"]]["button"], "value": self.button[m["node"]]})
                elif k == "dial" and m["node"] in NODES and self.info[m["node"]]["dial"] is not None:
                    self.dial[m["node"]] = max(0.0, min(1.0, float(m["value"])))
                    await self.to_board(m["node"], {"t": "adc", "pin": self.info[m["node"]]["dial"], "value": int(self.dial[m["node"]] * 65535)})
                elif k == "wire" and m["node"] in NODES:
                    self.wire[m["node"]] = bool(m["connected"])
                    print(f"[리허설] {m['node']} UART 선 {'연결' if self.wire[m['node']] else '끊음'}")
                    await self.broadcast(self.boards_msg())
                elif k == "tag" and m.get("node") == "A":
                    uid = str(m["uid"]).upper()
                    if re.fullmatch(r"[0-9A-F]{8,20}", uid) and len(uid) % 2 == 0:
                        await self.to_board("A", {"t": "tag", "uid": uid})
                        asyncio.get_running_loop().call_later(0.5, lambda: asyncio.ensure_future(
                            self.to_board("A", {"t": "tag", "uid": None})))
                elif k == "key" and m.get("key") in KEYPAD_MAP:
                    if self.key_release is not None:
                        self.key_release.cancel()
                    await self.to_board("A", {"t": "keypad", "pairs": [KEYPAD_MAP[m["key"]]]})
                    self.key_release = asyncio.get_running_loop().call_later(.15,
                        lambda: asyncio.ensure_future(self.to_board("A", {"t": "keypad", "pairs": []})))
                elif k == "reboot" and m["role"] in ("A",) + NODES:
                    await self.restart(m["role"])
        finally:
            self.clients.discard(ws)

    # ───── 보드 쪽 ─────
    async def to_board(self, role, obj):
        w = self.boards.get(role)
        if w is None:
            return
        try:
            w.write((json.dumps(obj) + "\n").encode())
            await w.drain()
        except (ConnectionError, RuntimeError):
            pass

    async def board_handler(self, reader, writer):
        hello = json.loads(await reader.readline())
        role = hello["role"]
        self.boards[role] = writer
        if role in NODES:                      # 버튼·가변저항·조이스틱 현재 상태 알려 주기
            await self.to_board(role, {"t": "pin", "pin": self.info[role]["button"], "value": self.button[role]})
            if self.info[role]["dial"] is not None:
                await self.to_board(role, {"t": "adc", "pin": self.info[role]["dial"], "value": int(self.dial[role] * 65535)})
            for axis in ("joy_x", "joy_y"):
                pin = self.info[role].get(axis)
                if pin is not None:
                    await self.to_board(role, {"t": "adc", "pin": pin, "value": 32768})
            if self.info[role].get("joy_sw") is not None:
                await self.to_board(role, {"t": "pin", "pin": self.info[role]["joy_sw"], "value": 1})
        await self.broadcast(self.boards_msg())
        try:
            while line := await reader.readline():
                m = json.loads(line)
                t = m["t"]
                if t == "uart":
                    if role == "A":
                        node = NODE_OF_A_UART.get(m["id"])
                        if node and self.wire[node]:
                            await self.to_board(node, {"t": "uart", "id": 0, "data": m["data"]})
                    elif self.wire[role]:
                        await self.to_board("A", {"t": "uart", "id": A_UART_OF[role], "data": m["data"]})
                elif t == "pwm" and role in NODES and m["pin"] == self.info[role]["led"]:
                    self.led[role] = round(m["duty"] * 100 / 65535)
                    await self.broadcast({"kind": "led", "node": role, "level": self.led[role]})
                elif t == "usb" and role == "A":
                    self.usb_buf += m["data"].encode("latin-1")
                    while b"\n" in self.usb_buf:
                        one, self.usb_buf = self.usb_buf.split(b"\n", 1)
                        text = one.decode("utf-8", "replace").strip()
                        if text:
                            await self.broadcast({"kind": "line", "line": text})
        except (ConnectionError, json.JSONDecodeError):
            pass
        finally:
            if self.boards.get(role) is writer:
                del self.boards[role]
            await self.broadcast(self.boards_msg())

    async def start(self, role):
        env = dict(os.environ, REHEARSAL_ROLE=role, REHEARSAL_PORT=str(self.board_port), PYTHONIOENCODING="utf-8")
        p = await asyncio.create_subprocess_exec(sys.executable, "-u", os.path.join(HERE, "boot.py"), role, self.dirs[role],
                                                 env=env, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
        self.procs[role] = p
        asyncio.create_task(self.echo(role, p))

    async def echo(self, role, p):
        async for line in p.stdout:            # 보드가 print하거나 오류가 나면 허브 창과 웹 기록창에 보여 줌
            text = line.decode("utf-8", "replace").rstrip()
            print(f"[{role}] {text}")
            await self.broadcast({"kind": "log", "text": f"[{role}] {text}"})
        await p.wait()

    async def restart(self, role):
        print(f"[리허설] {role} 재부팅")
        p = self.procs.get(role)
        if p and p.returncode is None:
            p.kill()
            await p.wait()
        await self.start(role)

    async def stop(self):
        for p in self.procs.values():
            if p.returncode is None:
                p.kill()


def serve_web(port):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):            # 파일 요청 기록은 허브 창에 찍지 않음
            pass
    handler = functools.partial(Quiet, directory=os.path.join(ROOT, "web"))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()


async def main():
    ap = argparse.ArgumentParser(description="보드 없이 전체 리허설")
    ap.add_argument("--web-port", type=int, default=8000)
    ap.add_argument("--ws-port", type=int, default=8770)
    ap.add_argument("--board-port", type=int, default=8771)
    ap.add_argument("--garden-dial", action="store_true", help="정원(C)에도 가변저항을 단 것처럼 (DIAL_PIN=26)")
    ap.add_argument("--no-web", action="store_true", help="웹 서버는 따로 띄울 때")
    args = ap.parse_args()

    tmp = tempfile.mkdtemp(prefix="rehearsal_")
    dirs, info = build_boards(tmp, args.garden_dial)
    hub = Hub(dirs, info, args.board_port)
    await asyncio.start_server(hub.board_handler, "127.0.0.1", args.board_port)
    async with websockets.serve(hub.ws_handler, "127.0.0.1", args.ws_port):
        for role in ("A",) + NODES:
            await hub.start(role)
        if not args.no_web:
            serve_web(args.web_port)
        print(f"리허설 시작: 브라우저에서 http://localhost:{args.web_port}/?rehearsal  (끝내려면 Ctrl+C)")
        try:
            await asyncio.Future()
        finally:
            await hub.stop()
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("리허설 종료")

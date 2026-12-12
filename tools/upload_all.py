#!/usr/bin/env python3
"""A·B·C 보드를 자동으로 찾아서 각자 최신 코드를 올린다.

포트 번호를 몰라도 된다. 꽂혀 있는 Pico마다 안의 config.py를 읽어
A(게이트웨이) / B(JAZZ) / C(GARDEN)를 알아낸 뒤 맞는 파일을 올리고 재시작한다.

    python tools/upload_all.py              # 셋 다 올리기
    python tools/upload_all.py --test-open  # A를 카드·키패드 없이 늘 열림으로 (테스트용)
    python tools/upload_all.py --dry-run    # 무엇을 할지만 보여 주기

Thonny와 웹의 A 연결은 먼저 끊어야 한다 (포트를 잡고 있으면 실패).
"""
import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMMON = ("main.py", "node_runtime.py", "io_devices.py", "transport.py")
NODE_DIR = {"JAZZ": "B", "GARDEN": "C"}
PICO_VID = 0x2E8A  # Raspberry Pi


def mp(port, *args, timeout=60):
    cmd = [sys.executable, "-m", "mpremote", "connect", port, *args]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if result.returncode:
        raise RuntimeError((result.stderr or result.stdout or "mpremote 실패").strip())
    return result.stdout


def pico_ports():
    from serial.tools import list_ports
    return [p.device for p in list_ports.comports() if p.vid == PICO_VID]


def identify(port):
    code = ("import config\n"
            "n = getattr(config, 'NODE_ID', None)\n"
            "print('ID=' + (n if n else ('A' if hasattr(config, 'NODE_MODE') else '?')))")
    try:
        out = mp(port, "exec", code, timeout=20)
    except (RuntimeError, subprocess.TimeoutExpired) as exc:
        return "?", str(exc).splitlines()[-1] if str(exc) else "응답 없음"
    for line in out.splitlines():
        if line.startswith("ID="):
            return line[3:].strip(), ""
    return "?", "config.py 없음"


def upload_node(port, node_id, dry):
    folder = NODE_DIR[node_id]
    files = [str(ROOT / "nodes" / "common" / name) for name in COMMON]
    config = str(ROOT / "nodes" / folder / "config.py")
    print("  %s(%s) ← nodes/common 4개 + nodes/%s/config.py" % (folder, node_id, folder))
    if dry:
        return
    mp(port, "fs", "cp", *files, ":/")
    mp(port, "fs", "cp", config, ":config.py")
    mp(port, "reset")


def upload_gateway(port, test_open, dry):
    cmd = [sys.executable, str(ROOT / "tools" / "upload_gateway.py"), "--port", port]
    if test_open:
        cmd.append("--test-open")
    if dry:
        cmd.append("--dry-run")
    print("  A ← gateway 10개" + (" (테스트: 늘 열림)" if test_open else ""))
    result = subprocess.run(cmd, text=True)
    if result.returncode:
        raise RuntimeError("A 업로드 실패")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--test-open", action="store_true", help="A를 카드·키패드 없이 늘 열림으로 올리기 (테스트용)")
    parser.add_argument("--dry-run", action="store_true", help="보드에 쓰지 않고 계획만 보여 주기")
    args = parser.parse_args()
    try:
        ports = pico_ports()
    except ImportError:
        parser.error("먼저 설치: python -m pip install mpremote")
    if not ports:
        print("꽂혀 있는 Pico를 찾지 못했어요. USB와 Thonny 연결을 확인해 주세요.")
        return 1
    found, failed = {}, []
    for port in ports:
        board, why = identify(port)
        print("%s → %s%s" % (port, {"A": "A 보드", "JAZZ": "B 보드", "GARDEN": "C 보드"}.get(board, "알 수 없음"),
                              (" (" + why + ")") if why else ""))
        if board in ("A", "JAZZ", "GARDEN"):
            found[board] = port
        else:
            failed.append(port)
    print()
    for board in ("JAZZ", "GARDEN", "A"):   # A는 마지막에: 노드가 먼저 살아 있어야 바로 연결됨
        port = found.get(board)
        if not port:
            continue
        print("[%s] 올리는 중..." % port)
        try:
            if board == "A":
                upload_gateway(port, args.test_open, args.dry_run)
            else:
                upload_node(port, board, args.dry_run)
            print("  완료")
        except (RuntimeError, subprocess.TimeoutExpired) as exc:
            print("  실패: %s" % exc)
            failed.append(port)
    missing = [name for name, key in (("A", "A"), ("B", "JAZZ"), ("C", "GARDEN")) if key not in found]
    print()
    if missing:
        print("못 찾은 보드: " + ", ".join(missing) + " → USB를 꽂았는지, Thonny가 꺼져 있는지 확인해 주세요.")
    if failed:
        print("문제가 있던 포트: " + ", ".join(failed))
        return 1
    print("끝! 웹에서 A 보드 연결 → %s 를 고르세요." % found.get("A", "A 포트"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

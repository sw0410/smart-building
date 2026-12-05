"""Run on the PC (including Thonny's Local Python), never on the Pico.

Serves the matching RFID web files locally and opens them in the default browser.
Use Chrome for the real board. Stop the Python program to stop the server.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser


def main():
    web = Path(__file__).resolve().parents[1] / "web"
    handler = partial(SimpleHTTPRequestHandler, directory=str(web))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        url = "http://127.0.0.1:%d/" % server.server_port
        print("A 카드 인증 웹:", url, flush=True)
        print("Chrome에서 위 주소를 여세요. 보드 없는 미리보기:", url + "?mock=1", flush=True)
        print("이 프로그램은 켜 둡니다. 종료: Ctrl+C 또는 Thonny 중지.", flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

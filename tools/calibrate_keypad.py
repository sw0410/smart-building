"""Run on Pico A in Thonny after stopping main.py with Ctrl+C.

Upload gateway/keypad.py and this file to the board. Connect the seven passive
keypad wires one-for-one to config.KEYPAD_PINS; do not add a power/GND wire.
The existing map is replaced only after all twelve press/release steps pass.
"""

try:
    from keypad import KEY_ORDER, DEFAULT_PINS, PairScanner, DebouncedPairs, validate_map
except ImportError:
    from gateway.keypad import KEY_ORDER, DEFAULT_PINS, PairScanner, DebouncedPairs, validate_map


def collect_map(scanner, pins, now_ms, diff, sleep_ms, output=print):
    gate = DebouncedPairs(diff, 40)
    keys, seen = {}, set()
    output("먼저 모든 키를 떼세요. 한 번에 한 키만 누르고 완전히 떼세요.")
    for key in KEY_ORDER:
        output("[" + key + "] 키를 누른 뒤 떼세요.")
        warned = False
        while True:
            pairs = scanner.scan()
            pair, cancel = gate.update(pairs, now_ms())
            if cancel and not warned:
                output("여러 키/모호한 연결입니다. 모두 떼고 같은 키를 다시 누르세요.")
                warned = True
            if not pairs:
                warned = False
            if pair is not None:
                if pair in seen:
                    output("이미 배정한 키입니다. 떼고 [" + key + "] 키를 다시 누르세요.")
                else:
                    keys[key] = list(pair)
                    seen.add(pair)
                    break
            sleep_ms(10)

    # Do not complete or replace the old map until the last key is released.
    output("마지막 키를 떼세요.")
    while True:
        pairs = scanner.scan()
        gate.update(pairs, now_ms())
        if not pairs and gate.armed:
            break
        sleep_ms(10)
    data = {"version": 1, "pins": list(pins), "keys": keys}
    validate_map(data, pins)
    return data


def save_map(data, path, rename=None):
    """Write a temporary JSON, then rename; never remove the working map first."""
    try:
        import ujson as json
    except ImportError:
        import json
    import os
    validate_map(data, data.get("pins"))
    temporary = path + ".tmp"
    try:
        with open(temporary, "w") as stream:
            json.dump(data, stream)
            stream.flush()
        (rename or os.rename)(temporary, path)
    except BaseException:
        try:
            os.remove(temporary)
        except OSError:
            pass
        raise


def main():
    import config
    import time
    pins = getattr(config, "KEYPAD_PINS", DEFAULT_PINS)
    path = getattr(config, "KEYPAD_MAP_FILE", "keypad_map.json")
    scanner = None
    try:
        scanner = PairScanner(pins)
        data = collect_map(scanner, pins, time.ticks_ms, time.ticks_diff, time.sleep_ms)
        save_map(data, path)
        print("키 배정 완료: " + path + ". 보드를 재시작하세요.")
    except KeyboardInterrupt:
        print("취소했습니다. 기존 키 배정은 유지됩니다.")
    except Exception as exc:
        print("키 배정 실패: " + str(exc) + ". 기존 키 배정은 유지됩니다.")
    finally:
        if scanner is not None:
            scanner.close()


if __name__ == "__main__":
    main()

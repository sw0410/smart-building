import time
import json
import config
import io_devices
import transport

# 마지막 명령 번호
last_seq = 0


# JSON 명령 해석
def parse_line(line):
    try:
        message = json.loads(line)

        if not isinstance(message, dict):
            return None

        return message

    except (ValueError, TypeError):
        return None


# 밝기 변경 명령 처리
def apply_set(message):
    global last_seq

    if message.get("type") != "set":
        return False

    if message.get("node") != config.NODE_ID:
        return False

    level = message.get("level")
    seq = message.get("seq")

    # 밝기 및 명령 번호 검사
    if type(level) is not int:
        return False

    if not 0 <= level <= 100:
        return False

    if type(seq) is not int:
        return False

    last_seq = seq
    io_devices.set_target(level)

    return True


# 현재 상태 메시지 생성
def build_state():

    if io_devices.is_fading():
        phase = "fading"
    else:
        phase = "done"

    return {
        "type": "state",
        "node": config.NODE_ID,
        "seq": last_seq,
        "level": io_devices.get_level(),
        "target": io_devices.get_target(),
        "phase": phase
    }


# 전체 프로그램 반복 실행
def main_loop():

    # 보드 연결 시작 알림
    transport.send_message({
        "type": "hello",
        "node": config.NODE_ID
    })

    transport.send_message(build_state())

    last_state_time = time.ticks_ms()

    while True:

        # 외부 명령 수신 및 처리
        for line in transport.read_lines():

            message = parse_line(line)

            if message is not None:
                if apply_set(message):
                    transport.send_message(build_state())

        # LED 밝기 갱신
        was_fading = io_devices.is_fading()

        io_devices.update_pwm()

        # 버튼 입력 감지
        if io_devices.read_button_event():

            transport.send_message({
                "type": "input",
                "node": config.NODE_ID,
                "event": "step"
            })

        # 가변저항 입력 감지 (DIAL_PIN이 없으면 항상 None)
        dial_value = io_devices.read_dial_event()

        if dial_value is not None:

            transport.send_message({
                "type": "input",
                "node": config.NODE_ID,
                "event": "dial",
                "value": dial_value
            })

        # 조이스틱은 핀이 설정된 보드만 보낸다. 없으면 빈 목록.
        for event in io_devices.read_joy_events():
            message = {
                "type": "input",
                "node": config.NODE_ID,
                "event": event["event"]
            }
            if event["event"] == "joy":
                message["x"] = event["x"]
                message["y"] = event["y"]
            transport.send_message(message)

        # 상태 보고 주기 결정
        now = time.ticks_ms()

        if io_devices.is_fading():
            interval = config.ACTIVE_STATE_INTERVAL_MS
        else:
            interval = config.STATE_INTERVAL_MS

        # 밝기 변경 완료 여부
        finished = was_fading and not io_devices.is_fading()

        # 현재 상태 전송
        if finished or time.ticks_diff(now, last_state_time) >= interval:

            transport.send_message(build_state())
            last_state_time = now

        time.sleep_ms(1)

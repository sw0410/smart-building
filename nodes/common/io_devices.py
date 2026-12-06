from machine import Pin, PWM
import time
import config

# LED 및 버튼 초기 설정
led = PWM(Pin(config.LED_PIN))
led.freq(config.PWM_FREQ)
led.duty_u16(0)

button = Pin(config.BUTTON_PIN, Pin.IN, Pin.PULL_UP)

# 밝기 상태 초기화
current_level = 0
target_level = 0

last_fade_time = time.ticks_ms()

# 버튼 상태 초기화
last_raw_button = button.value()
stable_button = last_raw_button
last_button_time = time.ticks_ms()


# 목표 밝기 설정
def set_target(level):
    global target_level
    target_level = max(0, min(100, int(level)))


# 현재 밝기 반환
def get_level():
    return current_level


# 목표 밝기 반환
def get_target():
    return target_level


# 밝기 변화 진행 여부
def is_fading():
    return current_level != target_level


# LED 밝기를 부드럽게 변경
def update_pwm():
    global current_level, last_fade_time

    now = time.ticks_ms()

    if time.ticks_diff(now, last_fade_time) < config.FADE_INTERVAL_MS:
        return

    last_fade_time = now

    if current_level < target_level:
        current_level += 1

    elif current_level > target_level:
        current_level -= 1

    duty = int(current_level * 65535 / 100)
    led.duty_u16(duty)


# 버튼 입력 감지 및 중복 방지
def read_button_event():
    global last_raw_button
    global stable_button
    global last_button_time

    now = time.ticks_ms()
    raw = button.value()

    if raw != last_raw_button:
        last_raw_button = raw
        last_button_time = now

    if time.ticks_diff(now, last_button_time) >= config.DEBOUNCE_MS:

        if raw != stable_button:
            stable_button = raw

            if stable_button == 0:
                return True

    return False


# ───────── 가변저항(B10K) ─────────
# config.DIAL_PIN이 있을 때만 켠다 (가변저항을 안 단 보드는 None). 연결: 양 끝 3V3·GND, 가운데 ADC 핀.
# 규칙 (shared/protocol.md):
#   - 돌리는 중: 마지막으로 보낸 값과 2 이상 차이 날 때만, 0.1초에 1번까지
#   - 손을 멈추면(0.15초): 마지막 값을 꼭 보냄 (안 그러면 80으로 돌려도 79에서 멈춤)
#   - 가만히 있을 때 ±1 잡음은 보내지 않음 (실제로 돌린 뒤에만 마무리 값을 보냄)
#   - 부팅할 때 위치는 보내지 않음 (켜자마자 밝기가 바뀌지 않게)
DIAL_STEP = getattr(config, "DIAL_STEP", 2)
DIAL_INTERVAL_MS = getattr(config, "DIAL_INTERVAL_MS", 100)
DIAL_SETTLE_MS = getattr(config, "DIAL_SETTLE_MS", 150)

dial = None
if getattr(config, "DIAL_PIN", None) is not None:
    from machine import ADC
    dial = ADC(config.DIAL_PIN)


# 가변저항 위치 0~100 (8번 평균)
def read_dial():
    total = 0
    for _ in range(8):
        total += dial.read_u16()
    return round(total / 8 * 100 / 65535)


dial_value = read_dial() if dial is not None else 0
dial_sent = dial_value
dial_turning = False
dial_sent_time = time.ticks_ms()
dial_turn_time = time.ticks_ms()


# 보낼 값이 있으면 0~100, 없으면 None
def read_dial_event():
    global dial_value, dial_sent, dial_turning, dial_sent_time, dial_turn_time

    if dial is None:
        return None

    now = time.ticks_ms()
    value = read_dial()

    if value != dial_value:
        dial_value = value
        dial_turn_time = now

    if abs(dial_value - dial_sent) >= DIAL_STEP:
        dial_turning = True

    settled = time.ticks_diff(now, dial_turn_time) >= DIAL_SETTLE_MS

    if settled and dial_value == dial_sent:
        dial_turning = False      # 보낸 값에서 멈춤: 돌리기 끝

    if not dial_turning or dial_value == dial_sent:
        return None

    if time.ticks_diff(now, dial_sent_time) < DIAL_INTERVAL_MS:
        return None

    if settled or abs(dial_value - dial_sent) >= DIAL_STEP:
        dial_sent = dial_value
        dial_sent_time = now
        if settled:
            dial_turning = False
        return dial_value

    return None


# ───────── 조이스틱 (선택) ─────────
# JOY_X_PIN / JOY_Y_PIN / JOY_SW_PIN 이 모두 없을 때(C 보드 기본)는 아무 것도 하지 않는다.
# x, y 는 -100..100. 데드존 ±JOY_DEADZONE 은 0. 최대 약 20Hz.
# 중앙이 아니면 JOY_HOLD_MS 마다 같은 값을 다시 보내고, 놓으면 (0, 0) 을 한 번 보낸다.
# SW 는 내부 풀업. 누르는 순간(0) wave 한 번.
JOY_DEADZONE = getattr(config, "JOY_DEADZONE", 8)
JOY_MIN_MS = getattr(config, "JOY_MIN_MS", 50)
JOY_HOLD_MS = getattr(config, "JOY_HOLD_MS", 200)
JOY_INVERT_X = bool(getattr(config, "JOY_INVERT_X", False))
JOY_INVERT_Y = bool(getattr(config, "JOY_INVERT_Y", False))
_NO_JOY = ()

joy_x = joy_y = joy_sw = None
_joy_x_pin = getattr(config, "JOY_X_PIN", None)
_joy_y_pin = getattr(config, "JOY_Y_PIN", None)
_joy_sw_pin = getattr(config, "JOY_SW_PIN", None)
if _joy_x_pin is not None and _joy_y_pin is not None:
    from machine import ADC
    joy_x = ADC(_joy_x_pin)
    joy_y = ADC(_joy_y_pin)
if _joy_sw_pin is not None:
    joy_sw = Pin(_joy_sw_pin, Pin.IN, Pin.PULL_UP)


def _joy_axis(adc, invert):
    total = 0
    for _ in range(4):
        total += adc.read_u16()
    value = int(round((total // 4 - 32768) * 100 / 32768))
    if invert:
        value = -value
    if value > 100:
        value = 100
    elif value < -100:
        value = -100
    if -JOY_DEADZONE <= value <= JOY_DEADZONE:
        return 0
    return value


joy_sent = (0, 0)
joy_sent_at = None
joy_sw_last_raw = joy_sw.value() if joy_sw is not None else 1
joy_sw_stable = joy_sw_last_raw
joy_sw_change_at = time.ticks_ms()


def _read_wave():
    global joy_sw_last_raw, joy_sw_stable, joy_sw_change_at
    if joy_sw is None:
        return False
    now = time.ticks_ms()
    raw = joy_sw.value()
    if raw != joy_sw_last_raw:
        joy_sw_last_raw = raw
        joy_sw_change_at = now
    if time.ticks_diff(now, joy_sw_change_at) >= config.DEBOUNCE_MS and raw != joy_sw_stable:
        joy_sw_stable = raw
        if joy_sw_stable == 0:
            return True
    return False


# [{"event":"joy","x":..,"y":..}, {"event":"wave"}] 또는 빈 튜플
def read_joy_events():
    global joy_sent, joy_sent_at
    if joy_x is None and joy_sw is None:
        return _NO_JOY

    events = []
    if _read_wave():
        events.append({"event": "wave"})

    if joy_x is None:
        return events or _NO_JOY

    x = _joy_axis(joy_x, JOY_INVERT_X)
    y = _joy_axis(joy_y, JOY_INVERT_Y)
    now = time.ticks_ms()
    sample = (x, y)
    if sample == (0, 0):
        if joy_sent != (0, 0):
            if joy_sent_at is not None and time.ticks_diff(now, joy_sent_at) < JOY_MIN_MS:
                return events or _NO_JOY
            joy_sent = (0, 0)
            joy_sent_at = now
            events.append({"event": "joy", "x": 0, "y": 0})
        return events or _NO_JOY

    changed = sample != joy_sent
    repeat = joy_sent_at is not None and time.ticks_diff(now, joy_sent_at) >= JOY_HOLD_MS
    if not changed and not repeat:
        return events or _NO_JOY
    if joy_sent_at is not None and time.ticks_diff(now, joy_sent_at) < JOY_MIN_MS:
        return events or _NO_JOY
    joy_sent = sample
    joy_sent_at = now
    events.append({"event": "joy", "x": x, "y": y})
    return events

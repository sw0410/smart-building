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

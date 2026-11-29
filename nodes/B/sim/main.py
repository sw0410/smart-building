# Wokwi 연습용 B 보드 코드 (USB_TEST) — 담당: 승우
# 실제 보드에는 인혜의 공통 코드(nodes/common)가 올라간다. 이 파일은 메시지 형식 예시이자 연습용 보조 바퀴.
# 하는 일: 버튼 → input(step) / 가변저항 → input(dial) / set 받으면 LED 페이드 / state 주기 보고(phase 포함)
from machine import Pin, PWM, ADC
import sys, select, json, time

NODE_ID = "JAZZ"

btn = Pin(14, Pin.IN, Pin.PULL_UP)        # 누르면 0
led = PWM(Pin(15)); led.freq(1000)
dial = ADC(26)                            # B10K 가운데 다리 (양 끝은 3V3, GND)

level = 0          # 지금 LED 밝기 (실제 PWM)
target = 0         # 웹이 정한 목표
last_seq = None


def send(obj):
    print(json.dumps(obj))


def send_state():
    send({"type": "state", "node": NODE_ID, "seq": last_seq, "level": level,
          "target": target, "phase": "done" if level == target else "fading"})


def set_led(lv):
    led.duty_u16(lv * 65535 // 100)


def handle(line):                         # 한 줄 = 메시지 하나
    global target, last_seq
    try:
        msg = json.loads(line)
    except ValueError:
        return                            # JSON 아니면 무시 (멈추지 않음)
    if msg.get("type") != "set" or msg.get("node") != NODE_ID:
        return
    lv = msg.get("level")
    if type(lv) is not int or not 0 <= lv <= 100:
        return
    target = lv
    last_seq = msg.get("seq")
    send_state()


def read_dial():                          # 8번 평균 → 0~100
    s = 0
    for _ in range(8):
        s += dial.read_u16()
    return round(s / 8 * 100 / 65535)


poll = select.poll()
poll.register(sys.stdin, select.POLLIN)
buf = ""

prev_btn = btn.value(); btn_t = time.ticks_ms()
knob = read_dial(); knob_sent = knob; knob_sent_t = 0; knob_turn_t = 0
fade_t = time.ticks_ms(); report_t = 0
set_led(0)
send({"type": "hello", "node": NODE_ID})

while True:
    now = time.ticks_ms()

    # 1) 들어온 글자를 기다리지 않고 있는 만큼만 읽어, 줄바꿈이 오면 한 줄 완성
    while poll.poll(0):
        ch = sys.stdin.read(1)
        if ch in "\r\n":
            if buf:
                handle(buf); buf = ""
        else:
            buf += ch
            if len(buf) > 256:
                buf = ""

    # 2) 버튼: 한 번 누름 = 한 이벤트 (30ms 떨림 무시)
    v = btn.value()
    if v != prev_btn and time.ticks_diff(now, btn_t) > 30:
        btn_t = now; prev_btn = v
        if v == 0:
            send({"type": "input", "node": NODE_ID, "event": "step"})

    # 3) 가변저항: 2 이상 바뀌면 0.1초에 1번까지 / 손을 멈추면(0.15초) 마지막 값을 꼭 보냄
    k = read_dial()
    if abs(k - knob) >= 1:
        knob = k; knob_turn_t = now
    if knob != knob_sent and time.ticks_diff(now, knob_sent_t) >= 100:
        settled = time.ticks_diff(now, knob_turn_t) > 150
        if settled or abs(knob - knob_sent) >= 2:
            knob_sent = knob; knob_sent_t = now
            send({"type": "input", "node": NODE_ID, "event": "dial", "value": knob})

    # 4) 페이드: 20ms마다 목표 쪽으로 2씩
    if time.ticks_diff(now, fade_t) >= 20:
        fade_t = now
        if level != target:
            step = min(2, abs(target - level))
            level += step if target > level else -step
            set_led(level)
            if level == target:
                report_t = now
                send_state()              # 도착하면 바로 done 보고 (1초 기다리지 않음)

    # 5) 상태 보고: 변하는 중 0.1초, 가만히 있을 때 1초
    if time.ticks_diff(now, report_t) >= (100 if level != target else 1000):
        report_t = now
        send_state()

    time.sleep_ms(2)

# RFID 태그 읽기 (RC522). config에 RFID 핀이 있을 때만 켠다 (리더기를 안 단 보드는 RFID_CS = None).
# 규칙 (shared/protocol.md):
#   - 0.1초마다 리더기를 확인한다
#   - 태그를 갖다 대면 한 번만 보낸다. 대고 있는 동안은 다시 보내지 않는다
#   - 1.5초 이상 떨어졌다가 다시 대면 새로 찍은 것으로 본다
#   - 리더기 오류가 나도 보드는 멈추지 않는다 (그 확인만 건너뜀)

import time
import config

POLL_MS = getattr(config, "RFID_POLL_MS", 100)
GONE_MS = getattr(config, "RFID_GONE_MS", 1500)

reader = None
if getattr(config, "RFID_CS", None) is not None:
    from mfrc522 import MFRC522
    reader = MFRC522(spi_id=config.RFID_SPI_ID, sck=config.RFID_SCK, mosi=config.RFID_MOSI,
                     miso=config.RFID_MISO, cs=config.RFID_CS, rst=config.RFID_RST)

last_uid = None
last_seen = 0
last_poll = 0


# 새로 찍힌 태그 번호(예: "A1B2C3D4"), 없으면 None
def read_tag_event():
    global last_uid, last_seen, last_poll

    if reader is None:
        return None

    now = time.ticks_ms()
    if time.ticks_diff(now, last_poll) < POLL_MS:
        return None
    last_poll = now

    try:
        reader.init()
        stat, _ = reader.request(reader.REQIDL)
        if stat == reader.OK:
            stat, uid = reader.SelectTagSN()
            if stat == reader.OK and uid:
                text = "".join("%02X" % b for b in uid)
                last_seen = now
                if text != last_uid:
                    last_uid = text
                    return text
                return None
    except Exception:
        pass

    if last_uid is not None and time.ticks_diff(now, last_seen) > GONE_MS:
        last_uid = None

    return None

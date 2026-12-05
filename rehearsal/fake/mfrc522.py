"""리허설용 가짜 RC522 드라이버. nodes/common/mfrc522.py와 같은 모양이라 rfid.py는 그대로 돈다.
허브(웹의 '태그 찍기' 버튼)가 태그를 리더기에 대고 있는 동안만 그 번호를 돌려준다."""
import machine


class MFRC522:
    OK = 0
    NOTAGERR = 1
    ERR = 2
    REQIDL = 0x26
    REQALL = 0x52

    def __init__(self, sck, mosi, miso, rst, cs, baudrate=1000000, spi_id=0):
        pass

    def init(self):
        pass

    def _rreg(self, register):
        # VersionReg is used by A to distinguish absent cards from a dead reader.
        return 0x92 if register == 0x37 else 0

    def request(self, mode):
        return (self.OK, 0x10) if machine.current_tag() else (self.ERR, 0)

    def SelectTagSN(self):
        uid = machine.current_tag()
        if not uid:
            return (self.ERR, [])
        return (self.OK, list(bytes.fromhex(uid)))

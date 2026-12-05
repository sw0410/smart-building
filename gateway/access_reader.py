"""Lazy RC522 adapter; loss of hardware is recoverable and never grants access."""
try:
    from .protocol import valid_uid
except ImportError:
    from protocol import valid_uid


def elapsed(now, before):
    return now - before


class AccessReader:
    def __init__(self, config, driver_factory=None, diff=elapsed):
        self.config, self.factory, self.diff = config, driver_factory, diff
        self.enabled = bool(getattr(config, 'RFID_ENABLED', True)) and getattr(config, 'RFID_CS', 13) is not None
        self.poll_ms = getattr(config, 'RFID_POLL_MS', 100)
        self.retry_ms = getattr(config, 'RFID_RETRY_MS', 2000)
        self.release_ms = getattr(config, 'RFID_RELEASE_MS', 1500)
        self.health_ms = getattr(config, 'RFID_HEALTH_MS', 1000)
        self.driver = None
        self.reader = 'unavailable' if self.enabled else 'disabled'
        self._last_poll = self._last_retry = self._last_health = None
        self._absent_since = None
        self._armed = True
        self.errors = 0
        self.last_error = None

    def _result(self, uid=None, new_tap=False):
        return {'reader': self.reader, 'uid': uid, 'new_tap': new_tap}

    def close(self):
        driver, self.driver = self.driver, None
        if driver is not None:
            try:
                driver.cs.value(1)
            except Exception:
                pass
            try:
                driver.spi.deinit()
            except Exception:
                pass

    def _failed(self, now, error):
        self.errors += 1
        self.last_error = type(error).__name__
        self.close()
        self.reader = 'unavailable'
        self._last_retry = now
        self._absent_since = None
        # A failure cannot establish that the previous card was removed.
        self._armed = False
        return self._result()

    def _open(self):
        factory = self.factory
        if factory is None:
            try:
                from .mfrc522 import MFRC522
            except ImportError:
                from mfrc522 import MFRC522
            factory = MFRC522
        c = self.config
        self.driver = factory(sck=getattr(c, 'RFID_SCK', 10),
            mosi=getattr(c, 'RFID_MOSI', 11), miso=getattr(c, 'RFID_MISO', 12),
            rst=getattr(c, 'RFID_RST', 9), cs=getattr(c, 'RFID_CS', 13),
            baudrate=getattr(c, 'RFID_BAUDRATE', 1000000),
            spi_id=getattr(c, 'RFID_SPI_ID', 1))
        self._last_health = None

    def _health(self, now):
        if self._last_health is None or self.diff(now, self._last_health) >= self.health_ms:
            # Disconnected buses often read 00/FF while request() just says ERR.
            # Injectable test drivers may intentionally omit register access.
            read_register = getattr(self.driver, '_rreg', None)
            if read_register is not None and read_register(0x37) in (0x00, 0xFF):
                raise OSError('RC522 not responding')
            self._last_health = now

    def poll(self, now):
        if not self.enabled:
            return self._result()
        if self._last_poll is not None and self.diff(now, self._last_poll) < self.poll_ms:
            return self._result()
        self._last_poll = now
        if self.driver is None and self._last_retry is not None and self.diff(now, self._last_retry) < self.retry_ms:
            return self._result()
        try:
            if self.driver is None:
                self._open()
            self._health(now)
            self.driver.init()
            status, _ = self.driver.request(self.driver.REQIDL)
            self.reader = 'ready'
            if status != self.driver.OK:
                # This upstream driver also returns ERR for ordinary no-card.
                if self._absent_since is None:
                    self._absent_since = now
                elif self.diff(now, self._absent_since) >= self.release_ms:
                    self._armed = True
                return self._result()
            status, uid_bytes = self.driver.SelectTagSN()
            self._absent_since = None
            if status != self.driver.OK:
                return self._result()  # Collision/partial read is not removal.
            if not isinstance(uid_bytes, (list, tuple, bytes, bytearray)) or not all(type(b) is int and 0 <= b <= 255 for b in uid_bytes):
                raise ValueError('Invalid RC522 UID')
            uid = ''.join('%02X' % b for b in uid_bytes)
            if not valid_uid(uid):
                raise ValueError('Invalid RC522 UID length')
            new_tap, self._armed = self._armed, False
            return self._result(uid, new_tap)
        except Exception as error:
            return self._failed(now, error)

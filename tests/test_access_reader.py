import unittest
from types import SimpleNamespace
from gateway.access_reader import AccessReader
from gateway.access import AccessController


class FakeDriver:
    OK, ERR, REQIDL = 0, 2, 0x26
    def __init__(self, **kwargs):
        self.kwargs = kwargs
        self.uid = [0, 0xAB, 0xCD, 0xEF]
        self.failure = False
        self.selection_error = False
    def init(self):
        if self.failure:
            raise OSError('SPI error')
    def request(self, mode):
        return (self.OK, 16) if self.uid is not None else (self.ERR, 0)
    def SelectTagSN(self):
        return (self.ERR, []) if self.selection_error else (self.OK, self.uid)


class ReaderTests(unittest.TestCase):
    def setUp(self):
        self.driver = FakeDriver()
        self.reader = AccessReader(SimpleNamespace(), lambda **kw: self.driver)

    def test_lazy_no_machine_dependency_and_fake_without_register_reader(self):
        self.assertIsNone(self.reader.driver)
        event = self.reader.poll(0)
        self.assertEqual(event, {'reader':'ready','uid':'00ABCDEF','new_tap':True})
        self.assertFalse(self.reader.poll(100)['new_tap'])
        self.assertFalse(self.reader.poll(200)['new_tap'])

    def test_healthy_removal_required_and_uid_switch_reports_without_toggle(self):
        self.reader.poll(0)
        self.driver.uid = [1,2,3,4]
        event = self.reader.poll(100)
        self.assertEqual(event['uid'], '01020304')
        self.assertFalse(event['new_tap'])
        self.driver.uid = None
        for now in (200, 300, 1699):
            self.assertFalse(self.reader.poll(now)['new_tap'])
        self.reader.poll(1800)
        self.driver.uid = [0,1,2,3]
        self.assertTrue(self.reader.poll(1900)['new_tap'])

    def test_no_card_is_not_hardware_error(self):
        self.driver.uid = None
        for now in (0,100,2000):
            self.assertEqual(self.reader.poll(now)['reader'], 'ready')
        self.assertEqual(self.reader.errors, 0)

    def test_failure_retry_is_bounded_and_held_card_cannot_regrant(self):
        self.reader.poll(0)
        self.driver.failure = True
        self.assertEqual(self.reader.poll(100)['reader'], 'unavailable')
        self.driver.failure = False
        self.assertEqual(self.reader.poll(2000)['reader'], 'unavailable')
        event = self.reader.poll(2100)
        self.assertEqual(event['reader'], 'ready')
        self.assertFalse(event['new_tap'])
        self.driver.uid = None
        self.reader.poll(2200)
        self.reader.poll(3700)
        self.driver.uid = [0,1,2,3]
        self.assertTrue(self.reader.poll(3800)['new_tap'])

    def test_constructor_failure_and_recovery_never_implicitly_grants(self):
        calls = []
        def factory(**kwargs):
            calls.append(kwargs)
            if len(calls) == 1:
                raise OSError('No reader')
            return self.driver
        reader = AccessReader(SimpleNamespace(), factory)
        self.assertEqual(reader.poll(0)['reader'], 'unavailable')
        reader.poll(1000)
        self.assertEqual(len(calls), 1)
        event = reader.poll(2000)
        self.assertFalse(event['new_tap'])
        self.assertEqual(calls[-1], dict(sck=10,mosi=11,miso=12,rst=9,cs=13,baudrate=1000000,spi_id=1))

    def test_disconnected_bus_version_probe_and_invalid_uid_fail_closed(self):
        self.driver._rreg = lambda reg: 0xFF
        self.assertEqual(self.reader.poll(0)['reader'], 'unavailable')
        self.driver._rreg = lambda reg: 0x92
        self.driver.uid = [True, 1, 2, 3]
        self.assertEqual(self.reader.poll(2000)['reader'], 'unavailable')
        self.driver.uid = [0,1,2]
        self.assertEqual(self.reader.poll(4000)['reader'], 'unavailable')

    def test_periodic_probe_detects_unplug_even_if_request_means_no_card(self):
        self.driver._rreg = lambda reg: 0x92
        self.reader.poll(0)
        self.driver.uid = None
        self.driver._rreg = lambda reg: 0
        self.assertEqual(self.reader.poll(100)['reader'], 'ready')
        self.assertEqual(self.reader.poll(1000)['reader'], 'unavailable')

    def test_collisions_do_not_rearm(self):
        self.reader.poll(0)
        self.driver.selection_error = True
        for now in (100,2000,4000):
            self.reader.poll(now)
        self.driver.selection_error = False
        self.assertFalse(self.reader.poll(4100)['new_tap'])

    def test_disabled_does_not_construct_hardware_or_disable_access(self):
        reader = AccessReader(SimpleNamespace(RFID_ENABLED=False), lambda **kw: self.fail('constructed'))
        event = reader.poll(0)
        self.assertEqual(event['reader'], 'disabled')
        access = AccessController(lambda m: None, ('00ABCDEF',))
        access.set_reader(event['reader'], 0)
        access.on_uid('00ABCDEF', 1)
        self.assertFalse(access.can_control(1))

    def test_retry_and_release_use_wrap_safe_diff(self):
        diff = lambda a,b: ((a-b+4096) % 8192)-4096
        reader = AccessReader(SimpleNamespace(), lambda **kw: self.driver, diff)
        reader.poll(8000)
        self.driver.uid = None
        reader.poll(8100)
        reader.poll(1408)
        self.driver.uid = [0,1,2,3]
        self.assertTrue(reader.poll(1508)['new_tap'])


if __name__ == '__main__':
    unittest.main()

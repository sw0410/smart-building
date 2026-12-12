"""Exercise real main.run() with CPython transport and reader-failure fakes."""
import types
import unittest
from unittest.mock import patch
from gateway import config, main, protocol, router, mock_nodes, access, access_reader


class MainAccessTests(unittest.TestCase):
    def test_main_keeps_running_without_reader_and_enforces_pin_before_routing(self):
        now = [0]
        frames = []
        reads = []
        closed = []
        clock = types.SimpleNamespace(ticks_ms=lambda: now[0], ticks_diff=lambda a,b:a-b)
        def sleep_ms(_):
            now[0] += 100
            if now[0] >= 1700:
                raise KeyboardInterrupt()
        clock.sleep_ms = sleep_ms
        cfg = types.SimpleNamespace(**{k:v for k,v in vars(config).items() if k.isupper()})
        cfg.NODE_MODE = 'MOCK'
        cfg.ACCESS_ALLOWED_UIDS = ('00ABCDEF',)
        cfg.MOCK_STATE_MS = 100
        cfg.KEYPAD_ENABLED = True
        cfg.ACCESS_TIMEOUT_MS = 300000

        class USB:
            def __init__(self, *_):
                pass
            def send(self, message):
                frames.append(message.copy())
            def flush(self, *_):
                pass
            def read_messages(self, *_):
                reads.append(now[0])
                if now[0] in (0, 700):
                    return [dict(type='set',node='JAZZ',seq=1 if now[0]==0 else 2,level=63)]
                return []

        def broken_factory(**_):
            raise OSError('RC522 missing')
        class Reader(access_reader.AccessReader):
            def __init__(self, config, diff):
                super().__init__(config, broken_factory, diff)
            def close(self):
                closed.append('reader')
                super().close()
        class Keypad:
            def __init__(self, config, diff):
                pass
            def poll(self, t):
                key = {100:'1',200:'2',300:'3',400:'4',500:getattr(cfg, 'ACCESS_PIN_ENTER', '#')}.get(t)
                return {'keypad':'ready','key':key,'cancel':False}
            def close(self):
                closed.append('keypad')
        modules = {'time':clock, 'config':cfg, 'protocol':protocol,
                   'router':router, 'mock_nodes':mock_nodes, 'access':access,
                   'access_reader':types.SimpleNamespace(AccessReader=Reader),
                   'keypad':types.SimpleNamespace(KeypadReader=Keypad),
                   'transport':types.SimpleNamespace(USBTransport=USB,UARTTransport=None)}
        with patch.dict('sys.modules', modules):
            with self.assertRaises(KeyboardInterrupt):
                main.run()
        self.assertEqual(frames[0]['reason'], 'startup')
        self.assertEqual(frames[0]['status'], 'locked')
        self.assertTrue(any(m.get('reason')=='reader_error' for m in frames))
        self.assertTrue(any(m.get('reason')=='pin_granted' and m.get('method')=='pin' for m in frames))
        self.assertFalse(any(m.get('type')=='state' and m.get('seq')==1 for m in frames))
        self.assertTrue(any(m.get('type')=='state' and m.get('seq')==2 and m.get('level')==63 and m.get('phase')=='done' for m in frames))
        self.assertGreater(len(reads), 10)
        self.assertIn('reader', closed)
        self.assertIn('keypad', closed)

    def test_disabled_keypad_never_grants_and_is_not_constructed(self):
        now = [0]
        frames = []
        constructed = []
        closed = []
        clock = types.SimpleNamespace(ticks_ms=lambda: now[0], ticks_diff=lambda a, b: a - b)

        def sleep_ms(_):
            now[0] += 100
            if now[0] >= 900:
                raise KeyboardInterrupt()

        clock.sleep_ms = sleep_ms
        cfg = types.SimpleNamespace(**{k: v for k, v in vars(config).items() if k.isupper()})
        cfg.NODE_MODE = 'MOCK'
        cfg.ACCESS_ALLOWED_UIDS = ('00ABCDEF',)
        cfg.MOCK_STATE_MS = 100
        cfg.KEYPAD_ENABLED = False  # 키패드를 끈 경우의 동작을 시험 (기본값은 키패드 사용)
        self.assertEqual(cfg.ACCESS_TIMEOUT_MS, 0)

        class USB:
            def __init__(self, *_):
                pass
            def send(self, message):
                frames.append(message.copy())
            def flush(self, *_):
                pass
            def read_messages(self, *_):
                if now[0] in (0, 400):
                    return [dict(type='set', node='JAZZ', seq=1 if now[0] == 0 else 2, level=63)]
                return []

        class Reader(access_reader.AccessReader):
            def __init__(self, config, diff):
                super().__init__(config, lambda **_: (_ for _ in ()).throw(OSError('RC522 missing')), diff)
            def close(self):
                closed.append('reader')
                super().close()

        class Keypad:
            def __init__(self, config, diff):
                constructed.append(True)
            def poll(self, t):
                return {'keypad': 'ready', 'key': '1', 'cancel': False}
            def close(self):
                closed.append('keypad')

        modules = {'time': clock, 'config': cfg, 'protocol': protocol,
                   'router': router, 'mock_nodes': mock_nodes, 'access': access,
                   'access_reader': types.SimpleNamespace(AccessReader=Reader),
                   'keypad': types.SimpleNamespace(KeypadReader=Keypad),
                   'transport': types.SimpleNamespace(USBTransport=USB, UARTTransport=None)}
        with patch.dict('sys.modules', modules):
            with self.assertRaises(KeyboardInterrupt):
                main.run()
        self.assertEqual(constructed, [])
        self.assertNotIn('keypad', closed)
        self.assertIn('reader', closed)
        self.assertFalse(any(m.get('reason') == 'pin_granted' for m in frames))
        self.assertTrue(any(m.get('type') == 'access' and m.get('keypad') == 'unavailable' for m in frames))
        self.assertFalse(any(m.get('type') == 'state' and m.get('seq') in (1, 2) for m in frames))


if __name__ == '__main__':
    unittest.main()

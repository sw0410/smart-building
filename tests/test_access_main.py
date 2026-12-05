"""Exercise real main.run() with CPython transport and reader-failure fakes."""
import types
import unittest
from unittest.mock import patch
from gateway import config, main, protocol, router, mock_nodes, access, access_reader, buzzer


class MainAccessTests(unittest.TestCase):
    def test_main_keeps_running_without_reader_and_enforces_pin_before_routing(self):
        now = [0]
        frames = []
        reads = []
        closed = []
        sounds = []
        sound_ticks = []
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
                key = {100:'1',200:'2',300:'3',400:'4',500:'#'}.get(t)
                return {'keypad':'ready','key':key,'cancel':False}
            def close(self):
                closed.append('keypad')
        class Sound(buzzer.Buzzer):
            def play(self, kind, t):
                sounds.append((kind, t))
                return super().play(kind, t)
            def tick(self, t):
                sound_ticks.append(t)
                super().tick(t)
            def close(self):
                closed.append('buzzer')
                super().close()
        modules = {'time':clock, 'config':cfg, 'protocol':protocol,
                   'router':router, 'mock_nodes':mock_nodes, 'access':access,
                   'access_reader':types.SimpleNamespace(AccessReader=Reader),
                   'keypad':types.SimpleNamespace(KeypadReader=Keypad),
                   'buzzer':types.SimpleNamespace(Buzzer=Sound),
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
        self.assertIn('buzzer', closed)
        self.assertEqual(sounds, [('success',500)])
        self.assertGreater(len(sound_ticks), 10)


if __name__ == '__main__':
    unittest.main()

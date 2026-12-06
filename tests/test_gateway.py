import json
import unittest

from gateway.protocol import LineDecoder, clean, encode, valid_set, valid_node_message, next_level
from gateway.router import Router
from gateway.mock_nodes import MockNodes
from gateway.transport import USBTransport
from tools.simulator import Simulator


def state(node="JAZZ", seq=0, level=0, target=0, phase="done"):
    return dict(type="state", node=node, seq=seq, level=level, target=target, phase=phase)


class ProtocolTests(unittest.TestCase):
    def test_fragmented_and_concatenated_lines(self):
        frames = [dict(type="set", node="JAZZ", seq=1, level=30), state()]
        decoder = LineDecoder()
        wire = b"".join(encode(m) for m in frames)
        output = []
        for byte in wire:
            output.extend(decoder.feed(bytes([byte])))
        self.assertEqual(output, frames)

    def test_noise_and_oversized_line_resynchronize(self):
        decoder = LineDecoder(128)
        wire = b'>>> garbage\n[1,2]\n\xff\n' + b'x'*160 + encode(state())
        # JSON hidden in an oversized line must NOT be accepted.
        self.assertEqual(decoder.feed(wire), [])
        self.assertEqual(decoder.feed(encode(state())), [state()])
        self.assertEqual(decoder.errors, 4)

    def test_crlf_and_partial_utf8(self):
        decoder = LineDecoder()
        wire = '{"note":"정원"}\r\n'.encode()
        self.assertEqual(decoder.feed(wire[:-3]), [])
        self.assertEqual(decoder.feed(wire[-3:]), [{"note": "정원"}])

    def test_strict_validation(self):
        command = dict(type="set", node="JAZZ", seq=3, level=30)
        self.assertTrue(valid_set(command))
        for bad in [True, -1, 101, 30.1, "30", None]:
            self.assertFalse(valid_set(dict(command, level=bad)))
        for bad in [True, -1, 1.5, None]:
            self.assertFalse(valid_set(dict(command, seq=bad)))
        self.assertFalse(valid_set(dict(command, node="MAIN_1_LOBBY")))
        self.assertFalse(valid_node_message(state("GARDEN"), "JAZZ"))
        self.assertFalse(valid_node_message(state(level=20, target=30), "JAZZ"))
        self.assertTrue(valid_node_message(state(level=20, target=30, phase="fading"), "JAZZ"))

    def test_step_uses_next_strictly_greater_level(self):
        self.assertEqual([next_level(x) for x in [0, 25, 30, 75, 100]], [25, 50, 50, 100, 0])

    def test_joy_and_wave_validation_preserves_axes(self):
        joy = dict(type="input", node="JAZZ", event="joy", x=-100, y=100)
        self.assertTrue(valid_node_message(joy, "JAZZ"))
        self.assertEqual(clean(joy), joy)
        self.assertEqual(clean(dict(joy, extra=1)), joy)
        wave = dict(type="input", node="GARDEN", event="wave")
        self.assertTrue(valid_node_message(wave, "GARDEN"))
        self.assertEqual(clean(dict(wave, x=1)), wave)
        self.assertFalse(valid_node_message(dict(type="input", node="JAZZ", event="joy", x=0), "JAZZ"))
        for bad in (101, -101, True, False, 1.2, "0", None):
            self.assertFalse(valid_node_message(dict(joy, x=bad), "JAZZ"))
            self.assertFalse(valid_node_message(dict(joy, y=bad), "JAZZ"))


class RouterTests(unittest.TestCase):
    def setUp(self):
        self.host, self.nodes = [], []
        self.router = Router(lambda node, msg: self.nodes.append((node, msg)), self.host.append, "UART")

    def test_routing_preserves_seq_and_never_replays(self):
        message = dict(type="set", node="GARDEN", seq=91, level=60)
        self.assertTrue(self.router.route_command(message, 0))
        self.assertEqual(self.nodes, [("GARDEN", message)])
        self.router.check_timeout(4000)
        self.router.handle_node_message("GARDEN", state("GARDEN"), 4001)
        self.assertEqual(len(self.nodes), 1)

    def test_only_valid_state_establishes_liveness(self):
        self.router.handle_node_message("JAZZ", {"type":"hello", "node":"JAZZ"}, 0)
        self.assertFalse(self.router.online["JAZZ"])
        self.router.handle_node_message("JAZZ", state(), 10)
        self.assertTrue(self.router.online["JAZZ"])
        self.router.handle_node_message("JAZZ", state("GARDEN"), 2900)
        self.router.handle_node_message("JAZZ", {"type":"input", "node":"JAZZ", "event":"step"}, 2901)
        self.router.check_timeout(3010)
        self.assertFalse(self.router.online["JAZZ"])
        self.router.handle_node_message("JAZZ", state(), 3011)
        self.assertTrue(self.router.online["JAZZ"])

    def test_tick_wrap_and_mode_visibility(self):
        router = Router(lambda *_: None, self.host.append,
                        diff=lambda a,b: ((a-b+4096) % 8192)-4096)
        router.handle_node_message("JAZZ", state(), 8000)
        router.check_timeout(2808)
        self.assertFalse(router.online["JAZZ"])
        self.assertEqual(self.host[-1]["source"], "MOCK")

    def test_bad_host_and_uart_error_are_contained(self):
        self.assertFalse(self.router.route_command({"type":"reboot"}))
        self.assertEqual(self.nodes, [])
        self.router.send_node = lambda *_: False
        self.assertFalse(self.router.route_command(dict(type="set", node="JAZZ", seq=1, level=3)))
        self.assertEqual(self.router.io_errors, 1)


class SimulationTests(unittest.TestCase):
    def test_two_nodes_independent_fade_and_button_event(self):
        sim = Simulator()
        sim.read_messages(0)
        sim.send(dict(type="set", node="JAZZ", seq=7, level=100), 1)
        sim.send(dict(type="set", node="GARDEN", seq=8, level=30), 1)
        halfway = sim.read_messages(251)
        levels = {m["node"]:m["level"] for m in halfway if m["type"]=="state"}
        self.assertEqual(levels, {"JAZZ":50, "GARDEN":15})
        done = sim.read_messages(501)
        self.assertEqual({m["node"]:m["level"] for m in done if m["type"]=="state"},
                         {"JAZZ":100, "GARDEN":30})
        sim.button("JAZZ", 502)
        events = sim.read_messages(502)
        self.assertIn(dict(type="input",node="JAZZ",event="step"), events)
        self.assertEqual(sim.mock.nodes["JAZZ"].target, 100)

    def test_silence_timeout_recovery_and_no_old_reports(self):
        sim = Simulator()
        sim.read_messages(0)
        sim.mute("GARDEN", True)
        messages = sim.read_messages(3000)
        self.assertIn(dict(type="link",node="GARDEN",status="offline",source="MOCK"), messages)
        sim.mute("GARDEN", False)
        messages = sim.read_messages(3001)
        self.assertIn(dict(type="link",node="GARDEN",status="online",source="MOCK"), messages)

    def test_delayed_reporting_and_coalesced_state(self):
        mock = MockNodes()
        node = mock.nodes["JAZZ"]
        node.delay_ms = 500
        self.assertEqual([m for _,m in mock.poll(0) if m["node"]=="JAZZ" and m["type"]=="state"], [])
        mock.send("JAZZ",dict(type="set",node="JAZZ",seq=4,level=30),100)
        reports = [m for _,m in mock.poll(500) if m["type"]=="state" and m["node"]=="JAZZ"]
        self.assertEqual(reports[0]["seq"],4)
        self.assertEqual(reports[0]["level"],24)


class FakeStream:
    def __init__(self):
        self.rx = bytearray()
        self.tx = bytearray()
        self.ready = True

    def read(self, count):
        result = bytes(self.rx[:count]); del self.rx[:count]
        return result

    def write(self, data):
        assert self.ready
        assert len(data) == 1
        self.tx.extend(data)
        return len(data)


class FakePoll:
    def register(self, stream, mask):
        self.stream, self.mask = stream, mask

    def poll(self, _):
        ready = bool(self.stream.rx) if self.mask == 1 else self.stream.ready
        return [(self.stream, self.mask, "extra event data")] if ready else []


class FakeSelect:
    POLLIN = 1
    POLLOUT = 4
    poll = FakePoll


class TransportTests(unittest.TestCase):
    def test_stale_input_is_not_replayed_after_backpressure(self):
        now = [0]
        stream = FakeStream()
        usb = USBTransport(stdin=stream,stdout=stream,select_module=FakeSelect,now_ms=lambda:now[0])
        click = dict(type="input",node="JAZZ",event="step")
        usb.send(click)
        # Transmit everything except LF; TTL expiration must invalidate JSON.
        usb.flush(len(encode(click))-1)
        now[0] = 600
        usb.send(state())
        usb.flush(512)
        self.assertEqual(LineDecoder().feed(stream.tx),[state()])
        stream.tx.clear()
        usb.send(click)
        now[0] = 1200
        usb.flush(512)
        self.assertEqual(stream.tx,b"")

    def test_usb_backpressure_partial_frames_and_rx_budget(self):
        stream = FakeStream()
        usb = USBTransport(stdin=stream,stdout=stream,select_module=FakeSelect)
        message = state()
        stream.rx.extend(encode(message))
        self.assertEqual(usb.read_messages(4), [])
        self.assertEqual(usb.read_messages(512), [message])
        usb.send(message)
        stream.ready = False
        usb.flush()
        self.assertEqual(stream.tx, b"")
        stream.ready = True
        usb.flush(5)
        self.assertEqual(len(stream.tx),5)
        usb.flush(512)
        self.assertEqual(json.loads(stream.tx),message)

    def test_outbound_queue_bounded_and_latest_state_wins(self):
        stream=FakeStream()
        usb=USBTransport(stdin=stream,stdout=stream,select_module=FakeSelect)
        for seq in range(100):
            usb.send(state(seq=seq))
        self.assertEqual(len(usb.pending),1)
        usb.flush(512)
        self.assertEqual(json.loads(stream.tx)["seq"],99)
        for _ in range(100):
            usb.send(dict(type="input",node="JAZZ",event="step"))
        self.assertLessEqual(len(usb.pending),24)
        self.assertEqual(usb.dropped,76)


if __name__ == "__main__":
    unittest.main()

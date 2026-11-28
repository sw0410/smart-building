import unittest

from tools.console_state import ConsoleState
from tools.node_console import command_messages


def report(node="JAZZ", seq=0, level=0, target=None, phase="done"):
    return {"type": "state", "node": node, "seq": seq, "level": level,
            "target": level if target is None else target, "phase": phase}


class ConsoleStateTests(unittest.TestCase):
    def test_adopts_initial_state_and_starts_after_observed_seq(self):
        c = ConsoleState()
        self.assertEqual(c.handle(report(seq=99, level=30), 0), [])
        cmd = c.request_set("JAZZ", 50, 1)[0]
        self.assertEqual(cmd["seq"], 100)
        self.assertEqual(c.nodes["JAZZ"].target, 50)

    def test_button_steps_target_even_while_fading(self):
        c = ConsoleState()
        c.handle(report(), 0)
        one = c.handle({"type": "input", "node": "JAZZ", "event": "step"}, 1)[0]
        c.handle(report(seq=one["seq"], level=1, target=25, phase="fading"), 2)
        two = c.handle({"type": "input", "node": "JAZZ", "event": "step"}, 3)[0]
        self.assertEqual(two["level"], 50)
        self.assertGreater(two["seq"], one["seq"])

    def test_explicit_offline_requests_coalesce_and_wait_for_fresh_state(self):
        c = ConsoleState()
        self.assertEqual(c.request_set("JAZZ", 25, 0), [])
        self.assertEqual(c.request_set("JAZZ", 75, 1), [])
        self.assertEqual(c.handle({"type": "link", "node": "JAZZ", "status": "online", "source": "UART"}, 2), [])
        self.assertFalse(c.nodes["JAZZ"].online)
        command = c.handle(report(seq=8, level=20), 3)[0]
        self.assertEqual((command["level"], command["seq"]), (75, 9))
        self.assertEqual(c.nodes["JAZZ"].pending, 75)
        c.handle(report(seq=8, level=20), 4)
        self.assertEqual(c.nodes["JAZZ"].pending, 75)
        c.handle(report(seq=9, level=21, target=75, phase="fading"), 5)
        self.assertIsNone(c.nodes["JAZZ"].pending)
        self.assertFalse(c.nodes["JAZZ"].complete)
        c.handle(report(seq=9, level=75), 6)
        self.assertTrue(c.nodes["JAZZ"].complete)

    def test_no_old_online_command_replay_after_disconnect(self):
        c = ConsoleState()
        c.handle(report(level=10), 0)
        c.request_set("JAZZ", 80, 1)
        c.disconnect()
        self.assertEqual(c.handle(report(level=10), 2), [])
        self.assertEqual(c.nodes["JAZZ"].target, 10)
        self.assertIsNone(c.nodes["JAZZ"].awaiting_seq)

    def test_pending_survives_retry_until_matching_ack(self):
        c = ConsoleState()
        c.request_set("JAZZ", 0, 0)
        first = c.handle(report(level=100), 1)[0]
        c.disconnect()
        second = c.handle(report(level=100), 2)[0]
        self.assertEqual(second["level"], 0)
        self.assertGreater(second["seq"], first["seq"])

    def test_late_state_does_not_replace_new_target(self):
        c = ConsoleState()
        c.handle(report(), 0)
        first = c.request_set("JAZZ", 25, 1)[0]
        second = c.request_set("JAZZ", 75, 2)[0]
        c.handle(report(seq=first["seq"], level=25), 3)
        self.assertEqual(c.nodes["JAZZ"].target, 75)
        self.assertFalse(c.nodes["JAZZ"].complete)
        c.handle(report(seq=second["seq"], level=75), 4)
        self.assertTrue(c.nodes["JAZZ"].complete)

    def test_only_state_refreshes_freshness(self):
        c = ConsoleState()
        c.handle(report(), 0)
        c.handle({"type": "link", "node": "JAZZ", "status": "online", "source": "UNKNOWN"}, 2999)
        c.handle({"type": "input", "node": "JAZZ", "event": "step"}, 2999)
        self.assertEqual(c.tick(3000), ["JAZZ"])
        self.assertFalse(c.nodes["JAZZ"].complete)

    def test_hello_and_source_change_require_state_again(self):
        c = ConsoleState()
        c.handle(report(), 0)
        c.handle({"type": "hello", "node": "JAZZ"}, 1)
        self.assertFalse(c.nodes["JAZZ"].online)
        c.handle(report(), 2)
        c.handle({"type": "link", "node": "JAZZ", "status": "online", "source": "MOCK"}, 3)
        self.assertTrue(c.nodes["JAZZ"].online)
        c.handle({"type": "link", "node": "JAZZ", "status": "online", "source": "UART"}, 4)
        self.assertFalse(c.nodes["JAZZ"].online)
        self.assertEqual(c.nodes["JAZZ"].source, "UART")

    def test_first_source_label_preserves_inflight_request(self):
        c = ConsoleState()
        c.handle(report(), 0)
        command = c.request_set("JAZZ",30,1)[0]
        c.handle({"type":"link","node":"JAZZ","status":"online","source":"MOCK"},2)
        self.assertTrue(c.nodes["JAZZ"].online)
        self.assertEqual(c.nodes["JAZZ"].awaiting_seq,command["seq"])
        self.assertEqual(c.nodes["JAZZ"].target,30)

    def test_validation_does_not_accept_bool_as_integer(self):
        c = ConsoleState()
        for level in (True, False, -1, 101, 1.0, "30"):
            with self.assertRaises(ValueError):
                c.request_set("JAZZ", level, 0)
        c.handle(report(seq=True), 1)
        self.assertFalse(c.nodes["JAZZ"].online)
        c.handle(report(level=True), 1)
        self.assertFalse(c.nodes["JAZZ"].online)

    def test_malformed_node_fields_cannot_crash_receive_loop(self):
        c = ConsoleState()
        for node in ([], {}, None, True, 1):
            self.assertEqual(c.handle({"type": "state", "node": node}, 0), [])

    def test_unselected_nodes_and_unknown_events_are_ignored(self):
        c = ConsoleState(("JAZZ",))
        self.assertEqual(c.handle(report(node="GARDEN"), 0), [])
        self.assertEqual(c.handle({"type": "input", "node": "JAZZ", "event": "bad"}, 0), [])
        with self.assertRaises(ValueError):
            c.request_set("GARDEN", 0, 0)

    def test_global_sequence_increases_across_nodes(self):
        c = ConsoleState()
        c.handle(report(), 0)
        c.handle(report(node="GARDEN", seq=20), 0)
        a = c.request_set("JAZZ", 25, 1)[0]
        b = c.request_set("GARDEN", 50, 1)[0]
        self.assertEqual((a["seq"], b["seq"]), (21, 22))

    def test_offline_input_cannot_invent_a_target(self):
        c = ConsoleState()
        self.assertEqual(c.handle({"type": "input", "node": "JAZZ", "event": "step"}, 0), [])
        with self.assertRaises(ValueError):
            c.request_step("JAZZ", 0)

    def test_cli_commands_single_node_and_all_off(self):
        c = ConsoleState(("JAZZ",))
        c.handle(report(), 0)
        self.assertEqual(command_messages("set 30", c, 1)[0][0]["level"], 30)
        self.assertEqual(command_messages("step", c, 2)[0][0]["level"], 50)
        self.assertEqual(command_messages("off", c, 3)[0][0]["level"], 0)
        self.assertEqual(command_messages("quit", c, 4), ([], "quit"))
        with self.assertRaises(ValueError):
            command_messages("button JAZZ", c, 5)
        with self.assertRaises(ValueError):
            command_messages("set True", c, 6)

    def test_simulator_roundtrip_offline_pending_and_button(self):
        from tools.simulator import Simulator
        c, sim = ConsoleState(), Simulator()

        def poll(now):
            for message in sim.read_messages(now):
                for command in c.handle(message, now):
                    sim.send(command, now)
            c.tick(now)

        poll(0)
        sim.button("JAZZ", 10)
        poll(10)
        for now in range(20, 601, 20):
            poll(now)
        self.assertTrue(c.nodes["JAZZ"].complete)
        self.assertEqual(c.nodes["JAZZ"].level, 25)
        sim.mute("JAZZ", True)
        for now in range(700, 3701, 100):
            poll(now)
        self.assertFalse(c.nodes["JAZZ"].online)
        self.assertEqual(c.request_set("JAZZ", 70, 3701), [])
        self.assertEqual(c.request_set("JAZZ", 90, 3702), [])
        sim.mute("JAZZ", False)
        for now in range(3800, 4501, 20):
            poll(now)
        self.assertTrue(c.nodes["JAZZ"].online)
        self.assertTrue(c.nodes["JAZZ"].complete)
        self.assertEqual(c.nodes["JAZZ"].level, 90)
        self.assertIsNone(c.nodes["JAZZ"].pending)


if __name__ == "__main__":
    unittest.main()

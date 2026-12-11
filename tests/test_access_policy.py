import json
import unittest
from gateway.access import AccessController
from gateway.protocol import valid_access_command
from gateway.router import Router

UID = '00ABCDEF'


class AccessTests(unittest.TestCase):
    def setUp(self):
        self.messages = []
        self.now = [0]
        self.access = AccessController(self.messages.append, (UID,), now_ms=lambda: self.now[0])
        self.access.set_reader('ready', 0)
        self.access.set_keypad('ready', 0)

    def keys(self, text, now=1):
        for key in text:
            self.access.on_key(key, now)

    def test_boot_locked_required_and_explicit_lock_ack(self):
        self.assertFalse(self.access.can_control(0))
        self.assertTrue(self.messages[-1]['required'])
        for _ in range(2):
            before = len(self.messages)
            self.assertTrue(self.access.handle_command({'type':'access', 'action':'lock'}, 1))
            self.assertGreater(len(self.messages), before)
            self.assertEqual(self.messages[-1]['reason'], 'locked')

    def test_registered_fresh_tap_toggles_but_held_card_does_not(self):
        self.access.on_uid(UID, 10)
        self.assertEqual(self.access.method, 'rfid')
        self.assertTrue(self.access.can_control(10))
        self.access.on_uid(UID, 11, new_tap=False)
        self.assertTrue(self.access.can_control(11))
        self.access.on_uid(UID, 12)
        self.assertFalse(self.access.can_control(12))

    def test_unknown_card_locks_and_retains_uid(self):
        self.keys('1234#')
        self.access.on_uid('DEADBEEF', 2, new_tap=False)
        self.assertFalse(self.access.can_control(2))
        self.assertEqual(self.messages[-1]['uid'], 'DEADBEEF')
        self.assertEqual(self.messages[-1]['reason'], 'unregistered')

    def test_held_unknown_or_unconfigured_card_allows_later_independent_pin(self):
        for allowed in ((UID,), ()):
            access = AccessController(self.messages.append, allowed)
            access.set_reader('ready', 0)
            access.set_keypad('ready', 0)
            access.on_uid('DEADBEEF', 1)
            for key in '1234#':
                access.on_key(key, 2)
            access.on_uid('DEADBEEF', 3, new_tap=False)
            self.assertTrue(access.can_control(3))
            self.assertEqual(access.method, 'pin')
            access.on_uid('DEADBEEF', 4, new_tap=True)
            self.assertFalse(access.can_control(4))

    def test_pin_limits_match_wire_contract_and_lockout_wraps(self):
        access = AccessController(self.messages.append, pin_retry_ms=999999, pin_attempts=10)
        self.assertEqual(access.pin_attempts, 3)
        self.assertEqual(access.pin_retry_ms, 30000)
        diff = lambda a,b: ((a-b+65536) % 131072)-65536
        access = AccessController(self.messages.append, diff=diff)
        access.set_keypad('ready', 130000)
        for key in '0#0#0#':
            access.on_key(key, 130000)
        access.tick(28927)
        self.assertEqual(self.messages[-1]['pin_retry_ms'], 1)
        access.tick(28928)
        self.assertEqual(self.messages[-1]['attempts_left'], 3)

    def test_empty_or_malformed_allowlist_denies_rfid_not_pin(self):
        for allowed in ((), UID, (UID, 'bad'), ('00abcdef',)):
            access = AccessController(self.messages.append, allowed)
            access.set_reader('ready', 0)
            access.on_uid(UID, 1)
            self.assertFalse(access.can_control(1))
            self.assertEqual(self.messages[-1]['reason'], 'unconfigured')
            access.set_keypad('ready', 2)
            for key in '1234#':
                access.on_key(key, 2)
            self.assertTrue(access.can_control(2))

    def test_pin_can_work_without_rc522_and_refreshes_timeout(self):
        self.access.set_reader('unavailable', 0)
        self.keys('1234#', 10)
        self.assertEqual(self.access.method, 'pin')
        self.assertEqual(self.messages[-1]['reason'], 'pin_granted')
        self.keys('1234#', 200000)
        self.assertTrue(self.access.can_control(300010))
        self.assertFalse(self.access.can_control(500000))
        self.assertEqual(self.messages[-1]['reason'], 'expired')

    def test_method_errors_are_independent(self):
        self.keys('1234#')
        self.access.set_reader('unavailable', 2)
        self.assertTrue(self.access.can_control(2))
        self.access.set_keypad('unavailable', 3)
        self.assertFalse(self.access.can_control(3))
        self.access.set_reader('ready', 4)
        self.access.on_uid(UID, 4)
        self.access.set_keypad('unconfigured', 5)
        self.assertTrue(self.access.can_control(5))
        self.access.set_reader('disabled', 6)
        self.assertFalse(self.access.can_control(6))

    def test_recovery_clears_stale_error_reason_without_granting(self):
        self.access.on_uid(UID, 1)
        self.access.set_reader('unavailable', 2)
        self.access.set_reader('ready', 3)
        self.access.tick(1003)
        self.assertEqual(self.messages[-1]['reason'], 'status')
        self.assertFalse(self.access.can_control(1003))
        self.keys('1234#', 1004)
        self.access.set_keypad('unavailable', 1005)
        self.access.set_keypad('ready', 1006)
        self.access.tick(2006)
        self.assertEqual(self.messages[-1]['reason'], 'status')
        self.assertFalse(self.access.can_control(2006))

    def test_switching_to_pin_makes_old_reader_failure_harmless(self):
        self.access.on_uid(UID, 1)
        self.keys('1234#', 2)
        self.access.set_reader('unavailable', 3)
        self.assertEqual(self.access.method, 'pin')
        self.assertTrue(self.access.can_control(3))

    def test_pin_lockout_blocks_only_pin_and_survives_rfid_toggle(self):
        self.keys('0000#0000#0000#', 10)
        self.assertEqual(self.messages[-1]['attempts_left'], 0)
        self.assertEqual(self.messages[-1]['pin_retry_ms'], 30000)
        self.keys('1234#', 11)
        self.assertFalse(self.access.can_control(11))
        self.access.on_uid(UID, 12)
        self.assertTrue(self.access.can_control(12))
        self.keys('1234#', 13)
        self.assertEqual(self.access.method, 'rfid')
        self.access.on_uid(UID, 14)
        self.assertFalse(self.access.can_control(14))
        self.keys('1234#', 30010)
        self.assertEqual(self.access.method, 'pin')
        self.assertEqual(self.messages[-1]['attempts_left'], 3)

    def test_wrong_pin_lockout_preserves_rfid_session(self):
        self.access.on_uid(UID, 1)
        self.keys('0000#0000#0000#', 2)
        self.assertTrue(self.access.can_control(2))
        self.assertEqual(self.access.method, 'rfid')

    def test_star_clears_or_locks_even_during_lockout(self):
        self.keys('12*', 1)
        self.assertEqual(self.messages[-1]['pin_length'], 0)
        self.keys('1234#', 2)
        self.keys('*', 3)
        self.assertFalse(self.access.can_control(3))
        self.keys('0000#0000#0000#', 4)
        self.access.on_uid(UID, 5)
        self.keys('*', 6)
        self.assertFalse(self.access.can_control(6))

    def test_overflow_never_accepts_truncated_pin_and_no_pin_leak(self):
        self.access = AccessController(self.messages.append, pin='12345678')
        self.access.set_keypad('ready', 0)
        self.keys('123456789#', 1)
        self.assertFalse(self.access.can_control(1))
        self.assertEqual(self.messages[-1]['reason'], 'pin_invalid')
        wire = json.dumps(self.messages)
        self.assertNotIn('12345678', wire)
        self.assertTrue(all(m['pin_length'] <= 8 for m in self.messages))
        self.assertTrue(all('pin' not in m and 'pin_buffer' not in m for m in self.messages))

    def test_pin_requires_calibrated_keypad_and_valid_config(self):
        self.access.set_keypad('unconfigured', 0)
        self.keys('1234#')
        self.assertFalse(self.access.can_control(1))
        for bad in ('123', '123456789', '１２３４', 1234, None, True):
            access = AccessController(self.messages.append, pin=bad)
            access.set_keypad('ready', 0)
            for key in '1234#':
                access.on_key(key, 1)
            self.assertFalse(access.can_control(1))
            self.assertFalse(self.messages[-1]['pin_configured'])

    def test_cancel_and_fault_discard_partial_pin(self):
        self.keys('12')
        self.access.cancel_pin(2)
        self.keys('34#', 3)
        self.assertFalse(self.access.can_control(3))
        self.keys('12', 4)
        self.access.set_keypad('unavailable', 5)
        self.access.set_keypad('ready', 6)
        self.keys('34#', 7)
        self.assertFalse(self.access.can_control(7))

    def test_repeated_unconfigured_cancels_are_idempotent(self):
        self.access.set_reader('unavailable', 0)
        before = len(self.messages)
        for now in range(1, 100):
            self.access.cancel_pin(now)
        self.assertEqual(len(self.messages), before)
        self.assertEqual(self.access.reason, 'reader_error')

    def test_deadline_wrap_and_implicit_clock_cannot_bypass_expiry(self):
        diff = lambda a, b: ((a-b+4096) % 8192)-4096
        access = AccessController(self.messages.append, (UID,), timeout_ms=1000,
                                  diff=diff, now_ms=lambda: self.now[0])
        access.set_reader('ready', 8000)
        access.on_uid(UID, 8000)
        self.now[0] = 807
        self.assertTrue(access.can_control())
        self.now[0] = 808
        self.assertFalse(access.can_control())
        self.assertEqual(self.messages[-1]['remaining_ms'], 0)

    def test_periodic_and_status_preserve_change_reason(self):
        self.access.on_uid(UID, 10)
        self.access.handle_command({'type':'access','action':'status'}, 11)
        self.assertEqual(self.messages[-1]['reason'], 'status')
        self.access.tick(1011)
        self.assertEqual(self.messages[-1]['reason'], 'granted')
        self.assertEqual(self.messages[-1]['remaining_ms'], 298999)

    def test_zero_timeout_never_expires_and_reports_zero_remaining(self):
        access = AccessController(self.messages.append, (UID,), timeout_ms=0, now_ms=lambda: self.now[0])
        access.set_reader('ready', 0)
        access.on_uid(UID, 0)
        self.assertEqual(access.timeout_ms, 0)
        self.assertTrue(access.can_control(0))
        self.assertEqual(self.messages[-1]['status'], 'unlocked')
        self.assertEqual(self.messages[-1]['remaining_ms'], 0)
        self.now[0] = 10000000
        access.tick(10000000)
        self.assertTrue(access.can_control(10000000))
        self.assertNotEqual(self.messages[-1]['reason'], 'expired')
        for bad in (-1, 300001, True, None, 1.5):
            fallback = AccessController(self.messages.append, timeout_ms=bad)
            self.assertEqual(fallback.timeout_ms, 300000)

    def test_host_can_never_submit_credentials_or_fake_grant(self):
        forged = [ {'type':'access','action':'unlock'},
                   {'type':'access','status':'unlocked'},
                   {'type':'access','action':'status','pin':'1234'},
                   {'type':'access','action':'lock','uid':UID},
                   {'type':'input','event':'key','key':'#'}, None ]
        for message in forged:
            self.assertFalse(valid_access_command(message))
            self.assertFalse(self.access.handle_command(message, 1))
        self.assertFalse(self.access.can_control(1))


class RoutingAccessTests(unittest.TestCase):
    def setUp(self):
        self.host, self.node = [], []
        self.access = AccessController(self.host.append, (UID,))
        self.router = Router(lambda n,m: self.node.append(m), self.host.append, access=self.access)
        self.command = dict(type='set', node='JAZZ', seq=1, level=100)

    def test_blocked_commands_and_inputs_but_status_and_links_pass(self):
        self.assertFalse(self.router.route_command(self.command, 0))
        for event in ({'event':'step'}, {'event':'dial','value':50}):
            self.assertFalse(self.router.handle_node_message('JAZZ', dict(type='input',node='JAZZ',**event), 0))
        state = dict(type='state',node='JAZZ',seq=None,level=0,target=0,phase='done')
        self.assertTrue(self.router.handle_node_message('JAZZ', state, 1))
        self.assertIn(state, self.host)
        self.assertTrue(any(m['type']=='link' for m in self.host))
        self.access.set_reader('ready', 2)
        self.access.on_uid(UID, 2)
        self.assertTrue(self.router.route_command(self.command, 3))
        self.assertEqual(self.node, [self.command])  # no rejected-command replay
        self.assertFalse(self.router.route_command(dict(self.command, seq=2), 300002))

    def test_joy_and_wave_forward_while_locked(self):
        joy = dict(type='input', node='JAZZ', event='joy', x=-40, y=15)
        wave = dict(type='input', node='JAZZ', event='wave')
        self.assertFalse(self.access.can_control(0))
        self.assertTrue(self.router.handle_node_message('JAZZ', joy, 0))
        self.assertTrue(self.router.handle_node_message('JAZZ', wave, 1))
        self.assertEqual(self.host[-2], joy)
        self.assertEqual(self.host[-1], wave)
        self.assertFalse(self.router.online['JAZZ'])
        self.assertFalse(self.router.handle_node_message('JAZZ', dict(joy, x=101), 2))
        self.assertFalse(self.router.handle_node_message('GARDEN', wave, 3))

    def test_node_tag_and_forged_host_set_cannot_unlock(self):
        self.router.handle_node_message('JAZZ', dict(type='input',node='JAZZ',event='tag',uid=UID), 1)
        self.assertFalse(self.access.can_control(1))
        self.assertFalse(self.router.route_command(dict(self.command, status='unlocked', pin='1234'), 2))
        self.assertFalse(self.router.route_command({'type':'access','action':'unlock'}, 2))
        self.assertTrue(self.router.route_command({'type':'access','action':'lock'}, 2))
        self.assertEqual(self.host[-1]['reason'], 'locked')

    def test_no_access_injection_retains_legacy_test_mode(self):
        router = Router(lambda n,m: self.node.append(m), self.host.append)
        self.assertTrue(router.route_command(self.command, 0))
        self.assertFalse(router.route_command({'type':'access','action':'status'}, 0))


if __name__ == '__main__':
    unittest.main()

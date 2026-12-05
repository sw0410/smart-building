"""Only A's local reader authenticates; B/C tag messages are now rejected."""
import unittest
from gateway.access import AccessController
from gateway.protocol import valid_node_message, valid_uid
from gateway.router import Router


class RfidOwnershipTests(unittest.TestCase):
    def test_local_a_uid_validation_is_retained(self):
        for uid in ('A1B2C3D4', '04A1B2C3D4E5F6', '00112233445566778899'):
            self.assertTrue(valid_uid(uid))
        for uid in (None, '', 'A1B2C3', 'a1b2c3d4', 'GGGGGGGG', 12345678):
            self.assertFalse(valid_uid(uid))

    def test_nodes_cannot_send_card_events(self):
        for node in ('JAZZ', 'GARDEN'):
            self.assertFalse(valid_node_message(dict(type='input', node=node, event='tag', uid='A1B2C3D4'), node))

    def test_router_drops_node_tag_even_after_local_a_unlock(self):
        for unlocked in (False, True):
            out = []
            access = AccessController(out.append, allowed_uids=('A1B2C3D4',))
            access.set_reader('ready', 0)
            if unlocked:
                access.on_uid('A1B2C3D4', 1)
            out.clear()
            router = Router(lambda n, m: True, out.append, 'UART', access=access)
            self.assertFalse(router.handle_node_message('JAZZ', dict(type='input', node='JAZZ', event='tag', uid='A1B2C3D4'), 2))
            self.assertEqual(out, [])
            self.assertEqual(access.status, 'unlocked' if unlocked else 'locked')


if __name__ == '__main__':
    unittest.main()

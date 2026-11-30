"""RFID tag input (승우 제안): A must forward input/tag with a valid uid, unchanged."""
import unittest
from gateway.protocol import valid_node_message, clean
from gateway.router import Router


def tag(uid):
    return dict(type="input", node="JAZZ", event="tag", uid=uid)


class RfidTagTest(unittest.TestCase):
    def test_valid_uids_pass_unchanged(self):
        for uid in ("A1B2C3D4", "04A1B2C3D4E5F6", "00112233445566778899"):
            self.assertTrue(valid_node_message(tag(uid), "JAZZ"))
            self.assertEqual(clean(tag(uid)), tag(uid))

    def test_bad_uids_rejected(self):
        for uid in (None, "", "A1B2C3", "a1b2c3d4", "A1B2C3D", "GGGGGGGG", 12345678, "0" * 22):
            self.assertFalse(valid_node_message(tag(uid), "JAZZ"))

    def test_extra_fields_dropped(self):
        self.assertEqual(clean(dict(tag("A1B2C3D4"), junk=1)), tag("A1B2C3D4"))

    def test_router_forwards_tag_without_marking_online(self):
        out = []
        r = Router(lambda n, m: True, out.append, "UART")
        self.assertTrue(r.handle_node_message("JAZZ", tag("A1B2C3D4"), 0))
        self.assertEqual(out, [tag("A1B2C3D4")])
        self.assertFalse(r.online["JAZZ"])


if __name__ == "__main__":
    unittest.main()

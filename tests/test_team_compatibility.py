import unittest

from gateway.protocol import clean, valid_node_message, valid_set
from gateway.router import Router
from tools.console_state import ConsoleState
from tools.node_console import command_messages
from tools.simulator import Simulator


def state(seq=None, level=0):
    return dict(type="state",node="JAZZ",seq=seq,level=level,target=level,phase="done")


def dial(value):
    return dict(type="input",node="JAZZ",event="dial",value=value)


class TeamCompatibilityTests(unittest.TestCase):
    def test_dial_validation_and_value_preservation(self):
        for value in (0,30,100):
            self.assertTrue(valid_node_message(dial(value),"JAZZ"))
            self.assertEqual(clean(dial(value)),dial(value))
        for value in (True,False,-1,101,12.5,"30",None):
            self.assertFalse(valid_node_message(dial(value),"JAZZ"))
        self.assertFalse(valid_node_message(dict(type="input",node="JAZZ",event="dial"),"JAZZ"))
        self.assertTrue(valid_node_message(dict(type="input",node="JAZZ",event="step"),"JAZZ"))

    def test_router_forwards_dial_but_does_not_mark_online(self):
        output=[]
        router=Router(lambda *_:None,output.append)
        self.assertTrue(router.handle_node_message("JAZZ",dial(63),0))
        self.assertEqual(output,[dial(63)])
        self.assertFalse(router.online["JAZZ"])

    def test_nullable_state_is_distinct_from_missing_or_null_set_seq(self):
        self.assertTrue(valid_node_message(state(),"JAZZ"))
        self.assertTrue(valid_node_message(state(0),"JAZZ"))
        for seq in (True,"null",-1,1.5):
            self.assertFalse(valid_node_message(state(seq),"JAZZ"))
        missing=state();del missing["seq"]
        self.assertFalse(valid_node_message(missing,"JAZZ"))
        self.assertFalse(valid_set(dict(type="set",node="JAZZ",seq=None,level=30)))

    def test_null_boot_then_first_command_and_done(self):
        console=ConsoleState()
        console.handle(state(),0)
        command=console.request_set("JAZZ",30,1)[0]
        self.assertEqual(command["seq"],1)
        console.handle(state(command["seq"],30),2)
        self.assertTrue(console.nodes["JAZZ"].complete)

    def test_late_null_cannot_clear_pending_or_replace_completed_level(self):
        console=ConsoleState()
        console.handle(state(0),0)
        command=console.request_set("JAZZ",30,1)[0]
        console.handle(state(),2)
        self.assertEqual(console.nodes["JAZZ"].awaiting_seq,command["seq"])
        console.handle(state(command["seq"],30),3)
        console.handle(state(),4)
        self.assertEqual(console.nodes["JAZZ"].level,30)
        self.assertTrue(console.nodes["JAZZ"].complete)
        # A real reboot is recognized by HELLO, or by state expiry if HELLO is lost.
        console.handle({"type":"hello","node":"JAZZ"},5)
        console.handle(state(),6)
        self.assertEqual(console.nodes["JAZZ"].level,0)
        self.assertIsNone(console.nodes["JAZZ"].seq)

    def test_dial_absolute_target_then_button_step_and_offline_ignore(self):
        console=ConsoleState()
        self.assertEqual(console.handle(dial(30),0),[])
        self.assertIsNone(console.nodes["JAZZ"].pending)
        console.handle(state(),1)
        self.assertEqual(console.handle(dial(30),2)[0]["level"],30)
        button=dict(type="input",node="JAZZ",event="step")
        self.assertEqual(console.handle(button,3)[0]["level"],50)
        for value in (0,65,100):
            self.assertEqual(console.handle(dial(value),4)[0]["level"],value)
        self.assertEqual(console.nodes["JAZZ"].target,100)
        console.tick(3001)
        self.assertEqual(console.handle(dial(20),3002),[])
        self.assertIsNone(console.nodes["JAZZ"].pending)

    def test_simulated_dial_needs_controller_roundtrip(self):
        sim=Simulator();console=ConsoleState()
        for m in sim.read_messages(0):console.handle(m,0)
        command_messages("dial JAZZ 63",console,1,sim)
        self.assertEqual(sim.mock.nodes["JAZZ"].target,0)
        for m in sim.read_messages(2):
            for cmd in console.handle(m,2):sim.send(cmd,2)
        for m in sim.read_messages(502):console.handle(m,502)
        self.assertEqual(console.nodes["JAZZ"].level,63)
        self.assertTrue(console.nodes["JAZZ"].complete)


if __name__ == "__main__":unittest.main()

"""PC harness runs the SAME Router/MockNodes as Pico A's MOCK mode."""
from gateway.protocol import LineDecoder, encode, NODES
from gateway.router import Router
from gateway.mock_nodes import MockNodes


class Simulator:
    def __init__(self):
        self.now = 0
        self.output = []
        self.mock = MockNodes()
        self.host_decoder = LineDecoder()
        self.node_decoders = {node: LineDecoder() for node in NODES}
        self.reply_decoders = {node: LineDecoder() for node in NODES}
        self.router = Router(self._node_send, self.output.append, "MOCK")

    def _node_send(self, node, message):
        # Exercise line framing in both directions, rather than bypassing it.
        for decoded in self.node_decoders[node].feed(encode(message)):
            self.mock.send(node, decoded, self.now)

    def send(self, message, now_ms):
        self.now = now_ms
        for decoded in self.host_decoder.feed(encode(message)):
            self.router.route_command(decoded, now_ms)

    def read_messages(self, now_ms):
        self.now = now_ms
        for node, message in self.mock.poll(now_ms):
            for decoded in self.reply_decoders[node].feed(encode(message)):
                self.router.handle_node_message(node, decoded, now_ms)
        self.router.check_timeout(now_ms)
        result = self.output[:]
        del self.output[:]
        return result

    def button(self, node, now_ms):
        self.now = now_ms
        self.mock.nodes[node].button()

    def mute(self, node, value):
        self.mock.nodes[node].silent = value

    def dial(self, node, value, now_ms):
        self.now = now_ms
        self.mock.nodes[node].dial(value)

    def delay(self, node, ms):
        if type(ms) is not int or not 0 <= ms <= 60000:
            raise ValueError("delay must be 0..60000 ms")
        self.mock.nodes[node].delay_ms = ms

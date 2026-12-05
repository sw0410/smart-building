"""A routes messages; the PC owns brightness targets and button stepping."""
try:
    from .protocol import NODES, valid_set, valid_node_message, clean
except ImportError:
    from protocol import NODES, valid_set, valid_node_message, clean


def elapsed(now, before):
    return now - before


class Router:
    def __init__(self, send_node, send_host, mode="MOCK", timeout_ms=3000,
                 link_interval_ms=1000, diff=elapsed, access=None):
        if mode not in ("MOCK", "UART"):
            raise ValueError("NODE_MODE must be MOCK or UART")
        self.send_node = send_node
        self.send_host = send_host
        self.mode = mode
        self.timeout_ms = timeout_ms
        self.link_interval_ms = link_interval_ms
        self.diff = diff
        self.access = access
        self.last_state = {node: None for node in NODES}
        self.online = {node: False for node in NODES}
        self.last_link = {node: None for node in NODES}
        self.rejected = 0
        self.io_errors = 0

    def _link(self, node, now):
        self.send_host({"type": "link", "node": node,
                        "status": "online" if self.online[node] else "offline",
                        "source": self.mode})
        self.last_link[node] = now

    def route_command(self, message, now=None):
        if isinstance(message, dict) and message.get('type') == 'access':
            if self.access is not None and self.access.handle_command(message, now):
                return True
            self.rejected += 1
            return False
        if not valid_set(message):
            self.rejected += 1
            return False
        if self.access is not None and not self.access.can_control(now):
            self.rejected += 1
            return False
        # No saved command queue, no seq rewrite and no offline replay.
        try:
            result = self.send_node(message["node"], clean(message))
            if result is False:
                self.io_errors += 1
                return False
        except OSError:
            self.io_errors += 1
            return False
        return True

    def handle_node_message(self, node, message, now):
        if not valid_node_message(message, node):
            self.rejected += 1
            return False
        if (self.access is not None and message['type'] == 'input'
                and message['event'] in ('step', 'dial')
                and not self.access.can_control(now)):
            self.rejected += 1
            return False
        # Node messages have already been restricted to lighting/status events.
        if message["type"] == "state":
            self.last_state[node] = now
            if not self.online[node]:
                self.online[node] = True
                self._link(node, now)
        self.send_host(clean(message))
        return True

    def check_timeout(self, now):
        if self.access is not None:
            self.access.tick(now)
        for node in NODES:
            last = self.last_state[node]
            if self.online[node] and (last is None or self.diff(now, last) >= self.timeout_ms):
                self.online[node] = False
                self._link(node, now)
            # A newly opened USB client learns both the mode and current links.
            # Repeated link=online does NOT count as a fresh state for the client.
            previous = self.last_link[node]
            if previous is None or self.diff(now, previous) >= self.link_interval_ms:
                self._link(node, now)

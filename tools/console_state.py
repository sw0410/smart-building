"""PC-side desired state and reconnection policy for protocol v3.

This module performs no I/O. Methods return SET messages for the caller to send.
An old command sent while online is never automatically replayed after a loss.
Only an explicit request made while offline is retained, one value per node.
"""

from dataclasses import dataclass
from typing import Optional

from gateway.protocol import NODES, next_level, valid_node_message


@dataclass
class NodeState:
    online: bool = False
    source: str = "UNKNOWN"
    last_state_ms: Optional[int] = None
    seq: Optional[int] = 0
    level: Optional[int] = None
    reported_target: Optional[int] = None
    target: Optional[int] = None
    phase: Optional[str] = None
    complete: bool = False
    pending: Optional[int] = None
    pending_seq: Optional[int] = None
    awaiting_seq: Optional[int] = None
    awaiting_target: Optional[int] = None


class ConsoleState:
    """One console connection; seq increases globally across selected nodes."""

    def __init__(self, nodes=NODES, offline_ms=3000):
        nodes = tuple(nodes)
        if not nodes or len(nodes) != len(set(nodes)) or any(n not in NODES for n in nodes):
            raise ValueError("nodes must be a non-empty subset of JAZZ/GARDEN")
        if type(offline_ms) is not int or offline_ms <= 0:
            raise ValueError("offline_ms must be a positive integer")
        self.nodes = {node: NodeState() for node in nodes}
        self.offline_ms = offline_ms
        self._seq = 0

    def _get(self, node):
        if not isinstance(node, str) or node not in self.nodes:
            raise ValueError("node is not selected: %s" % node)
        return self.nodes[node]

    @staticmethod
    def _offline(state):
        state.online = False
        state.complete = False
        state.awaiting_seq = None
        state.awaiting_target = None
        state.pending_seq = None

    def disconnect(self):
        """Keep explicit offline requests, but discard all old in-flight commands."""
        for state in self.nodes.values():
            self._offline(state)

    def tick(self, now_ms):
        """Only STATE messages count toward freshness (not hello/input/link)."""
        expired = []
        for node, state in self.nodes.items():
            if state.online and now_ms - state.last_state_ms >= self.offline_ms:
                self._offline(state)
                expired.append(node)
        return expired

    def _set(self, node, level, state):
        self._seq += 1
        state.target = level
        state.awaiting_seq = self._seq
        state.awaiting_target = level
        state.complete = False
        return {"type": "set", "node": node, "seq": self._seq, "level": level}

    def request_set(self, node, level, now_ms):
        if type(level) is not int or not 0 <= level <= 100:
            raise ValueError("level must be an integer from 0 to 100 (not bool)")
        self.tick(now_ms)
        state = self._get(node)
        state.target = level
        state.complete = False
        if not state.online:
            state.pending = level
            state.pending_seq = None
            return []
        # A new explicit online request supersedes an older deferred request.
        state.pending = None
        state.pending_seq = None
        return [self._set(node, level, state)]

    def request_step(self, node, now_ms):
        state = self._get(node)
        if state.target is None:
            raise ValueError("wait for the first state, or specify an explicit level")
        return self.request_set(node, next_level(state.target), now_ms)

    def handle(self, message, now_ms):
        """Validate a received frame, update state, and return new SET messages."""
        self.tick(now_ms)
        if not isinstance(message, dict):
            return []
        node = message.get("node")
        if not isinstance(node, str) or node not in self.nodes:
            return []
        state = self.nodes[node]
        kind = message.get("type")
        if kind == "link":
            status, source = message.get("status"), message.get("source")
            if status not in ("online", "offline") or source not in ("MOCK", "UART"):
                return []
            # The first mode label may arrive after STATE when a client joins
            # mid-stream. Learning that label is not a mode switch or a reboot.
            if state.source not in ("UNKNOWN", source) or status == "offline":
                self._offline(state)
            state.source = source
            # A link-online announcement cannot replace a fresh STATE.
            return []
        if not valid_node_message(message, node):
            return []
        if kind == "hello":
            self._offline(state)
            return []
        if kind == "input":
            # Events without a fresh target cannot safely be converted into a step.
            if not state.online or state.target is None:
                return []
            if message["event"] == "dial":
                return self.request_set(node, message["value"], now_ms)
            return self.request_step(node, now_ms)
        if kind != "state":
            return []

        # A late pre-command snapshot must not undo a numbered result. If a
        # reboot's HELLO was lost, the existing 3-second expiry admits the next
        # fresh null snapshot as a new connection instead of replaying commands.
        if state.online and state.seq is not None and message["seq"] is None:
            return []

        was_online = state.online
        state.online = True
        state.last_state_ms = now_ms
        state.seq = message["seq"]
        if state.seq is not None:
            self._seq = max(self._seq, state.seq)
        state.level = message["level"]
        state.reported_target = message["target"]
        state.phase = message["phase"]

        if not was_online:
            state.awaiting_seq = None
            state.awaiting_target = None
            if state.pending is not None:
                command = self._set(node, state.pending, state)
                state.pending_seq = command["seq"]
                return [command]
            state.target = state.reported_target
            state.complete = state.phase == "done" and state.level == state.target
            return []

        acknowledged = (
            state.awaiting_seq is not None
            and state.seq == state.awaiting_seq
            and state.reported_target == state.awaiting_target
        )
        if acknowledged:
            if state.pending_seq == state.seq:
                state.pending = None
                state.pending_seq = None
            state.complete = state.phase == "done" and state.level == state.target
            if state.complete:
                state.awaiting_seq = None
                state.awaiting_target = None
        elif state.awaiting_seq is None:
            state.target = state.reported_target
            state.complete = state.phase == "done" and state.level == state.target
        # A late report for a previous seq must not overwrite a newer desired target.
        return []

    def snapshot(self):
        """Return a JSON-serializable copy; offline reports remain explicitly stale."""
        return {node: dict(vars(state)) for node, state in self.nodes.items()}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBear, regionAt, canOccupy, setGateOpen, stepBear, BOUNDS } from '../web/garden_bear.js';
import { createAccessGate, validAccess } from '../web/access.js';
import { createMockAccess, MOCK_REGISTERED_UID, MOCK_REJECTED_UID } from '../web/mock_access.js';
import { startControl } from '../web/control.js';
import { createMockLink } from '../web/mock.js';
import { createAudio } from '../web/audio.js';
import { createSerialLink } from '../web/serial.js';

const report = (patch = {}) => ({ type: 'access', node: 'A', required: true,
  status: 'locked', reason: 'locked', remaining_ms: 0, reader: 'ready', method: null,
  keypad: 'ready', pin_configured: true, pin_length: 0, attempts_left: 3, pin_retry_ms: 0, ...patch });
const grant = patch => report({ status: 'unlocked', reason: 'granted', remaining_ms: 300000, method: 'rfid', ...patch });

function dom(t) {
  let now = 100000, timerId = 0;
  const elements = new Map(), timers = new Map(), timeouts = new Map(), listeners = new Map();
  class Element {
    constructor(id = '') {
      this.id = id; this.value = ''; this.checked = false; this.disabled = false;
      this.style = {}; this.dataset = {}; this.children = []; this.listeners = {}; this.parts = new Map();
      this.textContent = ''; this.innerHTML = ''; this.tagName = 'DIV';
      const classes = new Set();
      this.classList = { toggle: (name, on) => on ? classes.add(name) : classes.delete(name), contains: name => classes.has(name) };
    }
    set id(id) { this._id = id; if (id) elements.set(id, this); }
    get id() { return this._id; }
    appendChild(child) { this.children.push(child); child.parent = this; }
    get childElementCount() { return this.children.length; }
    get firstChild() { return this.children[0]; }
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
    addEventListener(event, handler) { (this.listeners[event] ??= []).push(handler); }
    dispatch(event, detail = {}) {
      for (const handler of this.listeners[event] ?? []) handler({ target: this, ...detail });
      if (event === 'click') this.onclick?.({ target: this, ...detail });
    }
    querySelector(selector) {
      if (!this.parts.has(selector)) this.parts.set(selector, new Element());
      return this.parts.get(selector);
    }
    querySelectorAll() { return []; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 64, height: 64 }; }
    setPointerCapture() {}
    focus() { this.focused = true; }
    select() { this.selected = true; }
  }
  const get = id => elements.get(id) ?? new Element(id);
  const scopes = ['zone', 'floor', 'all'].map(value => Object.assign(new Element(), { value }));
  const scope = { value: 'zone' };
  const presets = [0, 25, 50, 75, 100].map(value => Object.assign(new Element(), { dataset: { lv: String(value) } }));
  const document = {
    getElementById: get, createElement: () => new Element(),
    querySelector: selector => selector.includes('scope') ? scope : null,
    querySelectorAll: selector => selector.includes('data-lv') ? presets : selector.includes('scope') ? scopes : [],
  };
  const originals = new Map();
  function override(name, value) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const realDateNow = Date.now;
  Date.now = () => now;
  override('document', document); override('window', {});
  override('performance', { now: () => now });
  override('addEventListener', (event, handler) => { const list = listeners.get(event) ?? []; list.push(handler); listeners.set(event, list); });
  override('setInterval', fn => { timers.set(++timerId, fn); return timerId; });
  override('clearInterval', id => timers.delete(id));
  override('setTimeout', (fn, delay = 0) => { timeouts.set(++timerId, { fn, due: now + delay }); return timerId; });
  override('clearTimeout', id => timeouts.delete(id));
  t.after(() => {
    Date.now = realDateNow;
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
    }
  });
  function flushTimeouts() {
    for (const [id, item] of [...timeouts]) if (item.due <= now) { timeouts.delete(id); item.fn(); }
  }
  return { get, scope, presets, scopes, override, timers,
    advance(ms, intervals = true) { now += ms; flushTimeouts(); if (intervals) for (const fn of [...timers.values()]) fn(); flushTimeouts(); },
    key(code, key = '', tag = 'DIV') { for (const fn of listeners.get('keydown') ?? []) fn({ code, key, target: { tagName: tag }, preventDefault() {}, repeat: false }); },
  };
}

function controller(t, customLink) {
  const h = dom(t), sent = [], visible = {}, locks = {};
  const link = customLink?.(h) ?? { kind: 'serial', connected: false, send: line => sent.push(JSON.parse(line)) };
  const audio = { on: false, allowed: false, setAccess(value) { this.allowed = value; if (!value) this.on = false; }, setZone() {} };
  const seen = { snow: 0, joy: null, waves: 0, resets: 0, sway: false };
  const view = { canvas: h.get('canvas'), pickAt() {}, setSway(v) { seen.sway = v; },
    setZone(id, state) { visible[id] = state; }, setLock(id, value) { locks[id] = value; },
    setSnow(v) { seen.snow = v; }, setJoy(x, y) { seen.joy = { x, y }; }, wave() { seen.waves += 1; },
    resetView() { seen.resets += 1; } };
  const control = startControl({ link, view, audio });
  const emit = message => link.onLine(JSON.stringify(message));
  const state = (node = 'JAZZ', patch = {}) => emit({ type: 'state', node, seq: 0, level: 25, target: 25, phase: 'done', ...patch });
  const connect = () => { link.connected = true; link.onStatus('connected'); emit(report()); state(); state('GARDEN'); };
  return { ...h, sent, visible, locks, seen, link, audio, control, emit, state, connect,
    select(id) { h.get('chip-' + id).onclick(); },
    slider(value) { h.get('rng').value = String(value); h.get('rng').dispatch('change'); },
  };
}

test('access gate waits for fresh lock acknowledgement; timeout and reconnect cannot reuse grants', () => {
  let now = 1000;
  const sent = [], gate = createAccessGate({ now: () => now, send: line => sent.push(JSON.parse(line)) });
  gate.transport('connected');
  assert.deepEqual(sent[0], { type: 'access', action: 'lock' });
  gate.receive(grant()); assert.equal(gate.allowed(), false);
  gate.receive(report()); gate.receive(grant()); assert.equal(gate.allowed(), true);
  now += 3000;
  assert.equal(gate.allowed(), false, 'actions fail closed even before the timer runs');
  gate.tick(); assert.equal(sent.at(-1).action, 'lock');
  gate.receive(grant()); assert.equal(gate.allowed(), false, 'timeout must not reuse old unlocked status');
  gate.receive(report()); gate.receive(grant()); assert.equal(gate.allowed(), true);
  gate.transport('disconnected'); assert.equal(gate.allowed(), false);
  gate.receive(grant()); assert.equal(gate.allowed(), false);
  gate.transport('connected'); gate.receive(grant()); assert.equal(gate.allowed(), false);
  assert.ok(sent.every(message => message.action === 'lock'));
});

test('access report validates fields and PIN authorization survives a failed RFID reader', () => {
  assert.equal(validAccess(report({ node: undefined })), true);
  for (const invalid of [null, [], report({ required: false }), report({ node: 'JAZZ' }), report({ remaining_ms: 300001 }),
    report({ pin_length: 9 }), report({ attempts_left: 4 }), report({ pin_retry_ms: 30001 }), report({ uid: '<script>' })]) {
    assert.equal(validAccess(invalid), false);
  }
  let now = 1000;
  const gate = createAccessGate({ now: () => now }); gate.transport('connected'); gate.receive(report());
  gate.receive(grant({ method: 'pin', reason: 'pin_granted', reader: 'unavailable', remaining_ms: 1000 }));
  assert.equal(gate.allowed(), true);
  gate.receive(grant({ method: 'pin', reason: 'reader_error', reader: 'unavailable', remaining_ms: 1000 }));
  assert.equal(gate.allowed(), true);
  now += 1000; gate.tick(); assert.equal(gate.allowed(), false);
});

test('locked controls block slider, presets, floor/all/alloff, step/dial and legacy tags; bear still moves', t => {
  const h = controller(t); h.connect();
  assert.equal(h.control.canOperate(), false);
  assert.equal(h.get('sound').disabled, true);
  assert.equal(h.locks.JAZZ, null); assert.equal(h.locks.GARDEN, 'locked');
  for (const scope of ['zone', 'floor', 'all']) {
    h.scope.value = scope; h.select('JAZZ'); h.slider(0); h.presets[0].dispatch('click'); h.get('alloff').dispatch('click');
    assert.equal(h.visible.JAZZ.level, 25);
  }
  h.emit({ type: 'input', node: 'JAZZ', event: 'step' });
  h.emit({ type: 'input', node: 'GARDEN', event: 'dial', value: 90 });
  h.emit({ type: 'input', node: 'JAZZ', event: 'dial', value: 90 });
  h.emit({ type: 'input', node: 'JAZZ', event: 'tag', uid: MOCK_REGISTERED_UID });
  h.emit({ type: 'input', node: 'JAZZ', event: 'joy', x: 25, y: -8 });
  h.emit({ type: 'input', node: 'JAZZ', event: 'wave' });
  h.emit({ type: 'input', node: 'JAZZ', event: 'joy', x: 101, y: 0 });
  assert.equal(h.control.canOperate(), false);
  assert.equal(h.seen.snow, 0);
  assert.deepEqual(h.seen.joy, { x: 25, y: -8 });
  assert.equal(h.seen.waves, 1);
  assert.equal(h.sent.filter(message => message.type === 'set').length, 0);
  assert.ok(h.scopes.every(input => input.disabled));
  h.emit(null); h.emit([]); // malformed JSON values do not crash the controller
});

test('both A authentication methods unlock the same controls and the garden gate; disconnect closes immediately', t => {
  const h = controller(t); h.connect();
  h.emit(grant({ node: undefined }));
  assert.equal(h.control.canOperate(), true);
  assert.equal(h.locks.JAZZ, null); assert.equal(h.locks.GARDEN, 'open');
  h.select('JAZZ'); h.slider(30); assert.equal(h.sent.at(-1).level, 30);
  h.emit({ type: 'input', node: 'JAZZ', event: 'step' }); assert.equal(h.sent.at(-1).level, 50);
  h.emit({ type: 'input', node: 'JAZZ', event: 'dial', value: 70 });
  assert.equal(h.seen.snow, 70); assert.equal(h.sent.at(-1).level, 50);
  h.emit({ type: 'input', node: 'GARDEN', event: 'dial', value: 40 }); assert.equal(h.sent.at(-1).level, 40);
  h.link.connected = false; h.link.onStatus('disconnected');
  assert.equal(h.control.canOperate(), false); assert.equal(h.audio.allowed, false);
  assert.equal(h.locks.JAZZ, null); assert.equal(h.locks.GARDEN, 'locked');
  const count = h.sent.length; h.select('JAZZ'); h.slider(0); assert.equal(h.visible.JAZZ.level, 25); assert.equal(h.sent.length, count);
  h.connect(); h.emit(grant({ method: 'pin', reason: 'pin_granted', reader: 'unavailable' }));
  assert.equal(h.control.canOperate(), true); assert.equal(h.get('sound').disabled, false);
  h.select('GARDEN'); h.slider(40); assert.equal(h.sent.at(-1).level, 40);
  h.get('lockAccess').dispatch('click'); assert.equal(h.control.canOperate(), false);
  assert.deepEqual(h.sent.at(-1), { type: 'access', action: 'lock' });
});

test('node messages cannot keep access alive; UID and masked PIN status remain readable while locked', t => {
  const h = controller(t); h.connect(); h.emit(grant());
  h.advance(2900, false); h.state(); h.emit({ type: 'link', node: 'JAZZ', status: 'online', source: 'UART' });
  h.advance(100); assert.equal(h.control.canOperate(), false); assert.equal(h.get('rng').disabled, true);
  h.emit(report()); h.emit(report({ reason: 'unconfigured', uid: '11223344' }));
  assert.equal(h.get('accessUid').value, '11223344'); assert.equal(h.get('copyUid').disabled, false);
  assert.match(h.get('accessHint').textContent, /ACCESS_ALLOWED_UIDS/);
  h.emit(report({ reason: 'status', pin_length: 4, attempts_left: 2 }));
  assert.equal(h.get('pinProgress').textContent, '입력 4자리 ●●●●');
  assert.match(h.get('pinAttempts').textContent, /2회/);
  h.emit(report({ reason: 'pin_locked_out', pin_retry_ms: 30000, attempts_left: 0 }));
  assert.match(h.get('pinAttempts').textContent, /30초/);
  assert.equal(h.control.canOperate(), false);
});

test('mock access is RFID only and does not auto-relock', () => {
  let now = 1000; const messages = [];
  const mock = createMockAccess(message => messages.push(message), () => now);
  mock.lock(); mock.tap(MOCK_REJECTED_UID); assert.equal(mock.allowed(), false);
  for (const key of '1234#*') mock.key(key);
  assert.equal(mock.allowed(), false);
  assert.equal(messages.at(-1).reason, 'unregistered');
  mock.tap(MOCK_REGISTERED_UID);
  assert.equal(mock.allowed(), true);
  assert.equal(messages.at(-1).method, 'rfid');
  assert.equal(messages.at(-1).remaining_ms, 0);
  assert.equal(messages.at(-1).keypad, 'unavailable');
  now += 300000; mock.status();
  assert.equal(mock.allowed(), true);
  assert.notEqual(messages.at(-1).reason, 'expired');
  mock.tap(MOCK_REGISTERED_UID); assert.equal(mock.allowed(), false);
  assert.ok(messages.every(message => !('pin' in message) && !('digits' in message) && !('password' in message)));
});

test('unlocked remaining_ms 0 means no auto relock', () => {
  assert.equal(validAccess(grant({ remaining_ms: 0 })), true);
  let now = 1000;
  const gate = createAccessGate({ now: () => now });
  gate.transport('connected');
  gate.receive(report());
  gate.receive(grant({ remaining_ms: 0 }));
  assert.equal(gate.allowed(), true);
  for (let i = 0; i < 160; i++) {
    now += 2500; // stay inside the 3s link watchdog, but pass the old 5-minute session
    gate.receive(grant({ remaining_ms: 0, reason: 'status' }));
    gate.tick();
  }
  assert.equal(gate.allowed(), true);
  assert.equal(gate.snapshot().remaining_ms, 0);
});

test('browser mock rejects raw SET and old B tags while locked; keyboard step works only after A auth', t => {
  const h = controller(t, ctx => createMockLink(ctx.get('boards')));
  h.advance(1200); h.advance(100);
  assert.equal(h.control.canOperate(), false);
  h.link.send(JSON.stringify({ type: 'set', node: 'JAZZ', seq: 1, level: 90 }));
  h.key('Space'); h.advance(100); h.advance(100);
  assert.equal(window.mock.JAZZ.target, 0);
  window.mock.JAZZ.tag(); h.advance(100); assert.equal(h.control.canOperate(), false);
  window.mock.A.tap(MOCK_REGISTERED_UID); assert.equal(h.control.canOperate(), true);
  h.key('Space'); h.advance(100); h.advance(100);
  assert.equal(window.mock.JAZZ.target, 25);
  h.link.disconnect(); assert.equal(h.control.canOperate(), false);
  h.link.connect(); assert.equal(h.control.canOperate(), false);
});

test('music cannot start while locked and is muted if relocked during audio initialization', async t => {
  const h = dom(t), gains = []; let resume;
  class AudioContext {
    constructor() { this.currentTime = 0; this.sampleRate = 2; this.destination = {}; }
    createGain() { const gain = { value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} }; gains.push(gain); return { gain, connect(node) { return node; } }; }
    createDynamicsCompressor() { return { connect(node) { return node; } }; }
    createAnalyser() { return { connect() {}, getFloatTimeDomainData() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(4) }; }
    createBufferSource() { return { connect() {}, start() {} }; }
    async decodeAudioData() { return {}; }
    resume() { return new Promise(resolve => { resume = resolve; }); }
  }
  h.override('AudioContext', AudioContext);
  h.override('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  const audio = createAudio();
  assert.equal(await audio.toggle(), false); assert.equal(gains.length, 0);
  audio.setAccess(true); audio.setZone('JAZZ', { level: 100, online: true });
  const pending = audio.toggle();
  for (let i = 0; i < 20 && !resume; i++) await Promise.resolve();
  assert.equal(typeof resume, 'function');
  audio.setAccess(false); resume(); assert.equal(await pending, false); assert.equal(audio.on, false);
  assert.ok(gains.slice(1).every(gain => gain.value === 0));
});


test('serial releases stream locks before reconnect and retains fragmented line framing', async t => {
  const h = dom(t), statuses = [], received = [], writes = [];
  function port() {
    const p = { closed: 0, async open() {}, async close() {
      assert.equal(this.readable.locked, false); assert.equal(this.writable.locked, false); this.closed++;
    } };
    p.readable = new ReadableStream({ start(controller) { p.incoming = controller; } });
    p.writable = new WritableStream({ write(data) { writes.push(new TextDecoder().decode(data)); } });
    return p;
  }
  const first = port(), second = port(), ports = [first, second];
  h.override('navigator', { serial: { requestPort: async () => ports.shift(), addEventListener() {} } });
  const link = createSerialLink();
  link.onStatus = status => {
    statuses.push(status);
    if (status === 'connected') link.send(JSON.stringify({ type: 'access', action: 'lock' }));
  };
  link.onLine = line => received.push(line);
  await link.connect();
  assert.equal(link.connected, true);
  first.incoming.enqueue(new TextEncoder().encode('{"type":"access",'));
  first.incoming.enqueue(new TextEncoder().encode('"status":"locked"}\n'));
  for (let i = 0; i < 6; i++) await Promise.resolve();
  assert.deepEqual(received, ['{"type":"access","status":"locked"}']);
  const close = link.disconnect();
  assert.equal(link.connected, false, 'UI status changes before asynchronous port cleanup');
  assert.equal(statuses.at(-1), 'disconnected');
  await close; assert.equal(first.closed, 1);
  await link.connect(); assert.equal(link.connected, true);
  assert.equal(second.closed, 0);
  assert.equal(writes.length, 2);
  assert.ok(writes.every(line => JSON.parse(line).action === 'lock'));
  await link.disconnect(); assert.equal(second.closed, 1);
});

test('bear is blocked by a locked gate, can enter when it opens, and stays inside if it locks again', () => {
  const bear = createBear();
  assert.equal(bear.home, 'outside');
  assert.equal(regionAt(bear.x, bear.z), 'outside');
  for (let i = 0; i < 80; i++) stepBear(bear, 0, 100, 0.05);
  assert.equal(bear.home, 'outside');
  assert.equal(regionAt(bear.x, bear.z), 'outside');
  assert.ok(bear.z >= BOUNDS.outside.minZ);
  setGateOpen(bear, true);
  for (let i = 0; i < 80; i++) stepBear(bear, 0, 100, 0.05);
  assert.equal(bear.home, 'inside');
  assert.equal(regionAt(bear.x, bear.z), 'inside');
  setGateOpen(bear, false);
  for (let i = 0; i < 40; i++) stepBear(bear, 0, -100, 0.05);
  assert.equal(bear.home, 'inside');
  assert.equal(regionAt(bear.x, bear.z), 'inside');
  for (let i = 0; i < 80; i++) stepBear(bear, 100, 0, 0.05);
  assert.ok(bear.x <= BOUNDS.inside.maxX);
  assert.equal(bear.home, 'inside');
  for (let i = 0; i < 80 && bear.x > 0.2; i++) stepBear(bear, -100, 0, 0.05);
  assert.ok(Math.abs(bear.x) <= BOUNDS.gate.maxX);
  setGateOpen(bear, true);
  for (let i = 0; i < 100; i++) stepBear(bear, 0, -100, 0.05);
  assert.equal(bear.home, 'outside');
  assert.equal(regionAt(bear.x, bear.z), 'outside');
});

test('the cabin blocks the bear and the ground in front of it stays walkable', () => {
  const bear = createBear();
  setGateOpen(bear, true);
  for (let i = 0; i < 200; i++) stepBear(bear, 0, 100, 0.05);
  assert.equal(bear.home, 'inside');
  assert.equal(regionAt(bear.x, bear.z), 'inside');
  assert.ok(bear.z > BOUNDS.cabin.maxZ, 'stops on the plaza side of the cabin');
  assert.equal(canOccupy(0, (BOUNDS.cabin.minZ + BOUNDS.cabin.maxZ) / 2, true, 'inside'), false);
  const front = bear.z;
  for (let i = 0; i < 30; i++) stepBear(bear, 100, 0, 0.05);
  assert.ok(bear.x > 1.5);
  assert.ok(bear.z >= front - 0.02);
  assert.equal(regionAt(0, BOUNDS.inside.maxZ - 0.2), 'inside');
  assert.equal(regionAt(0, 6.4), 'outside');
});

test('closing the gate while the bear is in the doorway sends it back outside', () => {
  const bear = createBear();
  setGateOpen(bear, true);
  for (let i = 0; i < 200 && regionAt(bear.x, bear.z) !== 'gate'; i++) stepBear(bear, 0, 100, 0.02);
  assert.equal(regionAt(bear.x, bear.z), 'gate');
  assert.equal(bear.home, 'outside');
  setGateOpen(bear, false);
  assert.equal(regionAt(bear.x, bear.z), 'outside');
  for (let i = 0; i < 30; i++) stepBear(bear, 0, 100, 0.05);
  assert.equal(bear.home, 'outside');
});

test('R and the reset button restore the audience view', t => {
  const h = controller(t);
  h.get('autorot').checked = true;
  h.get('autorot').dispatch('change');
  assert.equal(h.seen.sway, true);
  h.key('KeyR');
  assert.equal(h.get('autorot').checked, false);
  assert.equal(h.seen.sway, false);
  assert.equal(h.seen.resets, 1);
  h.get('autorot').checked = true;
  h.get('autorot').dispatch('change');
  h.get('resetView').dispatch('click');
  assert.equal(h.get('autorot').checked, false);
  assert.equal(h.seen.sway, false);
  assert.equal(h.seen.resets, 2);
  h.key('KeyR', 'r', 'INPUT');
  assert.equal(h.seen.resets, 2, 'typing in a field does not reset the camera');
});

test('mock keyboard walks the bear and the snow slider works while locked', t => {
  const h = controller(t, ctx => createMockLink(ctx.get('boards')));
  h.advance(50);
  assert.equal(h.control.canOperate(), false);
  h.key('ArrowUp');
  h.advance(100);
  assert.deepEqual(h.seen.joy, { x: 0, y: 100 });
  h.key('KeyE');
  h.advance(100);
  assert.equal(h.seen.waves, 1);
  h.get('snow').value = '40';
  h.get('snow').dispatch('input');
  assert.equal(h.seen.snow, 40);
  h.get('snow').dispatch('change');
  window.mock.A.tap(MOCK_REGISTERED_UID);
  assert.equal(h.control.canOperate(), true);
  window.mock.JAZZ.turnTo(80);
  h.advance(400);
  h.advance(100);
  assert.equal(h.seen.snow, 80);
  assert.equal(h.sent.filter(message => message.type === 'set' && message.level === 80).length, 0);
});

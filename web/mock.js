// 가상 보드 (모의 모드 ?mock=1 에서만 쓴다)
// 실제 B/C 보드 펌웨어가 할 일을 흉내 낸다: 버튼, 가변저항(B10K), LED 페이드, 주기 상태 보고, 선 뽑기.
// serial.js와 똑같은 모양의 link { send(line), onLine } 를 돌려주므로 control.js는 둘을 구분하지 않는다.
import { log } from './log.js';
import { makeReaderPanel } from './reader_panel.js';
import { createMockAccess } from './mock_access.js';

export function createMockLink(container) {
  const $ = (id) => document.getElementById(id);
  let connected = true;
  const access = createMockAccess(message => {
    if (connected) link.onLine?.(JSON.stringify(message));
  });
  const link = {
    kind: 'mock', onLine: null, onStatus: null,
    get connected() { return connected; },
    connect() { connected = true; link.onStatus?.('connected'); },
    disconnect() { connected = false; link.onStatus?.('disconnected'); },
    send(line) {
      if (!connected) return;
      let message; try { message = JSON.parse(line); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'access') {
        if (message.action === 'lock') access.lock();
        else if (message.action === 'status') access.status();
        return; // 웹에서 unlock이나 PIN을 보내는 경로는 없다.
      }
      if (message.type !== 'set' || !access.allowed()) return;
      const board = boards[message.node];
      if (!board?.connected) { log('웹 → 보드: ' + line + '  (선 빠짐, 전달 안 됨)', 'warn'); return; }
      log('웹 → 보드: ' + line, 'to-board');
      setTimeout(() => board.receive(line), board.delay);
    },
  };
  const aPanel = document.createElement('div');
  aPanel.className = 'panel board';
  aPanel.innerHTML = '<h3>모의 A · 중앙</h3><p>브라우저 안의 가상 인증</p><button class="a-plug">A USB 끊기</button>';
  aPanel.querySelector('.a-plug').onclick = () => {
    if (connected) link.disconnect(); else link.connect();
    aPanel.querySelector('.a-plug').textContent = connected ? 'A USB 끊기' : 'A USB 연결';
  };
  container.appendChild(aPanel);
  setInterval(() => access.status(), 1000);

  function makeBoard(id, keyName) {
    const el = document.createElement('div');
    el.className = 'panel board';
    const joypad = id === 'JAZZ' ? `<div class="joypad" aria-label="곰 이동">
        <button type="button" class="joy up" data-x="0" data-y="100">▲</button>
        <button type="button" class="joy left" data-x="-100" data-y="0">◀</button>
        <button type="button" class="wave">손</button>
        <button type="button" class="joy right" data-x="100" data-y="0">▶</button>
        <button type="button" class="joy down" data-x="0" data-y="-100">▼</button>
      </div>
      <p style="font-size:12px;color:#ccc">방향키 걷기 · E 손 흔들기<br>가변저항은 눈의 양</p>` : '';
    el.innerHTML = `<h3>가상 보드 · ${id}</h3><div class="led"></div>
      <p>LED: <span class="lv">0</span>% <span class="ph" style="font-size:12px;color:#aaa"></span></p>
      <div class="knobRow"><div class="knob" title="드래그해서 돌리기 (휠도 됨)"></div>
        <div class="knobVal">${id === 'JAZZ' ? '눈 가변저항' : '가변저항'}<br><b class="kv">0</b> / 100</div></div>
      ${joypad}
      <button class="b">버튼 (${keyName})</button><button class="plug">선 뽑기</button>
      <p style="font-size:13px"><label><input type="checkbox" class="slow"> 느린 응답(1초)</label></p>`;
    container.appendChild(el);
    const q = (c) => el.querySelector(c);

    // 보드 펌웨어 흉내: 목표값(target)과 현재 PWM(level)을 따로 두고 20ms마다 한 걸음씩
    const b = {
      id, level: 0, target: 0, lastSeq: null, connected: true, delay: 80,
      knob: 0, lastSentKnob: 0, lastSentAt: 0, lastTurnAt: 0,
      heardByA: performance.now(),   // A가 이 보드에서 마지막으로 무언가 받은 시각
      receive(line) {
        let msg; try { msg = JSON.parse(line); } catch { return; }
        if (msg.type !== 'set' || msg.node !== id) return;      // 자기 ID가 아니면 무시
        const lv = msg.level;
        if (!Number.isInteger(lv) || lv < 0 || lv > 100) return;
        this.target = lv; this.lastSeq = msg.seq;
        this.sendState();
      },
      tick() {                                                  // 20ms마다 호출
        if (this.level === this.target) return;
        const step = 2;
        this.level += Math.sign(this.target - this.level) * Math.min(step, Math.abs(this.target - this.level));
        q('.lv').textContent = this.level; q('.led').style.opacity = 0.08 + 0.92 * this.level / 100;
        if (this.level === this.target) this.sendState();     // 도착하면 바로 done 보고 (1초 기다리지 않음)
      },
      sendState() {
        const phase = this.level === this.target ? 'done' : 'fading';
        q('.ph').textContent = phase === 'done' ? '' : `→ ${this.target}`;
        this.print({ type: 'state', node: id, seq: this.lastSeq, level: this.level, target: this.target, phase });
      },
      pressButton() { this.print({ type: 'input', node: id, event: 'step' }); },
      tag(uid = 'A1B2C3D4') { this.print({ type: 'input', node: id, event: 'tag', uid }); }, // 구형 B 태그 무시 시험용
      // 가변저항(B10K): 실제 보드에선 ADC 0~65535를 0~100으로 바꾼 값
      turnTo(v) {
        this.knob = Math.max(0, Math.min(100, Math.round(v)));
        this.lastTurnAt = performance.now();
        q('.knob').style.transform = `rotate(${-135 + this.knob * 2.7}deg)`;
        q('.kv').textContent = this.knob;
      },
      pollKnob(now) {
        if (this.knob === this.lastSentKnob) return;
        // 돌리는 중: 2 이상 바뀌었을 때만, 0.1초에 한 번까지 / 손을 멈추면(0.15초): 마지막 값을 꼭 보냄
        const settled = now - this.lastTurnAt > 150;
        if (!settled && Math.abs(this.knob - this.lastSentKnob) < 2) return;
        if (now - this.lastSentAt < 100) return;
        this.lastSentKnob = this.knob; this.lastSentAt = now;
        this.print({ type: 'input', node: id, event: 'dial', value: this.knob });
      },
      print(obj) {
        if (!this.connected) return;
        if (obj.type === 'state') this.heardByA = performance.now();
        const line = JSON.stringify(obj);
        setTimeout(() => { if (connected) link.onLine?.(line); }, 80);
      },
    };
    // 가변저항 돌리기: 드래그(원을 따라) 또는 마우스 휠
    const knobEl = q('.knob');
    let dragging = false;
    const angleTo = (e) => {
      const r = knobEl.getBoundingClientRect();
      let a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI;
      a = Math.max(-135, Math.min(135, a));
      b.turnTo((a + 135) / 2.7);
    };
    knobEl.addEventListener('pointerdown', (e) => { dragging = true; knobEl.setPointerCapture(e.pointerId); angleTo(e); });
    knobEl.addEventListener('pointermove', (e) => { if (dragging) angleTo(e); });
    knobEl.addEventListener('pointerup', () => { dragging = false; });
    knobEl.addEventListener('wheel', (e) => { e.preventDefault(); b.turnTo(b.knob + (e.deltaY < 0 ? 5 : -5)); }, { passive: false });
    b.turnTo(0);

    q('.b').addEventListener('click', () => b.pressButton());
    q('.plug').addEventListener('click', () => {
      b.connected = !b.connected;
      q('.plug').textContent = b.connected ? '선 뽑기' : '선 꽂기';
      q('.plug').classList.toggle('off', !b.connected);
      log(`[가상 보드 ${id}] ${b.connected ? '선 꽂음' : '선 뽑음'}`, 'note');
    });
    q('.slow').addEventListener('change', () => { b.delay = q('.slow').checked ? 1000 : 80; });
    // 상태 보고: 변하는 중엔 0.1초, 가만히 있을 땐 1초마다
    let lastReport = 0, lastLink = 0;
    setInterval(() => {
      const now = performance.now();
      b.tick();
      b.pollKnob(now);
      const busy = b.level !== b.target;
      if (now - lastReport >= (busy ? 100 : 1000)) { lastReport = now; b.sendState(); }
      // A 흉내: 1초마다 구역 연결 상태(link)를 웹에 알림. 보드 선이 빠져도 A→웹 USB는 살아 있어서 이건 계속 온다.
      if (now - lastLink >= 1000) {
        lastLink = now;
        const status = now - b.heardByA < 3000 ? 'online' : 'offline';
        setTimeout(() => { if (connected) link.onLine?.(JSON.stringify({ type: 'link', node: id, status, source: 'MOCK' })); }, 80);
      }
    }, 20);
    return b;
  }

  const boards = { JAZZ: makeBoard('JAZZ', '스페이스'), GARDEN: makeBoard('GARDEN', 'G 키') };
  window.mock = { ...boards, A: { tap: uid => access.tap(uid), key: key => access.key(key), link } };   // 시험용: 콘솔에서 mock.JAZZ.turnTo(80) 처럼 돌려 볼 수 있음
  makeReaderPanel(container, uid => access.tap(uid), 'mock', key => access.key(key));

  const stick = { x: 0, y: 0, kx: 0, ky: 0, lastSent: null, lastSentAt: 0 };
  const clampStick = (v) => Math.max(-100, Math.min(100, v));
  function publishJoy() {
    const v = { x: clampStick(stick.x + stick.kx), y: clampStick(stick.y + stick.ky) };
    const now = performance.now();
    const prev = stick.lastSent;
    const changed = !prev || prev.x !== v.x || prev.y !== v.y;
    if (!changed) {
      if ((v.x === 0 && v.y === 0) || now - stick.lastSentAt < 200) return;
    } else if (!prev && v.x === 0 && v.y === 0) {
      stick.lastSent = { x: 0, y: 0 };
      return;
    } else if (prev && now - stick.lastSentAt < 50 && !(v.x === 0 && v.y === 0)) {
      return;
    }
    stick.lastSent = { x: v.x, y: v.y };
    stick.lastSentAt = now;
    boards.JAZZ.print({ type: 'input', node: 'JAZZ', event: 'joy', x: v.x, y: v.y });
  }
  function holdPad(x, y) { stick.x = x; stick.y = y; publishJoy(); }
  const padRoot = typeof container.querySelector === 'function' ? container.querySelector('.joypad') : null;
  if (padRoot) {
    padRoot.querySelectorAll('.joy').forEach(button => {
      const on = (e) => { e.preventDefault(); holdPad(Number(button.dataset.x), Number(button.dataset.y)); };
      const off = () => holdPad(0, 0);
      button.addEventListener('pointerdown', on);
      button.addEventListener('pointerup', off);
      button.addEventListener('pointerleave', off);
    });
    padRoot.querySelector('.wave')?.addEventListener('click', () => {
      boards.JAZZ.print({ type: 'input', node: 'JAZZ', event: 'wave' });
    });
  }
  setInterval(publishJoy, 50);

  addEventListener('keydown', (e) => {
    if (e.repeat || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); boards.JAZZ.pressButton(); }
    if (e.code === 'KeyG') boards.GARDEN.pressButton();
    if (e.code === 'KeyE') { e.preventDefault(); boards.JAZZ.print({ type: 'input', node: 'JAZZ', event: 'wave' }); }
    const keyX = e.code === 'ArrowRight' || e.code === 'KeyD' ? 100 : e.code === 'ArrowLeft' || e.code === 'KeyA' ? -100 : null;
    const keyY = e.code === 'ArrowUp' || e.code === 'KeyW' ? 100 : e.code === 'ArrowDown' || e.code === 'KeyS' ? -100 : null;
    if (keyX === null && keyY === null) return;
    e.preventDefault();
    if (keyX !== null) stick.kx = keyX;
    if (keyY !== null) stick.ky = keyY;
    publishJoy();
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { if (stick.kx > 0) stick.kx = 0; }
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { if (stick.kx < 0) stick.kx = 0; }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') { if (stick.ky > 0) stick.ky = 0; }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') { if (stick.ky < 0) stick.ky = 0; }
    else return;
    publishJoy();
  });
  return link;
}

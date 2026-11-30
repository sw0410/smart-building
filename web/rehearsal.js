// 리허설 연결 (?rehearsal): 보드 없이 PC에서 진짜 코드(A gateway + B/C 공통 펌웨어)를 돌리는 rehearsal/run.py와 연결한다.
// serial.js·mock.js와 똑같은 모양의 link { send(line), onLine } 를 돌려주므로 control.js는 셋을 구분하지 않는다.
// 오른쪽 패널의 버튼·가변저항·선 뽑기·재부팅은 '가짜 하드웨어'만 움직이고, 판단은 전부 실제 보드 코드가 한다.
import { log } from './log.js';

export function createRehearsalLink(container, url = 'ws://localhost:8770') {
  let ws = null;
  const panels = {};
  const link = {
    onLine: null,
    onStatus: null,
    send(line) {
      if (!ws || ws.readyState !== 1) { log('웹 → A: ' + line + '  (리허설 허브 미연결)', 'warn'); return; }
      log('웹 → A: ' + line, 'to-board');
      ws.send(JSON.stringify({ kind: 'line', line }));
    },
  };
  const hw = (obj) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  // A 보드 칸 (재부팅만)
  const aPanel = document.createElement('div');
  aPanel.className = 'panel board';
  aPanel.innerHTML = `<h3>리허설 · A (중앙)</h3><p class="alive">-</p><button class="reboot">A 재부팅</button>`;
  aPanel.querySelector('.reboot').onclick = () => hw({ kind: 'reboot', role: 'A' });
  container.appendChild(aPanel);

  function makePanel(id, keyName, hasDial, hasRfid) {
    const el = document.createElement('div');
    el.className = 'panel board';
    el.innerHTML = `<h3>리허설 · ${id}</h3><div class="led"></div>
      <p>LED: <span class="lv">0</span>% <span class="alive" style="font-size:12px"></span></p>
      ${hasDial ? `<div class="knobRow"><div class="knob" title="드래그 또는 휠"></div>
        <div class="knobVal">가변저항<br><b class="kv">0</b> / 100</div></div>` : '<p style="font-size:12px;color:#888">가변저항 없음 (config DIAL_PIN=None)</p>'}
      <button class="b">버튼 (${keyName})</button><button class="plug">선 뽑기</button><button class="reboot">재부팅</button>
      ${hasRfid ? '<br><button class="tagbtn">태그 찍기 (T)</button> <button class="tagbtn2">모르는 태그</button>' : ''}`;
    container.appendChild(el);
    const q = (c) => el.querySelector(c);
    const press = (on) => hw({ kind: 'button', node: id, pressed: on });
    q('.b').addEventListener('pointerdown', () => press(true));
    q('.b').addEventListener('pointerup', () => press(false));
    q('.b').addEventListener('pointerleave', () => press(false));
    q('.plug').onclick = () => hw({ kind: 'wire', node: id, connected: q('.plug').textContent !== '선 뽑기' });
    q('.reboot').onclick = () => hw({ kind: 'reboot', role: id });
    // RC522에 태그를 잠깐 댔다 뗌 (판단은 펌웨어 rfid.py → A → 웹)
    if (hasRfid) {
      q('.tagbtn').onclick = () => hw({ kind: 'tag', node: id, uid: 'A1B2C3D4' });
      q('.tagbtn2').onclick = () => hw({ kind: 'tag', node: id, uid: '0E0F1011' });
    }
    const p = { el, q, knob: 0 };
    if (hasDial) {
      const knobEl = q('.knob');
      const turnTo = (v) => {
        p.knob = Math.max(0, Math.min(100, Math.round(v)));
        knobEl.style.transform = `rotate(${-135 + p.knob * 2.7}deg)`;
        q('.kv').textContent = p.knob;
        hw({ kind: 'dial', node: id, value: p.knob / 100 });
      };
      let dragging = false;
      const angleTo = (e) => {
        const r = knobEl.getBoundingClientRect();
        let a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI;
        turnTo((Math.max(-135, Math.min(135, a)) + 135) / 2.7);
      };
      knobEl.addEventListener('pointerdown', (e) => { dragging = true; knobEl.setPointerCapture(e.pointerId); angleTo(e); });
      knobEl.addEventListener('pointermove', (e) => { if (dragging) angleTo(e); });
      knobEl.addEventListener('pointerup', () => { dragging = false; });
      knobEl.addEventListener('wheel', (e) => { e.preventDefault(); turnTo(p.knob + (e.deltaY < 0 ? 5 : -5)); }, { passive: false });
      p.turnTo = turnTo;
      p.setKnob = (v) => { p.knob = v; knobEl.style.transform = `rotate(${-135 + v * 2.7}deg)`; q('.kv').textContent = v; };
    }
    p.press = press;
    return p;
  }

  function showBoards(m) {
    const keys = { JAZZ: '스페이스', GARDEN: 'G 키' };
    for (const [id, b] of Object.entries(m.boards)) {
      if (!panels[id]) {
        panels[id] = makePanel(id, keys[id] || id, b.dial, b.rfid);
        if (b.dial) panels[id].setKnob(Math.round(b.knob * 100));
      }
      const p = panels[id];
      p.q('.plug').textContent = b.wire ? '선 뽑기' : '선 꽂기';
      p.q('.plug').classList.toggle('off', !b.wire);
      p.q('.alive').textContent = b.alive ? '' : '(보드 꺼짐)';
      setLed(id, b.led);
    }
    aPanel.querySelector('.alive').textContent = m.a_alive ? 'A 동작 중' : 'A 꺼짐 (재부팅 중)';
  }
  function setLed(id, level) {
    const p = panels[id]; if (!p) return;
    p.q('.lv').textContent = level;
    p.q('.led').style.opacity = 0.08 + 0.92 * level / 100;
  }

  function connect() {
    ws = new WebSocket(url);
    ws.onopen = () => { log('리허설 허브 연결됨 (' + url + ')', 'note'); link.onStatus?.('connected'); };
    ws.onclose = () => { link.onStatus?.('disconnected'); setTimeout(connect, 2000); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.kind === 'line') link.onLine?.(m.line);
      else if (m.kind === 'led') setLed(m.node, m.level);
      else if (m.kind === 'boards') showBoards(m);
      else if (m.kind === 'log') log(m.text, 'warn');
    };
  }
  connect();

  // 키보드: 누르고 있는 동안 버튼이 눌린 상태 (펌웨어가 직접 떨림 방지·한 번 누름 판단)
  const KEY = { Space: 'JAZZ', KeyG: 'GARDEN' };
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyT' && !e.repeat && e.target.tagName !== 'INPUT') { hw({ kind: 'tag', node: 'JAZZ', uid: 'A1B2C3D4' }); return; }
    if (e.repeat || e.target.tagName === 'INPUT' || !KEY[e.code] || !panels[KEY[e.code]]) return;
    e.preventDefault(); panels[KEY[e.code]].press(true);
  });
  addEventListener('keyup', (e) => { if (KEY[e.code] && panels[KEY[e.code]]) panels[KEY[e.code]].press(false); });

  window.rehearsal = { panels, hw };   // 시험용
  return link;
}

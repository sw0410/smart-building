// 무대 모드: 빔프로젝터 시연용 관객 화면.
// 통신·인증 규칙(control.js)은 건드리지 않는다. 보드에서 온 줄을 엿보고, 곰 말풍선과 큰 알림만 띄운다.
// F = 무대 모드 켜기/끄기, Enter 또는 클릭 = 시작 표지 넘기기, Esc = 나가기.
// 글꼴 lib/fonts/jua-stage.woff2 는 자주 쓰는 한글 2,350자(KS X 1001)와 영문·숫자를 담았다. 문구를 바꿔도 대부분 그대로 보인다.
// (없는 글자는 기본 고딕으로 보일 뿐 동작에는 문제없다)

const ZONES_BY_MODE = {
  garden: { JAZZ: { board: 'B', icon: '🎄', name: '트리' }, GARDEN: { board: 'C', icon: '✨', name: '울타리 조명' } },
  building: { JAZZ: { board: 'B', icon: '🎷', name: '재즈바 조명' }, GARDEN: { board: 'C', icon: '🎄', name: '옥상 정원 조명' } },
};
let ZONE = ZONES_BY_MODE.garden;

const LINES = {
  waiting: '문 좀 열어 줄래? 🥺',
  idleOpen: '나를 트리까지 데려가 줘! 🎄',
  opened: '와, 문이 열렸다! 고마워! 🎉',
  locked: '앗, 문이 잠겼어. 비밀번호를 눌러 줘!',
  rejected: '음… 그건 아니야 🙅',
  needOpen: '먼저 정원 문을 열어야 해!',
  treeFull: '트리가 반짝반짝! 너무 예쁘다 ✨',
  treeOff: '어, 트리 불이 꺼졌어…',
  lightsUp: '정원이 환해졌어!',
  snowHeavy: '눈이다! 펑펑 내려 ☃️',
  snowLight: '눈이 살살 내리네 ❄️',
  snowStop: '눈이 그쳤네',
  walk: '가자! 🐾',
  wave: '안녕하세요! 👋',
  carol: '노래 나온다! 같이 흥얼흥얼 🎶',
  offline: '어? 보드 소식이 안 들려…',
};

const BEAR_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <circle cx="26" cy="38" r="17" fill="#9a6236"/><circle cx="26" cy="38" r="9" fill="#f2c9a0"/>
  <circle cx="94" cy="38" r="17" fill="#9a6236"/><circle cx="94" cy="38" r="9" fill="#f2c9a0"/>
  <circle cx="60" cy="66" r="44" fill="#a86c3c"/>
  <ellipse cx="60" cy="80" rx="22" ry="17" fill="#f6dcc0"/>
  <circle cx="44" cy="62" r="5.5" fill="#2b1a10"/><circle cx="76" cy="62" r="5.5" fill="#2b1a10"/>
  <circle cx="46" cy="60" r="1.8" fill="#fff"/><circle cx="78" cy="60" r="1.8" fill="#fff"/>
  <ellipse cx="60" cy="74" rx="7" ry="5" fill="#2b1a10"/>
  <path d="M53 84 q7 7 14 0" stroke="#2b1a10" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="32" cy="80" r="6" fill="#ff8f9c" opacity=".55"/><circle cx="88" cy="80" r="6" fill="#ff8f9c" opacity=".55"/>
  <path d="M22 34 Q58 -6 100 30 Q62 22 22 34 z" fill="#e2394a"/>
  <path d="M100 30 Q112 40 108 54" stroke="#e2394a" stroke-width="8" fill="none" stroke-linecap="round"/>
  <circle cx="108" cy="56" r="7" fill="#fff"/>
  <rect x="18" y="28" width="86" height="11" rx="5.5" fill="#fff" transform="rotate(-4 61 33)"/>
</svg>`;

export function createStageMode({ link, audio, control }) {
  const viewEl = document.getElementById('view');
  const make = (cls, html = '') => {
    const node = document.createElement('div');
    node.className = cls;
    node.innerHTML = html;
    return node;
  };

  const layer = make('stage-layer');
  const host = make('host', `<div class="host-bear">${BEAR_SVG}</div><div class="bubble"><span></span></div>`);
  const toasts = make('toasts');
  const badge = make('live-badge');
  const fx = make('fx');
  const cover = make('title-card', `
    <div class="tc-inner">
      <div class="tc-bear">${BEAR_SVG}</div>
      <p class="tc-eyebrow">MIYUNG · SOYUNG</p>
      <h2>미융소융 스마트 빌딩</h2>
      <p class="tc-sub">조이스틱으로 층을 오가며 조명을 켜고, 옥상에서 크리스마스 정원으로 들어가요</p>
      <div class="tc-boards">
        <span>🔑 A 보드 · 출입 인증</span><span>🎷 B 보드 · 재즈바 · 리모컨</span><span>🎄 C 보드 · 옥상 정원</span>
      </div>
      <p class="tc-go">Enter 를 누르면 시작해요 ▶</p>
    </div>`);
  cover.hidden = true;
  layer.append(fx, host, toasts, badge, cover);
  viewEl.appendChild(layer);

  const bubbleText = host.querySelector('.bubble span');
  const bubble = host.querySelector('.bubble');

  // ───────── 곰 말풍선 ─────────
  let allowed = null;
  let idleTimer = null;
  function idleLine() { return allowed ? LINES.idleOpen : LINES.waiting; }
  function say(text, hold = 4200) {
    bubbleText.textContent = text;
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    host.classList.remove('hop'); void host.offsetWidth; host.classList.add('hop');
    clearTimeout(idleTimer);
    if (hold) idleTimer = setTimeout(() => say(idleLine(), 0), hold);
  }

  // ───────── 큰 알림 (같은 key면 고쳐 쓴다) ─────────
  const live = new Map();
  function toast(key, { icon, title, sub = '', route = '', tone = '' }) {
    let item = live.get(key);
    if (!item) {
      const node = make('toast ' + tone, `<div class="t-icon"></div><div class="t-body"><b></b><small></small></div><em class="t-route"></em>`);
      toasts.prepend(node);
      item = { node, timer: null };
      live.set(key, item);
      while (toasts.childElementCount > 3) {
        const last = toasts.lastElementChild;
        for (const [k, v] of live) if (v.node === last) live.delete(k);
        last.remove();
      }
    } else {
      item.node.className = 'toast ' + tone;
      item.node.classList.remove('bump'); void item.node.offsetWidth; item.node.classList.add('bump');
    }
    item.node.querySelector('.t-icon').textContent = icon;
    item.node.querySelector('b').textContent = title;
    item.node.querySelector('small').textContent = sub;
    const route_ = item.node.querySelector('.t-route');
    route_.textContent = route;
    route_.hidden = !route;
    clearTimeout(item.timer);
    item.timer = setTimeout(() => {
      item.node.classList.add('out');
      setTimeout(() => { item.node.remove(); if (live.get(key) === item) live.delete(key); }, 350);
    }, 2800);
  }

  // ───────── 반짝이 ─────────
  function burst(kind, x = 50, y = 42) {
    const colors = kind === 'confetti' ? ['#ff6b7a', '#ffd86b', '#7fd9b5', '#8cc8ff', '#fff6e6'] : ['#fff4c2', '#ffd86b', '#ffffff'];
    const count = kind === 'confetti' ? 46 : 22;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      p.className = kind;
      const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 22;
      p.style.left = x + '%';
      p.style.top = y + '%';
      p.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'cqw');
      p.style.setProperty('--dy', (Math.sin(a) * d * 0.7 + (kind === 'confetti' ? 8 : 0)).toFixed(1) + 'cqw');
      p.style.setProperty('--r', Math.round(Math.random() * 540 - 270) + 'deg');
      p.style.color = p.style.background = colors[i % colors.length];
      if (kind === 'stars') { p.textContent = '✦'; p.style.background = 'none'; }
      fx.appendChild(p);
      setTimeout(() => p.remove(), 1700);
    }
  }

  // ───────── 실물 연결 표시 ─────────
  const heard = { JAZZ: 0, GARDEN: 0 };
  const wasOnline = { JAZZ: null, GARDEN: null };
  function renderBadge() {
    const now = Date.now();
    const kind = link.kind === 'mock' ? '🧪 모의 장치' : link.kind === 'rehearsal' ? '🧪 리허설' : '🔌 실물 보드';
    const dots = Object.entries(ZONE).map(([id, z]) => {
      const on = now - heard[id] < 3000;
      return `<span class="${on ? 'on' : 'off'}">${z.board}</span>`;
    }).join('');
    badge.innerHTML = `<span class="lb-kind">${kind}</span>${dots}`;
  }
  setInterval(renderBadge, 500);
  renderBadge();

  // ───────── 보드 메시지 엿보기 ─────────
  const lastDone = {};
  let mode = 'garden';
  let lastReject = '', snowLevel = 0, joyIdleAt = 0, joyMoving = false;
  function onLine(line) {
    let msg; try { msg = JSON.parse(line); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'access') {
      const now = msg.status === 'unlocked';
      if (allowed !== null && now !== allowed) {
        if (now) {
          toast('door', { icon: '🔓', title: '정원 문이 열렸어요!', sub: msg.method === 'pin' ? '비밀번호 확인' : '등록된 카드 확인', route: msg.method === 'pin' ? 'A 보드 키패드 → 웹' : 'A 보드 RFID → 웹', tone: 'good' });
          burst('confetti', 50, 38);
          allowed = now; say(LINES.opened);
        } else {
          toast('door', { icon: '🔒', title: '정원 문이 잠겼어요', sub: '비밀번호 → * 로 다시 열 수 있어요', route: 'A 보드 → 웹', tone: 'warn' });
          allowed = now; say(LINES.locked);
        }
      }
      const rejectKey = msg.reason === 'unregistered' ? 'x' + (msg.uid || '')
        : msg.reason === 'pin_invalid' ? 'p' + msg.attempts_left
        : msg.reason === 'pin_locked_out' ? 'L' : '';
      if (rejectKey && rejectKey !== lastReject) {
        if (msg.reason === 'unregistered') toast('reject', { icon: '🙅', title: '등록되지 않은 카드예요', sub: msg.uid ? 'UID ' + msg.uid : '', route: 'A 보드 RFID → 웹', tone: 'warn' });
        else if (msg.reason === 'pin_invalid') toast('reject', { icon: '🙅', title: '비밀번호가 틀렸어요', sub: '남은 기회 ' + msg.attempts_left + '번', route: 'A 보드 키패드 → 웹', tone: 'warn' });
        else toast('reject', { icon: '⏳', title: '30초 동안 입력이 막혔어요', sub: '3번 틀렸어요', route: 'A 보드 키패드 → 웹', tone: 'warn' });
        say(LINES.rejected);
      }
      lastReject = rejectKey;
      if (allowed === null) { allowed = now; say(idleLine(), 0); }
      return;
    }

    const z = ZONE[msg.node];
    if (!z) return;
    if (mode === 'building' && msg.type === 'input') return;   // 빌딩 화면은 building.js가 알림을 띄운다

    if (msg.type === 'state') {
      heard[msg.node] = Date.now();
      if (wasOnline[msg.node] === false) toast('link-' + msg.node, { icon: '🔌', title: `${z.board} 보드 다시 연결!`, route: `${z.board} → A → 웹`, tone: 'good' });
      wasOnline[msg.node] = true;
      if (msg.phase !== 'done') return;
      const prev = lastDone[msg.node];
      lastDone[msg.node] = msg.level;
      if (prev === undefined || prev === msg.level) return;
      const up = msg.level > prev;
      toast('lv-' + msg.node, {
        icon: z.icon, title: `${z.name} ${msg.level}%`,
        sub: msg.level === 0 ? '불이 꺼졌어요' : up ? '더 밝게! 실물 LED도 같이' : '조금 어둡게',
        route: `웹 → A → ${z.board} 보드 LED`, tone: up ? 'good' : '',
      });
      if (up) burst('stars', msg.node === 'JAZZ' ? 50 : 50, 30);
      if (msg.node === 'JAZZ') say(msg.level === 100 ? LINES.treeFull : msg.level === 0 ? LINES.treeOff : `트리 ${msg.level}%! 반짝반짝`);
      else say(msg.level === 0 ? '울타리 불이 꺼졌어' : LINES.lightsUp);
      return;
    }
    if (msg.type === 'link' && msg.status === 'offline') {
      if (wasOnline[msg.node]) {
        toast('link-' + msg.node, { icon: '⚠️', title: `${z.board} 보드 소식이 없어요`, sub: '선 연결을 확인해 주세요', route: `${z.board} → A`, tone: 'warn' });
        say(LINES.offline);
      }
      wasOnline[msg.node] = false;
      return;
    }
    if (msg.type !== 'input') return;

    if (msg.event === 'step') {
      if (!control.canOperate()) {
        toast('step-' + msg.node, { icon: '🔒', title: `${z.board} 보드 버튼`, sub: '문이 잠겨 있어서 아직 못 켜요', route: `${z.board} → A (잠김)`, tone: 'warn' });
        say(LINES.needOpen);
      } else {
        toast('step-' + msg.node, { icon: '👆', title: `${z.board} 보드 버튼 꾹!`, sub: `${z.name} 밝기를 한 단계 바꿔요`, route: `${z.board} → A → 웹` });
      }
    } else if (msg.event === 'dial' && msg.node === 'JAZZ' && Number.isInteger(msg.value)) {
      const v = msg.value;
      if (!control.canOperate()) {
        toast('snow', { icon: '🔒', title: '눈 손잡이', sub: '문이 잠겨 있어서 아직 못 바꿔요', route: 'B → A (잠김)', tone: 'warn' });
        return;
      }
      toast('snow', { icon: '❄️', title: `눈 ${v}`, sub: v === 0 ? '눈이 그쳤어요' : v < 50 ? '살살 내려요' : '펑펑 내려요!', route: 'B 가변저항 → A → 웹' });
      if (v >= 60 && snowLevel < 60) say(LINES.snowHeavy);
      else if (v > 0 && snowLevel === 0) say(LINES.snowLight);
      else if (v === 0 && snowLevel > 0) say(LINES.snowStop);
      snowLevel = v;
    } else if (msg.event === 'joy') {
      const moving = msg.x !== 0 || msg.y !== 0;
      if (moving && !joyMoving && Date.now() - joyIdleAt > 2500) {
        toast('joy', { icon: '🕹️', title: '조이스틱으로 곰 이동', route: 'B 조이스틱 → A → 웹' });
        say(LINES.walk, 2500);
      }
      if (!moving && joyMoving) joyIdleAt = Date.now();
      joyMoving = moving;
    } else if (msg.event === 'wave') {
      toast('wave', { icon: '👋', title: '곰이 인사해요', sub: '조이스틱을 꾹 눌렀어요', route: 'B 조이스틱 → A → 웹' });
      say(LINES.wave, 3000);
    }
  }

  // 캐럴: 버튼과 곡이 바뀔 때
  const prevTitle = audio.onTitle;
  audio.onTitle = (title) => {
    prevTitle?.(title);
    if (audio.on) toast('carol', { icon: '🎶', title, sub: '캐럴이 흘러요' });
  };
  document.getElementById('sound').addEventListener('click', () => setTimeout(() => {
    if (audio.on) { toast('carol', { icon: '🎶', title: audio.title, sub: '캐럴 시작!', tone: 'good' }); say(LINES.carol); }
    else toast('carol', { icon: '🔈', title: '캐럴 멈춤' });
  }, 0));

  // ───────── 켜고 끄기 ─────────
  const body = document.body;
  function enter() {
    body.classList.add('stage-mode');
    cover.hidden = false;
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function leave() {
    body.classList.remove('stage-mode');
    cover.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
  const startShow = () => { cover.hidden = true; say(idleLine(), 0); };
  cover.addEventListener('click', startShow);
  document.getElementById('stageBtn')?.addEventListener('click', enter);
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
    if (e.code === 'KeyF') { e.preventDefault(); body.classList.contains('stage-mode') ? leave() : enter(); }
    else if (e.code === 'Escape' && body.classList.contains('stage-mode')) leave();
    else if (e.code === 'Enter' && !cover.hidden) { e.preventDefault(); startShow(); }
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && body.classList.contains('stage-mode')) leave();
  });

  say(LINES.waiting, 0);
  function setMode(next) {
    mode = next === 'building' ? 'building' : 'garden';
    ZONE = ZONES_BY_MODE[mode];
    if (mode === 'garden') say(idleLine(), 0);
  }
  return { onLine, enter, leave, say, toast, setMode };
}

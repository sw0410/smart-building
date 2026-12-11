// 빌딩 관제 화면: 조이스틱으로 층·구역을 고르고, B 버튼·가변저항이 고른 구역에 작동한다.
// 실물 구역(재즈바=B, 옥상 정원=C)은 control.js의 같은 규칙(setLevel)으로만 바꾼다.
// 가상 구역(거실·부엌)은 웹 안에서만 바뀐다. 옥상에서 조이스틱을 누르면 크리스마스 정원으로 들어간다.
import { createBuildingScene } from './scene.js';
import { log } from '../log.js';

export const FLOORS = [
  { key: 'RF', label: '옥상', zones: ['GARDEN'] },
  { key: '2F', label: '2층 · 집', zones: ['LIVING', 'KITCHEN'] },
  { key: '1F', label: '1층', zones: ['JAZZ'] },
];
export const INFO = {
  JAZZ:    { name: '재즈바', floor: '1F', where: '1층', board: 'B', physical: true, feature: 'music', featName: '음악 소리', icon: '🎷', featIcon: '🔊' },
  LIVING:  { name: '거실', floor: '2F', where: '2층', physical: false, feature: 'curtain', featName: '커튼', icon: '🛋️', featIcon: '🪟' },
  KITCHEN: { name: '부엌', floor: '2F', where: '2층', physical: false, feature: 'fan', featName: '환기팬', icon: '🍳', featIcon: '🌀' },
  GARDEN:  { name: '옥상 정원', floor: 'RF', where: '옥상', board: 'C', physical: true, feature: 'snow', featName: '눈', icon: '🎄', featIcon: '❄️' },
};
const STEPS = [0, 25, 50, 75, 100];
const ON = 60, OFF = 30;      // 조이스틱: 60 넘게 밀면 한 칸, 30 아래로 돌아와야 다음 칸

export function createBuildingMode({ container, control, garden, audio, stage }) {
  const $ = (id) => document.getElementById(id);
  const view = createBuildingScene(container);

  let mode = 'building';
  let selected = 'JAZZ';
  const lastOnFloor = { RF: 'GARDEN', '2F': 'LIVING', '1F': 'JAZZ' };
  const virtual = { LIVING: 0, KITCHEN: 0 };
  const feat = { music: Number($('carolVol')?.value ?? 80), curtain: 0, fan: 0 };
  const latch = { x: 0, y: 0 };
  let entering = false;

  // ───── 화면 위 관제판 ─────
  const hud = document.createElement('div');
  hud.className = 'bld-hud';
  hud.innerHTML = `
    <div class="bh-title"><span class="bh-live"></span>SMART BUILDING <b>관제</b><small class="bh-clock"></small></div>
    <div class="bh-floors">${FLOORS.map(f => `
      <div class="bh-floor" data-floor="${f.key}">
        <span class="bh-fl">${f.key}</span>
        <div class="bh-cells">${f.zones.map(id => `
          <div class="bh-zone" data-id="${id}">
            <div class="bz-top"><span class="bz-ico">${INFO[id].icon}</span><b>${INFO[id].name}</b><i class="bz-src"></i></div>
            <div class="bz-bar"><span></span></div>
            <div class="bz-meta"><span class="bz-lv"></span><span class="bz-feat"></span></div>
          </div>`).join('')}
        </div>
      </div>`).join('')}
    </div>
    <div class="bh-card">
      <div class="bc-head"><span class="bc-ico"></span><span class="bc-where"></span><b class="bc-name"></b><span class="bc-src"></span></div>
      <div class="bc-stats">
        <div><small>조명</small><b class="bc-lv"></b></div>
        <div><small class="bc-fn"></small><b class="bc-fv"></b></div>
      </div>
      <div class="bc-keys">
        <span><kbd>🕹 ↑↓</kbd> 층</span><span><kbd>🕹 ←→</kbd> 구역</span>
        <span><kbd>🔘 B 버튼</kbd> 조명</span><span><kbd>🎛 손잡이</kbd> <em class="bc-dial"></em></span>
        <span class="bc-press"><kbd>🕹 꾹</kbd> <em></em></span>
      </div>
      <div class="bc-lock">🔒 A 보드에 카드를 찍어 출입 인증을 해 주세요</div>
    </div>
    <div class="bh-warp"></div>`;
  container.appendChild(hud);
  const q = (sel) => hud.querySelector(sel);
  setInterval(() => {
    const d = new Date();
    q('.bh-clock').textContent = d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }, 1000);
  hud.querySelectorAll('.bh-zone').forEach(el => el.addEventListener('click', () => select(el.dataset.id, 'click')));

  const levelOf = (id) => INFO[id].physical ? (control.zone(id)?.level ?? 0) : virtual[id];
  const featOf = (id) => id === 'GARDEN' ? control.snow() : feat[INFO[id].feature];

  function render() {
    const open = control.canOperate();
    for (const id of Object.keys(INFO)) {
      const info = INFO[id];
      const z = info.physical ? control.zone(id) : { level: virtual[id], online: true, busy: false };
      view.setZone(id, { level: z.level, online: z.online, busy: z.busy });
      const el = hud.querySelector(`.bh-zone[data-id="${id}"]`);
      el.classList.toggle('sel', id === selected);
      el.classList.toggle('off', info.physical && !z.online);
      el.querySelector('.bz-bar span').style.width = (info.physical && !z.online ? 0 : z.level) + '%';
      el.querySelector('.bz-lv').textContent = info.physical && !z.online ? '확인 불가' : `💡 ${z.level}%`;
      el.querySelector('.bz-feat').textContent = `${info.featIcon} ${featOf(id)}`;
      const src = el.querySelector('.bz-src');
      src.textContent = info.physical ? `${info.board} 보드` : '가상';
      src.className = 'bz-src ' + (info.physical ? (z.online ? 'live' : 'dead') : 'virt');
    }
    hud.querySelectorAll('.bh-floor').forEach(f => f.classList.toggle('sel', f.dataset.floor === INFO[selected].floor));
    view.setFeature('music', audio?.on ? feat.music : feat.music * 0.35);
    view.setFeature('curtain', feat.curtain);
    view.setFeature('fan', feat.fan);
    view.setFeature('snow', control.snow());
    const info = INFO[selected];
    const z = info.physical ? control.zone(selected) : { level: virtual[selected], online: true, busy: false };
    q('.bc-ico').textContent = info.icon;
    q('.bc-where').textContent = info.where;
    q('.bc-name').textContent = info.name;
    const srcEl = q('.bc-src');
    srcEl.textContent = info.physical ? (z.online ? `실물 ${info.board} 보드 LED` : `${info.board} 보드 확인 불가`) : '가상 구역 · 화면만';
    srcEl.className = 'bc-src ' + (info.physical ? (z.online ? 'live' : 'dead') : 'virt');
    q('.bc-lv').textContent = info.physical && !z.online ? '—' : `${z.busy ? z.goal : z.level}%`;
    q('.bc-fn').textContent = info.featName;
    q('.bc-fv').textContent = `${featOf(selected)}${selected === 'JAZZ' && !audio?.on ? ' (캐럴 꺼짐)' : ''}`;
    q('.bc-dial').textContent = info.featName;
    q('.bc-press em').textContent = selected === 'GARDEN' ? '정원으로 들어가기 🎄' : (view.isCloseUp() ? '전체 보기' : '확대');
    q('.bh-card').classList.toggle('locked', !open);
  }
  control.onRender(render);

  // ───── 고르기 · 조작 ─────
  function select(id, why) {
    if (!INFO[id]) return;
    selected = id;
    lastOnFloor[INFO[id].floor] = id;
    view.select(id);
    if (INFO[id].physical) control.select(id);
    render();
    if (why === 'joy') stage.toast('nav', { icon: '🕹️', title: `${INFO[id].where} ${INFO[id].name}`, sub: '조이스틱으로 골랐어요', route: 'B 조이스틱 → A → 웹' });
  }
  function moveFloor(d) {
    const i = FLOORS.findIndex(f => f.key === INFO[selected].floor);
    const next = Math.max(0, Math.min(FLOORS.length - 1, i - d));   // 위로 = 배열 앞쪽
    if (next === i) { stage.toast('nav', { icon: '🕹️', title: d > 0 ? '맨 위층이에요' : '맨 아래층이에요', route: 'B 조이스틱' }); return; }
    select(lastOnFloor[FLOORS[next].key], 'joy');
  }
  function moveZone(d) {
    const list = FLOORS.find(f => f.key === INFO[selected].floor).zones;
    if (list.length < 2) return;
    const i = list.indexOf(selected);
    select(list[(i + d + list.length) % list.length], 'joy');
  }
  function press() {
    if (selected === 'GARDEN') { enterGarden(); return; }
    view.setCloseUp(!view.isCloseUp());
    render();
    stage.toast('nav', { icon: '🔍', title: view.isCloseUp() ? `${INFO[selected].name} 확대` : '건물 전체 보기', route: 'B 조이스틱 꾹 → A → 웹' });
  }
  function step() {
    const info = INFO[selected];
    if (info.physical) {
      control.stepZone(selected);
      stage.toast('step', { icon: '🔘', title: `B 버튼 → ${info.name} 조명`, sub: info.board === 'C' ? '다른 보드(C)의 LED를 켜요!' : '실물 LED가 같이 바뀌어요',
        route: `B → A → 웹 → A → ${info.board} LED`, tone: info.board === 'C' ? 'good' : '' });
    } else {
      virtual[selected] = STEPS.find(v => v > virtual[selected]) ?? 0;
      log(`  가상 구역 ${selected} → ${virtual[selected]} (B 버튼)`, 'note');
      render();
      stage.toast('step', { icon: info.icon, title: `${info.name} 조명 ${virtual[selected]}%`, sub: '가상 구역이라 화면만 바뀌어요', route: 'B 버튼 → A → 웹' });
    }
  }
  function dial(v) {
    const info = INFO[selected];
    if (selected === 'GARDEN') control.setSnow(v);
    else if (selected === 'JAZZ') {
      feat.music = v;
      audio?.setVolume(v / 100);
      if ($('carolVol')) { $('carolVol').value = String(v); $('carolVolVal').textContent = String(v); }
    } else feat[info.feature] = v;
    render();
    const words = { music: audio?.on ? '재즈바 음악 크기' : '캐럴을 켜면 소리가 나요', curtain: v === 0 ? '커튼 닫힘' : v === 100 ? '커튼 활짝' : '커튼 여는 중',
      fan: v === 0 ? '팬 멈춤' : '팬이 돌아가요', snow: v === 0 ? '눈 그침' : '옥상에 눈이 와요' };
    stage.toast('dial', { icon: info.featIcon, title: `${info.featName} ${v}`, sub: words[info.feature], route: 'B 가변저항 → A → 웹' });
  }
  function joy(x, y) {
    if (!latch.y && y >= ON) { latch.y = 1; moveFloor(+1); }
    else if (!latch.y && y <= -ON) { latch.y = -1; moveFloor(-1); }
    else if (latch.y && Math.abs(y) < OFF) latch.y = 0;
    if (!latch.x && x >= ON) { latch.x = 1; moveZone(+1); }
    else if (!latch.x && x <= -ON) { latch.x = -1; moveZone(-1); }
    else if (latch.x && Math.abs(x) < OFF) latch.x = 0;
  }

  // control.js가 보드 입력을 넘겨준다 (빌딩 화면일 때만 가로챈다)
  control.setRouter((msg, line) => {
    if (mode !== 'building' || msg.node !== 'JAZZ') return false;
    if (msg.event === 'joy') {
      const { x, y } = msg;
      if (!Number.isInteger(x) || !Number.isInteger(y) || Math.abs(x) > 100 || Math.abs(y) > 100) return true;
      joy(x, y);
      return true;
    }
    log('보드 → 웹: ' + line, 'to-web');
    if (msg.event === 'wave') { press(); return true; }
    if (msg.event === 'step') { step(); return true; }
    if (msg.event === 'dial') {
      if (Number.isInteger(msg.value) && msg.value >= 0 && msg.value <= 100) dial(msg.value);
      return true;
    }
    return false;
  });

  // ───── 화면 바꾸기 ─────
  function setMode(next) {
    mode = next;
    entering = false;
    document.body.classList.toggle('mode-building', mode === 'building');
    document.body.classList.toggle('mode-garden', mode === 'garden');
    view.setActive(mode === 'building');
    garden.setActive(mode === 'garden');
    stage.setMode(mode);
    $('modeBld')?.classList.toggle('on', mode === 'building');
    $('modeGdn')?.classList.toggle('on', mode === 'garden');
    const names = mode === 'building' ? { JAZZ: '1F 재즈바', GARDEN: '옥상 정원' } : { JAZZ: '트리 조명', GARDEN: '울타리·가로등' };
    for (const [id, name] of Object.entries(names)) {
      const chip = $('chip-' + id);
      if (chip) chip.innerHTML = `<span class="dot"></span>${name}`;
    }
    latch.x = latch.y = 0;
    control.select(mode === 'building' && INFO[selected].physical ? selected : 'JAZZ');
  }
  function enterGarden() {
    if (entering || mode !== 'building') return;
    entering = true;
    stage.toast('nav', { icon: '🎄', title: '옥상 크리스마스 정원으로!', route: 'B 조이스틱 꾹 → A → 웹', tone: 'good' });
    hud.classList.add('warping');
    view.diveToRoof(() => {
      setMode('garden');
      setTimeout(() => hud.classList.remove('warping'), 50);
      stage.say('어서 와! 옥상 크리스마스 정원이야 🎄', 5000);
    });
  }
  function backToBuilding() {
    if (mode === 'building') return;
    setMode('building');
    view.resetView();
    stage.toast('nav', { icon: '🏢', title: '빌딩 관제로 돌아왔어요' });
  }
  $('modeBld')?.addEventListener('click', backToBuilding);
  $('modeGdn')?.addEventListener('click', () => { if (mode === 'building') { select('GARDEN'); enterGarden(); } });
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
    if (e.code === 'Digit1' || e.code === 'Backspace') { e.preventDefault(); backToBuilding(); }
    else if (e.code === 'Digit2') { e.preventDefault(); if (mode === 'building') { select('GARDEN'); enterGarden(); } }
    else if (e.code === 'KeyR' && mode === 'building') view.resetView();
  });
  // 마우스로도 구역 고르기 (드래그는 회전)
  let downAt = null;
  view.canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  view.canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const id = view.pickAt(e.clientX, e.clientY);
    if (id) select(id, 'click');
  });
  $('carolVol')?.addEventListener('input', () => { feat.music = Number($('carolVol').value); render(); });
  $('resetView')?.addEventListener('click', () => { if (mode === 'building') view.resetView(); });
  $('sound')?.addEventListener('click', () => setTimeout(render, 0));

  setMode('building');
  select('JAZZ');
  return { setMode, enterGarden, backToBuilding, mode: () => mode, select, stats: () => view.stats() };
}

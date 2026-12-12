// 관제 로직: 구역 상태, 조작판, 보드 메시지 처리.
// 규칙(shared/protocol.md): 밝기는 웹이 정해 set으로 보낸다 / 실물은 state(phase=done)를 받아야 완료 /
// 3초 무수신이면 확인 불가 / 다시 연결되면 보드 값부터 맞추고 지난 명령은 재생하지 않는다.
import { SPACES, START, byId } from './spaces.js';
import { createAccessGate } from './access.js';
import { log } from './log.js';
import { stageMarkup } from './stage_readout.js';

export function startControl({ link, view, audio }) {
  const $ = (id) => document.getElementById(id);

  const zones = {};
  for (const s of SPACES) {
    zones[s.id] = { level: START[s.id] ?? 0, online: !s.physical, lastHeard: 0,
                    pending: false, pendingSeq: null, target: null,
                    boardTarget: null, phase: null }; // 보드가 보고한 목표와 단계
  }
  // 적용 중인가: 웹이 보낸 명령을 기다리는 중이거나, 보드가 아직 페이드 중이라고 보고함
  const access = createAccessGate({ send: line => link.send(line), onChange: state => {
    if (!state.allowed) {
      editing = false;
      for (const z of Object.values(zones)) { z.pending = false; z.pendingSeq = null; z.target = null; }
    }
    renderAll();
  } });
  const busy = (z) => z.pending || (z.online && z.phase === 'fading');
  const goalOf = (z) => (z.pending ? z.target : z.boardTarget ?? z.level);

  // ───────── 선택 ─────────
  let selected = 'JAZZ';
  let downAt = null;
  view.canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  view.canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;   // 드래그(회전)는 클릭 아님
    const id = view.pickAt(e.clientX, e.clientY);
    if (id) select(id);
  });
  function select(id) { selected = id; editing = false; renderAll(); }
  for (const s of [...SPACES].reverse()) {
    const c = document.createElement('button');
    c.className = 'chip'; c.id = 'chip-' + s.id;
    c.innerHTML = `<span class="dot"></span>${s.floor === 'RF' || s.floor === 'GD' ? '' : s.floor + 'F '}${s.name}`;
    c.onclick = () => select(s.id);
    $('chips').appendChild(c);
  }

  let editing = false;   // 슬라이더를 끌고 있는 동안에는 값을 덮어쓰지 않음
  function renderZone(s) {
    const z = zones[s.id];
    const sel = s.id === selected;
    view.setZone(s.id, { level: z.level, online: z.online, selected: sel, pending: busy(z), target: goalOf(z) });
    audio?.setZone(s.id, { level: z.level, online: z.online && access.allowed() });          // 조명이 켜진 만큼 음악 볼륨
    view.setLock?.(s.id, s.lock ? (access.allowed() ? 'open' : 'locked') : null);
    const chip = $('chip-' + s.id);
    chip.classList.toggle('sel', sel);
    const dot = chip.querySelector('.dot');
    dot.style.background = !z.online ? '#a55' : `rgba(255,200,96,${0.15 + 0.85 * z.level / 100})`;
    dot.classList.toggle('pend', busy(z));
  }
  function renderInfo() {
    const s = byId(selected), z = zones[selected];
    const where = s.floor === 'RF' ? '옥상' : s.floor === 'GD' ? '정원' : s.floor + '층';
    let st;
    if (!s.physical) st = '<span class="tag virt">웹이 관리</span>';
    else if (!z.online) st = '<span class="tag unknown">확인 불가</span>';
    else if (busy(z)) st = `<span class="tag pend">적용 중 → 목표 ${goalOf(z)}</span>`;
    else st = '<span class="tag ok">적용 완료</span>';
    const lv = s.physical && !z.online ? (z.lastHeard ? z.level + ' (마지막 확인값)' : '—') : z.level;
    const lockTag = s.lock ? (access.allowed()
      ? ' <span class="tag ok">전체 조작 허용 · 문 열림</span>'
      : ' <span class="tag unknown">전체 조작 잠김 · 문 닫힘</span>') : '';
    $('info').innerHTML = `<b>${s.name}</b> · ${where} · ${s.physical ? '실물 연동' : '가상 구역'} ${st}${lockTag}<br>확인된 밝기: ${lv}`;

    const sc = scope();
    const locked = !access.allowed() || (sc === 'zone' && s.physical && !z.online);   // 여러 구역 조작은 잠그지 않고, 확인 불가 구역만 건너뜀
    $('ctl').classList.toggle('locked', locked);
    $('rng').disabled = locked;
    $('alloff').disabled = !access.allowed();
    document.querySelectorAll('input[name=scope]').forEach(r => r.disabled = !access.allowed());
    document.querySelectorAll('#ctl button[data-lv]').forEach(b => b.disabled = locked);
    if (!editing) {
      const v = busy(z) ? goalOf(z) : z.level;
      $('rng').value = v; $('rngVal').textContent = v;
    }
    if (!access.allowed()) {
      $('ctlNote').textContent = 'A의 키패드로 비밀번호를 눌러 정원 문을 열어 주세요. 층 이동은 잠긴 상태에서도 됩니다.';
    } else if (sc !== 'zone') {
      const names = targetsOf(sc).map(id => byId(id).name).join(', ');
      $('ctlNote').textContent = `대상: ${sc === 'floor' ? where + ' 전체' : '정원 전체'} (${names}) · 실물 구역에만 명령이 나가고, 확인 불가 구역은 건너뜁니다.`;
    } else {
      $('ctlNote').textContent = locked ? '보드 소식이 없어 조작을 잠갔습니다. 연결되면 보드 값부터 다시 맞춥니다.'
        : s.physical ? '실물 구역: 보드가 적용을 보고해야 화면이 바뀝니다.'
        : '가상 구역: 보드 명령 없이 화면만 바뀝니다.';
    }
  }
  function scope() { return document.querySelector('input[name=scope]:checked').value; }
  function targetsOf(sc) {
    if (sc === 'zone') return [selected];
    if (sc === 'floor') return SPACES.filter(s => s.floor === byId(selected).floor).map(s => s.id);
    return SPACES.map(s => s.id);
  }
  function renderAccess() {
    const state = access.snapshot();
    const simulation = link.kind === 'mock' ? '모의 인증 · 실제 보드 아님'
      : link.kind === 'rehearsal' ? '리허설 인증 · 실물 리더 아님' : 'A 보드 · 키패드';
    $('accessMode').textContent = simulation;
    $('accessStatus').textContent = state.allowed ? '전체 조작 허용' : '전체 조작 잠김';
    $('accessStatus').className = 'tag ' + (state.allowed ? 'ok' : 'unknown');
    $('accessPanel').classList.toggle('authorized', state.allowed);
    $('accessRemaining').textContent = state.allowed
      ? (state.remaining_ms === 0
        ? `${state.method === 'pin' ? '비밀번호' : '카드'} 인증 · 자동 재잠금 없음 · 키패드 # 또는 다시 잠금 버튼으로 잠가요.`
        : `남은 시간 ${Math.ceil(state.remaining_ms / 1000)}초 · ${state.method === 'pin' ? '비밀번호' : '카드'} 인증`) : '';
    const hints = {
      unconfigured: '등록된 카드가 없어요. 키패드로 비밀번호 → * 를 눌러 열어 주세요.',
      unregistered: '등록되지 않은 카드예요. 키패드로 비밀번호 → * 를 눌러 열어 주세요.',
      reader_error: '카드 리더를 확인할 수 없어요. 키패드 비밀번호로 열 수 있어요.',
      expired: '허용 시간이 끝났어요. 비밀번호를 다시 눌러 주세요.',
      pin_granted: '비밀번호 확인! 모든 구역을 조작할 수 있어요. # 를 누르면 다시 잠겨요.',
      pin_invalid: '비밀번호가 틀렸어요. 다시 눌러 주세요.',
      pin_locked_out: '3번 틀려서 30초 동안 입력이 막혔어요. 잠시 뒤 다시 눌러 주세요.',
      pin_cleared: '입력을 지웠어요. 비밀번호 → * 로 열어요.',
      pin_unconfigured: '키패드 키 위치 학습이 필요해요. 키패드로_바꾸기.bat 을 실행해 주세요.',
      keypad_error: '키패드를 확인할 수 없어요. A의 키패드 선을 확인해 주세요.',
    };
    $('accessHint').textContent = !state.connected ? 'A 보드를 연결한 뒤 키패드로 비밀번호를 눌러 주세요.'
      : state.clientReason === 'timeout' ? '3초 동안 A의 소식이 없어 잠갔어요. 연결을 확인하고 비밀번호를 다시 눌러 주세요.'
      : state.clientReason === 'expired' ? hints.expired
      : state.waitingForLock ? (hints[state.reason] || 'A의 잠금 확인을 기다리는 중입니다. 이전 연결의 권한은 사용하지 않습니다.')
      : hints[state.reason] || (state.allowed ? '모든 구역을 조작할 수 있어요. # 를 누르면 다시 잠겨요.' : '키패드로 비밀번호를 누르고 * 를 눌러 주세요.');
    $('readerStatus').textContent = state.reader === 'ready' ? '카드 리더: 준비됨' : '카드 리더: 확인 필요 · 키패드로 열 수 있어요.';
    $('keypadStatus').textContent = state.keypad === 'ready' && state.pin_configured
      ? '키패드: 준비됨 · 1234 → * 열기 / # 지우기·다시 잠금'
      : '키패드: 키 위치 학습 필요';
    const pinLine = $('pinProgress').parentElement;
    const pinOn = state.keypad === 'ready' && state.pin_configured;
    if (pinLine) pinLine.hidden = !pinOn;
    $('pinProgress').textContent = `입력 ${state.pin_length}자리`;
    const dots = $('pinDots');
    if (dots && dots.children && 'innerHTML' in dots) {
      const total = Math.max(4, state.pin_length);
      if (dots.children.length !== total) dots.innerHTML = '<i></i>'.repeat(total);
      [...dots.children].forEach((d, i) => d.classList.toggle('on', i < state.pin_length));
    }
    const pad = $('pinPad');
    const canShake = pad && pad.dataset && typeof pad.classList?.remove === 'function';
    if (canShake && (state.reason === 'pin_invalid' || state.reason === 'pin_locked_out') && pad.dataset.bad !== String(state.attempts_left) + state.reason) {
      pad.dataset.bad = String(state.attempts_left) + state.reason;
      pad.classList.remove('bad'); void pad.offsetWidth; pad.classList.add('bad');
    } else if (canShake && state.reason !== 'pin_invalid' && state.reason !== 'pin_locked_out') {
      pad.dataset.bad = '';
    }
    $('pinAttempts').textContent = state.pin_retry_ms > 0
      ? `${Math.ceil(state.pin_retry_ms / 1000)}초 후 다시 입력할 수 있어요`
      : `남은 기회 ${state.attempts_left}번`;
    $('accessUid').value = state.uid;
    $('copyUid').disabled = !state.uid;
    $('lockAccess').disabled = !state.connected;
    $('sound').disabled = !state.allowed;
    audio?.setAccess?.(state.allowed);
    $('sound').textContent = audio?.on ? '캐럴 끄기' : '캐럴 켜기';
    $('sound').classList.toggle('on', !!audio?.on);
  }
  function renderStage() {
    const el = $('stageReadout');
    if (!el) return;
    const jazz = zones.JAZZ, garden = zones.GARDEN;
    const pct = (z) => z?.online ? `${z.level}%` : '—';
    const open = access.allowed();
    el.innerHTML = stageMarkup({
      open, jazz: pct(jazz), garden: pct(garden), snow, carolOn: !!audio?.on,
    });
  }
  function renderAll() {
    renderAccess(); SPACES.forEach(renderZone); renderInfo(); renderStage();
    for (const fn of listeners) fn();
  }

  const STEPS = [0, 25, 50, 75, 100];
  const TIMEOUT_MS = 3000;
  let snow = 0, snowEditing = false, lastJoy = '';
  // 빌딩 화면처럼 입력을 다르게 쓰는 화면이 끼어들 수 있는 자리. true를 돌려주면 여기서 처리 끝.
  // 조이스틱은 잠겨 있어도 넘기고, 버튼·가변저항은 A가 허용했을 때만 넘긴다.
  let router = null;
  const listeners = [];
  function applySnow(v) {
    snow = v;
    view.setSnow?.(v);
    if (!snowEditing) {
      $('snow').value = String(v);
      $('snowVal').textContent = String(v);
    }
  }
  function handleBear(msg, line) {
    if (msg.node !== 'JAZZ') return;
    if (msg.event === 'wave') {
      log('보드 → 웹: ' + line, 'to-web');
      view.wave?.();
      return;
    }
    const x = msg.x, y = msg.y;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < -100 || x > 100 || y < -100 || y > 100) {
      log('  잘못된 joy 값, 무시', 'note');
      return;
    }
    const key = x + ',' + y;
    if (key !== lastJoy) { log('보드 → 웹: ' + line, 'to-web'); lastJoy = key; }
    view.setJoy?.(x, y);
  }
  applySnow(0);
  const PHYSICAL = new Set(SPACES.filter(s => s.physical).map(s => s.id));
  let aSource = null;   // A가 link로 알려 준 노드 종류 ('UART' = 실물, 'MOCK' = A 안의 모의 노드)
  let seq = 0, lastLogged = {};   // 구역별 마지막으로 기록한 state 줄

  // 모든 밝기 변경은 이 함수 하나를 거친다 (조작판·버튼 공통)
  function setLevel(id, lv) {
    if (!access.allowed() || !Number.isInteger(lv) || lv < 0 || lv > 100) return false;
    const s = byId(id), z = zones[id];
    if (!s.physical) {
      z.level = lv;
      log(`  가상 구역 ${id} → ${lv} (보드 명령 없음)`, 'note');
    } else if (!z.online) {
      log(`  ${id} 확인 불가라 명령을 보내지 않음`, 'warn');
    } else {
      seq += 1;
      z.pending = true; z.pendingSeq = seq; z.target = lv;
      link.send(JSON.stringify({ type: 'set', node: id, seq, level: lv }));
    }
    renderAll();
  }

  link.onLine = function (line) {
    let msg; try { msg = JSON.parse(line); } catch { log('보드 → 웹: ' + line + '  (JSON 아님, 무시)', 'note'); return; }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      log('  메시지 객체가 아니므로 무시', 'note'); return;
    }
    if (msg.type === 'access') {
      if (!access.receive(msg)) log('  A 인증 상태 형식 또는 연결을 확인할 수 없어 무시', 'note');
      return;
    }
    if (!PHYSICAL.has(msg.node)) { log('  모르는 구역 ' + msg.node + ', 무시', 'note'); return; }
    const z = zones[msg.node];

    if (msg.type === 'link') {
      // A의 주기 link는 노드의 새 state가 아니다. online만으로 조작을 풀지 않는다.
      if (msg.source && msg.source !== aSource) {             // A가 실물 대신 모의 노드를 쓰는지 화면에 표시
        aSource = msg.source;
        $('aSource').hidden = aSource !== 'MOCK';
        if (aSource === 'MOCK') log('  A가 MOCK 모드: 실물 B/C가 아니라 A 안의 모의 노드와 연결됨', 'warn');
      }
      if (msg.status === 'offline') {
        if (z.online || z.pending) log('  ' + msg.node + ' 연결 확인 불가', 'warn');
        z.online = false;
        z.pending = false; z.pendingSeq = null; z.target = null;
        renderAll();
      }
      return;
    }
    if (msg.type === 'hello') {
      // 노드 재부팅: 이전 pending을 버리고 새 state부터 다시 맞춘다.
      z.online = false;
      z.pending = false; z.pendingSeq = null; z.target = null;
      renderAll();
      return;
    }

    if (msg.type === 'input' && msg.event === 'tag') {
      log('  B/C 태그 입력은 전체 인증에 사용하지 않습니다. A 리더를 사용해 주세요.', 'note');
      return;
    }
    if (msg.type === 'input' && (msg.event === 'joy' || msg.event === 'wave')) {
      if (router?.(msg, line)) return;
      handleBear(msg, line);
      return;
    }
    if (msg.type === 'input' && !access.allowed()) return;
    if (msg.type === 'input' && (msg.event === 'step' || msg.event === 'dial') && router?.(msg, line)) return;

    if (msg.type === 'input' && msg.event === 'step') {
      log('보드 → 웹: ' + line, 'to-web');
      const from = goalOf(z);                                        // 지금 출력이 아니라 목표 기준 (페이드 중이어도)
      setLevel(msg.node, STEPS.find(v => v > from) ?? 0);          // 지금보다 한 단계 위 (100이면 0)
    } else if (msg.type === 'input' && msg.event === 'dial') {
      log('보드 → 웹: ' + line, 'to-web');
      const v = msg.value;
      if (!Number.isInteger(v) || v < 0 || v > 100) return;
      if (msg.node === 'JAZZ') applySnow(v);   // B 가변저항은 눈의 양. 밝기 set으로 바꾸지 않는다.
      else setLevel(msg.node, v);
    } else if (msg.type === 'state') {
      const validLevel = (v) => Number.isInteger(v) && v >= 0 && v <= 100;
      const validSeq = msg.seq === null || (Number.isInteger(msg.seq) && msg.seq >= 0);
      if (!validLevel(msg.level) || !validLevel(msg.target) || !validSeq ||
          !['fading', 'done'].includes(msg.phase) ||
          (msg.phase === 'done' && msg.level !== msg.target)) {
        log('  ' + msg.node + ' 잘못된 state 형식, 무시', 'note'); return;
      }
      z.lastHeard = Date.now();   // 정상 state만 3초 생존 판정을 갱신한다.
      if (line !== lastLogged[msg.node]) { log('보드 → 웹: ' + line, 'to-web'); lastLogged[msg.node] = line; }
      if (!z.online) log('  ' + msg.node + ' 연결됨 → 보드가 보고한 ' + msg.level + '부터 화면에 맞춤', 'note');
      z.online = true;
      z.level = msg.level;
      z.boardTarget = msg.target; z.phase = msg.phase;
      if (z.pending && msg.seq === z.pendingSeq && msg.phase === 'done') {   // 페이드가 끝나야 완료
        z.pending = false;
        log(`  ${msg.node} seq ${msg.seq} 적용 완료`, 'note');
      }
      renderAll();
    }
  };

  setInterval(() => {
    access.tick();
    for (const id of PHYSICAL) {
      const z = zones[id];
      if (z.online && Date.now() - z.lastHeard >= TIMEOUT_MS) {
        z.online = false;
        z.pending = false; z.pendingSeq = null; z.target = null; // 지난 명령은 재생하지 않는다
        log('  ' + id + ' 3초 동안 소식 없음 → 확인 불가', 'warn');
        renderAll();
      }
    }
  }, 250);

  // ───────── 조작판 ─────────
  $('rng').addEventListener('input', () => { if (!access.allowed()) return; editing = true; $('rngVal').textContent = $('rng').value; });
  $('snow').addEventListener('input', () => {
    snowEditing = true;
    const v = Number($('snow').value);
    $('snowVal').textContent = String(v);
    if (Number.isInteger(v) && v >= 0 && v <= 100) applySnow(v);
  });
  $('snow').addEventListener('change', () => { snowEditing = false; });
  // 대상(이 구역 / 이 층 / 건물 전체)의 구역마다 setLevel을 부른다
  function applyLevel(lv, ids) {
    if (!access.allowed()) return;
    if (ids.length > 1) log(`[조작판] ${ids.length}개 구역 → ${lv}`, 'note');
    for (const id of ids) setLevel(id, lv);
  }
  $('rng').addEventListener('change', () => { editing = false; applyLevel(Number($('rng').value), targetsOf(scope())); });
  document.querySelectorAll('#ctl button[data-lv]').forEach(b =>
    b.addEventListener('click', () => applyLevel(Number(b.dataset.lv), targetsOf(scope()))));
  $('alloff').addEventListener('click', () => applyLevel(0, targetsOf('all')));
  document.querySelectorAll('input[name=scope]').forEach(r => r.addEventListener('change', renderAll));

  $('autorot').addEventListener('change', () => view.setSway($('autorot').checked));
  function restoreView() {
    $('autorot').checked = false;
    view.setSway(false);
    view.resetView?.();
  }
  $('resetView').addEventListener('click', restoreView);
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code !== 'KeyR') return;
    e.preventDefault();
    restoreView();
  });
  $('lockAccess').addEventListener('click', () => access.lock());
  $('copyUid').addEventListener('click', async () => {
    const uid = access.snapshot().uid;
    if (!uid) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(uid);
      $('copyUid').textContent = '복사됨';
    } catch {
      $('accessUid').focus(); $('accessUid').select();
      $('copyUid').textContent = 'UID 선택됨 · 직접 복사';
    }
  });
  const previousStatus = link.onStatus;
  link.onStatus = (state) => {
    // USB/웹소켓 세션이 바뀌면 조작 권한과 이전 명령을 즉시 버린다.
    for (const id of PHYSICAL) {
      const z = zones[id];
      z.online = false; z.pending = false; z.pendingSeq = null; z.target = null;
    }
    access.transport(state);
    previousStatus?.(state);
  };
  access.transport(link.connected ? 'connected' : 'disconnected');
  renderAll();
  return {
    canOperate: () => access.allowed(),
    accessState: () => access.snapshot(),
    // 빌딩 화면용: 같은 규칙(setLevel)을 거쳐서만 밝기를 바꾼다
    setRouter: (fn) => { router = typeof fn === 'function' ? fn : null; },
    onRender: (fn) => { listeners.push(fn); },
    stepZone: (id) => { const z = zones[id]; if (z) setLevel(id, STEPS.find(v => v > goalOf(z)) ?? 0); },
    setSnow: (v) => { if (Number.isInteger(v) && v >= 0 && v <= 100) applySnow(v); },
    snow: () => snow,
    zone: (id) => { const z = zones[id]; return z && { level: z.level, online: z.online, busy: busy(z), goal: goalOf(z) }; },
    select,
  };
}

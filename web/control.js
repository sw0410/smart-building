// 관제 로직: 구역 상태, 조작판, 보드 메시지 처리.
// 규칙(shared/protocol.md): 밝기는 웹이 정해 set으로 보낸다 / 실물은 state(phase=done)를 받아야 완료 /
// 3초 무수신이면 확인 불가 / 다시 연결되면 보드 값부터 맞추고 지난 명령은 재생하지 않는다.
import { SPACES, START, byId, TAGS, UNLOCK_MS, ONLY_REGISTERED_TAGS } from './spaces.js';
import { log } from './log.js';

export function startControl({ link, view, audio }) {
  const $ = (id) => document.getElementById(id);

  const zones = {};
  for (const s of SPACES) {
    zones[s.id] = { level: START[s.id] ?? 0, online: !s.physical, lastHeard: 0,
                    pending: false, pendingSeq: null, target: null,
                    boardTarget: null, phase: null,     // 보드가 보고한 목표와 단계 (state의 target, phase)
                    locked: !!s.lock, unlockUntil: 0 }; // RFID 잠금 (lock 구역만)
  }
  // 적용 중인가: 웹이 보낸 명령을 기다리는 중이거나, 보드가 아직 페이드 중이라고 보고함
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
    c.innerHTML = `<span class="dot"></span>${s.floor === 'RF' ? '' : s.floor + 'F '}${s.name}`;
    c.onclick = () => select(s.id);
    $('chips').appendChild(c);
  }

  let editing = false;   // 슬라이더를 끌고 있는 동안에는 값을 덮어쓰지 않음
  function renderZone(s) {
    const z = zones[s.id];
    const sel = s.id === selected;
    view.setZone(s.id, { level: z.level, online: z.online, selected: sel, pending: busy(z) });
    audio?.setZone(s.id, { level: z.level, online: z.online });          // 조명이 켜진 만큼 음악 볼륨
    view.setLock?.(s.id, s.lock ? (z.locked ? 'locked' : 'open') : null);
    const chip = $('chip-' + s.id);
    chip.classList.toggle('sel', sel);
    const dot = chip.querySelector('.dot');
    dot.style.background = !z.online ? '#a55' : `rgba(255,200,96,${0.15 + 0.85 * z.level / 100})`;
    dot.classList.toggle('pend', busy(z));
  }
  function renderInfo() {
    const s = byId(selected), z = zones[selected];
    const where = s.floor === 'RF' ? '옥상' : s.floor + '층';
    let st;
    if (!s.physical) st = '<span class="tag virt">웹이 관리</span>';
    else if (!z.online) st = '<span class="tag unknown">확인 불가</span>';
    else if (busy(z)) st = `<span class="tag pend">적용 중 → 목표 ${goalOf(z)}</span>`;
    else st = '<span class="tag ok">적용 완료</span>';
    const lv = s.physical && !z.online ? (z.lastHeard ? z.level + ' (마지막 확인값)' : '—') : z.level;
    let lockTag = '';
    if (s.lock) lockTag = z.locked
      ? ' <span class="tag unknown">문 잠김 · 이 구역을 고른 채 태그를 찍으면 열려요</span>'
      : ` <span class="tag ok">문 열림 · ${Math.max(0, Math.ceil((z.unlockUntil - Date.now()) / 1000))}초</span>`;
    $('info').innerHTML = `<b>${s.name}</b> · ${where} · ${s.physical ? '실물 연동' : '가상 구역'} ${st}${lockTag}<br>확인된 밝기: ${lv}`;

    const sc = scope();
    const locked = sc === 'zone' && s.physical && !z.online;   // 여러 구역 조작은 잠그지 않고, 확인 불가 구역만 건너뜀
    $('ctl').classList.toggle('locked', locked);
    $('rng').disabled = locked;
    document.querySelectorAll('#ctl button[data-lv]').forEach(b => b.disabled = locked);
    if (!editing) {
      const v = busy(z) ? goalOf(z) : z.level;
      $('rng').value = v; $('rngVal').textContent = v;
    }
    if (sc !== 'zone') {
      const names = targetsOf(sc).map(id => byId(id).name).join(', ');
      $('ctlNote').textContent = `대상: ${sc === 'floor' ? where + ' 전체' : '건물 전체'} (${names}) · 실물 구역에만 명령이 나가고, 확인 불가 구역은 건너뜁니다.`;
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
  function renderAll() { SPACES.forEach(renderZone); renderInfo(); }

  const STEPS = [0, 25, 50, 75, 100];
  const TIMEOUT_MS = 3000;
  const PHYSICAL = new Set(SPACES.filter(s => s.physical).map(s => s.id));
  let aSource = null;   // A가 link로 알려 준 노드 종류 ('UART' = 실물, 'MOCK' = A 안의 모의 노드)
  let seq = 0, lastLogged = {};   // 구역별 마지막으로 기록한 state 줄

  // 모든 밝기 변경은 이 함수 하나를 거친다 (조작판·버튼 공통)
  function setLevel(id, lv) {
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
      log('보드 → 웹: ' + line, 'to-web');
      const uid = typeof msg.uid === 'string' ? msg.uid.toUpperCase() : '';
      if (!/^[0-9A-F]{8,20}$/.test(uid)) { log('  태그 번호 형식이 달라 무시', 'note'); return; }
      if (ONLY_REGISTERED_TAGS && !(uid in TAGS)) { log(`  등록되지 않은 태그 ${uid}`, 'warn'); return; }
      const target = TAGS[uid] ?? selected;                            // 등록된 태그는 자기 문, 아니면 선택한 구역
      const ts = byId(target), tz = zones[target];
      if (!ts?.lock) { log(`  태그 ${uid}: ${ts?.name ?? target}에는 문이 없어요. 재즈바나 옥상 정원을 고르고 찍어 주세요`, 'warn'); return; }
      if (tz.locked) {
        tz.locked = false; tz.unlockUntil = Date.now() + UNLOCK_MS;
        log(`  태그 ${uid} → ${ts.name} 문 열림 (${UNLOCK_MS / 1000}초)`, 'note');
      } else {
        tz.locked = true;
        log(`  태그 ${uid} → ${ts.name} 문 잠금`, 'note');
      }
      renderAll();
      return;
    }

    if ((msg.type === 'input') && (msg.event === 'step' || msg.event === 'dial') && z.locked) {
      if (Date.now() - (z.lockWarnAt ?? 0) > 2000) {                    // 가변저항은 자주 오니 2초에 한 번만 알림
        z.lockWarnAt = Date.now();
        log('보드 → 웹: ' + line, 'to-web');
        log(`  ${byId(msg.node).name} 문 잠김: 화면에서 고르고 태그를 먼저 찍어 주세요 (입력 무시)`, 'warn');
      }
      return;
    }

    if (msg.type === 'input' && msg.event === 'step') {
      log('보드 → 웹: ' + line, 'to-web');
      const from = goalOf(z);                                        // 지금 출력이 아니라 목표 기준 (페이드 중이어도)
      setLevel(msg.node, STEPS.find(v => v > from) ?? 0);          // 지금보다 한 단계 위 (100이면 0)
    } else if (msg.type === 'input' && msg.event === 'dial') {
      log('보드 → 웹: ' + line, 'to-web');
      const v = msg.value;
      if (Number.isInteger(v) && v >= 0 && v <= 100) setLevel(msg.node, v);   // 밝기는 여전히 웹이 정해 set으로 보냄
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
    for (const s of SPACES) {                                        // 열린 시간이 끝나면 다시 잠금
      const z = zones[s.id];
      if (s.lock && !z.locked) {
        if (Date.now() >= z.unlockUntil) { z.locked = true; log(`  ${s.name} 열린 시간 끝 → 문 닫힘`, 'note'); renderAll(); }
        else if (selected === s.id) renderInfo();                     // 남은 초 갱신
      }
    }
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
  $('rng').addEventListener('input', () => { editing = true; $('rngVal').textContent = $('rng').value; });
  // 대상(이 구역 / 이 층 / 건물 전체)의 구역마다 setLevel을 부른다
  function applyLevel(lv, ids) {
    if (ids.length > 1) log(`[조작판] ${ids.length}개 구역 → ${lv}`, 'note');
    for (const id of ids) setLevel(id, lv);
  }
  $('rng').addEventListener('change', () => { editing = false; applyLevel(Number($('rng').value), targetsOf(scope())); });
  document.querySelectorAll('#ctl button[data-lv]').forEach(b =>
    b.addEventListener('click', () => applyLevel(Number(b.dataset.lv), targetsOf(scope()))));
  $('alloff').addEventListener('click', () => applyLevel(0, targetsOf('all')));
  document.querySelectorAll('input[name=scope]').forEach(r => r.addEventListener('change', renderAll));

  $('autorot').addEventListener('change', () => view.setSway($('autorot').checked));
  renderAll();
}

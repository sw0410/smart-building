// RFID 리더기 패널 (모의 모드·리허설 공통). 실물처럼 리더기는 B 보드에 하나만 있다.
// 태그를 찍으면 어느 문이 열릴지(spaces.js의 TAGS, 없으면 화면에서 고른 구역)를 미리 보여 준다.
import { TAGS, byId } from './spaces.js';

const KIT_TAGS = [
  { name: '열쇠고리', uid: 'A1B2C3D4', key: 'KeyT', keyName: 'T' },
  { name: '흰 카드', uid: '0E0F1011', key: 'KeyY', keyName: 'Y' },
];

export function makeReaderPanel(container, boardId, tap) {
  const el = document.createElement('div');
  el.className = 'panel board';
  el.innerHTML = `<h3>RFID 리더기</h3>
    <p style="font-size:12px;color:#aaa;margin-top:-6px">${boardId} 보드에 연결 · 하나뿐</p>
    ${KIT_TAGS.map((t, i) => `<button class="tap" data-i="${i}">${t.name} 찍기 (${t.keyName})</button>
      <div class="where" data-i="${i}" style="font-size:12px;color:#ccc;margin:2px 0 8px"></div>`).join('')}`;
  container.appendChild(el);
  el.querySelectorAll('.tap').forEach((b) => b.addEventListener('click', () => tap(KIT_TAGS[b.dataset.i].uid)));

  // 어느 문이 열릴지 표시: 등록된 태그는 그 구역, 아니면 지금 고른 구역
  function refresh() {
    const sel = document.querySelector('.chip.sel')?.id?.replace('chip-', '');
    el.querySelectorAll('.where').forEach((w) => {
      const t = KIT_TAGS[w.dataset.i];
      const target = TAGS[t.uid] ?? sel;
      const s = target && byId(target);
      const how = TAGS[t.uid] ? '등록된 태그' : '고른 구역';
      w.textContent = !s ? '' : s.lock ? `→ ${s.name} 문이 열림 (${how})` : `→ ${s.name}: 문 없음 (재즈바나 정원을 고르세요)`;
      w.style.color = s?.lock ? '#9be59b' : '#ffb0b0';
    });
  }
  setInterval(refresh, 300);
  refresh();

  addEventListener('keydown', (e) => {
    if (e.repeat || e.target.tagName === 'INPUT') return;
    const t = KIT_TAGS.find((k) => k.key === e.code);
    if (t) tap(t.uid);
  });
}

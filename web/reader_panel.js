// 모의/리허설 전용 A 리더 패널. 실물의 등록 UID와 PIN은 A에서만 판정한다.
import { MOCK_KEYPAD_ENABLED, MOCK_REGISTERED_UID, MOCK_REJECTED_UID } from './mock_access.js';

export function makeReaderPanel(container, tap, mode = 'mock', pressKey = () => {}) {
  const tags = [
    { name: '등록 열쇠고리', uid: MOCK_REGISTERED_UID, key: 'KeyT', keyName: 'T' },
    { name: '미등록 태그', uid: MOCK_REJECTED_UID, key: 'KeyY', keyName: 'Y' },
  ];
  const el = document.createElement('div');
  el.className = 'panel board';
  el.innerHTML = `<h3>A · 인증 ${mode === 'rehearsal' ? '리허설' : '모의'} 장치</h3>
    <p style="font-size:12px;color:#ffd27a">실물 인증 아님 · 건물 전체 조작용</p>
    ${tags.map((t, i) => `<button class="tap" data-i="${i}">${t.name} 찍기 (${t.keyName})</button>
      <p style="font:12px monospace;color:#aaa">${t.uid}</p>`).join('')}
    ${MOCK_KEYPAD_ENABLED ? `<div class="mock-keypad" aria-label="모의 A 키패드">
      ${'123456789*0#'.split('').map(key => `<button class="pin-key" data-key="${key}">${key}</button>`).join('')}
    </div>
    <p style="font-size:12px;color:#ccc">모의 PIN <b>1234</b> → Enter(#) 확인<br>Backspace(*) 지우기 / 허용 중이면 다시 잠금<br>실패 3회: PIN만 30초 제한<br>시연용이며 실제 보안용이 아닙니다.</p>`
      : '<p style="font-size:12px;color:#ccc">키패드는 꺼져 있습니다. 등록 카드만 문을 엽니다.<br>같은 카드를 다시 찍으면 잠급니다.</p>'}`;
  container.appendChild(el);
  el.querySelectorAll('.tap').forEach(button =>
    button.addEventListener('click', () => tap(tags[button.dataset.i].uid)));
  if (MOCK_KEYPAD_ENABLED) {
    el.querySelectorAll('.pin-key').forEach(button =>
      button.addEventListener('click', () => pressKey(button.dataset.key)));
  }
  addEventListener('keydown', (event) => {
    if (event.repeat || ['INPUT', 'TEXTAREA'].includes(event.target?.tagName) || event.target?.isContentEditable) return;
    const tag = tags.find(item => item.key === event.code);
    if (tag) { event.preventDefault(); tap(tag.uid); return; }
    if (!MOCK_KEYPAD_ENABLED) return;
    const key = event.key === 'Enter' ? '#' : event.key === 'Backspace' ? '*' : event.key;
    if (/^[0-9*#]$/.test(key ?? '')) { event.preventDefault(); pressKey(key); }
  });
}

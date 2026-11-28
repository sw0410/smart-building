// 시작점: 주소에 ?mock=1 이 있으면 가상 보드, 없으면 실제 A 보드(Web Serial)에 연결한다.
import { createScene } from './scene.js';
import { startControl } from './control.js';
import { createMockLink } from './mock.js';
import { createSerialLink } from './serial.js';

const $ = (id) => document.getElementById(id);
const isMock = new URLSearchParams(location.search).has('mock');

const view = createScene($('view'));
let link;

if (isMock) {
  link = createMockLink($('boards'));
  $('mode').textContent = '모의 장치';
  $('mode').className = 'tag pend';
  $('connect').hidden = true;
  $('linkState').textContent = '가상 보드로 동작 중 (실제 보드와 연결되지 않음)';
} else {
  link = createSerialLink();
  $('boards').hidden = true;
  $('mode').textContent = '실제 연결';
  $('mode').className = 'tag ok';
  const showStatus = (st) => {
    $('linkState').textContent = st === 'connected' ? 'A 보드 연결됨' : 'A 보드 미연결';
    $('connect').textContent = st === 'connected' ? '연결 끊기' : 'A 보드 연결';
  };
  link.onStatus = showStatus;
  showStatus('disconnected');
  $('connect').addEventListener('click', () => (link.connected ? link.disconnect() : link.connect()));
}

startControl({ link, view });

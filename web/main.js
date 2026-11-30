// 시작점: 주소에 따라 연결 방식을 고른다.
//   ?mock=1     가상 보드 (브라우저 안에서 펌웨어 흉내)
//   ?rehearsal  리허설 (rehearsal/run.py: PC에서 진짜 A·B·C 코드)
//   (없음)      실제 A 보드 (Web Serial)
import { createScene } from './scene.js';
import { startControl } from './control.js';
import { createMockLink } from './mock.js';
import { createSerialLink } from './serial.js';
import { createRehearsalLink } from './rehearsal.js';
import { createAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const isMock = params.has('mock');
const isRehearsal = params.has('rehearsal');

const view = createScene($('view'));
let link;

if (isRehearsal) {
  link = createRehearsalLink($('boards'), params.get('rehearsal') || 'ws://localhost:8770');
  $('mode').textContent = '리허설';
  $('mode').className = 'tag pend';
  $('connect').hidden = true;
  link.onStatus = (st) => {
    $('linkState').textContent = st === 'connected'
      ? 'PC 안의 실제 A·B·C 코드와 연결됨 (하드웨어만 가짜)'
      : '리허설 허브 미연결: python rehearsal/run.py 를 켜 주세요';
  };
  link.onStatus('disconnected');
} else if (isMock) {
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

// 음악: 브라우저 규칙상 버튼을 눌러야 소리가 난다
const audio = createAudio();
$('sound').addEventListener('click', async () => {
  const on = await audio.toggle();
  $('sound').textContent = on ? '소리 끄기' : '소리 켜기';
  $('sound').classList.toggle('on', on);
});
window.audio = audio;   // 시험용

startControl({ link, view, audio });

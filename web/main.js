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
import { createStageMode } from './stage_mode.js';
import { createBuildingMode } from './building/building.js';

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
  link.onStatus = state => {
    $('linkState').textContent = state === 'connected'
      ? '모의 A와 연결됨 · 실물 인증 아님' : '모의 A USB 연결 끊김';
  };
  link.onStatus('connected');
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
const control = startControl({ link, view, audio });
audio.onTitle = (title) => { $('carolTitle').textContent = title; };
$('carolVol').addEventListener('input', () => {
  audio.setVolume(Number($('carolVol').value) / 100);
  $('carolVolVal').textContent = $('carolVol').value;
});
$('sound').addEventListener('click', async () => {
  if (!control.canOperate()) return;
  await audio.toggle();
  if (!control.canOperate()) audio.setAccess(false);
  $('sound').textContent = audio.on ? '캐럴 끄기' : '캐럴 켜기';
  $('sound').classList.toggle('on', audio.on);
  $('carolTitle').textContent = audio.title;
});
window.audio = audio;   // 시험용

// 무대 모드(F): 관객용 화면. 보드 줄을 control이 먼저 처리한 뒤 말풍선·알림만 덧붙인다.
const stage = createStageMode({ link, audio, control });
const controlOnLine = link.onLine;
link.onLine = (line) => { controlOnLine(line); stage.onLine(line); };

// 빌딩 관제(시작 화면) ↔ 옥상 크리스마스 정원. 1 / 2 키, 또는 옥상에서 조이스틱 꾹
const building = createBuildingMode({ container: $('view'), control, garden: view, audio, stage });
window.building = building;   // 시험용

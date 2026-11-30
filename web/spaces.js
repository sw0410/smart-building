// 공간 데이터: 구역을 바꾸려면 이 파일만 고친다.
// floor: 1~2층, 'RF' = 옥상. physical: 실물 보드와 연동되는 구역(JAZZ=B 보드, GARDEN=C 보드)
export const SPACES = [
  { id: 'JAZZ',   name: '재즈바',    floor: 1,    physical: true, lock: true },   // lock: RFID 태그로 보드 조작 잠금
  { id: 'CAFE',   name: '카페',      floor: 2,    physical: false },
  { id: 'GARDEN', name: '옥상 정원', floor: 'RF', physical: true  },
];

// 가상 구역의 처음 밝기 (실물 구역은 보드가 보고한 값으로 시작)
export const START = { CAFE: 60 };

export const byId = (id) => SPACES.find(s => s.id === id);

// RFID: 등록된 태그 번호 (대문자 16진수). 비어 있으면 어떤 태그든 받아 준다.
// 처음 시험할 때 기록창에 "태그 A1B2C3D4" 처럼 찍힌 번호를 여기에 적으면 그 태그만 통한다.
export const TAGS = [];

// 태그를 찍으면 이만큼 열린다 (밀리초)
export const UNLOCK_MS = 60000;

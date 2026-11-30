// 공간 데이터: 구역을 바꾸려면 이 파일만 고친다.
// floor: 1~2층, 'RF' = 옥상. physical: 실물 보드와 연동되는 구역(JAZZ=B 보드, GARDEN=C 보드)
export const SPACES = [
  { id: 'JAZZ',   name: '재즈바',    floor: 1,    physical: true, lock: true },   // lock: 문이 있고, 태그로 열기 전엔 보드 조작 잠금
  { id: 'CAFE',   name: '카페',      floor: 2,    physical: false },
  { id: 'GARDEN', name: '옥상 정원', floor: 'RF', physical: true, lock: true },
];

// 가상 구역의 처음 밝기 (실물 구역은 보드가 보고한 값으로 시작)
export const START = { CAFE: 60 };

export const byId = (id) => SPACES.find(s => s.id === id);

// RFID 태그 → 여는 문. 태그를 찍으면:
//   - 여기 구역이 적힌 태그는 그 구역의 문을 연다 (예: 열쇠고리 = 재즈바, 흰 카드 = 정원)
//   - 여기 없는 태그는 화면에서 지금 선택한 구역의 문을 연다
// 처음 시험할 때 기록창에 "태그 A1B2C3D4" 처럼 찍힌 번호를 보고 적는다. 예: { 'A1B2C3D4': 'JAZZ', '0E0F1011': 'GARDEN' }
export const TAGS = {};

// true면 TAGS에 없는 태그는 거부한다 (시연 전 마지막에 켜면 됨)
export const ONLY_REGISTERED_TAGS = false;

// 태그를 찍으면 이만큼 열린다 (밀리초)
export const UNLOCK_MS = 60000;

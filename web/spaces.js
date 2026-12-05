// 공간 데이터: 구역을 바꾸려면 이 파일만 고친다.
// floor: 1~2층, 'RF' = 옥상. physical: 실물 보드와 연동되는 구역(JAZZ=B 보드, GARDEN=C 보드)
export const SPACES = [
  { id: 'JAZZ',   name: '재즈바',    floor: 1,    physical: true, lock: true },   // lock: A의 전체 인증 상태에 맞춰 문을 표시
  { id: 'CAFE',   name: '카페',      floor: 2,    physical: false },
  { id: 'GARDEN', name: '옥상 정원', floor: 'RF', physical: true, lock: true },
];

// 가상 구역의 처음 밝기 (실물 구역은 보드가 보고한 값으로 시작)
export const START = { CAFE: 60 };

export const byId = (id) => SPACES.find(s => s.id === id);

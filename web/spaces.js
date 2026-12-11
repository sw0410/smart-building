// 공간 데이터: 화면 이름만 바꾸고, 프로토콜 구역 ID(JAZZ/GARDEN)는 유지한다.
// JAZZ = B 보드 트리 조명, GARDEN = C 보드 스트링 라이트·가로등.
// lock: A의 전체 인증 상태에 맞춰 정원 문을 연다. 재즈바 문은 더 이상 그리지 않는다.
export const SPACES = [
  { id: 'JAZZ', name: '트리 조명', floor: 'GD', physical: true },
  { id: 'GARDEN', name: '울타리·가로등', floor: 'GD', physical: true, lock: true },
];

export const START = {};

export const byId = (id) => SPACES.find(s => s.id === id);

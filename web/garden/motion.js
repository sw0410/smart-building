// 화면 연출용 순수 함수. Three.js 없이 시험한다.
// 프로토콜 값(눈 목표, 밝기 단계)은 그대로 두고, 보이는 양만 부드럽게 따라간다.

export const ORBIT_DRAG = 1e9;
export const ORBIT_IDLE = 4;

export function easeToward(shown, target, dt, rate = 5.5) {
  const from = Number.isFinite(shown) ? shown : 0;
  const to = Number.isFinite(target) ? target : 0;
  const step = Math.min(Math.max(Number(dt) || 0, 0), 0.05);
  const next = from + (to - from) * (1 - Math.exp(-step * rate));
  if (Math.abs(to - next) < 0.35) return to;
  return next;
}

export function decayOrbitHold(hold, dt) {
  if (!(hold > 0) || hold >= 1e8) return hold;
  return Math.max(0, hold - Math.min(Math.max(Number(dt) || 0, 0), 0.05));
}

export function brightnessBurst(previous, next) {
  return next > previous + 15;
}

export function followTarget(bear, homeY, homeZ) {
  return {
    x: bear.x * 0.22,
    y: homeY,
    z: homeZ + bear.z * 0.12,
  };
}

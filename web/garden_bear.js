// 곰 이동과 정원 문. Three.js를 쓰지 않아서 노드 시험에서도 그대로 돈다.
// 좌표: +x 오른쪽, +z 문 밖 길, -z 정원 안. joy y 양수는 안쪽(-z)으로 걷는다.

export const BOUNDS = {
  inside: { minX: -5.2, maxX: 5.2, minZ: -4.3, maxZ: 1.45 },
  outside: { minX: -1.45, maxX: 1.45, minZ: 2.05, maxZ: 6.1 },
  gate: { minX: -0.7, maxX: 0.7, minZ: 1.45, maxZ: 2.05 },
};

export const WALK_SPEED = 2.35;

export function regionAt(x, z) {
  const inside = BOUNDS.inside, outside = BOUNDS.outside, gate = BOUNDS.gate;
  if (x >= inside.minX && x <= inside.maxX && z >= inside.minZ && z <= inside.maxZ) return 'inside';
  if (x >= outside.minX && x <= outside.maxX && z >= outside.minZ && z <= outside.maxZ) return 'outside';
  if (x >= gate.minX && x <= gate.maxX && z > inside.maxZ && z < outside.minZ) return 'gate';
  return 'none';
}

export function canOccupy(x, z, open, home) {
  const region = regionAt(x, z);
  if (region === 'none') return false;
  if (!open) return region === home;
  return region === 'inside' || region === 'outside' || region === 'gate';
}

export function createBear() {
  return {
    x: 0,
    z: 4.4,
    home: 'outside',
    open: false,
    wave: 0,
    facing: Math.PI,
  };
}

export function waveBear(bear) {
  bear.wave = 1.15;
}

export function setGateOpen(bear, open) {
  bear.open = !!open;
  if (bear.open || regionAt(bear.x, bear.z) !== 'gate') return;
  if (bear.home === 'inside') bear.z = BOUNDS.inside.maxZ;
  else {
    bear.home = 'outside';
    bear.z = BOUNDS.outside.minZ;
  }
  bear.x = Math.max(BOUNDS.gate.minX, Math.min(BOUNDS.gate.maxX, bear.x));
}

function axis(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-100, Math.min(100, n));
}

export function stepBear(bear, joyX, joyY, dt) {
  const vx = (axis(joyX) / 100) * WALK_SPEED;
  const vz = -(axis(joyY) / 100) * WALK_SPEED;
  const sub = 4;
  const piece = dt / sub;
  for (let i = 0; i < sub; i++) {
    const nx = bear.x + vx * piece;
    const nz = bear.z + vz * piece;
    if (canOccupy(nx, nz, bear.open, bear.home)) {
      bear.x = nx;
      bear.z = nz;
    } else if (canOccupy(nx, bear.z, bear.open, bear.home)) {
      bear.x = nx;
    } else if (canOccupy(bear.x, nz, bear.open, bear.home)) {
      bear.z = nz;
    }
    const region = regionAt(bear.x, bear.z);
    if (region === 'inside' || region === 'outside') bear.home = region;
  }
  if (vx !== 0 || vz !== 0) bear.facing = Math.atan2(vx, vz);
  if (bear.wave > 0) bear.wave = Math.max(0, bear.wave - dt);
  return bear;
}

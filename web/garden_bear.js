// 곰 이동과 정원 문. Three.js를 쓰지 않아서 노드 시험에서도 그대로 돈다.
// 좌표: +x 오른쪽, +z 문 밖 길, -z 정원 안. joy y 양수는 안쪽(-z)으로 걷는다.

// 통나무집 발자국. pad 는 키운 곰이 벽에 파고들지 않게 더하는 여유.
export const CABIN = { x: -0.35, z: -6.15, w: 5.2, d: 3.5, h: 1.7, pad: 0.62 };

export const BOUNDS = {
  inside: { minX: -9.2, maxX: 9.2, minZ: -8.4, maxZ: 1.55 },
  outside: { minX: -1.7, maxX: 1.7, minZ: 2.25, maxZ: 9.0 },
  gate: { minX: -0.9, maxX: 0.9, minZ: 1.55, maxZ: 2.25 },
  cabin: {
    minX: CABIN.x - CABIN.w / 2 - CABIN.pad,
    maxX: CABIN.x + CABIN.w / 2 + CABIN.pad,
    minZ: CABIN.z - CABIN.d / 2 - CABIN.pad,
    maxZ: CABIN.z + CABIN.d / 2 + CABIN.pad,
  },
};

export const WALK_SPEED = 2.35;

export function regionAt(x, z) {
  const inside = BOUNDS.inside, outside = BOUNDS.outside, gate = BOUNDS.gate, cabin = BOUNDS.cabin;
  if (x >= cabin.minX && x <= cabin.maxX && z >= cabin.minZ && z <= cabin.maxZ) return 'cabin';
  if (x >= inside.minX && x <= inside.maxX && z >= inside.minZ && z <= inside.maxZ) return 'inside';
  if (x >= outside.minX && x <= outside.maxX && z >= outside.minZ && z <= outside.maxZ) return 'outside';
  if (x >= gate.minX && x <= gate.maxX && z > inside.maxZ && z < outside.minZ) return 'gate';
  return 'none';
}

export function canOccupy(x, z, open, home) {
  const region = regionAt(x, z);
  if (region === 'none' || region === 'cabin') return false;
  if (!open) return region === home;
  return region === 'inside' || region === 'outside' || region === 'gate';
}

export function createBear() {
  return {
    x: 0,
    z: 6.4,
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

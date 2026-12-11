import * as THREE from 'three';
import { BOUNDS, CABIN } from '../garden_bear.js';
import { PALETTE as C } from './palette.js';
import { TREE } from './places.js';

export function addLayout(scene, kit) {
  const { bx, sph, shade, flat, mat, sign } = kit;
  const inside = BOUNDS.inside;
  const gate = BOUNDS.gate;
  const outside = BOUNDS.outside;

  bx(52, 0.06, 52, C.field, 0, -0.04, 0);
  const gw = inside.maxX - inside.minX + 0.5;
  const gd = inside.maxZ - inside.minZ + 0.5;
  bx(gw, 0.08, gd, C.snow, 0, 0.04, (inside.minZ + inside.maxZ) / 2);
  shade(2.2, TREE.x, TREE.z, 0.22);

  bx(outside.maxX - outside.minX + 0.7, 0.05, outside.maxZ - gate.minZ + 0.35, C.path,
    0, 0.03, (gate.minZ + outside.maxZ) / 2 + 0.05);
  for (let i = 0; i < 12; i++) {
    bx(0.42, 0.03, 0.28, 0xd5dbe2, i % 2 ? 0.18 : -0.18, 0.07, 2.55 + i * 0.52);
  }

  const postSpots = [];
  function fenceRun(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 0.55));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      postSpots.push([x0 + dx * t, z0 + dz * t]);
    }
    if (Math.abs(dx) >= Math.abs(dz)) bx(Math.abs(dx) || 0.06, 0.05, 0.06, C.fence, (x0 + x1) / 2, 0.62, (z0 + z1) / 2);
    else bx(0.06, 0.05, Math.abs(dz) || 0.06, C.fence, (x0 + x1) / 2, 0.62, (z0 + z1) / 2);
  }
  fenceRun(inside.minX, inside.maxZ, gate.minX, inside.maxZ);
  fenceRun(gate.maxX, inside.maxZ, inside.maxX, inside.maxZ);
  fenceRun(inside.minX, inside.minZ, inside.maxX, inside.minZ);
  fenceRun(inside.minX, inside.minZ, inside.minX, inside.maxZ);
  fenceRun(inside.maxX, inside.minZ, inside.maxX, inside.maxZ);
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.82, 0.07), mat(C.fence), postSpots.length);
  const capMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), mat(C.cream), postSpots.length);
  const postMatrix = new THREE.Matrix4();
  postSpots.forEach(([x, z], i) => {
    postMatrix.makeTranslation(x, 0.44, z);
    postMesh.setMatrixAt(i, postMatrix);
    postMatrix.makeTranslation(x, 0.88, z);
    capMesh.setMatrixAt(i, postMatrix);
  });
  scene.add(postMesh, capMesh);

  const doors = {};
  const gz = (gate.minZ + gate.maxZ) / 2;
  const gateW = gate.maxX - gate.minX;
  const gh = 0.92;
  for (const x of [gate.minX, gate.maxX]) {
    bx(0.1, 1.15, 0.1, C.fence, x, 0.62, gz);
    sph(0.07, C.cream, x, 1.24, gz);
  }
  bx(gateW + 0.28, 0.08, 0.12, C.fence, 0, 1.22, gz);
  const hinge = new THREE.Group();
  hinge.position.set(gate.minX, 0, gz);
  scene.add(hinge);
  bx(gateW - 0.08, 0.06, 0.045, C.fence, (gateW - 0.08) / 2, 0.22, 0, hinge);
  bx(gateW - 0.08, 0.06, 0.045, C.fence, (gateW - 0.08) / 2, gh, 0, hinge);
  for (let i = 0; i < 5; i++) {
    bx(0.045, gh - 0.16, 0.04, C.fence, 0.08 + i * (gateW - 0.24) / 4, (gh + 0.22) / 2, 0, hinge);
  }
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 18), mat(0x1b6b32));
  wreath.position.set(gateW * 0.52, 0.7, 0.07);
  hinge.add(wreath);
  bx(0.12, 0.1, 0.04, C.scarf, gateW * 0.52, 0.52, 0.1, hinge);
  bx(0.06, 0.14, 0.04, C.scarf, gateW * 0.58, 0.42, 0.11, hinge);
  bx(0.06, 0.14, 0.04, C.scarf, gateW * 0.46, 0.42, 0.11, hinge);
  doors.GARDEN = { hinge, openAngle: 1.35, target: 0 };

  const banner = sign('MERRY XMAS', { w: 2.15, h: 0.42 });
  banner.position.set(0, 1.78, gz + 0.16);
  scene.add(banner);

  addPines(scene, kit, inside);
  addCabin(scene, kit);
  return { doors, gate };
}

function addPines(scene, kit, inside) {
  const { flat } = kit;
  let seed = 19;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pines = [];
  function addPine(x, z, s) {
    if (x < inside.minX + 0.55 || x > inside.maxX - 0.55 || z < inside.minZ + 0.45 || z > inside.maxZ - 0.75) return;
    if (Math.abs(x) < 2.3 && z > TREE.z - 0.4) return;
    if (Math.hypot(x - TREE.x, z - TREE.z) < 5.6) return;
    const cabin = BOUNDS.cabin;
    if (x > cabin.minX - 0.35 && x < cabin.maxX + 0.35 && z > cabin.minZ - 0.2 && z < cabin.maxZ + 0.85) return;
    pines.push({ x, z, s });
  }
  for (let x = inside.minX + 1.1; x <= inside.maxX - 1; x += 1.45) {
    addPine(x, inside.minZ + 0.95, 0.55 + (Math.abs(Math.round(x)) % 3) * 0.22);
    addPine(x + 0.35, inside.minZ + 2.15, 0.78 + (Math.abs(Math.round(x)) % 2) * 0.2);
  }
  for (let z = inside.minZ + 1.3; z <= inside.maxZ - 1.3; z += 1.35) {
    addPine(inside.minX + 1.05, z, 0.62 + (Math.abs(Math.round(z)) % 3) * 0.18);
    addPine(inside.minX + 2.35, z + 0.2, 0.9);
    addPine(inside.maxX - 1.05, z, 0.66 + (Math.abs(Math.round(z)) % 2) * 0.2);
    addPine(inside.maxX - 2.4, z - 0.15, 0.95);
  }
  for (let i = 0; i < 8; i++) addPine((i < 4 ? -1 : 1) * (2.6 + rnd() * 4.5), inside.maxZ - 1.15 - rnd() * 0.4, 0.5 + rnd() * 0.4);
  const place = new THREE.Matrix4();
  function pile(geometry, material, put) {
    if (!pines.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, pines.length);
    pines.forEach((item, i) => { put(place, item); mesh.setMatrixAt(i, place); });
    scene.add(mesh);
  }
  pile(new THREE.CylinderGeometry(0.08, 0.1, 1, 7), flat(C.trunk), (m, p) => {
    m.makeScale(p.s, p.s * 0.7, p.s); m.setPosition(p.x, p.s * 0.35, p.z);
  });
  pile(new THREE.ConeGeometry(0.7, 1, 7), flat(C.pine), (m, p) => {
    m.makeScale(p.s, p.s * 0.95, p.s); m.setPosition(p.x, p.s * 0.95, p.z);
  });
  pile(new THREE.ConeGeometry(0.5, 0.8, 7), flat(C.pineLite), (m, p) => {
    m.makeScale(p.s, p.s * 0.9, p.s); m.setPosition(p.x, p.s * 1.45, p.z);
  });
  pile(new THREE.ConeGeometry(0.22, 0.28, 7), flat(0xf7fbff), (m, p) => {
    m.makeScale(p.s, p.s, p.s); m.setPosition(p.x, p.s * 1.85, p.z);
  });
}

function addCabin(scene, kit) {
  const { bx, shade, flat, mat } = kit;
  const { x: cx, z: cz, w: CW, d: CD, h: CH } = CABIN;
  const rows = 8;
  const rowH = CH / rows;
  for (let i = 0; i < rows; i++) {
    const color = i % 2 ? C.logA : C.logB;
    bx(CW, rowH * 0.9, CD, color, cx, rowH * (i + 0.5), cz, scene, flat(color));
  }
  bx(CW + 0.35, 0.1, CD + 0.28, C.roof, cx, 0.06, cz);
  shade(2.6, cx, cz + 0.4, 0.2);
  const trim = 0x4a2e1c;
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffe7c2, emissive: 0xffa030, emissiveIntensity: 2.15, roughness: 0.28,
  });
  const frontZ = cz + CD / 2;
  bx(0.62, 1.05, 0.08, 0x5a3218, cx - 1.35, 0.58, frontZ + 0.02);
  bx(0.7, 1.12, 0.05, trim, cx - 1.35, 0.58, frontZ - 0.01);
  const doorWreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), mat(0x1b6b32));
  doorWreath.position.set(cx - 1.35, 0.85, frontZ + 0.08);
  scene.add(doorWreath);
  for (const wx of [cx + 0.45, cx + 1.5]) {
    bx(0.78, 0.7, 0.06, trim, wx, 0.92, frontZ + 0.01);
    bx(0.62, 0.52, 0.08, 0xffd59a, wx, 0.92, frontZ + 0.05, scene, winMat);
  }
  bx(0.06, 0.62, 0.7, trim, cx + CW / 2 + 0.01, 0.95, cz - 0.15);
  bx(0.08, 0.46, 0.52, 0xffd59a, cx + CW / 2 + 0.05, 0.95, cz - 0.15, scene, winMat);
  const pitch = 0.46;
  const rise = Math.tan(pitch) * (CD / 2);
  const slopeLen = (CD / 2) / Math.cos(pitch) + 0.34;
  const roofMat = mat(C.roof);
  for (const sign of [1, -1]) {
    const gable = new THREE.Group();
    gable.position.set(cx, CH + rise, cz);
    gable.rotation.x = sign * pitch;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(CW + 0.7, 0.14, slopeLen), roofMat);
    slab.position.set(0, 0.02, sign * (slopeLen / 2 - 0.02));
    gable.add(slab);
    scene.add(gable);
  }
  bx(CW + 0.55, 0.1, 0.22, C.cream, cx, CH + rise + 0.04, cz);
  const chimX = cx + 1.55;
  const chimZ = cz - 0.9;
  const chimBase = CH + rise - Math.tan(pitch) * (cz - chimZ);
  bx(0.4, 0.95, 0.4, 0x6d564c, chimX, chimBase + 0.4, chimZ);
  bx(0.52, 0.1, 0.52, 0x4a403c, chimX, chimBase + 0.9, chimZ);
  const windowLight = new THREE.PointLight(0xffb060, 1.85, 10, 2);
  windowLight.position.set(cx + 0.7, 1.35, frontZ + 0.7);
  scene.add(windowLight);
}

export function swingDoors(doors) {
  for (const door of Object.values(doors)) {
    door.hinge.rotation.y += (door.target - door.hinge.rotation.y) * 0.08;
  }
}

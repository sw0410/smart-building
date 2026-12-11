import * as THREE from 'three';
import { PALETTE as C } from './palette.js';
import { TREE } from './places.js';
import { BOUNDS } from '../garden_bear.js';

export function addDecor(scene, kit, lights) {
  const { bx, cyl, sph, cone, shade, flat, mat } = kit;
  const { treeGlow, lampGlow, ornamentMats, stringMats, haloOf } = lights;
  const treeX = TREE.x;
  const treeZ = TREE.z;
  cyl(0.22, 0.28, 0.7, C.trunk, treeX, 0.38, treeZ);
  // 본 트리는 가까이 있는 점광을 받으므로 매끄럽게 둔다. 배경 소나무만 면으로 깎는다.
  cone(1.75, 1.6, C.pine, treeX, 1.4, treeZ);
  cone(1.32, 1.35, C.pineLite, treeX, 2.25, treeZ);
  cone(0.86, 1.1, C.pine, treeX, 3.05, treeZ);
  cone(0.38, 0.3, C.cream, treeX, 3.5, treeZ);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), treeGlow);
  star.position.set(treeX, 3.82, treeZ);
  star.scale.set(1, 1.45, 1);
  scene.add(star);

  const ornamentSpots = ornamentMats.map(() => []);
  const garland = [];
  for (let i = 0; i < 64; i++) {
    const row = i % 8;
    const h = 0.95 + row * 0.32;
    const r = 1.5 - row * 0.15;
    const a = i * 0.7;
    const x = treeX + Math.cos(a) * r;
    const y = h;
    const z = treeZ + Math.sin(a) * r;
    ornamentSpots[i % ornamentMats.length].push({ x, y, z, s: 0.09 });
    if (i % 2 === 0) garland.push(new THREE.Vector3(x, y + 0.03, z));
  }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(garland), new THREE.LineBasicMaterial({ color: C.gold })));
  const ball = new THREE.SphereGeometry(1, 10, 8);
  const place = new THREE.Matrix4();
  ornamentSpots.forEach((spots, color) => {
    const mesh = new THREE.InstancedMesh(ball, ornamentMats[color], spots.length);
    const glow = new THREE.InstancedMesh(ball, haloOf.get(ornamentMats[color]), spots.length);
    spots.forEach((pt, i) => {
      place.makeScale(pt.s, pt.s, pt.s);
      place.setPosition(pt.x, pt.y, pt.z);
      mesh.setMatrixAt(i, place);
      place.makeScale(pt.s * 3.3, pt.s * 3.3, pt.s * 3.3);
      place.setPosition(pt.x, pt.y, pt.z);
      glow.setMatrixAt(i, place);
    });
    scene.add(mesh, glow);
  });

  const giftColors = [C.giftRed, C.giftGreen, C.giftGold].map(color => flat(color));
  const giftSpots = giftColors.map(() => []);
  const ribbonSpots = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 0.9;
    const rad = 1.15 + (i % 3) * 0.35;
    giftSpots[i % 3].push({ x: treeX + Math.cos(a) * rad, z: treeZ + Math.sin(a) * rad * 0.75, s: 0.3 + (i % 2) * 0.08 });
  }
  giftSpots[0].push({ x: -3.2, z: 0.4, s: 0.36 });
  giftSpots[1].push({ x: 3.4, z: -0.2, s: 0.32 });
  const giftGeo = new THREE.BoxGeometry(1, 0.8, 1);
  giftSpots.forEach((spots, color) => {
    const mesh = new THREE.InstancedMesh(giftGeo, giftColors[color], spots.length);
    spots.forEach((pt, i) => {
      place.makeScale(pt.s, pt.s, pt.s);
      place.setPosition(pt.x, pt.s * 0.4, pt.z);
      mesh.setMatrixAt(i, place);
      ribbonSpots.push(pt);
    });
    scene.add(mesh);
  });
  const ribbons = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.92, 1.05), mat(C.cream), ribbonSpots.length);
  ribbonSpots.forEach((pt, i) => {
    place.makeScale(pt.s, pt.s, pt.s);
    place.setPosition(pt.x, pt.s * 0.42, pt.z);
    ribbons.setMatrixAt(i, place);
  });
  scene.add(ribbons);

  const inside = BOUNDS.inside;
  function streetLamp(x, z, h = 1.7) {
    cyl(0.05, 0.07, h, C.post, x, h / 2, z);
    bx(0.28, 0.14, 0.28, 0, x, h + 0.02, z, scene, lampGlow);
    sph(0.1, 0, x, h - 0.02, z, scene, lampGlow);
  }
  for (const [x, z] of [[inside.minX + 0.7, inside.minZ + 0.7], [inside.maxX - 0.7, inside.minZ + 0.7],
    [inside.minX + 0.7, inside.maxZ - 0.8], [inside.maxX - 0.7, inside.maxZ - 0.8],
    [inside.minX + 0.7, -3.2], [inside.maxX - 0.7, -3.2],
    [-1.35, 3.4], [1.35, 5.2], [-1.35, 7.2], [1.35, 8.2]]) streetLamp(x, z);

  const bulbSpots = [];
  function drape(x0, z0, x1, z1, y = 1.15, droop = 0.28) {
    const n = 22;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const yy = y - droop * 4 * t * (1 - t);
      pts.push(new THREE.Vector3(x, yy, z));
      if (i % 2 === 0) bulbSpots.push({ x, y: yy - 0.05, z });
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a4250 })));
  }
  function arch(z) {
    const n = 16;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = -1.6 + 3.2 * t;
      const y = Math.sin(Math.PI * t) * 1.65 + 0.08;
      pts.push(new THREE.Vector3(x, y, z));
      if (i % 2 === 0) bulbSpots.push({ x, y: y - 0.05, z });
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a4250 })));
  }
  drape(inside.minX, inside.maxZ, BOUNDS.gate.minX - 0.05, inside.maxZ, 1.05, 0.18);
  drape(BOUNDS.gate.maxX + 0.05, inside.maxZ, inside.maxX, inside.maxZ, 1.05, 0.18);
  drape(inside.minX, inside.minZ, inside.maxX, inside.minZ, 1.2, 0.4);
  drape(inside.minX, inside.minZ, inside.minX, inside.maxZ, 1.15, 0.35);
  drape(inside.maxX, inside.minZ, inside.maxX, inside.maxZ, 1.15, 0.35);
  drape(-4.2, -0.4, 4.4, -1.2, 2.15, 0.55);
  drape(treeX - 1.6, treeZ + 0.2, treeX + 1.6, treeZ - 0.3, 2.4, 0.35);
  for (const z of [3.15, 5.15, 7.15]) arch(z);
  const bulbGeo = new THREE.SphereGeometry(0.062, 8, 6);
  stringMats.forEach((material, color) => {
    const spots = bulbSpots.filter((_, i) => i % stringMats.length === color);
    if (!spots.length) return;
    const mesh = new THREE.InstancedMesh(bulbGeo, material, spots.length);
    const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6), haloOf.get(material), spots.length);
    spots.forEach((pt, i) => {
      place.makeTranslation(pt.x, pt.y, pt.z);
      mesh.setMatrixAt(i, place);
      glow.setMatrixAt(i, place);
    });
    scene.add(mesh, glow);
  });

  snowman(kit, -4.8, 0.15, 1.15);
  snowman(kit, 6.2, -4.4, 0.9);
  shade(0.55, -4.8, 0.15, 0.2);
  shade(0.42, 6.2, -4.4, 0.18);
  addCanes(scene, mat, place, treeX, treeZ);
  addBenches(bx);
}

function snowman(kit, x, z, s) {
  const { bx, cyl, sph } = kit;
  const C = { snow: 0xf7fbff, hat: 0x222222, scarf: 0xd32f2f, nose: 0xe65100, wood: 0x6b4226 };
  sph(0.32 * s, C.snow, x, 0.32 * s, z);
  sph(0.22 * s, C.snow, x, 0.72 * s, z);
  sph(0.15 * s, 0xf4f7fb, x, 1.02 * s, z);
  cyl(0.16 * s, 0.16 * s, 0.05 * s, C.hat, x, 1.16 * s, z);
  cyl(0.09 * s, 0.1 * s, 0.22 * s, C.hat, x, 1.28 * s, z);
  bx(0.05 * s, 0.18 * s, 0.34 * s, C.scarf, x, 0.78 * s, z);
  sph(0.045 * s, C.nose, x, 1.02 * s, z + 0.14 * s);
  sph(0.03 * s, C.hat, x - 0.05 * s, 1.08 * s, z + 0.1 * s);
  sph(0.03 * s, C.hat, x + 0.05 * s, 1.08 * s, z + 0.1 * s);
  for (const y of [0.42, 0.58]) sph(0.035 * s, C.hat, x, y * s, z + 0.28 * s);
  cyl(0.02 * s, 0.02 * s, 0.4 * s, C.wood, x - 0.28 * s, 0.72 * s, z);
  cyl(0.02 * s, 0.02 * s, 0.4 * s, C.wood, x + 0.28 * s, 0.72 * s, z);
}

function addCanes(scene, mat, place, treeX, treeZ) {
  const canes = [];
  for (let i = 0; i < 8; i++) canes.push({ x: i % 2 ? 1.28 : -1.28, z: 2.9 + i * 0.72, h: 0.85 });
  canes.push({ x: treeX - 1.5, z: treeZ + 1.3, h: 0.7 }, { x: treeX + 1.6, z: treeZ + 1.1, h: 0.75 });
  const caneWhite = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), mat(0xf7f7f7), canes.length);
  const caneRed = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), mat(0xc62828), canes.length * 3);
  const caneHook = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 8), mat(0xc62828), canes.length);
  const hookQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  canes.forEach((cane, i) => {
    place.makeScale(1, cane.h, 1);
    place.setPosition(cane.x, cane.h / 2, cane.z);
    caneWhite.setMatrixAt(i, place);
    for (let b = 0; b < 3; b++) {
      place.makeScale(1, 1, 1);
      place.setPosition(cane.x, 0.18 + b * 0.22, cane.z);
      caneRed.setMatrixAt(i * 3 + b, place);
    }
    place.compose(new THREE.Vector3(cane.x + 0.1, cane.h + 0.02, cane.z), hookQ, new THREE.Vector3(1, 1, 1));
    caneHook.setMatrixAt(i, place);
  });
  scene.add(caneWhite, caneRed, caneHook);
}

function addBenches(bx) {
  const benchZ = 0.35;
  for (const x of [-3.3, 3.5]) {
    bx(1.05, 0.08, 0.38, 0x8d6a45, x, 0.32, benchZ);
    bx(1.05, 0.06, 0.36, 0xf4f7fb, x, 0.38, benchZ);
    bx(0.08, 0.28, 0.08, 0x5d4037, x - 0.42, 0.16, benchZ);
    bx(0.08, 0.28, 0.08, 0x5d4037, x + 0.42, 0.16, benchZ);
  }
}

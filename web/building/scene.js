// 빌딩 관제 3D: 앞면과 오른쪽 벽을 잘라 낸 3층 건물. 통신·인증은 모른다.
// 1층 재즈바(JAZZ, B 보드) · 2층 집 거실(LIVING)·부엌(KITCHEN, 가상) · 옥상 정원(GARDEN, C 보드)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPrimitives } from '../garden/primitives.js';
import { addSky } from '../garden/sky.js';

const FH = 3.4;               // 층 높이
const SLAB = 0.3;
const HALF_W = 7, HALF_D = 4;
const Y1 = SLAB, Y2 = FH + SLAB, YR = FH * 2 + SLAB;   // 각 층 바닥 윗면

export const ZONES = {
  JAZZ:    { box: [-HALF_W, Y1, -HALF_D, HALF_W, FH, HALF_D], color: 0xffa24a, lamp: [0, FH - 0.5, 0.4], power: 70 },
  LIVING:  { box: [-HALF_W, Y2, -HALF_D, 0, FH * 2, HALF_D], color: 0xffd6a0, lamp: [-3.5, FH * 2 - 0.5, 0.3], power: 46 },
  KITCHEN: { box: [0, Y2, -HALF_D, HALF_W, FH * 2, HALF_D], color: 0xeaf3ff, lamp: [3.5, FH * 2 - 0.5, 0.3], power: 46 },
  GARDEN:  { box: [-HALF_W, YR, -HALF_D, HALF_W, YR + 2.4, HALF_D], color: 0xffcf7e, lamp: [0, YR + 2.2, 0.8], power: 40 },
};

const VIEW = { frustum: 16.5, target: new THREE.Vector3(-1.2, 4.9, 0), offset: new THREE.Vector3(15, 8.5, 21) };

// 움직이지 않는 물체를 재질별로 하나로 합친다. 노트북 내장 그래픽에서도 부드럽게 돌도록.
function mergeStatic(root, skip) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.index || !o.geometry.attributes.normal) return;
    for (let a = o; a; a = a.parent) if (skip.has(a)) return;
    if (!groups.has(o.material.uuid)) groups.set(o.material.uuid, { mat: o.material, list: [] });
    groups.get(o.material.uuid).list.push(o);
  });
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { mat, list } of groups.values()) {
    if (list.length < 2) continue;
    let vc = 0, ic = 0;
    for (const m of list) { vc += m.geometry.attributes.position.count; ic += m.geometry.index.count; }
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), idx = new Uint32Array(ic);
    let vo = 0, io = 0;
    for (const m of list) {
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index;
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
      }
      for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo;
      vo += P.count; io += I.count;
      m.parent.remove(m);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    root.add(new THREE.Mesh(geo, mat));
  }
}

export function createBuildingScene(container) {
  const sizeOf = () => {
    const w = Math.max(320, Math.round(container.clientWidth || 960));
    return [w, Math.round(w * 9 / 16)];
  };
  const [W, H] = sizeOf();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(W, H);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);
  renderer.domElement.classList.add('bld-canvas');
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const [w, h] = sizeOf();
      const now = renderer.getSize(new THREE.Vector2());
      if (now.x !== w || now.y !== h) renderer.setSize(w, h);
    }).observe(container);
  }

  const scene = new THREE.Scene();
  const kit = createPrimitives(scene);
  addSky(scene, kit);            // 정원과 같은 밤하늘·달·별·먼 언덕
  const { bx, cyl, sph, cone, mat } = kit;

  // ───── 카메라 ─────
  const aspect = 16 / 9, fr = VIEW.frustum;
  const camera = new THREE.OrthographicCamera(-fr * aspect / 2, fr * aspect / 2, fr / 2, -fr / 2, 0.1, 200);
  camera.position.copy(VIEW.target).add(VIEW.offset);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(VIEW.target);
  controls.enablePan = false;
  controls.minZoom = 0.8; controls.maxZoom = 3.6;
  controls.minAzimuthAngle = -0.15; controls.maxAzimuthAngle = Math.PI / 2 - 0.1;
  controls.minPolarAngle = 0.6; controls.maxPolarAngle = Math.PI / 2 - 0.12;
  controls.update();

  // ───── 빛 ─────
  scene.add(new THREE.HemisphereLight(0xd8d2ec, 0x3a3040, 0.85));
  const moon = new THREE.DirectionalLight(0xc8d8ff, 0.7);
  moon.position.set(-10, 20, 14);
  scene.add(moon);

  // ───── 건물 밖: 눈 덮인 정원 ─────
  const outdoor = { snow: null };
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: 0x857d92, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(24, 20), new THREE.MeshStandardMaterial({ color: 0xa49cb2, roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, 0.01, 1);
    scene.add(lawn);
    bx(HALF_W * 2 + 1.2, 0.06, 1.6, 0x6a6474, 0, 0.03, HALF_D + 1.0);              // 건물 앞 돌바닥
    for (let i = 0; i < 9; i++) {                                                     // 정문 돌길
      for (const dx of [-0.45, 0.45]) {
        cyl(0.4, 0.42, 0.06, 0x77707f, -2 + dx + (i % 2 ? 0.12 : -0.12), 0.04, HALF_D + 2.2 + i * 0.75);
      }
    }
    // 울타리 (앞쪽 가운데는 문)
    const fenceMat = mat(0xece4d4);
    const capGlow = new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: new THREE.Color(0xffc870), emissiveIntensity: 1.4 });
    const FX = 12, FZ0 = -9, FZ1 = 11;
    const fenceRun = (ax, az, bx2, bz, gap) => {
      const len = Math.hypot(bx2 - ax, bz - az), n = Math.round(len / 1.2);
      for (let i = 0; i <= n; i++) {
        const x = ax + (bx2 - ax) * i / n, z = az + (bz - az) * i / n;
        if (gap && gap(x, z)) continue;
        bx(0.14, 0.8, 0.14, 0, x, 0.4, z, scene, fenceMat);
        if (i % 2 === 0) sph(0.07, 0, x, 0.86, z, scene, capGlow);
        if (i < n && !(gap && gap(x + (bx2 - ax) / n, z + (bz - az) / n))) {
          const mx = x + (bx2 - ax) / n / 2, mz = z + (bz - az) / n / 2;
          const rail = bx(Math.abs(bx2 - ax) / n + 0.05 || 0.06, 0.07, Math.abs(bz - az) / n + 0.05 || 0.06, 0, mx, 0.55, mz, scene, fenceMat);
          bx(rail.geometry.parameters.width, 0.07, rail.geometry.parameters.depth, 0, mx, 0.28, mz, scene, fenceMat);
        }
      }
    };
    fenceRun(-FX, FZ0, FX, FZ0);
    fenceRun(-FX, FZ0, -FX, FZ1);
    fenceRun(FX, FZ0, FX, FZ1);
    fenceRun(-FX, FZ1, FX, FZ1, (x) => x > -3.4 && x < -0.6);
    const gate = kit.sign('MIYUNG · SOYUNG', { w: 3.0, h: 0.5, fg: '#fff4d6', bg: '#2f5d43' });
    gate.position.set(-2, 1.35, FZ1); scene.add(gate);
    for (const dx of [-1.45, 1.45]) cyl(0.08, 0.08, 1.6, 0x5a3a26, -2 + dx, 0.8, FZ1);
    // 소나무 (눈 모자)
    const snowCap = mat(0xf4f7fc);
    const groundPine = (x, z, sc = 1, lit = false) => {
      cyl(0.14 * sc, 0.18 * sc, 0.6 * sc, 0x5a3a26, x, 0.3 * sc, z);
      const tiers = [[1.25, 1.5, 1.2], [0.95, 1.2, 1.95], [0.62, 1.0, 2.6]];
      for (const [rad, h, y] of tiers) {
        cone(rad * sc, h * sc, 0x2c6b40, x, y * sc, z, scene, kit.flat(0x2c6b40));
        cone(rad * 0.55 * sc, h * 0.35 * sc, 0, x, (y + h * 0.33) * sc, z, scene, snowCap);
      }
      if (lit) for (let i = 0; i < 10; i++) {
        const a = i * 1.9, y = (1.0 + (i % 5) * 0.35) * sc, rr = (1.1 - (i % 5) * 0.17) * sc;
        sph(0.07 * sc, 0, x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, scene,
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color([0xff4455, 0xffd54f, 0x66d18a, 0x7cc4ff][i % 4]), emissiveIntensity: 1.6 }));
      }
    };
    for (const [x, z, sc] of [[-10, -7.4, 1.5], [-7, -7.8, 1.25], [-4, -7.2, 1.6], [-1, -7.9, 1.3], [2.2, -7.3, 1.55], [5.2, -7.8, 1.2],
      [8.2, -7.2, 1.45], [10.6, -6.2, 1.2], [-10.6, -4, 1.3], [-10.4, -0.6, 1.1], [-10.6, 3, 1.35], [10.5, -3.2, 1.0],
      [-9.8, 9.6, 0.9], [9.6, 9.8, 0.8], [10.4, 6.4, 0.9]]) groundPine(x, z, sc);
    groundPine(-8.6, 6.4, 1.35, true);                                                // 불 켜진 마당 트리
    // 눈 덮인 덤불 (건물 둘레)
    for (const [x, z] of [[-7.9, -3], [-7.9, -1], [-7.9, 1], [-7.9, 3], [-5, -4.9], [-2, -4.9], [1, -4.9], [4, -4.9], [7.9, -2.5], [7.9, 0.5]]) {
      sph(0.48, 0x3f7f4a, x, 0.32, z);
      sph(0.3, 0xf4f8ff, x + 0.05, 0.62, z);
    }
    // 길가 낮은 등 (건물을 가리지 않게) + 마당 끝 가로등
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: new THREE.Color(0xffd890), emissiveIntensity: 2 });
    for (let i = 0; i < 4; i++) for (const x of [-3.2, -0.8]) {
      const z = HALF_D + 2.4 + i * 1.6;
      cyl(0.09, 0.11, 0.5, 0x2b2f36, x, 0.25, z);
      cyl(0.1, 0.1, 0.12, 0, x, 0.56, z, scene, lampGlow);
    }
    for (const [x, z] of [[-11, 10], [11, -8], [-11, -8]]) {
      cyl(0.06, 0.08, 2.4, 0x2b2f36, x, 1.2, z);
      sph(0.2, 0, x, 2.5, z, scene, lampGlow);
    }
    for (const [x, z] of [[-2, 7.8], [6.5, 6.5]]) {
      const lamp = new THREE.PointLight(0xffd8a0, 7, 9, 1.4);
      lamp.position.set(x, 2.4, z); scene.add(lamp);
    }
    // 얼어붙은 연못과 벤치
    const pond = new THREE.Mesh(new THREE.CircleGeometry(2.1, 32), new THREE.MeshStandardMaterial({ color: 0xb8d8ee, roughness: 0.15, metalness: 0.1, emissive: new THREE.Color(0x3a5a7a), emissiveIntensity: 0.25 }));
    pond.rotation.x = -Math.PI / 2; pond.position.set(5.6, 0.03, 8.2); pond.scale.set(1.3, 1, 1); scene.add(pond);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.12, 6, 32), mat(0x8a8494));
    rim.rotation.x = Math.PI / 2; rim.position.set(5.6, 0.05, 8.2); rim.scale.set(1.3, 1, 1); scene.add(rim);
    for (const [x, z, ry] of [[1.6, 8.6, 0], [-6.2, 8.2, 0.4]]) {
      const bench = new THREE.Group();
      const wood = mat(0x7a5236);
      for (const [w, h, d, y, zz] of [[1.8, 0.1, 0.5, 0.48, 0], [1.8, 0.45, 0.08, 0.75, -0.22]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(0, y, zz); bench.add(m);
      }
      for (const dx of [-0.75, 0.75]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.45), mat(0x2b2f36)); leg.position.set(dx, 0.22, 0); bench.add(leg); }
      const snowTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.45), mat(0xf4f8ff)); snowTop.position.set(0, 0.56, 0); bench.add(snowTop);
      bench.position.set(x, 0, z); bench.rotation.y = ry; scene.add(bench);
    }
    // 마당에 내리는 눈 (B 가변저항 '눈'과 같은 값)
    const N = 900;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = (Math.random() * 2 - 1) * 16;
      p[i * 3 + 1] = Math.random() * 14;
      p[i * 3 + 2] = (Math.random() * 2 - 1) * 12;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setDrawRange(0, 0);
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false })));
    outdoor.snow = { g, p, N };
  }

  // ───── 뼈대: 바닥판, 뒤·왼쪽 벽, 기둥, 유리 ─────
  const concrete = mat(0xc9cfd8);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x5fd4ff, transparent: true, opacity: 0.55 });
  function edged(mesh) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat);
    e.position.copy(mesh.position);
    scene.add(e);
    return mesh;
  }
  for (const y of [SLAB / 2, FH + SLAB / 2, FH * 2 + SLAB / 2]) {
    edged(bx(HALF_W * 2 + 0.4, SLAB, HALF_D * 2 + 0.4, 0, 0, y, 0, scene, concrete));
  }
  bx(HALF_W * 2 + 0.4, 0.5, 0.2, 0, 0, YR + 0.25, HALF_D + 0.1, scene, concrete);   // 옥상 난간(앞)
  bx(0.2, 0.5, HALF_D * 2 + 0.4, 0, HALF_W + 0.1, YR + 0.25, 0, scene, concrete);   // 옥상 난간(오른쪽)
  bx(HALF_W * 2 + 0.4, 0.5, 0.2, 0, 0, YR + 0.25, -HALF_D - 0.1, scene, concrete);
  bx(0.2, 0.5, HALF_D * 2 + 0.4, 0, -HALF_W - 0.1, YR + 0.25, 0, scene, concrete);
  for (const [x, z] of [[-HALF_W, -HALF_D], [HALF_W, -HALF_D], [-HALF_W, HALF_D], [HALF_W, HALF_D]]) {
    bx(0.32, FH * 2, 0.32, 0x9aa6b8, x, FH, z);
  }
  // 오른쪽 유리 (반투명, 안이 보이게)
  const glass = new THREE.MeshStandardMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.1, roughness: 0.1, metalness: 0.2, depthWrite: false });
  for (const y0 of [Y1, Y2]) {
    const g = bx(0.05, FH - SLAB, HALF_D * 2, 0, HALF_W, y0 + (FH - SLAB) / 2, 0, scene, glass);
    edged(g);
  }

  // 방마다 벽 색 (뒤·왼쪽 벽). 조명이 켜지면 벽이 그 색으로 은은하게 빛난다.
  const roomWalls = {};
  function walls(id, x0, x1, y0, color) {
    const h = FH - SLAB;
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: new THREE.Color(ZONES[id].color), emissiveIntensity: 0 });
    bx(x1 - x0, h, 0.2, 0, (x0 + x1) / 2, y0 + h / 2, -HALF_D, scene, m);
    if (x0 === -HALF_W) bx(0.2, h, HALF_D * 2, 0, -HALF_W, y0 + h / 2, 0, scene, m);
    const floor = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), roughness: 0.9, emissive: new THREE.Color(ZONES[id].color), emissiveIntensity: 0 });
    bx(x1 - x0 - 0.1, 0.04, HALF_D * 2 - 0.1, 0, (x0 + x1) / 2, y0 + 0.02, 0, scene, floor);
    roomWalls[id] = [m, floor];
  }
  walls('JAZZ', -HALF_W, HALF_W, Y1, 0x4a2430);
  walls('LIVING', -HALF_W, 0, Y2, 0xd8c3a2);
  walls('KITCHEN', 0, HALF_W, Y2, 0xdde4ea);
  bx(0.2, FH - SLAB, HALF_D * 2 - 2.2, 0xcab79a, 0, Y2 + (FH - SLAB) / 2, -1.1);   // 거실·부엌 사이 벽 (앞쪽은 문)

  // ───── 1층 재즈바 ─────
  const glowMats = { JAZZ: [], LIVING: [], KITCHEN: [], GARDEN: [] };
  const glowCache = new Map();
  const glow = (id, color, base = 0) => {          // 같은 구역·색은 재질 하나를 같이 쓴다 (그리는 횟수 절약)
    const key = `${id}:${color}:${base}`;
    if (glowCache.has(key)) return glowCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: base, roughness: 0.4 });
    m.userData.base = base;
    glowMats[id].push(m);
    glowCache.set(key, m);
    return m;
  };
  bx(4.6, 0.45, 3.2, 0x3a2418, -4.4, Y1 + 0.22, -2.3);                     // 무대
  bx(1.7, 0.9, 0.8, 0x0d0d10, -5, Y1 + 0.9, -2.9);                          // 피아노
  bx(1.7, 0.08, 0.35, 0xf4f4f4, -5, Y1 + 1.0, -2.45);
  cyl(0.03, 0.03, 1.5, 0x888888, -3.2, Y1 + 1.2, -1.6);                     // 마이크
  sph(0.1, 0x222222, -3.2, Y1 + 1.98, -1.6);
  const eq = [];                                                            // 음악 크기 막대
  for (let i = 0; i < 9; i++) {
    const m = new THREE.MeshStandardMaterial({ color: 0xff4fa3, emissive: new THREE.Color(i % 2 ? 0xff4fa3 : 0x58d6ff), emissiveIntensity: 1.4 });
    const bar = bx(0.22, 1, 0.08, 0, -6.4 + i * 0.4, Y1 + 1.6, -HALF_D + 0.42, scene, m);
    bar.userData.seed = Math.random() * 10;
    eq.push(bar);
  }
  bx(4.4, 1.1, 0.8, 0x5b3420, 4.4, Y1 + 0.55, -2.8);                       // 바 카운터
  bx(4.6, 0.08, 1.0, 0x2a1a10, 4.4, Y1 + 1.12, -2.8);
  for (let i = 0; i < 10; i++) {                                            // 병 선반
    const c = [0x3fa66a, 0xc8913a, 0x6fb3e0, 0xb33b4a][i % 4];
    cyl(0.07, 0.08, 0.42, 0, 2.5 + i * 0.42, Y1 + 2.0, -HALF_D + 0.25, scene, glow('JAZZ', c, 0.1));
  }
  bx(4.6, 0.06, 0.3, 0x3a2418, 4.4, Y1 + 1.78, -HALF_D + 0.25);
  for (const [x, z] of [[-0.8, 1.4], [1.6, 0.2], [3.6, 2.2], [-2.8, 2.6]]) { // 둥근 탁자와 촛불 등
    cyl(0.55, 0.55, 0.06, 0x2b1a12, x, Y1 + 0.8, z);
    cyl(0.06, 0.06, 0.78, 0x2b1a12, x, Y1 + 0.4, z);
    sph(0.13, 0, x, Y1 + 0.95, z, scene, glow('JAZZ', 0xffb35a));
    for (const a of [0.6, 3.6]) bx(0.4, 0.5, 0.4, 0x6b2b36, x + Math.cos(a) * 0.85, Y1 + 0.25, z + Math.sin(a) * 0.85);
  }
  for (let i = 0; i < 5; i++) {                                             // 천장 전구
    cyl(0.01, 0.01, 0.6, 0x333333, -5 + i * 2.5, FH - 0.3, 0.6);
    sph(0.16, 0, -5 + i * 2.5, FH - 0.65, 0.6, scene, glow('JAZZ', 0xffc46e));
  }
  const jazzSign = kit.sign('JAZZ BAR', { w: 3.2, h: 0.7, fg: '#ffe4f2', bg: '#7a1650' });
  jazzSign.position.set(4.4, Y1 + 2.55, -HALF_D + 0.13);
  scene.add(jazzSign);

  // ───── 1층 재즈바 더 꾸미기 ─────
  const fx = { beams: [], tiles: [], fire: [], candles: [] };
  const plain = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...opts });
  function put(geo, material, x, y, z, rot) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    scene.add(m);
    return m;
  }
  const STAGE_TOP = Y1 + 0.45;
  // 무대 뒤 벨벳 커튼 (주름)
  const velvet = plain(0x6e0f1f, { roughness: 0.95 });
  for (let i = 0; i < 22; i++) {
    put(new THREE.CylinderGeometry(0.12, 0.12, FH - STAGE_TOP - 0.15, 8), velvet, -6.75 + i * 0.22, STAGE_TOP + (FH - STAGE_TOP - 0.15) / 2, -HALF_D + 0.2);
  }
  bx(4.9, 0.28, 0.3, 0xc9a24a, -4.4, FH - 0.2, -HALF_D + 0.22);              // 커튼 위 금색 장식
  // 드럼
  put(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 20), plain(0xb3263a), -2.9, STAGE_TOP + 0.36, -3.05, [Math.PI / 2, 0, 0]);
  put(new THREE.CylinderGeometry(0.3, 0.3, 0.32, 20), plain(0xf2f2f2), -2.9, STAGE_TOP + 0.36, -2.88, [Math.PI / 2, 0, 0]);
  put(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16), plain(0xb3263a), -3.45, STAGE_TOP + 0.62, -2.55);
  put(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 16), plain(0xb3263a), -2.7, STAGE_TOP + 0.85, -3.0);
  for (const [x, z, h] of [[-2.3, -2.6, 1.05], [-3.75, -2.95, 1.2]]) {
    cyl(0.02, 0.02, h, 0x9a9a9a, x, STAGE_TOP + h / 2, z);
    put(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 20), plain(0xe0b84a, { metalness: 0.8, roughness: 0.3 }), x, STAGE_TOP + h, z);
  }
  // 콘트라베이스
  const wood = plain(0x8a4a22);
  put(new THREE.SphereGeometry(0.34, 16, 12), wood, -6.2, STAGE_TOP + 0.45, -1.5).scale.set(1, 1.15, 0.45);
  put(new THREE.SphereGeometry(0.27, 16, 12), wood, -6.2, STAGE_TOP + 0.95, -1.5).scale.set(1, 1.1, 0.45);
  bx(0.08, 1.2, 0.06, 0x2a1508, -6.2, STAGE_TOP + 1.65, -1.5);
  put(new THREE.TorusGeometry(0.08, 0.025, 6, 12), plain(0x2a1508), -6.2, STAGE_TOP + 2.28, -1.5);
  // 색소폰 (금색)
  const brass = plain(0xe8b84a, { metalness: 0.85, roughness: 0.25 });
  put(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 12), brass, -3.9, STAGE_TOP + 0.75, -1.1, [0, 0, 0.25]);
  put(new THREE.ConeGeometry(0.16, 0.25, 16, 1, true), brass, -3.78, STAGE_TOP + 0.33, -1.1, [Math.PI, 0, -0.6]);
  cyl(0.02, 0.02, 0.7, 0x333333, -3.95, STAGE_TOP + 0.35, -1.1);
  // 무대 조명 빛줄기 (재즈바 밝기만큼 진해진다)
  for (const x of [-5.6, -4.2, -2.9]) {
    const beam = put(new THREE.ConeGeometry(0.85, FH - STAGE_TOP - 0.2, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      x, STAGE_TOP + (FH - STAGE_TOP - 0.2) / 2, -2.1);
    fx.beams.push(beam);
    cyl(0.12, 0.16, 0.25, 0x1a1a1a, x, FH - 0.2, -2.1);
  }
  // 무대 앞 댄스 플로어 (음악에 맞춰 반짝)
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const c = [0xff4fa3, 0x58d6ff, 0xffd166, 0x8a5cff][(i + j) % 4];
    const tile = bx(0.56, 0.03, 0.56, 0, -6.2 + i * 0.6, Y1 + 0.05, -0.2 + j * 0.6, scene,
      new THREE.MeshStandardMaterial({ color: 0x1a1a24, emissive: new THREE.Color(c), emissiveIntensity: 0, roughness: 0.3 }));
    tile.userData.seed = i * 1.7 + j * 2.3;
    fx.tiles.push(tile);
  }
  // 바: 스툴, 아래 선반 병, 펜던트 등
  for (const x of [2.9, 3.8, 4.7, 5.6]) {
    cyl(0.03, 0.05, 0.75, 0x222222, x, Y1 + 0.38, -1.95);
    cyl(0.22, 0.2, 0.09, 0xa11d2e, x, Y1 + 0.8, -1.95);
  }
  bx(4.6, 0.06, 0.3, 0x3a2418, 4.4, Y1 + 1.25, -HALF_D + 0.25);
  for (let i = 0; i < 11; i++) {
    const c = [0x2f7d4f, 0xd8a24a, 0x9fd0ef, 0x8f2d3c, 0xf2e6c8][i % 5];
    cyl(0.06, 0.07, 0.34 + (i % 3) * 0.06, 0, 2.4 + i * 0.4, Y1 + 1.48, -HALF_D + 0.25, scene, glow('JAZZ', c, 0.12));
  }
  for (const x of [3.2, 4.4, 5.6]) {
    cyl(0.01, 0.01, 0.9, 0x222222, x, FH - 0.45, -2.6);
    put(new THREE.ConeGeometry(0.22, 0.22, 16, 1, true), plain(0x1d1d22, { side: THREE.DoubleSide }), x, FH - 0.98, -2.6);
    sph(0.09, 0, x, FH - 1.05, -2.6, scene, glow('JAZZ', 0xffc46e));
  }
  // 탁자 위 촛불 (흔들림)
  for (const [x, z] of [[-0.8, 1.4], [1.6, 0.2], [3.6, 2.2], [-2.8, 2.6]]) {
    const flame = sph(0.05, 0, x + 0.25, Y1 + 0.95, z + 0.15, scene, glow('JAZZ', 0xffa040));
    fx.candles.push(flame);
    cyl(0.04, 0.04, 0.1, 0xf4ead8, x + 0.25, Y1 + 0.88, z + 0.15);
  }
  // 왼쪽 벽 포스터, 뒤 벽 리스, 구석 작은 트리
  const poster = kit.sign('LIVE JAZZ · FRI', { w: 1.8, h: 0.9, fg: '#ffe9b0', bg: '#1c2a4a' });
  poster.position.set(-HALF_W + 0.12, Y1 + 1.9, 1.4); poster.rotation.y = Math.PI / 2; scene.add(poster);
  const poster2 = kit.sign('♪ CHRISTMAS NIGHT', { w: 1.8, h: 0.6, fg: '#fff4f4', bg: '#7a1650' });
  poster2.position.set(-HALF_W + 0.12, Y1 + 1.1, 2.9); poster2.rotation.y = Math.PI / 2; scene.add(poster2);
  put(new THREE.TorusGeometry(0.38, 0.11, 8, 24), plain(0x2f7a45), 0.6, Y1 + 2.15, -HALF_D + 0.18);
  sph(0.1, 0xc62a3a, 0.6, Y1 + 1.78, -HALF_D + 0.26);
  for (let i = 0; i < 6; i++) sph(0.05, 0, 0.6 + Math.cos(i) * 0.38, Y1 + 2.15 + Math.sin(i) * 0.38, -HALF_D + 0.3, scene, glow('JAZZ', [0xff4455, 0xffd54f][i % 2], 0.3));
  cone(0.45, 0.8, 0x2f7a45, 6.2, Y1 + 0.7, 3.0); cone(0.32, 0.6, 0x37894f, 6.2, Y1 + 1.15, 3.0);
  sph(0.08, 0, 6.2, Y1 + 1.5, 3.0, scene, glow('JAZZ', 0xffd75e, 0.5));
  cyl(0.16, 0.13, 0.3, 0xa11d2e, 6.2, Y1 + 0.15, 3.0);

  // ───── 2층 거실 ─────
  bx(5.2, 0.03, 3.4, 0x8a5a44, -3.6, Y2 + 0.05, 0.4);                       // 러그
  bx(3.2, 0.45, 1.0, 0x41607e, -3.6, Y2 + 0.3, 1.9);                        // 소파
  bx(3.2, 0.55, 0.3, 0x36506a, -3.6, Y2 + 0.75, 2.3);
  bx(0.3, 0.6, 1.0, 0x36506a, -5.3, Y2 + 0.5, 1.9);
  bx(0.3, 0.6, 1.0, 0x36506a, -1.9, Y2 + 0.5, 1.9);
  bx(1.4, 0.35, 0.8, 0x6b4a30, -3.6, Y2 + 0.2, 0.3);                        // 탁자
  bx(2.4, 0.5, 0.45, 0x3b2a20, -4.6, Y2 + 0.25, -3.5);                      // TV 장
  const tv = bx(2.2, 1.25, 0.08, 0, -4.6, Y2 + 1.35, -3.62, scene, glow('LIVING', 0x3b7bd8, 0.25));
  // 창문과 커튼 (가변저항 = 커튼)
  const win = { x: -1.6, y: Y2 + 1.7, w: 2.4, h: 1.7 };
  bx(win.w + 0.2, win.h + 0.2, 0.06, 0xf4efe6, win.x, win.y, -HALF_D + 0.12);
  const night = new THREE.MeshBasicMaterial({ color: 0x1b2d5a });
  bx(win.w, win.h, 0.05, 0, win.x, win.y, -HALF_D + 0.15, scene, night);
  sph(0.18, 0, win.x + 0.6, win.y + 0.45, -HALF_D + 0.17, scene, new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  const curtainMat = mat(0xb23a48);
  const curtainL = bx(1, win.h + 0.3, 0.06, 0, 0, win.y, -HALF_D + 0.22, scene, curtainMat);
  const curtainR = bx(1, win.h + 0.3, 0.06, 0, 0, win.y, -HALF_D + 0.22, scene, curtainMat);
  bx(win.w + 0.6, 0.05, 0.05, 0x8a8a8a, win.x, win.y + win.h / 2 + 0.2, -HALF_D + 0.24);
  cyl(0.18, 0.22, 0.12, 0, -3.6, FH * 2 - 0.2, 0.3, scene, glow('LIVING', 0xffe0b0));   // 천장등
  cone(0.45, 0.4, 0xece3d3, -0.8, Y2 + 1.4, 2.9);                          // 스탠드
  cyl(0.03, 0.03, 1.2, 0x555555, -0.8, Y2 + 0.6, 2.9);
  sph(0.14, 0, -0.8, Y2 + 1.25, 2.9, scene, glow('LIVING', 0xffd08a));
  cyl(0.25, 0.2, 0.5, 0xc9774a, -6.3, Y2 + 0.25, 3.1);                      // 화분
  cone(0.5, 1.2, 0x3f8f55, -6.3, Y2 + 1.0, 3.1);

  // ───── 2층 부엌 ─────
  bx(5.2, 1.0, 0.8, 0xf3f5f7, 3.9, Y2 + 0.5, -3.45);                        // 조리대
  bx(5.3, 0.08, 0.9, 0x55606e, 3.9, Y2 + 1.04, -3.45);
  bx(0.9, 0.06, 0.5, 0x9aa5b1, 2.6, Y2 + 1.08, -3.45);                      // 싱크
  bx(1.0, 0.04, 0.6, 0x15181c, 4.8, Y2 + 1.09, -3.45);                      // 레인지
  for (const [dx, dz] of [[-0.25, -0.12], [0.25, -0.12], [-0.25, 0.14], [0.25, 0.14]]) {
    cyl(0.1, 0.1, 0.02, 0, 4.8 + dx, Y2 + 1.12, -3.45 + dz, scene, glow('KITCHEN', 0xff5533, 0.2));
  }
  bx(1.2, 0.6, 0.7, 0xc0c7d0, 4.8, Y2 + 2.5, -3.5);                         // 후드
  bx(1.1, 2.3, 0.9, 0xd6dde5, 0.75, Y2 + 1.15, -3.4);                       // 냉장고
  bx(0.04, 0.5, 0.04, 0x8f99a5, 1.25, Y2 + 1.4, -2.94);
  // 환기팬 (가변저항 = 팬 세기)
  const fan = new THREE.Group();
  fan.position.set(6.4, Y2 + 2.25, -HALF_D + 0.18);
  scene.add(fan);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 8, 32), mat(0x8f99a5));
  fan.add(ring);
  const blades = new THREE.Group();
  fan.add(blades);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.02), mat(0x5d6875));
    b.position.set(Math.cos(i * Math.PI / 2) * 0.26, Math.sin(i * Math.PI / 2) * 0.26, 0.02);
    b.rotation.z = i * Math.PI / 2 + Math.PI / 2 + 0.35;
    blades.add(b);
  }
  blades.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12).rotateX(Math.PI / 2), mat(0x3a434e)));
  cyl(0.9, 0.9, 0.06, 0xe9dcc6, 3.8, Y2 + 0.78, 1.2);                       // 식탁
  cyl(0.07, 0.07, 0.75, 0xa58a6a, 3.8, Y2 + 0.38, 1.2);
  for (const dx of [-1.25, 1.25]) bx(0.5, 0.9, 0.5, 0x7d93a8, 3.8 + dx, Y2 + 0.45, 1.2);
  cyl(0.01, 0.01, 0.9, 0x444444, 3.8, FH * 2 - 0.45, 1.2);
  cone(0.35, 0.3, 0, 3.8, FH * 2 - 0.95, 1.2, scene, glow('KITCHEN', 0xf4f8ff));
  for (let i = 0; i < 3; i++) bx(0.7, 0.04, 0.3, 0x8b6b4a, 2.2 + i * 0.9, Y2 + 2.15, -HALF_D + 0.2);  // 선반

  // ───── 옥상 정원 ─────
  bx(HALF_W * 2 - 0.4, 0.12, HALF_D * 2 - 0.4, 0x4d7a48, 0, YR + 0.06, 0);   // 잔디
  bx(HALF_W * 2 - 0.4, 0.04, HALF_D * 2 - 0.4, 0xf2f6fb, 0, YR + 0.14, 0, scene,
    new THREE.MeshStandardMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.55, roughness: 1 }));
  function pine(x, z, s = 1, star = false) {
    cyl(0.1 * s, 0.12 * s, 0.4 * s, 0x5a3a26, x, YR + 0.3 * s, z);
    cone(0.9 * s, 1.3 * s, 0x2f7a45, x, YR + 1.0 * s, z);
    cone(0.68 * s, 1.0 * s, 0x37894f, x, YR + 1.55 * s, z);
    cone(0.45 * s, 0.8 * s, 0x41975a, x, YR + 2.0 * s, z);
    if (star) sph(0.15 * s, 0, x, YR + 2.5 * s, z, scene, glow('GARDEN', 0xffd75e, 0.6));
  }
  pine(-4.6, -1.8, 1.15, true);
  for (const [x, z] of [[-6, 2.6], [5.8, -2.8], [6, 2.4], [-6.2, -3.2]]) pine(x, z, 0.6);
  for (let i = 0; i < 6; i++) {                                              // 트리 장식
    const a = i * 1.05;
    sph(0.09, 0, -4.6 + Math.cos(a) * 0.55, YR + 1.2 + (i % 3) * 0.35, -1.8 + Math.sin(a) * 0.55, scene,
      glow('GARDEN', [0xff4455, 0xffd54f, 0x66d18a][i % 3], 0.3));
  }
  bx(1.8, 0.12, 0.5, 0x7a5236, 1.5, YR + 0.55, -2.8);                       // 벤치
  for (const dx of [-0.7, 0.7]) bx(0.1, 0.45, 0.4, 0x3a3a3a, 1.5 + dx, YR + 0.3, -2.8);
  // 입구 아치 (조이스틱을 누르면 이리로 들어간다)
  for (const dx of [-1.1, 1.1]) cyl(0.08, 0.08, 2.0, 0x8a6a4a, 0.6 + dx, YR + 1.0, 2.6);
  const arch = kit.sign('CHRISTMAS GARDEN', { w: 2.8, h: 0.45, fg: '#fff4d6', bg: '#7f1d1d' });
  arch.position.set(0.6, YR + 2.1, 2.62);
  scene.add(arch);
  // 난간 전구 (C 보드 밝기)
  const fairy = [];
  for (let i = 0; i <= 28; i++) {
    const x = -HALF_W + i * (HALF_W * 2 / 28);
    fairy.push(sph(0.08, 0, x, YR + 0.62 + Math.sin(i * 0.9) * 0.04, HALF_D + 0.1, scene, glow('GARDEN', [0xffd38a, 0xfff0d0, 0xffb870][i % 3])));
  }
  for (let i = 1; i <= 15; i++) {
    const z = HALF_D - i * (HALF_D * 2 / 16);
    fairy.push(sph(0.08, 0, HALF_W + 0.1, YR + 0.62, z, scene, glow('GARDEN', [0xffd38a, 0xfff0d0, 0xffb870][i % 3])));
  }
  for (const [x, z] of [[-1.8, 2.8], [3.8, 2.8]]) {                         // 가로등
    cyl(0.05, 0.06, 1.6, 0x2b2f36, x, YR + 0.8, z);
    sph(0.17, 0, x, YR + 1.7, z, scene, glow('GARDEN', 0xffe2a8));
  }

  // ───── 옥상 더 꾸미기 ─────
  const RT = YR + 0.14;   // 옥상 바닥 윗면
  // 머리 위 전구 줄 (C 보드 밝기)
  const poleH = 3.0;
  const poles = [[-6.6, -3.6], [6.6, -3.6], [-6.6, 3.2], [6.6, 3.2]];
  for (const [x, z] of poles) { cyl(0.06, 0.07, poleH, 0x2b2f36, x, RT + poleH / 2, z); sph(0.08, 0x2b2f36, x, RT + poleH, z); }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2a2a });
  for (const [[ax, az], [bx2, bz]] of [[poles[0], poles[3]], [poles[1], poles[2]], [poles[0], poles[1]], [poles[2], poles[3]]]) {
    const pts = [];
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const y = RT + poleH - 0.05 - Math.sin(Math.PI * t) * 0.9;
      pts.push(new THREE.Vector3(ax + (bx2 - ax) * t, y, az + (bz - az) * t));
      if (i % 2 === 1) sph(0.075, 0, pts[i].x, y - 0.1, pts[i].z, scene, glow('GARDEN', [0xffd38a, 0xfff0d0, 0xffb870, 0xff8a7a][i % 4]));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }
  // 트리 아래 선물 상자
  for (const [dx, dz, w, h, c, rib] of [[0.9, 0.5, 0.45, 0.35, 0xc62a3a, 0xffd54f], [0.3, 1.0, 0.38, 0.3, 0x2f7a45, 0xffffff],
    [-0.8, 0.8, 0.5, 0.4, 0xffd54f, 0xc62a3a], [1.2, -0.3, 0.32, 0.28, 0x3b6fd8, 0xffffff], [-0.2, 1.2, 0.3, 0.45, 0xffffff, 0xc62a3a]]) {
    const x = -4.6 + dx, z = -1.8 + dz;
    bx(w, h, w, c, x, RT + h / 2, z);
    bx(w + 0.02, h + 0.02, 0.07, rib, x, RT + h / 2, z);
    bx(0.07, h + 0.02, w + 0.02, rib, x, RT + h / 2, z);
    sph(0.07, rib, x, RT + h + 0.04, z);
  }
  // 눈사람
  const snowWhite = plain(0xf7fbff, { roughness: 0.9 });
  const sx = 4.4, sz = 0.6;
  put(new THREE.SphereGeometry(0.5, 20, 16), snowWhite, sx, RT + 0.45, sz);
  put(new THREE.SphereGeometry(0.36, 20, 16), snowWhite, sx, RT + 1.12, sz);
  put(new THREE.SphereGeometry(0.26, 20, 16), snowWhite, sx, RT + 1.6, sz);
  for (const dx of [-0.09, 0.09]) sph(0.035, 0x111111, sx + dx, RT + 1.66, sz + 0.23);
  put(new THREE.ConeGeometry(0.05, 0.28, 10), plain(0xff7a1a), sx, RT + 1.6, sz + 0.36, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) sph(0.035, 0x111111, sx, RT + 0.95 + i * 0.14, sz + 0.35);
  put(new THREE.TorusGeometry(0.27, 0.07, 8, 20), plain(0xc62a3a), sx, RT + 1.38, sz, [Math.PI / 2, 0, 0]);
  cyl(0.24, 0.24, 0.04, 0x111111, sx, RT + 1.82, sz);
  cyl(0.17, 0.17, 0.3, 0x111111, sx, RT + 1.98, sz);
  bx(0.05, 0.05, 0.6, 0x5a3a26, sx + 0.42, RT + 1.15, sz, scene).rotation.z = 0.6;
  bx(0.05, 0.05, 0.6, 0x5a3a26, sx - 0.42, RT + 1.15, sz, scene).rotation.z = -0.6;
  // 모닥불과 의자
  const fpx = 0.9, fpz = -0.4;
  put(new THREE.TorusGeometry(0.5, 0.14, 8, 18), plain(0x7c7f86), fpx, RT + 0.12, fpz, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) bx(0.7, 0.1, 0.1, 0x5a3a26, fpx, RT + 0.12, fpz).rotation.y = i * Math.PI / 4;
  for (const [dx, dz, s2] of [[0, 0, 1], [0.12, 0.08, 0.7], [-0.1, -0.05, 0.6]]) {
    const f = put(new THREE.ConeGeometry(0.2 * s2, 0.6 * s2, 10), new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: new THREE.Color(0xff6a1a), emissiveIntensity: 0, transparent: true, opacity: 0.92 }),
      fpx + dx, RT + 0.3 + 0.3 * s2, fpz + dz);
    f.userData.seed = Math.random() * 10;
    fx.fire.push(f);
  }
  const fireLight = new THREE.PointLight(0xff8a3a, 0, 6, 1.6);
  fireLight.position.set(fpx, RT + 0.8, fpz);
  scene.add(fireLight);
  for (const a of [0.4, 2.2, 4.0]) {
    const cx = fpx + Math.cos(a) * 1.35, cz = fpz + Math.sin(a) * 1.35;
    const chair = new THREE.Group();
    chair.position.set(cx, RT, cz);
    chair.rotation.y = -a - Math.PI / 2;
    const cm = plain(0xd9b27a);
    for (const [w, h, d, x, y, z] of [[0.6, 0.06, 0.55, 0, 0.35, 0], [0.6, 0.6, 0.06, 0, 0.65, -0.28], [0.06, 0.35, 0.06, -0.26, 0.17, 0.22], [0.06, 0.35, 0.06, 0.26, 0.17, 0.22], [0.06, 0.35, 0.06, -0.26, 0.17, -0.22], [0.06, 0.35, 0.06, 0.26, 0.17, -0.22]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cm); m.position.set(x, y, z); chair.add(m);
    }
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.4), plain([0xc62a3a, 0x2f7a45, 0x3b6fd8][Math.round(a) % 3]));
    blanket.position.set(0, 0.39, 0.02); chair.add(blanket);
    scene.add(chair);
  }
  // 빛나는 순록 장식
  const deer = glow('GARDEN', 0xfff1cf, 0.15);
  const rx = 5.0, rz = -1.4;
  bx(0.9, 0.36, 0.3, 0, rx, RT + 0.95, rz, scene, deer);
  for (const [dx, dz] of [[-0.35, -0.1], [-0.35, 0.1], [0.35, -0.1], [0.35, 0.1]]) cyl(0.04, 0.04, 0.78, 0, rx + dx, RT + 0.39, rz + dz, scene, deer);
  bx(0.14, 0.45, 0.14, 0, rx + 0.5, RT + 1.3, rz, scene, deer).rotation.z = -0.35;
  bx(0.32, 0.18, 0.18, 0, rx + 0.7, RT + 1.52, rz, scene, deer);
  for (const dz of [-0.07, 0.07]) {
    cyl(0.02, 0.02, 0.4, 0, rx + 0.6, RT + 1.78, rz + dz * 2.5, scene, deer).rotation.x = dz * 6;
    cyl(0.02, 0.02, 0.2, 0, rx + 0.5, RT + 1.9, rz + dz * 3.5, scene, deer).rotation.z = 0.8;
  }
  sph(0.06, 0, rx + 0.88, RT + 1.5, rz, scene, glow('GARDEN', 0xff3344, 0.4));
  // 입구에서 모닥불까지 돌길 + 지팡이 사탕
  for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(0.26, 0.28, 0.05, 10), plain(0x9aa0a8), 0.6 + Math.sin(i * 0.9) * 0.15, RT + 0.03, 2.4 - i * 0.42);
  const red = plain(0xd8263a), white = plain(0xffffff);
  for (const [x, z] of [[-0.3, 2.0], [1.5, 2.0], [-0.3, 1.1], [1.5, 1.1]]) {
    for (let k = 0; k < 6; k++) put(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), k % 2 ? white : red, x, RT + 0.06 + k * 0.12, z);
    put(new THREE.TorusGeometry(0.11, 0.05, 8, 12, Math.PI), red, x + (x < 0.6 ? 0.11 : -0.11), RT + 0.72, z);
  }
  // 뒤쪽 화단과 눈 덮인 덤불
  bx(2.6, 0.4, 0.7, 0x7a5236, -1.6, RT + 0.2, -3.25);
  for (let i = 0; i < 4; i++) {
    sph(0.3, 0x3f7f4a, -2.55 + i * 0.63, RT + 0.55, -3.25);
    sph(0.18, 0xf4f8ff, -2.5 + i * 0.63, RT + 0.76, -3.2);
  }

  // ───── 눈 (옥상 위) ─────
  const SNOW_N = 700;
  const snowGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * (HALF_W + 3);
    pos[i * 3 + 1] = YR + Math.random() * 6;
    pos[i * 3 + 2] = (Math.random() * 2 - 1) * (HALF_D + 3);
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snowGeo.setDrawRange(0, 0);
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false }));
  scene.add(snowPts);

  // ───── 구역: 조명, 선택 표시, 고르기용 상자 ─────
  const zones = {};
  const picks = [];
  for (const [id, z] of Object.entries(ZONES)) {
    const [x0, y0, z0, x1, y1, z1] = z.box;
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const center = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const pick = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    pick.position.copy(center);
    pick.userData.id = id;
    scene.add(pick);
    picks.push(pick);
    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x4fd1ff, transparent: true, opacity: 0, depthWrite: false }));
    fill.position.copy(center);
    scene.add(fill);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: 0 }));
    edge.position.copy(center);
    edge.scale.setScalar(1.005);
    scene.add(edge);
    const light = new THREE.PointLight(z.color, 0, 0, 1.6);
    light.position.set(...z.lamp);
    scene.add(light);
    zones[id] = { center, fill, edge, light, shown: 0, goal: 0, online: true, busy: false, sel: 0, flash: 0 };
  }

  // ───── 상태 ─────
  let selected = 'JAZZ';
  let closeUp = false;
  let dive = null;              // 옥상으로 들어가는 연출
  const feat = { music: 0, curtain: 0, fan: 0, snow: 0 };
  const shownFeat = { music: 0, curtain: 0, fan: 0 };
  const camGoal = { target: VIEW.target.clone(), zoom: 1, offset: VIEW.offset.clone() };
  const LOW = new THREE.Vector3(17, 3.2, 20);     // 층 안을 들여다보는 낮은 시점 (위층 바닥에 가리지 않게)
  function aim() {
    const z = zones[selected];
    if (closeUp) {
      camGoal.target.copy(z.center);
      camGoal.zoom = selected === 'JAZZ' ? 1.8 : selected === 'GARDEN' ? 1.9 : 2.1;
      camGoal.offset.copy(selected === 'GARDEN' ? VIEW.offset : LOW);
    } else {
      camGoal.offset.copy(VIEW.offset);
      camGoal.target.set(VIEW.target.x, 0.6 * VIEW.target.y + 0.4 * z.center.y, 0);
      camGoal.zoom = 1;
    }
  }
  aim();

  mergeStatic(scene, new Set([...eq, curtainL, curtainR, fan, ...fx.candles, ...fx.fire, ...fx.tiles, ...fx.beams,
    ...picks, ...Object.values(zones).map(z => z.fill)]));

  let active = true;
  let dragging = false;
  let dragTimer = null;
  const camPos = new THREE.Vector3();
  const clock = new THREE.Clock();
  (function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!active) return;
    const t = clock.elapsedTime;
    for (const [id, z] of Object.entries(zones)) {
      z.shown += (z.goal - z.shown) * 0.1;
      z.flash *= 0.93;
      const lv = z.shown / 100;
      z.light.intensity = lv * ZONES[id].power + z.flash * 20;
      for (const m of glowMats[id]) m.emissiveIntensity = Math.max(m.userData.base ?? 0, lv * 3.2 + z.flash * 2);
      if (roomWalls[id]) { roomWalls[id][0].emissiveIntensity = lv * 0.22; roomWalls[id][1].emissiveIntensity = lv * 0.12; }
      const want = id === selected ? 1 : 0;
      z.sel += (want - z.sel) * 0.15;
      const pulse = 0.55 + 0.45 * Math.sin(t * 4);
      z.edge.material.opacity = z.sel * (0.55 + 0.45 * pulse) + (z.online ? 0 : 0.35);
      z.edge.material.color.setHex(z.online ? 0x6fe3ff : 0xff6b7a);
      z.fill.material.opacity = z.sel * 0.07 + (z.busy ? 0.04 * pulse : 0);
    }
    // 재즈바 꾸밈: 빛줄기, 댄스 플로어, 촛불, 모닥불
    const jazzOn = zones.JAZZ.shown / 100, beat = shownFeat.music / 100;
    fx.beams.forEach((b, i) => { b.material.opacity = jazzOn * (0.22 + 0.06 * Math.sin(t * 1.3 + i)); });
    fx.tiles.forEach((tile) => {
      const on = Math.max(0, Math.sin(t * 3.2 + tile.userData.seed));
      tile.material.emissiveIntensity = (0.15 + 1.6 * on * on) * Math.max(jazzOn * 0.6, beat) ;
    });
    fx.candles.forEach((c, i) => { c.scale.y = 1 + 0.25 * Math.sin(t * 9 + i * 2); });
    const roofOn = zones.GARDEN.shown / 100;
    fx.fire.forEach((f) => {
      const k = 0.75 + 0.25 * Math.sin(t * 11 + f.userData.seed) + 0.1 * Math.sin(t * 23 + f.userData.seed * 2);
      f.material.emissiveIntensity = (0.4 + roofOn * 2.6) * k;
      f.scale.y = 0.9 + 0.2 * k;
    });
    fireLight.intensity = (1 + roofOn * 9) * (0.85 + 0.15 * Math.sin(t * 13));
    // 재즈바 음악 막대
    shownFeat.music += (feat.music - shownFeat.music) * 0.15;
    const jazzLv = zones.JAZZ.shown / 100;
    eq.forEach((bar, i) => {
      const h = 0.15 + (shownFeat.music / 100) * (0.6 + 0.6 * Math.abs(Math.sin(t * (3 + i * 0.7) + bar.userData.seed))) * 1.6;
      bar.scale.y = h;
      bar.position.y = Y1 + 1.2 + h / 2;
      bar.material.emissiveIntensity = 0.3 + 1.6 * Math.max(jazzLv, shownFeat.music / 100);
    });
    // 커튼: 0 = 닫힘, 100 = 활짝
    shownFeat.curtain += (feat.curtain - shownFeat.curtain) * 0.12;
    const open = shownFeat.curtain / 100;
    const cw = Math.max(0.18, (win.w / 2 + 0.15) * (1 - open * 0.85));
    curtainL.scale.x = cw; curtainL.position.x = win.x - win.w / 2 - 0.15 + cw / 2;
    curtainR.scale.x = cw; curtainR.position.x = win.x + win.w / 2 + 0.15 - cw / 2;
    // 환기팬
    shownFeat.fan += (feat.fan - shownFeat.fan) * 0.05;
    blades.rotation.z -= dt * (shownFeat.fan / 100) * 26;
    // 눈
    const n = Math.round(SNOW_N * feat.snow / 100);
    snowGeo.setDrawRange(0, n);
    for (let i = 0; i < n; i++) {
      pos[i * 3 + 1] -= dt * (0.9 + (i % 7) * 0.12);
      pos[i * 3] += Math.sin(t + i) * dt * 0.15;
      if (pos[i * 3 + 1] < YR + 0.15) pos[i * 3 + 1] = YR + 6;
    }
    snowGeo.attributes.position.needsUpdate = n > 0;
    const os = outdoor.snow, on = Math.round(os.N * feat.snow / 100);
    os.g.setDrawRange(0, on);
    for (let i = 0; i < on; i++) {
      os.p[i * 3 + 1] -= dt * (1 + (i % 5) * 0.15);
      os.p[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.2;
      if (os.p[i * 3 + 1] < 0.05) os.p[i * 3 + 1] = 14;
    }
    os.g.attributes.position.needsUpdate = on > 0;
    // 카메라
    if (dive) {
      const k = Math.min(1, (performance.now() - dive.at) / 1100);   // 프레임이 느려도 1.1초면 끝난다
      const e = k * k * (3 - 2 * k);
      controls.target.lerpVectors(dive.from, zones.GARDEN.center, e);
      camera.zoom = dive.zoom0 + (3.4 - dive.zoom0) * e;
      camera.updateProjectionMatrix();
      if (k >= 1) { const cb = dive.cb; dive = null; cb?.(); }
    } else if (!dragging) {
      controls.target.lerp(camGoal.target, 0.06);
      camera.position.lerp(camPos.copy(controls.target).add(camGoal.offset), 0.06);
      camera.zoom += (camGoal.zoom - camera.zoom) * 0.06;
      camera.updateProjectionMatrix();
    }
    controls.update();
    renderer.render(scene, camera);
  })();
  controls.addEventListener('start', () => { dragging = true; clearTimeout(dragTimer); });
  controls.addEventListener('end', () => { dragTimer = setTimeout(() => { dragging = false; }, 6000); });

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(picks, false)[0];
    return hit?.object.userData.id ?? null;
  }

  return {
    canvas: renderer.domElement,
    pickAt,
    setZone(id, { level, online, busy }) {
      const z = zones[id];
      if (!z) return;
      if (level > z.goal + 1) z.flash = 1;
      z.goal = level; z.online = online !== false; z.busy = !!busy;
    },
    select(id) { if (zones[id]) { selected = id; aim(); } },
    setCloseUp(on) { closeUp = !!on; aim(); },
    isCloseUp: () => closeUp,
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),   // 시험용
    setFeature(name, v) { if (name in feat) feat[name] = Math.max(0, Math.min(100, v)); },
    diveToRoof(cb) {
      dive = { at: performance.now(), from: controls.target.clone(), zoom0: camera.zoom, cb };
    },
    resetView() {
      closeUp = false; dragging = false; aim();
      camera.position.copy(controls.target).add(VIEW.offset);
    },
    setActive(on) {
      active = !!on;
      renderer.domElement.hidden = !active;
      if (active) { camera.zoom = 1; closeUp = false; aim(); controls.target.copy(camGoal.target); camera.position.copy(controls.target).add(VIEW.offset); camera.updateProjectionMatrix(); }
    },
  };
}

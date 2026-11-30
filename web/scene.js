// 3D 장면: 층을 띄운 디오라마 (밤). 화면 그리기만 담당하고, 통신·상태는 모른다.
// control.js는 setZone(id, …)으로 구역 모습을 바꾸고, pickAt(x, y)로 클릭한 구역을 묻는다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { byId } from './spaces.js';

export function createScene(container) {
  const W = Math.min(560, container.clientWidth || 560), H = Math.round(W * 460 / 560);
  container.style.height = H + 'px';
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H); renderer.setPixelRatio(devicePixelRatio);
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  // 정사영 카메라: 원근 없이 미니어처처럼
  const FRUSTUM = 14, aspect = W / H;
  const camera = new THREE.OrthographicCamera(-FRUSTUM * aspect / 2, FRUSTUM * aspect / 2, FRUSTUM / 2, -FRUSTUM / 2, 0.1, 200);
  const TARGET = new THREE.Vector3(0, 5.3, 0);
  camera.position.copy(TARGET).add(new THREE.Vector3(14, 9.5, 14));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enablePan = false;
  controls.minZoom = 0.7; controls.maxZoom = 2.5;
  controls.minAzimuthAngle = 0.05; controls.maxAzimuthAngle = Math.PI / 2 - 0.05;   // 열린 두 면이 항상 보이게
  controls.minPolarAngle = 0.75;   controls.maxPolarAngle = 1.35;
  controls.update();
  scene.add(new THREE.HemisphereLight(0xb8c6f0, 0x2a2420, 0.55));
  const moon = new THREE.DirectionalLight(0xdde6ff, 0.55); moon.position.set(6, 12, 9); scene.add(moon);

  // 치수
  const BASE_H = 0.3, ST = 0.26, ROOM_H = 2.0, GAP = 2.0, BW = 6.4, BD = 4.4, WT = 0.16;
  const floorBase = (n) => BASE_H + (n - 1) * (ST + ROOM_H + GAP);
  const C = {
    ground: 0x141824, base: 0x2b2f3a, stone: 0xe3d5bd, slab: 0xeadfcc, frame: 0x6b4a2e,
    wood: 0x8a5a36, darkWood: 0x3b2618, wine: 0x6b1f2a,
    green: [0x3e7a3a, 0x4f8f45, 0x2f6b34, 0x5b9a4c],
  };

  const matCache = {};
  function mat(color, opts) {
    if (opts) return new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts });
    return matCache[color] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  }
  function bx(w, h, d, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function cyl(rt, rb, h, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 16), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function sph(r, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function cone(r, h, color, x, y, z, parent = scene, m, open = false) {
    const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1, open), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const glowMat = () => new THREE.MeshStandardMaterial({ color: 0x2a2418, emissive: 0xffc860, emissiveIntensity: 0 });

  // 글자 간판 (캔버스에 그려 붙임)
  function sign(text, { w = 1.6, h = 0.5, fg = '#ff6fa8', bg = null, font = 'bold 64px sans-serif', glowPx = 18 } = {}) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
    const c = cv.getContext('2d');
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height); }
    c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = fg; c.shadowBlur = glowPx; c.fillStyle = fg;
    c.fillText(text, cv.width / 2, cv.height / 2);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  }

  // 땅, 받침대, 계단, 입구 화분
  bx(60, 0.02, 60, C.ground, 0, -0.01, 0);
  bx(9.5, BASE_H, 7.4, C.base, 0, BASE_H / 2, 0.7);
  for (let i = 0; i < 3; i++) {
    const h = BASE_H * (3 - i) / 3;
    bx(2.2, h, 0.3, C.base, 0, h / 2, 4.4 + 0.15 + 0.3 * i);
  }
  for (const x of [-1.6, 1.6]) {
    bx(0.6, 0.4, 0.6, C.stone, x, BASE_H + 0.2, BD / 2 + 1.2);
    sph(0.34, C.green[1], x, BASE_H + 0.6, BD / 2 + 1.2);
  }

  const meshes = {};   // id → { pick, edge, glow, light }
  function addPick(id, w, h, d, x, y, z, glow, light) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pick = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    pick.position.set(x, y, z); pick.userData.id = id; scene.add(pick);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff }));
    edge.position.copy(pick.position); edge.visible = false; scene.add(edge);
    meshes[id] = { pick, edge, glow, light };
  }

  // 벽에 낸 창문 (밖은 밤하늘). 뒷벽은 rotY=0, 왼쪽 벽은 rotY=π/2
  const nightPane = new THREE.MeshStandardMaterial({ color: 0x0e1a33, emissive: 0x1c2c55, emissiveIntensity: 0.6, roughness: 0.2 });
  function wallWindow(g, x, z, rotY, w, h, yc) {
    const o = new THREE.Group(); o.position.set(x, yc, z); o.rotation.y = rotY; g.add(o);
    bx(w, h, 0.02, 0, 0, 0, 0, o, nightPane);
    for (const [bw, bh, bxp, byp] of [[w + 0.1, 0.07, 0, h / 2], [w + 0.1, 0.07, 0, -h / 2], [0.07, h, -w / 2, 0], [0.07, h, w / 2, 0], [0.04, h, 0, 0], [w, 0.04, 0, 0]])
      bx(bw, bh, 0.06, C.frame, bxp, byp, 0.02, o);
    bx(w + 0.2, 0.05, 0.14, C.frame, 0, -h / 2 - 0.05, 0.06, o);    // 창턱
  }
  // 뒷벽에 붙은 레일 + 매달린 조명
  function rail(g, x0, x1, z) {
    const y = ROOM_H - 0.12, inner = -BD / 2 + WT;
    bx(x1 - x0, 0.05, 0.05, 0x2a2a2a, (x0 + x1) / 2, y, z, g);
    for (const x of [x0 + 0.05, x1 - 0.05]) bx(0.04, 0.04, z - inner, 0x2a2a2a, x, y, (z + inner) / 2, g);
  }
  function railZ(g, x, z1) {   // 뒷벽에서 앞으로 뻗은 레일
    const y = ROOM_H - 0.12, inner = -BD / 2 + WT;
    bx(0.05, 0.05, z1 - inner, 0x2a2a2a, x, y, (z1 + inner) / 2, g);
  }
  function pendant(g, x, z, glow, shade) {
    cyl(0.006, 0.006, 0.4, 0x222222, x, ROOM_H - 0.32, z, g);
    if (shade) cone(0.2, 0.18, 0, x, ROOM_H - 0.58, z, g, mat(0x2f2a25, { side: THREE.DoubleSide }), true);
    sph(0.06, 0, x, ROOM_H - 0.64, z, g, glow);
  }

  // ── 층 공통: 두꺼운 바닥판, 뒷벽·왼쪽 벽(창문), 열린 모서리 기둥, 조명 ──
  function buildFloor(s, floorColor, innerColor, windows) {
    const yb = floorBase(s.floor), y0 = yb + ST;
    bx(BW + 0.2, ST, BD + 0.2, C.slab, 0, yb + ST / 2, 0);
    bx(BW - 0.2, 0.012, BD - 0.2, floorColor, 0.05, y0 + 0.006, 0.05);
    bx(BW + 0.2, ROOM_H, WT, C.stone, 0, y0 + ROOM_H / 2, -BD / 2 + WT / 2 - 0.1);   // 뒷벽
    bx(WT, ROOM_H, BD + 0.2, C.stone, -BW / 2 + WT / 2 - 0.1, y0 + ROOM_H / 2, 0);   // 왼쪽 벽
    const g = new THREE.Group(); g.position.y = y0; scene.add(g);
    bx(BW, ROOM_H, 0.01, innerColor, 0.1, ROOM_H / 2, -BD / 2 + WT - 0.094, g);        // 안쪽 벽지
    bx(0.01, ROOM_H, BD, innerColor, -BW / 2 + WT - 0.094, ROOM_H / 2, 0.1, g);
    bx(BW, 0.12, 0.03, C.darkWood, 0.1, 0.06, -BD / 2 + WT - 0.08, g);                // 걸레받이
    bx(0.03, 0.12, BD, C.darkWood, -BW / 2 + WT - 0.08, 0.06, 0.1, g);
    for (const wnd of windows) wallWindow(g, ...wnd);
    // 열린 세 모서리의 가는 기둥: 이 층 바닥에서 위층 바닥까지
    const colH = ROOM_H + GAP;
    for (const [x, z] of [[BW / 2, BD / 2], [-BW / 2 - 0.02, BD / 2], [BW / 2, -BD / 2 - 0.02]])
      bx(0.09, colH, 0.09, C.stone, x, y0 + colH / 2, z);
    bx(0.09, GAP, 0.09, C.stone, -BW / 2 - 0.02, y0 + ROOM_H + GAP / 2, -BD / 2 - 0.02);
    const glow = glowMat();
    const light = new THREE.PointLight(0xffc27a, 0, 9, 1.5);
    light.position.set(0.3, y0 + ROOM_H - 0.3, 0.3); scene.add(light);
    addPick(s.id, BW - 0.4, ROOM_H - 0.04, BD - 0.4, 0.1, y0 + ROOM_H / 2, 0.1, glow, light);
    return { g, glow };
  }
  const backZ = -BD / 2 + WT - 0.08, leftX = -BW / 2 + WT - 0.08;

  // 문: 경첩(hinge) 그룹을 돌려 여닫는다. setLock()이 열림/잠김에 따라 목표 각도를 바꾼다.
  const doors = {};   // id → { hinge, openAngle, target }
  const doorwayGlow = {};   // id → 문 뒤 통로 재질 (열릴수록 밝아짐)
  function addDoor(id, hinge, openAngle) {
    doors[id] = { hinge, openAngle, target: 0 };
  }

  // ── 1F 재즈바 ──
  {
    const { g, glow } = buildFloor(byId('JAZZ'), 0x5a3a22, 0x5a2630,
      [[-0.6, backZ, 0, 1.3, 0.8, 1.35], [leftX, -0.05, Math.PI / 2, 1.2, 0.8, 1.35]]);
    {                                                                   // 출입문 (왼쪽 벽 앞쪽, 진한 나무)
      const dz = 1.45, dw = 0.8, dh = 1.55;
      const doorway = bx(0.02, dh, dw, 0, leftX + 0.012, dh / 2, dz, g,
         mat(0x2a1a0e, { emissive: 0xffb060, emissiveIntensity: 0 }));     // 문 뒤 통로: 열리면 따뜻한 빛
      doorwayGlow.JAZZ = doorway.material;
      bx(0.07, 0.1, dw + 0.2, 0xc8a27a, leftX + 0.03, dh + 0.05, dz, g);    // 문틀 (밝은 나무)
      for (const e of [-1, 1]) bx(0.07, dh, 0.1, 0xc8a27a, leftX + 0.03, dh / 2, dz + e * (dw / 2 + 0.05), g);
      const hinge = new THREE.Group(); hinge.position.set(leftX + 0.04, 0, dz + dw / 2); g.add(hinge);
      bx(0.05, dh - 0.02, dw - 0.02, 0x9a6a3e, 0.0, dh / 2, -dw / 2, hinge);                    // 문 (나무색)
      for (const y of [0.45, 1.1]) bx(0.02, 0.4, dw - 0.24, 0x7a5030, 0.03, y, -dw / 2, hinge);   // 문 판넬 무늬
      sph(0.035, 0xd8b45a, 0.06, 0.8, -dw + 0.1, hinge, mat(0xd8b45a, { metalness: 0.6, roughness: 0.3 }));
      addDoor('JAZZ', hinge, -1.45);                                    // 방 안쪽으로 열림
    }
    const neon = sign('JAZZ', { w: 1.1, h: 0.4, fg: '#ff6fa8', font: 'bold 150px sans-serif', glowPx: 26 });
    neon.position.set(leftX + 0.02, 1.45, -1.35); neon.rotation.y = Math.PI / 2; g.add(neon);
    bx(2.4, 0.01, 1.7, C.wine, 0.5, 0.005, 0.8, g);
    bx(2.3, 0.16, 1.5, C.darkWood, -1.85, 0.08, -1.2, g);
    const st = 0.16;
    bx(0.95, 0.3, 0.62, 0x111111, -2.15, st + 0.65, -1.35, g);
    const lid = bx(0.95, 0.02, 0.62, 0x111111, -2.15, st + 0.95, -1.5, g); lid.rotation.x = -0.5;
    for (const [x, z] of [[-2.55, -1.1], [-1.75, -1.1], [-2.15, -1.6]]) cyl(0.035, 0.035, 0.5, 0x111111, x, st + 0.25, z, g);
    bx(0.9, 0.03, 0.14, 0xf2f2f2, -2.15, st + 0.52, -0.99, g);
    bx(0.5, 0.42, 0.25, 0x2b1a10, -2.15, st + 0.21, -0.68, g);
    cyl(0.015, 0.015, 1.1, 0x888888, -1.1, st + 0.55, -0.85, g);
    sph(0.05, 0x333333, -1.1, st + 1.12, -0.85, g);
    bx(2.2, 0.62, 0.5, 0x5a3520, 1.6, 0.31, -1.25, g);
    bx(2.3, 0.05, 0.6, C.wood, 1.6, 0.645, -1.25, g);
    bx(2.2, 1.5, 0.16, 0x3a2416, 1.6, 0.75, -1.95, g);
    const bottle = [0x2e7d32, 0x8d6e63, 0xc62828, 0xf9a825, 0x1565c0];
    for (const k of [0.55, 0.95, 1.35]) {
      bx(2.1, 0.03, 0.22, C.wood, 1.6, k, -1.85, g);
      for (let i = 0; i < 7; i++) cyl(0.035, 0.035, 0.22, bottle[(i + k * 10) % 5 | 0], 0.75 + i * 0.28, k + 0.13, -1.85, g);
    }
    for (let i = 0; i < 4; i++) {
      const x = 0.8 + i * 0.55;
      cyl(0.03, 0.03, 0.62, 0x777777, x, 0.31, -0.72, g);
      cyl(0.16, 0.16, 0.05, C.wine, x, 0.64, -0.72, g);
    }
    for (const [x, z] of [[-1.9, 0.9], [-0.3, 1.0], [1.3, 1.0]]) {
      cyl(0.04, 0.04, 0.55, 0x222222, x, 0.275, z, g);
      cyl(0.32, 0.32, 0.04, C.darkWood, x, 0.57, z, g);
      sph(0.035, 0, x, 0.63, z, g, glow);
      for (const dx of [-0.5, 0.5]) {
        bx(0.25, 0.33, 0.25, 0x2b1a10, x + dx, 0.165, z, g);
        bx(0.34, 0.05, 0.34, C.wine, x + dx, 0.355, z, g);
        bx(0.05, 0.42, 0.34, C.wine, x + dx * 1.32, 0.58, z, g);
      }
    }
    rail(g, 0.6, 2.6, -1.05);
    for (let i = 0; i < 4; i++) pendant(g, 0.85 + i * 0.5, -1.05, glow, false);
    for (let i = 0; i < 9; i++) sph(0.03, 0, 0.6 + i * 0.25, 1.52, -1.86, g, glow);   // 선반 위 작은 전구
  }

  // ── 2F 카페 ──
  {
    const { g, glow } = buildFloor(byId('CAFE'), 0xb08a5c, 0xe8dcc6,
      [[1.1, backZ, 0, 1.6, 0.85, 1.3], [leftX, 0.9, Math.PI / 2, 1.3, 0.85, 1.3]]);
    const menu = sign('MENU  ·  COFFEE  ·  CAKE', { w: 1.8, h: 0.42, fg: '#f3ead8', bg: '#2f3a2f', font: 'bold 40px sans-serif', glowPx: 0 });
    menu.position.set(-1.8, 1.65, backZ + 0.02); g.add(menu);
    bx(2.0, 0.85, 0.55, 0xc8a27a, -1.8, 0.425, -1.4, g);
    bx(2.1, 0.05, 0.62, 0xf3ead8, -1.8, 0.875, -1.4, g);
    bx(0.4, 0.35, 0.3, 0xb0b0b0, -2.4, 1.075, -1.45, g);
    bx(0.6, 0.3, 0.4, 0xffffff, -1.4, 1.05, -1.45, g, mat(0xffffff, { transparent: true, opacity: 0.35 }));
    for (const x of [-1.55, -1.25]) cyl(0.08, 0.08, 0.08, 0xf4b6c2, x, 0.95, -1.45, g);
    for (const k of [0.95, 1.25]) bx(1.9, 0.03, 0.18, C.wood, -1.8, k, -1.98, g);
    for (const [x, z] of [[0.3, -0.7], [1.9, -0.7], [0.3, 1.0], [1.9, 1.0], [-1.4, 1.0]]) {
      bx(0.08, 0.7, 0.08, 0x3a2a1a, x, 0.35, z, g);
      bx(0.72, 0.04, 0.72, 0xa0743f, x, 0.72, z, g);
      cyl(0.04, 0.035, 0.07, 0xffffff, x + 0.12, 0.775, z, g);
      for (const dz of [-0.55, 0.55]) {
        bx(0.25, 0.43, 0.25, 0x3a2a1a, x, 0.215, z + dz, g);
        bx(0.36, 0.05, 0.36, 0x6d8a5a, x, 0.455, z + dz, g);
        bx(0.36, 0.42, 0.05, 0x6d8a5a, x, 0.68, z + dz * 1.32, g);
      }
      pendant(g, x, z, glow, true);
    }
    for (const x of [0.3, 1.9, -1.4]) railZ(g, x, 1.1);
    for (const [x, z] of [[-2.75, 1.75], [2.75, 1.75], [2.75, -1.75]]) {
      cyl(0.18, 0.14, 0.35, 0xb86b45, x, 0.175, z, g);
      sph(0.32, C.green[1], x, 0.62, z, g);
      sph(0.22, C.green[0], x + 0.12, 0.82, z - 0.05, g);
    }
  }

  // ── 옥상 정원 ──
  {
    const yr = floorBase(3);
    bx(BW + 0.2, ST, BD + 0.2, C.slab, 0, yr + ST / 2, 0);
    const g = new THREE.Group(); g.position.y = yr + ST; scene.add(g);
    const glow = glowMat();
    bx(BW - 0.1, 0.06, BD - 0.1, 0x4c8a3f, 0, 0.03, 0, g);
    for (let i = 0; i < 6; i++) bx(0.5, 0.03, 0.35, 0xb8b0a0, i % 2 ? 0.08 : -0.08, 0.075, 1.75 - i * 0.58, g);

    const hw = BW / 2 - 0.05, hd = BD / 2 - 0.05;
    const gap = 0.6, seg = BW / 2 - gap;                                // 앞 난간 가운데는 문 자리
    for (const [len, x, z, rot] of [[seg, -(gap + seg / 2), hd, 0], [seg, gap + seg / 2, hd, 0],
                                    [BW, 0, -hd, 0], [BD, -hw, 0, 1], [BD, hw, 0, 1]]) {
      const r = bx(len, 0.06, 0.06, C.wood, x, 0.45, z, g); if (rot) r.rotation.y = Math.PI / 2;
      const n = Math.round(len / 0.5);
      for (let i = 0; i <= n; i++) {
        const t = -len / 2 + i * len / n;
        bx(0.05, 0.45, 0.05, C.wood, rot ? x : t, 0.225, rot ? t : z, g);
      }
    }
    {                                                                   // 흰 정원 문
      const white = 0xf4f1ea, gw = gap * 2 - 0.1, gh = 0.8;
      for (const e of [-1, 1]) bx(0.09, 1.15, 0.09, white, e * gap, 0.575, hd, g);          // 기둥
      bx(gap * 2 + 0.2, 0.08, 0.12, white, 0, 1.17, hd, g);                                 // 위 가로대
      const hinge = new THREE.Group(); hinge.position.set(-gw / 2, 0, hd); g.add(hinge);
      bx(gw, 0.06, 0.04, white, gw / 2, 0.12, 0, hinge);
      bx(gw, 0.06, 0.04, white, gw / 2, gh, 0, hinge);
      for (let i = 0; i < 6; i++) bx(0.05, gh - 0.1, 0.035, white, 0.07 + i * (gw - 0.14) / 5, (gh + 0.12) / 2, 0, hinge);
      addDoor('GARDEN', hinge, 1.5);                                    // 정원 안쪽으로 열림
    }
    function leafTree(x, z, s) {
      cyl(0.07 * s, 0.09 * s, 0.7 * s, 0x6b4a2e, x, 0.35 * s, z, g);
      sph(0.5 * s, C.green[1], x, 1.0 * s, z, g);
      sph(0.36 * s, C.green[3], x + 0.26 * s, 1.18 * s, z + 0.1 * s, g);
      sph(0.34 * s, C.green[0], x - 0.24 * s, 1.22 * s, z - 0.12 * s, g);
    }
    function pineTree(x, z, s) {
      cyl(0.06 * s, 0.07 * s, 0.35 * s, 0x6b4a2e, x, 0.175 * s, z, g);
      cone(0.45 * s, 0.9 * s, C.green[2], x, 0.75 * s, z, g);
      cone(0.33 * s, 0.7 * s, C.green[0], x, 1.15 * s, z, g);
    }
    leafTree(-2.45, -1.5, 1.15); leafTree(2.45, -1.5, 1.05);
    leafTree(-2.6, 0.25, 0.85);  leafTree(2.6, 0.3, 0.9);
    pineTree(-1.25, -1.65, 0.9); pineTree(1.25, -1.65, 0.95); pineTree(-0.5, -1.85, 0.7);

    const beds = [[-1.55, 1.5, 1.9, 0.55], [1.55, 1.5, 1.9, 0.55], [0.35, -1.6, 0.9, 0.45], [-2.55, 1.05, 0.5, 0.7], [2.55, 1.05, 0.5, 0.7]];
    const petals = [0xe53950, 0xffd54f, 0xf48fb1, 0xba68c8, 0xffffff, 0xff8a65];
    let total = 0; for (const b of beds) total += Math.round(b[2] * b[3] * 260);
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.6 }), total);
    const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), mat(C.green[3]), total);
    const mtx = new THREE.Matrix4(), col = new THREE.Color();
    let k = 0;
    for (const [x, z, w, d] of beds) {
      bx(w, 0.2, d, C.wood, x, 0.1, z, g);
      bx(w - 0.08, 0.02, d - 0.08, 0x4a3424, x, 0.2, z, g);
      const n = Math.round(w * d * 260);
      for (let i = 0; i < n; i++, k++) {
        const fx = x + (rnd() - 0.5) * (w - 0.12), fz = z + (rnd() - 0.5) * (d - 0.12);
        mtx.makeTranslation(fx, 0.25 + rnd() * 0.08, fz); flowers.setMatrixAt(k, mtx);
        flowers.setColorAt(k, col.set(petals[(rnd() * petals.length) | 0]));
        mtx.makeTranslation(fx + 0.02, 0.22, fz - 0.02); leaves.setMatrixAt(k, mtx);
      }
    }
    g.add(flowers, leaves);
    for (const [x, rot] of [[-0.95, Math.PI / 2], [0.95, -Math.PI / 2]]) {
      const b = new THREE.Group(); b.position.set(x, 0.06, 0.2); b.rotation.y = rot; g.add(b);
      bx(0.9, 0.05, 0.32, C.wood, 0, 0.3, 0, b);
      bx(0.9, 0.3, 0.05, C.wood, 0, 0.5, -0.15, b);
      for (const lx of [-0.38, 0.38]) bx(0.05, 0.28, 0.28, 0x333333, lx, 0.14, 0, b);
    }
    for (const [x, z] of [[-2.85, -1.9], [2.85, -1.9], [-2.85, 1.9], [2.85, 1.9]]) {
      cyl(0.025, 0.03, 1.1, 0x2a2a2a, x, 0.55, z, g);
      bx(0.12, 0.16, 0.12, 0, x, 1.15, z, g, glow);
    }
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), glow, 46);
    let bi = 0;
    for (const z of [-1.9, 1.9]) {
      const pts = [];
      for (let i = 0; i <= 22; i++) {
        const t = i / 22, x = -2.85 + 5.7 * t, y = 1.12 - 0.35 * 4 * t * (1 - t);
        pts.push(new THREE.Vector3(x, y, z));
        mtx.makeTranslation(x, y - 0.05, z); bulbs.setMatrixAt(bi++, mtx);
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
    }
    g.add(bulbs);
    const light = new THREE.PointLight(0xffc27a, 0, 9, 1.5);
    light.position.set(0, yr + ST + 1.6, 0.3); scene.add(light);
    addPick('GARDEN', BW - 0.2, 1.4, BD - 0.2, 0, yr + ST + 0.7, 0, glow, light);
  }

  // 자동 흔들기: 열린 면이 보이는 범위에서 좌우로 천천히
  let sway = false;   // setSway()로 켜고 끔
  const sphOff = new THREE.Spherical(), off = new THREE.Vector3();
  const clock = new THREE.Clock();
  (function animate() {
    for (const [id, d] of Object.entries(doors)) {
      d.hinge.rotation.y += (d.target - d.hinge.rotation.y) * 0.08;
      if (doorwayGlow[id]) doorwayGlow[id].emissiveIntensity = 1.4 * d.hinge.rotation.y / d.openAngle;   // 열린 만큼 빛
    }
    requestAnimationFrame(animate);
    if (sway) {
      off.copy(camera.position).sub(controls.target); sphOff.setFromVector3(off);
      sphOff.theta = Math.PI / 4 + 0.42 * Math.sin(clock.getElapsedTime() * 0.35);
      camera.position.copy(controls.target).add(off.setFromSpherical(sphOff));
    }
    for (const m of Object.values(meshes)) {                   // 3D 조명이 목표 밝기로 부드럽게 따라감
      m.shown = (m.shown ?? 0) + ((m.goal ?? 0) - (m.shown ?? 0)) * 0.12;
      m.flash = (m.flash ?? 0) * 0.94;                                   // 문이 열릴 때 반짝 (점점 사라짐)
      m.glow.emissiveIntensity = 0.03 + m.shown / 100 * 2.5 + m.flash * 3;
      m.light.intensity = m.shown / 100 * 12 + m.flash * 6;
    }
    controls.update();
    renderer.render(scene, camera);
  })();

  // 클릭 위치의 구역 ID (없으면 null)
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(Object.values(meshes).map(m => m.pick))[0];
    return hit ? hit.object.userData.id : null;
  }

  // 구역 모습 바꾸기: level 0~100, online=false면 꺼진 회색, 테두리는 선택·적용 중·확인 불가 표시
  function setZone(id, { level, online, selected, pending }) {
    const m = meshes[id];
    m.goal = online ? level : 0;                              // 실물은 '확인된 값'만 그린다
    m.glow.emissive.set(online ? 0xffc860 : 0x000000);
    m.edge.visible = selected || pending || !online;
    m.edge.material.color.set(pending ? 0xffb347 : !online ? 0xff5555 : 0xffffff);
  }

  // RFID 잠금 자물쇠: 방 위에 떠 있는 표시. state = 'locked' | 'open' | null(표시 안 함)
  const lockSprites = {};
  function lockTexture(state) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const col = state === 'locked' ? '#ff5a5a' : '#6fdc8c';
    c.fillStyle = 'rgba(10,14,30,0.75)'; c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fill();
    c.strokeStyle = col; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath();                                                  // 고리: 열리면 오른쪽 다리가 들림
    if (state === 'locked') { c.moveTo(42, 62); c.lineTo(42, 46); c.arc(64, 46, 22, Math.PI, 0); c.lineTo(86, 62); }
    else { c.moveTo(42, 62); c.lineTo(42, 40); c.arc(64, 40, 22, Math.PI, 0); c.lineTo(86, 46); }
    c.stroke();
    c.fillStyle = col; c.fillRect(32, 60, 64, 44);                  // 몸통
    c.fillStyle = 'rgba(10,14,30,0.9)'; c.beginPath(); c.arc(64, 78, 7, 0, Math.PI * 2); c.fill(); c.fillRect(61, 80, 6, 14);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const lockTex = { locked: lockTexture('locked'), open: lockTexture('open') };
  function setLock(id, state) {
    let sp = lockSprites[id];
    if (!sp) {
      if (!state) return;
      sp = lockSprites[id] = new THREE.Sprite(new THREE.SpriteMaterial({ map: lockTex.locked, depthTest: false }));
      const p = meshes[id].pick.position, box = meshes[id].pick.geometry.parameters;
      sp.position.set(p.x + box.width / 2 - 0.5, p.y + box.height / 2 + 0.55, p.z + box.depth / 2 - 0.4);
      sp.scale.set(0.8, 0.8, 1); sp.renderOrder = 10; scene.add(sp);
    }
    sp.visible = !!state;
    if (state) sp.material.map = lockTex[state];
    const d = doors[id];
    if (d) {
      const target = state === 'open' ? d.openAngle : 0;
      if (target !== d.target && state === 'open' && id === 'GARDEN') {
        meshes[id].glow.emissive.set(0xffc860);                          // 정원 문이 열리면 정원등이 반짝
        meshes[id].flash = 1;
      }
      d.target = target;
    }
  }

  return { canvas: renderer.domElement, pickAt, setZone, setLock, setSway: (v) => { sway = v; } };
}

// 크리스마스 정원. 땅 위에 펼친 정원만 그린다. 통신·인증은 모른다.
// JAZZ 밝기 = 트리 전구, GARDEN 밝기 = 스트링 라이트와 가로등.
// setJoy / wave 는 곰, setSnow 는 내리는 눈, setLock('GARDEN') 은 정원 문.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BOUNDS, CABIN, createBear, setGateOpen, stepBear, waveBear } from './garden_bear.js';

function nightSky() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 1024;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, '#050814');
  g.addColorStop(0.42, '#101a30');
  g.addColorStop(0.78, '#1b2c48');
  g.addColorStop(1, '#24344c');
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 1024);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 1024, y = rnd() * 720, r = 0.7 + rnd() * 2.1;
    c.fillStyle = `rgba(255,255,255,${0.55 + rnd() * 0.45})`;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  const moon = c.createRadialGradient(220, 150, 10, 220, 150, 90);
  moon.addColorStop(0, 'rgba(255,248,230,0.95)');
  moon.addColorStop(0.45, 'rgba(244,236,210,0.55)');
  moon.addColorStop(1, 'rgba(244,236,210,0)');
  c.fillStyle = moon;
  c.beginPath(); c.arc(220, 150, 90, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f6f1e4';
  c.beginPath(); c.arc(220, 150, 40, 0, Math.PI * 2); c.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function distantNight(bx, cone, parent) {
  const hill = 0x5c7390;
  for (const [x, z, s] of [[-14, -18, 4.2], [2, -20, 5], [16, -17, 4], [-18, 11, 3.4]]) {
    cone(s, s * 0.42, hill, x, s * 0.08, z);
  }
  for (const [x, z] of [[-14, -15], [12, -14], [-18, 8], [16, 10]]) {
    bx(1.8, 1.15, 1.3, 0x3a4c66, x, 0.55, z);
    cone(1.35, 0.75, 0x31445c, x, 1.4, z);
    bx(0.32, 0.38, 0.08, 0x3a2a14, x, 0.7, z + 0.68, parent, new THREE.MeshStandardMaterial({
      color: 0x3a2a14, emissive: 0xffb060, emissiveIntensity: 0.7, roughness: 0.6,
    }));
  }
}

export function createScene(container) {
  const W = Math.min(960, container.clientWidth || 960), H = Math.round(W * 9 / 16);
  container.style.height = H + 'px';
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  if (THREE.ACESFilmicToneMapping) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
  }
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = nightSky();
  scene.fog = new THREE.Fog(0x2a3d58, 46, 118);

  const FRUSTUM = 11.2, aspect = W / H;
  const camera = new THREE.OrthographicCamera(-FRUSTUM * aspect / 2, FRUSTUM * aspect / 2, FRUSTUM / 2, -FRUSTUM / 2, 0.1, 280);
  const TARGET = new THREE.Vector3(0.1, 1.55, -0.6);
  const HOME_OFFSET = new THREE.Vector3(15, 7.2, 17);
  camera.position.copy(TARGET).add(HOME_OFFSET);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enablePan = false;
  controls.minZoom = 0.7; controls.maxZoom = 2.6;
  controls.minAzimuthAngle = 0.05; controls.maxAzimuthAngle = Math.PI / 2 - 0.05;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = Math.PI / 2 - 0.18;
  controls.update();
  scene.add(new THREE.HemisphereLight(0xc5d4ea, 0x3a4558, 0.38));
  const moon = new THREE.DirectionalLight(0xd5e4ff, 0.34); moon.position.set(8, 18, 6); scene.add(moon);

  const C = {
    field: 0x73869c, snow: 0xd5dde6, path: 0xb7c3d0, fence: 0xd9d3c8,
    trunk: 0x6b4226, pine: 0x1f6b34, pineLite: 0x2f8f45, scarf: 0xc62828,
    fur: 0x8d5a32, snout: 0xe6c8a4, post: 0x2c3138,
  };
  const matCache = {};
  function mat(color, opts) {
    if (opts) return new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...opts });
    return matCache[color] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
  }
  function bx(w, h, d, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function cyl(rt, rb, h, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 14), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function sph(r, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function cone(r, h, color, x, y, z, parent = scene, m) {
    const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), m ?? mat(color));
    o.position.set(x, y, z); parent.add(o); return o;
  }

  const inside = BOUNDS.inside, gate = BOUNDS.gate;
  const treeGlow = new THREE.MeshStandardMaterial({ color: 0x3a3018, emissive: 0xffd27a, emissiveIntensity: 0, roughness: 0.4 });
  const lampGlow = new THREE.MeshStandardMaterial({ color: 0x3a3428, emissive: 0xffc860, emissiveIntensity: 0, roughness: 0.35 });
  const twinkles = [];
  const haloOf = new Map();
  function glowMat(hex, zone, phase, rate) {
    const material = new THREE.MeshStandardMaterial({ color: 0x241c14, emissive: hex, emissiveIntensity: 0, roughness: 0.4 });
    const halo = new THREE.MeshBasicMaterial({
      color: hex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    twinkles.push({ mat: material, halo, zone, phase, rate, amount: 4.4 });
    haloOf.set(material, halo);
    return material;
  }
  const ornamentMats = [0xff4455, 0xffd54f, 0x66bb6a, 0x4fc3f7, 0xf48fb1].map((c, i) => glowMat(c, 'JAZZ', i * 1.25, 1.35 + i * 0.22));
  const stringMats = [0xff5252, 0xffd54f, 0x69f0ae, 0x40c4ff, 0xff8a80].map((c, i) => glowMat(c, 'GARDEN', i * 0.85, 2.1 + i * 0.28));

  bx(52, 0.06, 52, C.field, 0, -0.04, 0);
  distantNight(bx, cone, scene);
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 14), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
  moonMesh.position.set(-18, 15, -12);
  scene.add(moonMesh);
  const moonGlow = new THREE.Mesh(new THREE.SphereGeometry(2.8, 14, 10), new THREE.MeshBasicMaterial({
    color: 0xfff1c9, transparent: true, opacity: 0.28, depthWrite: false,
  }));
  moonGlow.position.copy(moonMesh.position);
  scene.add(moonGlow);
  const starCount = 90;
  const starPos = new Float32Array(starCount * 3);
  let starSeed = 4;
  const starRnd = () => (starSeed = (starSeed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (starRnd() - 0.5) * 64;
    starPos[i * 3 + 1] = 9 + starRnd() * 12;
    starPos[i * 3 + 2] = (starRnd() - 0.5) * 64;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.28 })));
  const gw = inside.maxX - inside.minX + 0.5, gd = inside.maxZ - inside.minZ + 0.5;
  bx(gw, 0.08, gd, C.snow, 0, 0.04, (inside.minZ + inside.maxZ) / 2);

  // 눈 쌓인 길 (문 밖). 곰은 이 길 한가운데에서 시작한다.
  const outside = BOUNDS.outside;
  bx(outside.maxX - outside.minX + 0.7, 0.05, outside.maxZ - gate.minZ + 0.35, C.path,
    0, 0.03, (gate.minZ + outside.maxZ) / 2 + 0.05);
  for (let i = 0; i < 12; i++) {
    bx(0.42, 0.03, 0.28, 0xc5ccd4, i % 2 ? 0.18 : -0.18, 0.07, 2.55 + i * 0.52);
  }

  // 흰 울타리. 기둥은 인스턴스 하나로 그린다. 앞쪽 가운데만 문 폭만큼 비운다.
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
  const capMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0xffffff), postSpots.length);
  const postMatrix = new THREE.Matrix4();
  postSpots.forEach(([x, z], i) => {
    postMatrix.makeTranslation(x, 0.44, z); postMesh.setMatrixAt(i, postMatrix);
    postMatrix.makeTranslation(x, 0.88, z); capMesh.setMatrixAt(i, postMatrix);
  });
  scene.add(postMesh, capMesh);

  const doors = {};
  function addDoor(id, hinge, openAngle) {
    doors[id] = { hinge, openAngle, target: 0 };
  }
  {
    const white = C.fence, gz = (gate.minZ + gate.maxZ) / 2, gw = gate.maxX - gate.minX, gh = 0.92;
    for (const x of [gate.minX, gate.maxX]) {
      bx(0.1, 1.15, 0.1, white, x, 0.62, gz);
      sph(0.07, 0xffffff, x, 1.24, gz);
    }
    bx(gw + 0.28, 0.08, 0.12, white, 0, 1.22, gz);
    const hinge = new THREE.Group();
    hinge.position.set(gate.minX, 0, gz);
    scene.add(hinge);
    bx(gw - 0.08, 0.06, 0.045, white, (gw - 0.08) / 2, 0.22, 0, hinge);
    bx(gw - 0.08, 0.06, 0.045, white, (gw - 0.08) / 2, gh, 0, hinge);
    for (let i = 0; i < 5; i++) {
      bx(0.045, gh - 0.16, 0.04, white, 0.08 + i * (gw - 0.24) / 4, (gh + 0.22) / 2, 0, hinge);
    }
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 18), mat(0x1b6b32));
    wreath.position.set(gw * 0.52, 0.7, 0.07); hinge.add(wreath);
    bx(0.12, 0.1, 0.04, 0xc62828, gw * 0.52, 0.52, 0.1, hinge);
    bx(0.06, 0.14, 0.04, 0xc62828, gw * 0.58, 0.42, 0.11, hinge);
    bx(0.06, 0.14, 0.04, 0xc62828, gw * 0.46, 0.42, 0.11, hinge);
    addDoor('GARDEN', hinge, 1.35);
  }

  function sign(text, { w = 2.4, h = 0.42, fg = '#fff4f4', bg = '#7f1d1d' } = {}) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
    const c = cv.getContext('2d');
    c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height);
    let size = 72;
    do {
      c.font = `bold ${size}px "WenQuanYi Micro Hei", sans-serif`;
      size -= 4;
    } while (c.measureText(text).width > cv.width - 36 && size > 28);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = fg; c.fillText(text, cv.width / 2, cv.height / 2);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  }
  const banner = sign('MERRY XMAS', { w: 2.15, h: 0.42 });
  banner.position.set(0, 1.78, (BOUNDS.gate.minZ + BOUNDS.gate.maxZ) / 2 + 0.16);
  scene.add(banner);

  // 크리스마스 트리 (JAZZ 밝기). 장식은 색별로 인스턴스한다.
  const treeX = 0.15, treeZ = -2.6;
  cyl(0.22, 0.28, 0.7, C.trunk, treeX, 0.38, treeZ);
  cone(1.75, 1.6, C.pine, treeX, 1.4, treeZ);
  cone(1.32, 1.35, C.pineLite, treeX, 2.25, treeZ);
  cone(0.86, 1.1, C.pine, treeX, 3.05, treeZ);
  cone(0.38, 0.3, 0xf7fbff, treeX, 3.5, treeZ);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), treeGlow);
  star.position.set(treeX, 3.78, treeZ); star.scale.set(1, 1.4, 1); scene.add(star);
  const ornamentSpots = ornamentMats.map(() => []);
  const garland = [];
  for (let i = 0; i < 64; i++) {
    const row = i % 8;
    const h = 0.95 + row * 0.32;
    const r = 1.5 - row * 0.15;
    const a = i * 0.7;
    const x = treeX + Math.cos(a) * r, y = h, z = treeZ + Math.sin(a) * r;
    ornamentSpots[i % ornamentMats.length].push({ x, y, z, s: 0.08 });
    if (i % 2 === 0) garland.push(new THREE.Vector3(x, y + 0.03, z));
  }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(garland), new THREE.LineBasicMaterial({ color: 0xf4d35e })));
  const ball = new THREE.SphereGeometry(1, 10, 8);
  const place = new THREE.Matrix4();
  ornamentSpots.forEach((spots, color) => {
    const mesh = new THREE.InstancedMesh(ball, ornamentMats[color], spots.length);
    const glow = new THREE.InstancedMesh(ball, haloOf.get(ornamentMats[color]), spots.length);
    spots.forEach((pt, i) => {
      place.makeScale(pt.s, pt.s, pt.s); place.setPosition(pt.x, pt.y, pt.z); mesh.setMatrixAt(i, place);
      place.makeScale(pt.s * 3.2, pt.s * 3.2, pt.s * 3.2); place.setPosition(pt.x, pt.y, pt.z); glow.setMatrixAt(i, place);
    });
    scene.add(mesh, glow);
  });
  const giftColors = [0xc62828, 0x2e7d32, 0xf9a825].map(c => mat(c));
  const giftSpots = giftColors.map(() => []);
  const ribbonSpots = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 0.9, rad = 1.15 + (i % 3) * 0.35;
    giftSpots[i % 3].push({ x: treeX + Math.cos(a) * rad, z: treeZ + Math.sin(a) * rad * 0.75, s: 0.28 + (i % 2) * 0.08 });
  }
  giftSpots[0].push({ x: -3.2, z: 0.4, s: 0.34 });
  giftSpots[1].push({ x: 3.4, z: -0.2, s: 0.3 });
  const giftGeo = new THREE.BoxGeometry(1, 0.8, 1);
  giftSpots.forEach((spots, color) => {
    const mesh = new THREE.InstancedMesh(giftGeo, giftColors[color], spots.length);
    spots.forEach((pt, i) => {
      place.makeScale(pt.s, pt.s, pt.s); place.setPosition(pt.x, pt.s * 0.4, pt.z); mesh.setMatrixAt(i, place);
      ribbonSpots.push(pt);
    });
    scene.add(mesh);
  });
  const ribbons = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.9, 1.05), mat(0xfff3c4), ribbonSpots.length);
  ribbonSpots.forEach((pt, i) => { place.makeScale(pt.s, pt.s, pt.s); place.setPosition(pt.x, pt.s * 0.4, pt.z); ribbons.setMatrixAt(i, place); });
  scene.add(ribbons);

  // 가로등( steady GARDEN ) + 반짝이는 스트링 라이트
  function streetLamp(x, z, h = 1.7) {
    cyl(0.05, 0.07, h, C.post, x, h / 2, z);
    bx(0.26, 0.12, 0.26, 0, x, h + 0.02, z, scene, lampGlow);
    sph(0.08, 0, x, h - 0.02, z, scene, lampGlow);
  }
  for (const [x, z] of [[inside.minX + 0.7, inside.minZ + 0.7], [inside.maxX - 0.7, inside.minZ + 0.7],
    [inside.minX + 0.7, inside.maxZ - 0.8], [inside.maxX - 0.7, inside.maxZ - 0.8],
    [inside.minX + 0.7, -3.2], [inside.maxX - 0.7, -3.2],
    [-1.35, 3.4], [1.35, 5.2], [-1.35, 7.2], [1.35, 8.2]]) streetLamp(x, z);

  const bulbSpots = [];
  function drape(x0, z0, x1, z1, y = 1.15, droop = 0.28) {
    const n = 22, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const yy = y - droop * 4 * t * (1 - t);
      pts.push(new THREE.Vector3(x, yy, z));
      if (i % 2 === 0) bulbSpots.push({ x, y: yy - 0.05, z });
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a3140 })));
  }
  function arch(z) {
    const n = 16, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = -1.6 + 3.2 * t;
      const y = Math.sin(Math.PI * t) * 1.65 + 0.08;
      pts.push(new THREE.Vector3(x, y, z));
      if (i % 2 === 0) bulbSpots.push({ x, y: y - 0.05, z });
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a3140 })));
  }
  drape(inside.minX, inside.maxZ, gate.minX - 0.05, inside.maxZ, 1.05, 0.18);
  drape(gate.maxX + 0.05, inside.maxZ, inside.maxX, inside.maxZ, 1.05, 0.18);
  drape(inside.minX, inside.minZ, inside.maxX, inside.minZ, 1.2, 0.4);
  drape(inside.minX, inside.minZ, inside.minX, inside.maxZ, 1.15, 0.35);
  drape(inside.maxX, inside.minZ, inside.maxX, inside.maxZ, 1.15, 0.35);
  drape(-4.2, -0.4, 4.4, -1.2, 2.15, 0.55);
  drape(treeX - 1.6, treeZ + 0.2, treeX + 1.6, treeZ - 0.3, 2.4, 0.35);
  for (const z of [3.15, 5.15, 7.15]) arch(z);
  const bulbGeo = new THREE.SphereGeometry(0.055, 8, 6);
  stringMats.forEach((material, color) => {
    const spots = bulbSpots.filter((_, i) => i % stringMats.length === color);
    if (!spots.length) return;
    const mesh = new THREE.InstancedMesh(bulbGeo, material, spots.length);
    const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), haloOf.get(material), spots.length);
    spots.forEach((pt, i) => {
      place.makeTranslation(pt.x, pt.y, pt.z); mesh.setMatrixAt(i, place); glow.setMatrixAt(i, place);
    });
    scene.add(mesh, glow);
  });

  // 가장자리 눈 덮인 소나무 숲
  let seed = 19;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pines = [];
  function addPine(x, z, s) {
    if (x < inside.minX + 0.55 || x > inside.maxX - 0.55 || z < inside.minZ + 0.45 || z > inside.maxZ - 0.75) return;
    if (Math.abs(x) < 2.3 && z > treeZ - 0.4) return;
    if (Math.hypot(x - treeX, z - treeZ) < 5.6) return;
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
  function pile(geometry, material, items, put) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach((item, i) => { put(place, item); mesh.setMatrixAt(i, place); });
    scene.add(mesh);
  }
  const trunkMat = mat(C.trunk), pineMat = mat(C.pine), pineLite = mat(C.pineLite), snowMat = mat(0xf7fbff);
  pile(new THREE.CylinderGeometry(0.08, 0.1, 1, 8), trunkMat, pines, (m, p) => {
    m.makeScale(p.s, p.s * 0.7, p.s); m.setPosition(p.x, p.s * 0.35, p.z);
  });
  pile(new THREE.ConeGeometry(0.7, 1, 8), pineMat, pines, (m, p) => {
    m.makeScale(p.s, p.s * 0.95, p.s); m.setPosition(p.x, p.s * 0.95, p.z);
  });
  pile(new THREE.ConeGeometry(0.5, 0.8, 8), pineLite, pines, (m, p) => {
    m.makeScale(p.s, p.s * 0.9, p.s); m.setPosition(p.x, p.s * 1.45, p.z);
  });
  pile(new THREE.ConeGeometry(0.22, 0.28, 8), snowMat, pines, (m, p) => {
    m.makeScale(p.s, p.s, p.s); m.setPosition(p.x, p.s * 1.85, p.z);
  });

  function snowman(x, z, s) {
    sph(0.32 * s, 0xf7fbff, x, 0.32 * s, z);
    sph(0.22 * s, 0xf7fbff, x, 0.72 * s, z);
    sph(0.15 * s, 0xf4f7fb, x, 1.02 * s, z);
    cyl(0.16 * s, 0.16 * s, 0.05 * s, 0x222222, x, 1.16 * s, z);
    cyl(0.09 * s, 0.1 * s, 0.22 * s, 0x222222, x, 1.28 * s, z);
    bx(0.05 * s, 0.18 * s, 0.34 * s, 0xc62828, x, 0.78 * s, z);
    sph(0.045 * s, 0xe65100, x, 1.02 * s, z + 0.14 * s);
    sph(0.03 * s, 0x222222, x - 0.05 * s, 1.08 * s, z + 0.1 * s);
    sph(0.03 * s, 0x222222, x + 0.05 * s, 1.08 * s, z + 0.1 * s);
    for (const y of [0.42, 0.58]) sph(0.035 * s, 0x222222, x, y * s, z + 0.28 * s);
    cyl(0.02 * s, 0.02 * s, 0.4 * s, 0x6b4226, x - 0.28 * s, 0.72 * s, z);
    cyl(0.02 * s, 0.02 * s, 0.4 * s, 0x6b4226, x + 0.28 * s, 0.72 * s, z);
  }
  snowman(-4.8, 0.15, 1.15);
  snowman(6.2, -4.4, 0.9);

  // 광장 뒤 통나무집. 지붕은 용마루를 축으로 기울인 두 판. 창은 항상 따뜻하다.
  // 곰 충돌 상자는 garden_bear.js 의 CABIN 과 같다.
  {
    const { x: cx, z: cz, w: CW, d: CD, h: CH } = CABIN;
    const logA = 0x8a4e2a, logB = 0x6e3d1f;
    const rows = 8, rowH = CH / rows;
    for (let i = 0; i < rows; i++) {
      bx(CW, rowH * 0.9, CD, i % 2 ? logA : logB, cx, rowH * (i + 0.5), cz);
    }
    bx(CW + 0.35, 0.1, CD + 0.28, 0xf4f7fb, cx, 0.06, cz);
    const trim = 0x4a2e1c;
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xffe0b0, emissive: 0xffa030, emissiveIntensity: 1.85, roughness: 0.32,
    });
    const frontZ = cz + CD / 2;
    bx(0.62, 1.05, 0.08, 0x5a3218, cx - 1.35, 0.58, frontZ + 0.02);
    bx(0.7, 1.12, 0.05, trim, cx - 1.35, 0.58, frontZ - 0.01);
    for (const wx of [cx + 0.45, cx + 1.5]) {
      bx(0.78, 0.7, 0.06, trim, wx, 0.92, frontZ + 0.01);
      bx(0.62, 0.52, 0.08, 0xffd59a, wx, 0.92, frontZ + 0.05, scene, winMat);
    }
    bx(0.06, 0.62, 0.7, trim, cx + CW / 2 + 0.01, 0.95, cz - 0.15);
    bx(0.08, 0.46, 0.52, 0xffd59a, cx + CW / 2 + 0.05, 0.95, cz - 0.15, scene, winMat);
    const pitch = 0.46;
    const rise = Math.tan(pitch) * (CD / 2);
    const slopeLen = (CD / 2) / Math.cos(pitch) + 0.34;
    const roofMat = mat(0xe7eef6);
    for (const sign of [1, -1]) {
      const gable = new THREE.Group();
      gable.position.set(cx, CH + rise, cz);
      gable.rotation.x = sign * pitch;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(CW + 0.7, 0.14, slopeLen), roofMat);
      slab.position.set(0, 0.02, sign * (slopeLen / 2 - 0.02));
      gable.add(slab);
      scene.add(gable);
    }
    bx(CW + 0.55, 0.1, 0.22, 0xf7fbff, cx, CH + rise + 0.04, cz);
    const chimX = cx + 1.55, chimZ = cz - 0.9;
    const chimBase = CH + rise - Math.tan(pitch) * (cz - chimZ);
    bx(0.4, 0.95, 0.4, 0x6d564c, chimX, chimBase + 0.4, chimZ);
    bx(0.52, 0.1, 0.52, 0x4a403c, chimX, chimBase + 0.9, chimZ);
    const windowLight = new THREE.PointLight(0xffb060, 1.35, 9, 2);
    windowLight.position.set(cx + 0.7, 1.25, frontZ + 0.7);
    scene.add(windowLight);
  }

  const canes = [];
  for (let i = 0; i < 8; i++) canes.push({ x: i % 2 ? 1.28 : -1.28, z: 2.9 + i * 0.72, h: 0.85 });
  canes.push({ x: treeX - 1.5, z: treeZ + 1.3, h: 0.7 }, { x: treeX + 1.6, z: treeZ + 1.1, h: 0.75 });
  const caneWhite = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), mat(0xf7f7f7), canes.length);
  const caneRed = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), mat(0xc62828), canes.length * 3);
  const caneHook = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 8), mat(0xc62828), canes.length);
  const hookQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  canes.forEach((c, i) => {
    place.makeScale(1, c.h, 1); place.setPosition(c.x, c.h / 2, c.z); caneWhite.setMatrixAt(i, place);
    for (let b = 0; b < 3; b++) {
      place.makeScale(1, 1, 1); place.setPosition(c.x, 0.18 + b * 0.22, c.z); caneRed.setMatrixAt(i * 3 + b, place);
    }
    place.compose(new THREE.Vector3(c.x + 0.1, c.h + 0.02, c.z), hookQ, new THREE.Vector3(1, 1, 1));
    caneHook.setMatrixAt(i, place);
  });
  scene.add(caneWhite, caneRed, caneHook);

  const benchZ = 0.35;
  for (const x of [-3.3, 3.5]) {
    bx(1.05, 0.08, 0.38, 0x8d6a45, x, 0.32, benchZ);
    bx(1.05, 0.06, 0.36, 0xf4f7fb, x, 0.38, benchZ);
    bx(0.08, 0.28, 0.08, 0x5d4037, x - 0.42, 0.16, benchZ);
    bx(0.08, 0.28, 0.08, 0x5d4037, x + 0.42, 0.16, benchZ);
  }

  const bear = createBear();
  const bearRoot = new THREE.Group();
  bearRoot.scale.set(2.6, 2.6, 2.6);
  scene.add(bearRoot);
  const arm = new THREE.Group();
  arm.position.set(-0.24, 0.5, 0.02);
  bearRoot.add(arm);
  sph(0.1, C.fur, 0, -0.16, 0.04, arm);
  sph(0.08, C.fur, 0, -0.32, 0.08, arm);
  sph(0.26, C.fur, 0, 0.42, 0, bearRoot);
  sph(0.18, C.fur, 0, 0.72, 0.03, bearRoot);
  sph(0.08, C.fur, -0.1, 0.88, 0, bearRoot);
  sph(0.08, C.fur, 0.1, 0.88, 0, bearRoot);
  sph(0.08, C.snout, 0, 0.66, 0.16, bearRoot);
  sph(0.04, 0x241810, 0, 0.67, 0.23, bearRoot);
  sph(0.03, 0x241810, -0.06, 0.76, 0.16, bearRoot);
  sph(0.03, 0x241810, 0.06, 0.76, 0.16, bearRoot);
  sph(0.09, C.fur, 0.26, 0.4, 0.02, bearRoot);
  sph(0.09, C.fur, -0.1, 0.16, 0.05, bearRoot);
  sph(0.09, C.fur, 0.1, 0.16, 0.05, bearRoot);
  bx(0.34, 0.1, 0.22, C.scarf, 0, 0.52, 0.04, bearRoot);
  bx(0.1, 0.28, 0.08, C.scarf, 0.08, 0.36, 0.16, bearRoot);
  cyl(0.2, 0.22, 0.08, 0xf7fbff, 0, 0.92, 0, bearRoot);
  cone(0.16, 0.42, C.scarf, 0.05, 1.14, 0, bearRoot);
  sph(0.08, 0xf7fbff, 0.12, 1.34, 0.02, bearRoot);
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.48, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.02;
  bearRoot.add(glowRing);
  cyl(0.34, 0.34, 0.02, 0x0c121c, 0, 0.015, 0, bearRoot, mat(0x0c121c, { transparent: true, opacity: 0.45 }));

  // 예전 점(0.07)보다 약 세 배 큰 부드러운 원. 직교 카메라는 점 크기를 픽셀로만 받으므로
  // 월드 크기를 화면 픽셀로 바꾼다. 양은 슬라이더가 정하고, 최대 개수는 줄였다.
  const SNOW_MAX = 280;
  const snowPos = new Float32Array(SNOW_MAX * 3);
  const snowSize = new Float32Array(SNOW_MAX);
  for (let i = 0; i < SNOW_MAX; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 24;
    snowPos[i * 3 + 1] = Math.random() * 7;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    snowSize[i] = 0.22 + Math.random() * 0.1;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));
  snowGeo.setDrawRange(0, 0);
  const flake = document.createElement('canvas');
  flake.width = flake.height = 64;
  const flakeCtx = flake.getContext('2d');
  const flakeGrad = flakeCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  flakeGrad.addColorStop(0, 'rgba(255,255,255,1)');
  flakeGrad.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  flakeGrad.addColorStop(0.78, 'rgba(255,255,255,0.45)');
  flakeGrad.addColorStop(1, 'rgba(255,255,255,0)');
  flakeCtx.fillStyle = flakeGrad;
  flakeCtx.fillRect(0, 0, 64, 64);
  const flakeTex = new THREE.CanvasTexture(flake);
  const drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawSize);
  const flakeMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: flakeTex },
      uViewportHeight: { value: drawSize.y },
    },
    vertexShader: `
      uniform float uViewportHeight;
      attribute float aSize;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * projectionMatrix[1][1] * uViewportHeight * 0.5;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.04) discard;
        gl_FragColor = vec4(1.0, 1.0, 1.0, tex.a * 0.94);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, flakeMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  scene.add(snowPoints);
  let snowLevel = 0;

  const meshes = {};
  function addPick(id, w, h, d, x, y, z, glow, light, sync) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pick = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    pick.position.set(x, y, z); pick.userData.id = id; scene.add(pick);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff }));
    edge.position.copy(pick.position); edge.visible = false; scene.add(edge);
    meshes[id] = { pick, edge, glow, light, sync };
  }
  const treeLight = new THREE.PointLight(0xffd8a0, 0, 14, 1.4);
  treeLight.position.set(treeX, 2.4, treeZ); scene.add(treeLight);
  const gardenLight = new THREE.PointLight(0xffc27a, 0, 26, 1.5);
  gardenLight.position.set(0, 2.2, -1); scene.add(gardenLight);
  addPick('JAZZ', 3.2, 4.2, 3.2, treeX, 2.1, treeZ, treeGlow, treeLight);
  addPick('GARDEN', gw - 0.4, 0.7, gd - 0.3, 0, 0.45, (inside.minZ + inside.maxZ) / 2, lampGlow, gardenLight);

  const joy = { x: 0, y: 0 };
  let sway = false;
  let orbitHold = 0;
  const sphOff = new THREE.Spherical(), off = new THREE.Vector3();
  const clock = new THREE.Clock();
  controls.addEventListener('start', () => { orbitHold = 1e9; });
  controls.addEventListener('end', () => { orbitHold = 4; });
  (function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    requestAnimationFrame(animate);
    if (orbitHold > 0 && orbitHold < 1e8) orbitHold = Math.max(0, orbitHold - dt);
    for (const d of Object.values(doors)) d.hinge.rotation.y += (d.target - d.hinge.rotation.y) * 0.08;
    stepBear(bear, joy.x, joy.y, dt);
    const follow = new THREE.Vector3(bear.x * 0.22, TARGET.y, TARGET.z + bear.z * 0.12);
    const userCamera = orbitHold > 0;
    if (!userCamera) {
      const before = controls.target.clone();
      controls.target.lerp(follow, 0.045);
      camera.position.add(controls.target).sub(before);
    }
    bearRoot.position.set(bear.x, 0.02, bear.z);
    bearRoot.rotation.y = bear.facing;
    const walking = Math.hypot(joy.x, joy.y) > 8;
    bearRoot.position.y = 0.02 + (walking ? Math.abs(Math.sin(clock.elapsedTime * 8)) * 0.05 : 0);
    arm.rotation.z = bear.wave > 0 ? Math.sin((1.15 - bear.wave) * 16) * 1.55 : 0.35;
    const count = Math.round(snowLevel / 100 * SNOW_MAX);
    if (count > 0) {
      const speed = 0.55 + snowLevel / 100 * 2.1;
      for (let i = 0; i < count; i++) {
        snowPos[i * 3 + 1] -= speed * dt;
        if (snowPos[i * 3 + 1] < 0) {
          snowPos[i * 3] = (Math.random() - 0.5) * 24;
          snowPos[i * 3 + 1] = 5 + Math.random() * 2.4;
          snowPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    if (sway && !userCamera) {
      off.copy(camera.position).sub(controls.target); sphOff.setFromVector3(off);
      sphOff.theta = Math.PI / 4 + 0.42 * Math.sin(clock.elapsedTime * 0.35);
      camera.position.copy(controls.target).add(off.setFromSpherical(sphOff));
    }
    for (const m of Object.values(meshes)) {
      m.shown = (m.shown ?? 0) + ((m.goal ?? 0) - (m.shown ?? 0)) * 0.12;
      m.flash = (m.flash ?? 0) * 0.94;
      const intensity = m.shown / 100 * 5.5 + m.flash * 3;
      m.glow.emissiveIntensity = intensity;
      m.light.intensity = m.shown / 100 * 28 + m.flash * 8;
      if (m.sync) for (const mat of m.sync) mat.emissiveIntensity = intensity;
    }
    const jazzLevel = (meshes.JAZZ?.shown ?? 0) / 100;
    const gardenLevel = (meshes.GARDEN?.shown ?? 0) / 100;
    const time = clock.elapsedTime;
    for (const item of twinkles) {
      const level = item.zone === 'JAZZ' ? jazzLevel : gardenLevel;
      const wave = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * item.rate + item.phase));
      item.mat.emissiveIntensity = level * item.amount * wave;
      if (item.halo) item.halo.opacity = level * wave * 0.7;
    }
    controls.update();
    renderer.render(scene, camera);
  })();

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(Object.values(meshes).map(m => m.pick))[0];
    return hit ? hit.object.userData.id : null;
  }
  function setZone(id, { level, online, selected, pending }) {
    const m = meshes[id];
    if (!m) return;
    m.goal = online ? level : 0;
    m.glow.emissive.set(online ? 0xffc860 : 0x000000);
    m.edge.visible = pending || !online;
    m.edge.material.color.set(pending ? 0xffb347 : !online ? 0xff5555 : 0xffffff);
  }
  const lockSprites = {};
  function lockTexture(state) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const col = state === 'locked' ? '#ff5a5a' : '#6fdc8c';
    c.fillStyle = 'rgba(10,14,30,0.75)'; c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fill();
    c.strokeStyle = col; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath();
    if (state === 'locked') { c.moveTo(42, 62); c.lineTo(42, 46); c.arc(64, 46, 22, Math.PI, 0); c.lineTo(86, 62); }
    else { c.moveTo(42, 62); c.lineTo(42, 40); c.arc(64, 40, 22, Math.PI, 0); c.lineTo(86, 46); }
    c.stroke();
    c.fillStyle = col; c.fillRect(32, 60, 64, 44);
    c.fillStyle = 'rgba(10,14,30,0.9)'; c.beginPath(); c.arc(64, 78, 7, 0, Math.PI * 2); c.fill(); c.fillRect(61, 80, 6, 14);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const lockTex = { locked: lockTexture('locked'), open: lockTexture('open') };
  function setLock(id, state) {
    if (id === 'GARDEN') setGateOpen(bear, state === 'open');
    let sp = lockSprites[id];
    if (!sp) {
      if (!state || !meshes[id]) return;
      sp = lockSprites[id] = new THREE.Sprite(new THREE.SpriteMaterial({ map: lockTex.locked, depthTest: false }));
      sp.position.set(gate.maxX + 0.55, 1.7, (gate.minZ + gate.maxZ) / 2);
      sp.scale.set(0.7, 0.7, 1); sp.renderOrder = 10; scene.add(sp);
    }
    sp.visible = !!state;
    if (state) sp.material.map = lockTex[state];
    const d = doors[id];
    if (!d) return;
    const target = state === 'open' ? d.openAngle : 0;
    if (target !== d.target && state === 'open' && meshes[id]) meshes[id].flash = 1;
    d.target = target;
  }
  function setSnow(amount) {
    snowLevel = Math.max(0, Math.min(100, amount | 0));
    const count = Math.round(snowLevel / 100 * SNOW_MAX);
    snowGeo.setDrawRange(0, count);
    snowPoints.visible = count > 0;
  }
  return {
    canvas: renderer.domElement, pickAt, setZone, setLock, setSnow,
    setJoy: (x, y) => { joy.x = x; joy.y = y; },
    wave: () => waveBear(bear),
    setSway: (v) => { sway = v; },
    resetView: () => {
      orbitHold = 0;
      controls.target.copy(TARGET);
      camera.position.copy(TARGET).add(HOME_OFFSET);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.update();
    },
  };
}

// 크리스마스 정원. 땅 위에 펼친 정원만 그린다. 통신·인증은 모른다.
// JAZZ 밝기 = 트리 전구, GARDEN 밝기 = 스트링 라이트와 가로등.
// setJoy / wave 는 곰, setSnow 는 내리는 눈, setLock('GARDEN') 은 정원 문.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BOUNDS, createBear, setGateOpen, stepBear, waveBear } from './garden_bear.js';

export function createScene(container) {
  const W = Math.min(560, container.clientWidth || 560), H = Math.round(W * 460 / 560);
  container.style.height = H + 'px';
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H); renderer.setPixelRatio(devicePixelRatio);
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10182c);

  const FRUSTUM = 13, aspect = W / H;
  const camera = new THREE.OrthographicCamera(-FRUSTUM * aspect / 2, FRUSTUM * aspect / 2, FRUSTUM / 2, -FRUSTUM / 2, 0.1, 200);
  const TARGET = new THREE.Vector3(0, 1.35, 0.9);
  camera.position.copy(TARGET).add(new THREE.Vector3(12, 10.5, 13));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enablePan = false;
  controls.minZoom = 0.7; controls.maxZoom = 2.6;
  controls.minAzimuthAngle = 0.05; controls.maxAzimuthAngle = Math.PI / 2 - 0.05;
  controls.minPolarAngle = 0.65; controls.maxPolarAngle = 1.35;
  controls.update();
  scene.add(new THREE.HemisphereLight(0xd5e4ff, 0xc5d0dc, 0.85));
  const moon = new THREE.DirectionalLight(0xe7eeff, 0.55); moon.position.set(6, 12, 8); scene.add(moon);

  const C = {
    field: 0xb7c4d4, snow: 0xeef3f8, path: 0xd5dbe3, fence: 0xf7f4ee,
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
  const ornamentColors = [0xff4455, 0xffd54f, 0x66bb6a, 0x4fc3f7, 0xf48fb1];
  const ornamentMats = ornamentColors.map(color => new THREE.MeshStandardMaterial({
    color: 0x241c14, emissive: color, emissiveIntensity: 0, roughness: 0.4,
  }));

  bx(48, 0.04, 48, C.field, 0, -0.02, 0.4);
  const gw = inside.maxX - inside.minX + 0.5, gd = inside.maxZ - inside.minZ + 0.5;
  bx(gw, 0.08, gd, C.snow, 0, 0.04, (inside.minZ + inside.maxZ) / 2);

  // 눈 쌓인 길 (문 밖). 곰은 이 길 한가운데에서 시작한다.
  const outside = BOUNDS.outside;
  bx(outside.maxX - outside.minX + 0.7, 0.05, outside.maxZ - gate.minZ + 0.35, C.path,
    0, 0.03, (gate.minZ + outside.maxZ) / 2 + 0.05);
  for (let i = 0; i < 7; i++) {
    bx(0.42, 0.03, 0.28, 0xc5ccd4, i % 2 ? 0.16 : -0.16, 0.07, 2.35 + i * 0.52);
  }

  // 흰 울타리. 앞쪽 가운데만 문 폭만큼 비운다.
  function fenceRun(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 0.42));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + dx * t, z = z0 + dz * t;
      bx(0.06, 0.72, 0.06, C.fence, x, 0.4, z);
      sph(0.055, 0xffffff, x, 0.8, z);
    }
    if (Math.abs(dx) >= Math.abs(dz)) bx(Math.abs(dx) || 0.06, 0.05, 0.06, C.fence, (x0 + x1) / 2, 0.58, (z0 + z1) / 2);
    else bx(0.06, 0.05, Math.abs(dz) || 0.06, C.fence, (x0 + x1) / 2, 0.58, (z0 + z1) / 2);
  }
  fenceRun(inside.minX, inside.maxZ, gate.minX, inside.maxZ);
  fenceRun(gate.maxX, inside.maxZ, inside.maxX, inside.maxZ);
  fenceRun(inside.minX, inside.minZ, inside.maxX, inside.minZ);
  fenceRun(inside.minX, inside.minZ, inside.minX, inside.maxZ);
  fenceRun(inside.maxX, inside.minZ, inside.maxX, inside.maxZ);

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
    sph(0.09, 0x2e7d32, gw * 0.55, 0.72, 0.05, hinge);
    sph(0.045, 0xc62828, gw * 0.55 + 0.08, 0.66, 0.07, hinge);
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

  // 크리스마스 트리 (JAZZ 밝기)
  const treeX = -0.15, treeZ = -1.05;
  cyl(0.16, 0.2, 0.55, C.trunk, treeX, 0.32, treeZ);
  cone(1.35, 1.35, C.pine, treeX, 1.15, treeZ);
  cone(1.02, 1.15, C.pineLite, treeX, 1.85, treeZ);
  cone(0.62, 0.85, C.pine, treeX, 2.45, treeZ);
  cone(0.28, 0.22, 0xf7fbff, treeX, 2.82, treeZ);
  sph(0.1, 0, treeX, 3.05, treeZ, scene, treeGlow);
  for (let i = 0; i < 28; i++) {
    const h = 0.7 + (i % 7) * 0.28;
    const r = 1.15 - (i % 7) * 0.14;
    const a = i * 0.9;
    sph(0.07, 0, treeX + Math.cos(a) * r, h, treeZ + Math.sin(a) * r, scene, ornamentMats[i % ornamentMats.length]);
  }
  for (const [dx, dz] of [[-0.55, 0.35], [0.45, 0.42], [0.05, 0.7]]) {
    const gift = [0xc62828, 0x2e7d32, 0xf9a825][Math.abs((dx * 10) | 0) % 3];
    bx(0.32, 0.28, 0.32, gift, treeX + dx, 0.2, treeZ + dz);
    bx(0.06, 0.3, 0.34, 0xfff3c4, treeX + dx, 0.2, treeZ + dz);
  }

  // 가로등 + 스트링 라이트 (GARDEN 밝기, 같은 재질)
  function streetLamp(x, z, h = 1.55) {
    cyl(0.045, 0.06, h, C.post, x, h / 2, z);
    bx(0.22, 0.1, 0.22, 0, x, h + 0.02, z, scene, lampGlow);
    sph(0.07, 0, x, h - 0.02, z, scene, lampGlow);
  }
  for (const [x, z] of [[inside.minX + 0.45, inside.minZ + 0.45], [inside.maxX - 0.45, inside.minZ + 0.45],
    [inside.minX + 0.45, inside.maxZ - 0.55], [inside.maxX - 0.45, inside.maxZ - 0.55],
    [-1.15, 3.5], [1.15, 5.15]]) streetLamp(x, z);

  const bulbSpots = [];
  function drape(x0, z0, x1, z1, y = 1.05, droop = 0.28) {
    const n = 18, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const yy = y - droop * 4 * t * (1 - t);
      pts.push(new THREE.Vector3(x, yy, z));
      if (i % 2 === 0) bulbSpots.push(x, yy - 0.05, z);
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a3140 })));
  }
  drape(inside.minX, inside.maxZ, gate.minX - 0.05, inside.maxZ, 0.95, 0.16);
  drape(gate.maxX + 0.05, inside.maxZ, inside.maxX, inside.maxZ, 0.95, 0.16);
  drape(inside.minX, inside.minZ, inside.maxX, inside.minZ, 1.05, 0.34);
  drape(inside.minX, inside.minZ, inside.minX, inside.maxZ, 1.02, 0.3);
  drape(inside.maxX, inside.minZ, inside.maxX, inside.maxZ, 1.02, 0.3);
  drape(-2.2, 0.2, 2.3, -0.4, 1.7, 0.45);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), lampGlow, bulbSpots.length / 3);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < bulbSpots.length; i += 3) {
    mtx.makeTranslation(bulbSpots[i], bulbSpots[i + 1], bulbSpots[i + 2]);
    bulbs.setMatrixAt(i / 3, mtx);
  }
  scene.add(bulbs);

  // 눈 모자를 씌운 덤불
  for (const [x, z, s] of [[-3.6, -2.6, 0.7], [3.5, -2.4, 0.62], [-3.3, 0.2, 0.5], [3.4, 0.15, 0.55]]) {
    sph(0.38 * s, C.pine, x, 0.28 * s, z);
    sph(0.22 * s, 0xf7fbff, x, 0.55 * s, z);
  }
  const benchZ = 0.55;
  for (const x of [-2.15, 2.15]) {
    bx(0.9, 0.08, 0.36, 0x8d6a45, x, 0.32, benchZ);
    bx(0.9, 0.06, 0.34, 0xf4f7fb, x, 0.38, benchZ);
    bx(0.08, 0.28, 0.08, 0x5d4037, x - 0.36, 0.16, benchZ);
    bx(0.08, 0.28, 0.08, 0x5d4037, x + 0.36, 0.16, benchZ);
  }

  const bear = createBear();
  const bearRoot = new THREE.Group();
  scene.add(bearRoot);
  const arm = new THREE.Group();
  arm.position.set(-0.2, 0.46, 0);
  bearRoot.add(arm);
  sph(0.08, C.fur, 0, -0.12, 0.02, arm);
  sph(0.06, C.fur, 0, -0.24, 0.04, arm);
  sph(0.22, C.fur, 0, 0.4, 0, bearRoot);
  sph(0.16, C.fur, 0, 0.66, 0.02, bearRoot);
  sph(0.07, C.fur, -0.09, 0.8, 0, bearRoot);
  sph(0.07, C.fur, 0.09, 0.8, 0, bearRoot);
  sph(0.07, C.snout, 0, 0.6, 0.14, bearRoot);
  sph(0.035, 0x241810, 0, 0.61, 0.2, bearRoot);
  sph(0.025, 0x241810, -0.05, 0.68, 0.14, bearRoot);
  sph(0.025, 0x241810, 0.05, 0.68, 0.14, bearRoot);
  sph(0.08, C.fur, 0.2, 0.38, 0.02, bearRoot);
  sph(0.07, C.fur, -0.08, 0.16, 0.04, bearRoot);
  sph(0.07, C.fur, 0.08, 0.16, 0.04, bearRoot);
  bx(0.05, 0.08, 0.16, C.scarf, 0, 0.5, 0.02, bearRoot);
  bx(0.08, 0.16, 0.05, C.scarf, 0.02, 0.42, 0.12, bearRoot);
  cyl(0.16, 0.16, 0.02, 0x1b2433, 0, 0.01, 0, bearRoot, mat(0x1b2433, { transparent: true, opacity: 0.28 }));

  const SNOW_MAX = 700;
  const snowPos = new Float32Array(SNOW_MAX * 3);
  for (let i = 0; i < SNOW_MAX; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 16;
    snowPos[i * 3 + 1] = Math.random() * 6;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 16;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setDrawRange(0, 0);
  const snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 0.07, transparent: true, opacity: 0.92, depthWrite: false,
  }));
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
  const treeLight = new THREE.PointLight(0xffd8a0, 0, 8, 1.4);
  treeLight.position.set(treeX, 1.8, treeZ); scene.add(treeLight);
  const gardenLight = new THREE.PointLight(0xffc27a, 0, 12, 1.6);
  gardenLight.position.set(0, 1.7, 0.2); scene.add(gardenLight);
  addPick('JAZZ', 2.3, 3.1, 2.3, treeX, 1.55, treeZ, treeGlow, treeLight, ornamentMats);
  addPick('GARDEN', gw - 0.4, 0.7, gd - 0.3, 0, 0.45, (inside.minZ + inside.maxZ) / 2, lampGlow, gardenLight);

  const joy = { x: 0, y: 0 };
  let sway = false;
  const sphOff = new THREE.Spherical(), off = new THREE.Vector3();
  const clock = new THREE.Clock();
  (function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    requestAnimationFrame(animate);
    for (const d of Object.values(doors)) d.hinge.rotation.y += (d.target - d.hinge.rotation.y) * 0.08;
    stepBear(bear, joy.x, joy.y, dt);
    const shadow = bearRoot.children[bearRoot.children.length - 1];
    bearRoot.position.set(bear.x, 0.02, bear.z);
    shadow.position.set(0, 0.01, 0);
    bearRoot.rotation.y = bear.facing;
    const walking = Math.hypot(joy.x, joy.y) > 8;
    bearRoot.position.y = 0.02 + (walking ? Math.abs(Math.sin(clock.elapsedTime * 8)) * 0.04 : 0);
    arm.rotation.z = bear.wave > 0 ? Math.sin((1.15 - bear.wave) * 16) * 1.05 : 0.15;
    const count = Math.round(snowLevel / 100 * SNOW_MAX);
    if (count > 0) {
      const speed = 0.55 + snowLevel / 100 * 2.1;
      for (let i = 0; i < count; i++) {
        snowPos[i * 3 + 1] -= speed * dt;
        if (snowPos[i * 3 + 1] < 0) {
          snowPos[i * 3] = (Math.random() - 0.5) * 16;
          snowPos[i * 3 + 1] = 4.2 + Math.random() * 2.2;
          snowPos[i * 3 + 2] = (Math.random() - 0.5) * 16;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    if (sway) {
      off.copy(camera.position).sub(controls.target); sphOff.setFromVector3(off);
      sphOff.theta = Math.PI / 4 + 0.42 * Math.sin(clock.elapsedTime * 0.35);
      camera.position.copy(controls.target).add(off.setFromSpherical(sphOff));
    }
    for (const m of Object.values(meshes)) {
      m.shown = (m.shown ?? 0) + ((m.goal ?? 0) - (m.shown ?? 0)) * 0.12;
      m.flash = (m.flash ?? 0) * 0.94;
      const intensity = 0.02 + m.shown / 100 * 2.6 + m.flash * 2.4;
      m.glow.emissiveIntensity = intensity;
      m.light.intensity = m.shown / 100 * 11 + m.flash * 5;
      if (m.sync) for (const mat of m.sync) mat.emissiveIntensity = intensity;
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
  };
}

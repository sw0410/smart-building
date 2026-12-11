// 크리스마스 정원. 통신·인증은 모른다.
// JAZZ 밝기 = 트리 전구, GARDEN 밝기 = 스트링 라이트와 가로등.
// 후처리는 쓰지 않는다. 전구 광량은 더해 그리는 구로 대신해 내장 그래픽에서도 부드럽게 둔다.
import * as THREE from 'three';
import { BOUNDS, createBear, setGateOpen, stepBear, waveBear } from './garden_bear.js';
import { TREE } from './garden/places.js';
import { brightnessBurst } from './garden/motion.js';
import { createPrimitives } from './garden/primitives.js';
import { addSky } from './garden/sky.js';
import { addFill, addZoneLights, createLightKit, updateTwinkles } from './garden/lights.js';
import { addLayout, swingDoors } from './garden/layout.js';
import { addDecor } from './garden/decor.js';
import { createSnow } from './garden/snow.js';
import { createBearView, poseBear } from './garden/bear_view.js';
import { createCameraRig } from './garden/camera_rig.js';
import { createPulse } from './garden/pulse.js';

export function createScene(container) {
  // 화면은 항상 16:9. 카드 너비를 따라 커지고 줄어든다 (정사영 카메라라 비율만 같으면 시점은 그대로).
  const sizeOf = () => {
    const w = Math.max(320, Math.round(container.clientWidth || 960));
    return [w, Math.round(w * 9 / 16)];
  };
  const [W, H] = sizeOf();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(W, H);
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const [w, h] = sizeOf();
      const now = renderer.getSize(new THREE.Vector2());
      if (now.x !== w || now.y !== h) renderer.setSize(w, h);
    }).observe(container);
  }
  if (THREE.ACESFilmicToneMapping) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
  }
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const kit = createPrimitives(scene);
  addSky(scene, kit);
  addFill(scene);
  const lightKit = createLightKit();
  const { doors, gate } = addLayout(scene, kit);
  addDecor(scene, kit, lightKit);
  const zoneLights = addZoneLights(scene, TREE);
  const snow = createSnow(scene, renderer);
  const bear = createBear();
  const bearView = createBearView(scene, kit);
  const rig = createCameraRig(renderer);
  const gatePulse = createPulse(scene, 0x9dffb8);
  const zonePulse = createPulse(scene, 0xfff1c4);

  const inside = BOUNDS.inside;
  const gw = inside.maxX - inside.minX + 0.5;
  const gd = inside.maxZ - inside.minZ + 0.5;
  const meshes = {};
  function addPick(id, w, h, d, x, y, z, glow, light) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pick = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    pick.position.set(x, y, z);
    pick.userData.id = id;
    scene.add(pick);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff }));
    edge.position.copy(pick.position);
    edge.visible = false;
    scene.add(edge);
    meshes[id] = { pick, edge, glow, light };
  }
  addPick('JAZZ', 3.2, 4.2, 3.2, TREE.x, 2.1, TREE.z, lightKit.treeGlow, zoneLights.treeLight);
  addPick('GARDEN', gw - 0.4, 0.7, gd - 0.3, 0, 0.45, (inside.minZ + inside.maxZ) / 2, lightKit.lampGlow, zoneLights.gardenLight);

  const joy = { x: 0, y: 0 };
  const clock = new THREE.Clock();
  let active = true;   // 빌딩 화면을 보는 동안에는 그리지 않는다 (그래픽 부담 절반)
  (function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!active) return;
    swingDoors(doors);
    stepBear(bear, joy.x, joy.y, dt);
    rig.tick(dt, bear, clock.elapsedTime);
    poseBear(bearView, bear, joy, clock.elapsedTime);
    snow.update(dt);
    for (const zone of Object.values(meshes)) {
      zone.shown = (zone.shown ?? 0) + ((zone.goal ?? 0) - (zone.shown ?? 0)) * 0.12;
      zone.flash = (zone.flash ?? 0) * 0.94;
      const intensity = zone.shown / 100 * 5.5 + zone.flash * 3;
      zone.glow.emissiveIntensity = intensity;
      zone.light.intensity = zone.shown / 100 * 28 + zone.flash * 8;
    }
    updateTwinkles(lightKit, (meshes.JAZZ?.shown ?? 0) / 100, (meshes.GARDEN?.shown ?? 0) / 100, clock.elapsedTime);
    gatePulse.update(dt);
    zonePulse.update(dt);
    rig.controls.update();
    renderer.render(scene, rig.camera);
  })();

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(mouse, rig.camera);
    const hit = ray.intersectObjects(Object.values(meshes).map(zone => zone.pick))[0];
    return hit ? hit.object.userData.id : null;
  }
  function setZone(id, { level, online, pending, target }) {
    const zone = meshes[id];
    if (!zone) return;
    const next = online ? level : 0;
    const aimed = online ? (Number.isFinite(target) ? target : next) : 0;
    const previousAim = zone.aim ?? 0;
    if (brightnessBurst(previousAim, aimed)) {
      zone.flash = 1;
      const at = id === 'JAZZ' ? TREE : { x: 0, z: -0.4 };
      zonePulse.play(at.x, 0.28, at.z);
    }
    zone.aim = aimed;
    zone.goal = next;
    zone.glow.emissive.set(online ? 0xffc860 : 0x000000);
    zone.edge.visible = pending || !online;
    zone.edge.material.color.set(pending ? 0xffb347 : !online ? 0xff5555 : 0xffffff);
  }

  const lockSprites = {};
  function lockTexture(state) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const col = state === 'locked' ? '#ff5a5a' : '#6fdc8c';
    c.fillStyle = 'rgba(10,14,30,0.75)';
    c.beginPath();
    c.arc(64, 64, 60, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = col;
    c.lineWidth = 11;
    c.lineCap = 'round';
    c.beginPath();
    if (state === 'locked') {
      c.moveTo(42, 62); c.lineTo(42, 46); c.arc(64, 46, 22, Math.PI, 0); c.lineTo(86, 62);
    } else {
      c.moveTo(42, 62); c.lineTo(42, 40); c.arc(64, 40, 22, Math.PI, 0); c.lineTo(86, 46);
    }
    c.stroke();
    c.fillStyle = col;
    c.fillRect(32, 60, 64, 44);
    c.fillStyle = 'rgba(10,14,30,0.9)';
    c.beginPath();
    c.arc(64, 78, 7, 0, Math.PI * 2);
    c.fill();
    c.fillRect(61, 80, 6, 14);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const lockTex = { locked: lockTexture('locked'), open: lockTexture('open') };
  function setLock(id, state) {
    if (id === 'GARDEN') setGateOpen(bear, state === 'open');
    let sprite = lockSprites[id];
    if (!sprite) {
      if (!state || !meshes[id]) return;
      sprite = lockSprites[id] = new THREE.Sprite(new THREE.SpriteMaterial({ map: lockTex.locked, depthTest: false }));
      sprite.position.set(gate.maxX + 0.55, 1.7, (gate.minZ + gate.maxZ) / 2);
      sprite.scale.set(0.7, 0.7, 1);
      sprite.renderOrder = 10;
      scene.add(sprite);
    }
    sprite.visible = !!state;
    if (state) sprite.material.map = lockTex[state];
    const door = doors[id];
    if (!door) return;
    const target = state === 'open' ? door.openAngle : 0;
    if (target !== door.target && state === 'open') {
      if (meshes[id]) meshes[id].flash = 1;
      gatePulse.play(0, 0.28, (gate.minZ + gate.maxZ) / 2);
    }
    door.target = target;
  }

  return {
    canvas: renderer.domElement,
    pickAt,
    setZone,
    setLock,
    setSnow: (amount) => snow.setTarget(amount),
    setJoy: (x, y) => { joy.x = x; joy.y = y; },
    wave: () => waveBear(bear),
    setSway: (value) => rig.setSway(value),
    resetView: () => rig.reset(),
    setActive: (on) => { active = !!on; renderer.domElement.hidden = !active; },
  };
}

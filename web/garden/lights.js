import * as THREE from 'three';

export function createLightKit() {
  const treeGlow = new THREE.MeshStandardMaterial({
    color: 0x4a3818, emissive: 0xffd27a, emissiveIntensity: 0, roughness: 0.35,
  });
  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0x4a3c22, emissive: 0xffc860, emissiveIntensity: 0, roughness: 0.32,
  });
  const twinkles = [];
  const haloOf = new Map();
  function glowMat(hex, zone, phase, rate) {
    const material = new THREE.MeshStandardMaterial({
      color: 0x2a2018, emissive: hex, emissiveIntensity: 0, roughness: 0.35,
    });
    const halo = new THREE.MeshBasicMaterial({
      color: hex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    twinkles.push({ mat: material, halo, zone, phase, rate, amount: 4.6 });
    haloOf.set(material, halo);
    return material;
  }
  const ornamentMats = [0xff4455, 0xffd54f, 0x66bb6a, 0x4fc3f7, 0xf48fb1].map((c, i) => glowMat(c, 'JAZZ', i * 1.25, 1.35 + i * 0.22));
  const stringMats = [0xff5252, 0xffd54f, 0x69f0ae, 0x40c4ff, 0xff8a80].map((c, i) => glowMat(c, 'GARDEN', i * 0.85, 2.1 + i * 0.28));
  return { treeGlow, lampGlow, twinkles, haloOf, ornamentMats, stringMats };
}

export function addFill(scene) {
  scene.add(new THREE.HemisphereLight(0xd5e2f4, 0x3e4c60, 0.42));
  const moon = new THREE.DirectionalLight(0xe4eeff, 0.42);
  moon.position.set(8, 18, 6);
  scene.add(moon);
  const rim = new THREE.DirectionalLight(0xffe2c0, 0.12);
  rim.position.set(-10, 8, -6);
  scene.add(rim);
}

export function addZoneLights(scene, tree) {
  const treeLight = new THREE.PointLight(0xffd8a0, 0, 16, 1.35);
  treeLight.position.set(tree.x, 2.5, tree.z);
  scene.add(treeLight);
  const gardenLight = new THREE.PointLight(0xffc27a, 0, 28, 1.45);
  gardenLight.position.set(0, 2.3, -0.6);
  scene.add(gardenLight);
  return { treeLight, gardenLight };
}

export function updateTwinkles(kit, jazzLevel, gardenLevel, time) {
  for (const item of kit.twinkles) {
    const level = item.zone === 'JAZZ' ? jazzLevel : gardenLevel;
    const wave = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * item.rate + item.phase));
    item.mat.emissiveIntensity = level * item.amount * wave;
    if (item.halo) item.halo.opacity = level * wave * 0.72;
  }
}

import * as THREE from 'three';

function nightSky() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 1024;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, '#0b0811');
  g.addColorStop(0.45, '#1d1426');
  g.addColorStop(0.78, '#36222e');
  g.addColorStop(1, '#4a2f2c');
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 1024);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 180; i++) {
    const x = rnd() * 1024, y = rnd() * 700, r = 0.8 + rnd() * 1.8;
    c.fillStyle = `rgba(255,255,255,${0.45 + rnd() * 0.4})`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  const moon = c.createRadialGradient(220, 150, 8, 220, 150, 110);
  moon.addColorStop(0, 'rgba(255,248,230,0.95)');
  moon.addColorStop(0.4, 'rgba(244,236,210,0.45)');
  moon.addColorStop(1, 'rgba(244,236,210,0)');
  c.fillStyle = moon;
  c.beginPath();
  c.arc(220, 150, 110, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#f6f1e4';
  c.beginPath();
  c.arc(220, 150, 38, 0, Math.PI * 2);
  c.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function distantNight(scene, kit) {
  const { cone, bx } = kit;
  const hill = 0x55485e;
  for (const [x, z, s] of [[-14, -18, 4.2], [2, -20, 5], [16, -17, 4], [-18, 11, 3.4]]) {
    cone(s, s * 0.42, hill, x, s * 0.08, z, scene, kit.flat(hill));
  }
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe0b0, emissive: 0xffb060, emissiveIntensity: 0.9, roughness: 0.45,
  });
  for (const [x, z] of [[-14, -15], [12, -14], [-18, 8], [16, 10]]) {
    bx(1.8, 1.15, 1.3, 0x4c3a44, x, 0.55, z);
    cone(1.35, 0.75, 0x3c2c38, x, 1.4, z, scene, kit.flat(0x3c2c38));
    bx(0.32, 0.38, 0.08, 0x3a2a14, x, 0.7, z + 0.68, scene, windowMat);
  }
}

export function addSky(scene, kit) {
  scene.background = nightSky();
  scene.fog = new THREE.Fog(0x3a2630, 42, 120);
  distantNight(scene, kit);
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 14), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
  moonMesh.position.set(-18, 15, -12);
  scene.add(moonMesh);
  const moonGlow = new THREE.Mesh(new THREE.SphereGeometry(3.1, 14, 10), new THREE.MeshBasicMaterial({
    color: 0xfff1c9, transparent: true, opacity: 0.34, depthWrite: false,
  }));
  moonGlow.position.copy(moonMesh.position);
  scene.add(moonGlow);

  const starCount = 70;
  const starPos = new Float32Array(starCount * 3);
  let seed = 4;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rnd() - 0.5) * 64;
    starPos[i * 3 + 1] = 10 + rnd() * 12;
    starPos[i * 3 + 2] = (rnd() - 0.5) * 64;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xfff8ee, size: 2.2, transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: false,
  })));
}

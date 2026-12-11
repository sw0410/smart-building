import * as THREE from 'three';
import { PALETTE as C } from './palette.js';

export function createBearView(scene, kit) {
  const { bx, cyl, sph, cone, mat } = kit;
  const root = new THREE.Group();
  root.scale.set(2.6, 2.6, 2.6);
  scene.add(root);
  const arm = new THREE.Group();
  arm.position.set(-0.24, 0.5, 0.02);
  root.add(arm);
  sph(0.1, C.fur, 0, -0.16, 0.04, arm);
  sph(0.08, C.fur, 0, -0.32, 0.08, arm);
  sph(0.26, C.fur, 0, 0.42, 0, root);
  sph(0.18, C.fur, 0, 0.72, 0.03, root);
  sph(0.08, C.fur, -0.1, 0.88, 0, root);
  sph(0.08, C.fur, 0.1, 0.88, 0, root);
  sph(0.08, C.snout, 0, 0.66, 0.16, root);
  sph(0.04, 0x241810, 0, 0.67, 0.23, root);
  sph(0.03, 0x241810, -0.06, 0.76, 0.16, root);
  sph(0.03, 0x241810, 0.06, 0.76, 0.16, root);
  sph(0.04, 0xf48fb1, -0.07, 0.69, 0.13, root);
  sph(0.04, 0xf48fb1, 0.07, 0.69, 0.13, root);
  sph(0.09, C.fur, 0.26, 0.4, 0.02, root);
  sph(0.09, C.fur, -0.1, 0.16, 0.05, root);
  sph(0.09, C.fur, 0.1, 0.16, 0.05, root);
  bx(0.34, 0.1, 0.22, C.scarf, 0, 0.52, 0.04, root);
  const scarf = new THREE.Group();
  scarf.position.set(0.08, 0.5, 0.16);
  root.add(scarf);
  bx(0.1, 0.28, 0.08, C.scarf, 0, -0.14, 0, scarf);
  sph(0.045, C.gold, 0, -0.28, 0.02, scarf, mat(C.gold, { emissive: 0xffd27a, emissiveIntensity: 0.55, roughness: 0.3 }));
  cyl(0.2, 0.22, 0.08, 0xf7fbff, 0, 0.92, 0, root);
  cone(0.16, 0.42, C.scarf, 0.05, 1.14, 0, root);
  sph(0.08, 0xf7fbff, 0.12, 1.34, 0.02, root);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.48, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  root.add(ring);
  cyl(0.34, 0.34, 0.02, 0x0c121c, 0, 0.015, 0, root, mat(0x0c121c, { transparent: true, opacity: 0.4 }));
  return { root, arm, scarf, ring };
}

export function poseBear(view, bear, joy, time) {
  const walking = Math.hypot(joy.x, joy.y) > 8;
  const breathe = 1 + Math.sin(time * 2.1) * 0.018;
  view.root.scale.set(2.6, 2.6 * breathe, 2.6);
  view.root.position.set(
    bear.x,
    0.02 + (walking ? Math.abs(Math.sin(time * 8)) * 0.05 : Math.sin(time * 2.1) * 0.012),
    bear.z,
  );
  view.root.rotation.y = bear.facing;
  view.arm.rotation.z = bear.wave > 0 ? Math.sin((1.15 - bear.wave) * 16) * 1.55 : 0.35 + Math.sin(time * 1.4) * 0.06;
  view.scarf.rotation.z = Math.sin(time * (walking ? 7 : 1.6)) * (walking ? 0.22 : 0.08);
  view.ring.material.opacity = 0.38 + 0.16 * (0.5 + 0.5 * Math.sin(time * 2.4));
}

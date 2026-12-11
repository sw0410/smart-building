import * as THREE from 'three';

export function createPulse(scene, color = 0xffe08a) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1.05, 40),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  mesh.renderOrder = 4;
  scene.add(mesh);
  let life = 0;
  return {
    play(x, y, z) {
      life = 1;
      mesh.visible = true;
      mesh.material.opacity = 0.95;
      mesh.position.set(x, y, z);
      mesh.scale.set(1, 1, 1);
    },
    update(dt) {
      if (life <= 0) return;
      life = Math.max(0, life - dt / 0.9);
      const spread = 1 + (1 - life) * 3.2;
      mesh.scale.set(spread, spread, spread);
      mesh.material.opacity = life * 0.95;
      mesh.visible = life > 0;
    },
  };
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ORBIT_DRAG, ORBIT_IDLE, decayOrbitHold, followTarget } from './motion.js';

export const AUDIENCE = {
  frustum: 11.2,
  target: new THREE.Vector3(0.1, 1.55, -0.6),
  offset: new THREE.Vector3(15, 7.2, 17),
};

export function createCameraRig(renderer) {
  const aspect = renderer.domElement.width / Math.max(1, renderer.domElement.height);
  const frustum = AUDIENCE.frustum;
  const camera = new THREE.OrthographicCamera(
    -frustum * aspect / 2, frustum * aspect / 2, frustum / 2, -frustum / 2, 0.1, 280,
  );
  camera.position.copy(AUDIENCE.target).add(AUDIENCE.offset);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(AUDIENCE.target);
  controls.enablePan = false;
  controls.minZoom = 0.7;
  controls.maxZoom = 2.6;
  controls.minAzimuthAngle = 0.05;
  controls.maxAzimuthAngle = Math.PI / 2 - 0.05;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = Math.PI / 2 - 0.18;
  controls.update();

  let sway = false;
  let orbitHold = 0;
  const sph = new THREE.Spherical();
  const off = new THREE.Vector3();
  const follow = new THREE.Vector3();
  controls.addEventListener('start', () => { orbitHold = ORBIT_DRAG; });
  controls.addEventListener('end', () => { orbitHold = ORBIT_IDLE; });

  return {
    camera,
    controls,
    setSway(value) { sway = !!value; },
    tick(dt, bear, time) {
      orbitHold = decayOrbitHold(orbitHold, dt);
      const userCamera = orbitHold > 0;
      const aim = followTarget(bear, AUDIENCE.target.y, AUDIENCE.target.z);
      follow.set(aim.x, aim.y, aim.z);
      if (!userCamera) {
        const k = 0.045;
        const lx = (follow.x - controls.target.x) * k;
        const ly = (follow.y - controls.target.y) * k;
        const lz = (follow.z - controls.target.z) * k;
        controls.target.x += lx;
        controls.target.y += ly;
        controls.target.z += lz;
        camera.position.x += lx;
        camera.position.y += ly;
        camera.position.z += lz;
      }
      if (sway && !userCamera) {
        off.copy(camera.position).sub(controls.target);
        sph.setFromVector3(off);
        sph.theta = Math.PI / 4 + 0.42 * Math.sin(time * 0.35);
        camera.position.copy(controls.target).add(off.setFromSpherical(sph));
      }
    },
    reset() {
      orbitHold = 0;
      controls.target.copy(AUDIENCE.target);
      camera.position.copy(AUDIENCE.target).add(AUDIENCE.offset);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.update();
    },
  };
}

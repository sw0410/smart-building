import * as THREE from 'three';
import { easeToward } from './motion.js';

const SNOW_MAX = 280;

function flakeTexture() {
  const flake = document.createElement('canvas');
  flake.width = flake.height = 64;
  const c = flake.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.78, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(flake);
}

export function createSnow(scene, renderer) {
  const pos = new Float32Array(SNOW_MAX * 3);
  const size = new Float32Array(SNOW_MAX);
  for (let i = 0; i < SNOW_MAX; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = Math.random() * 7;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    size[i] = 0.22 + Math.random() * 0.1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setDrawRange(0, 0);
  const drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(drawSize);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: flakeTexture() },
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
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);
  let target = 0;
  let shown = 0;
  return {
    setTarget(amount) {
      target = Math.max(0, Math.min(100, amount | 0));
    },
    update(dt) {
      shown = easeToward(shown, target, dt);
      const count = Math.round(shown / 100 * SNOW_MAX);
      geo.setDrawRange(0, count);
      points.visible = count > 0;
      if (count <= 0) return;
      const speed = 0.55 + shown / 100 * 2.1;
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] -= speed * dt;
        if (pos[i * 3 + 1] < 0) {
          pos[i * 3] = (Math.random() - 0.5) * 24;
          pos[i * 3 + 1] = 5 + Math.random() * 2.4;
          pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
        }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

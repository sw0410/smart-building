import * as THREE from 'three';

export function createPrimitives(scene) {
  const cache = new Map();
  function mat(color, opts) {
    if (opts) return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.02, ...opts });
    let material = cache.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.02 });
      cache.set(color, material);
    }
    return material;
  }
  function flat(color) {
    const key = `flat:${color}`;
    let material = cache.get(key);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, flatShading: true });
      cache.set(key, material);
    }
    return material;
  }
  function add(mesh, x, y, z, parent) {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function bx(w, h, d, color, x, y, z, parent = scene, material) {
    return add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material ?? mat(color)), x, y, z, parent);
  }
  function cyl(rt, rb, h, color, x, y, z, parent = scene, material) {
    return add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 12), material ?? mat(color)), x, y, z, parent);
  }
  function sph(r, color, x, y, z, parent = scene, material) {
    return add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), material ?? mat(color)), x, y, z, parent);
  }
  function cone(r, h, color, x, y, z, parent = scene, material) {
    return add(new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), material ?? mat(color)), x, y, z, parent);
  }
  function shade(r, x, z, opacity = 0.26) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(r, 18),
      new THREE.MeshBasicMaterial({ color: 0x101820, transparent: true, opacity, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.025, z);
    scene.add(mesh);
    return mesh;
  }
  function sign(text, { w = 2.4, h = 0.42, fg = '#fff4f4', bg = '#7f1d1d' } = {}) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = Math.round(512 * h / w);
    const c = cv.getContext('2d');
    c.fillStyle = bg;
    c.fillRect(0, 0, cv.width, cv.height);
    let size = 72;
    do {
      c.font = `bold ${size}px "WenQuanYi Micro Hei", sans-serif`;
      size -= 4;
    } while (c.measureText(text).width > cv.width - 36 && size > 28);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = fg;
    c.fillText(text, cv.width / 2, cv.height / 2);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  }
  return { mat, flat, bx, cyl, sph, cone, shade, sign };
}

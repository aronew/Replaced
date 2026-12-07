import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Monomolecular katana: hilt at origin, blade along +Y. */
export function makeKatana(glow = new THREE.Color(0.35, 0.9, 1.0)) {
  const g = new THREE.Group();
  const wrap = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.7, metalness: 0.2 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.18, metalness: 1.0, envMapIntensity: 3.0 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.3, metalness: 0.9 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.26, 10), wrap); handle.position.y = -0.06; g.add(handle);
  for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.004, 4, 10), dark); r.rotation.x = Math.PI / 2; r.position.y = -0.17 + i * 0.045; g.add(r); }
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16), dark); guard.position.y = 0.075; g.add(guard);
  // blade: tapered, slight curve, extruded profile
  const shape = new THREE.Shape();
  const L = 0.92;
  shape.moveTo(-0.014, 0); shape.lineTo(0.016, 0);
  shape.quadraticCurveTo(0.02, L * 0.6, 0.004, L); shape.lineTo(-0.012, L * 0.97);
  shape.quadraticCurveTo(-0.008, L * 0.6, -0.014, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1, curveSegments: 8 }), metal);
  blade.geometry.translate(0, 0, -0.003); blade.position.y = 0.08; g.add(blade);
  // glowing edge
  const edgeMat = new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(3), toneMapped: false });
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.0025, L * 0.95, 0.0025), edgeMat);
  edge.position.set(0.017, 0.08 + L * 0.48, 0); g.add(edge);
  g.userData.length = L + 0.08;
  g.userData.edgeMat = edgeMat; g.userData.glow = glow;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function makeMachete(color = new THREE.Color(1, 0.15, 0.08)) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.35, metalness: 1.0 });
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.8 })); grip.position.y = -0.04; g.add(grip);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.008), metal); b.position.set(0.01, 0.35, 0); g.add(b);
  const e = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.6, 0.01), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(7) })); e.position.set(0.042, 0.35, 0); g.add(e);
  g.userData.length = 0.66; g.userData.edgeMat = e.material; g.userData.glow = color;
  return g;
}

/** Bullpup rifle. Muzzle along +Z, grip at origin. */
export function makeRifle() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.45, metalness: 0.7 });
  const acc = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.3, metalness: 0.9 });
  const r = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.13, 0.62, 2, 0.02), body); r.position.set(0, 0.05, 0.05); g.add(r);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), acc); bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.07, 0.52); g.add(bar);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.07), body); mag.position.set(0, -0.06, -0.12); mag.rotation.x = 0.2; g.add(mag);
  const sc = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.14), acc); sc.position.set(0, 0.14, 0.08); g.add(sc);
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.005), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.05).multiplyScalar(5) })); lens.position.set(0, 0.14, 0.152); g.add(lens);
  g.userData.muzzle = new THREE.Vector3(0, 0.07, 0.69);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Pistol from the asset kit, normalised: grip at origin, muzzle along +Z */
export function makePistol(assets) {
  const kit = assets.kit('service_pistol');
  const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner);
  for (const n in kit) for (const part of kit[n].parts) { const m = new THREE.Mesh(part.geometry, part.material); m.castShadow = true; inner.add(m); }
  const box = new THREE.Box3().setFromObject(inner); const size = box.getSize(new THREE.Vector3());
  // longest horizontal axis is the barrel
  if (size.x > size.z) inner.rotation.y = -Math.PI / 2;
  inner.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(inner); const c = b2.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -b2.min.y - 0.02, -c.z);
  const len = b2.max.z - b2.min.z;
  g.userData.muzzle = new THREE.Vector3(0, (b2.max.y - b2.min.y) * 0.82 - 0.02, len / 2 + 0.01);
  g.userData.flip = inner;
  return g;
}

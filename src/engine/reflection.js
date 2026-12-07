import * as THREE from 'three';

/** Planar reflection for a horizontal plane at y = height. Renders a mirrored camera into a mipmapped RT. */
export class PlanarReflection {
  constructor(w, h, height = 0) {
    this.height = height;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0,
    });
    this.rt.depthBuffer = true;
    this.cam = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
    this.layersMask = null;
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  update(renderer, scene, camera, hide = []) {
    const n = new THREE.Vector3(0, 1, 0);
    const mirrorPos = new THREE.Vector3(0, this.height, 0);
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    if (camPos.y < this.height) return;
    const view = mirrorPos.clone().sub(camPos).reflect(n).negate().add(mirrorPos);
    const rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(camPos);
    const target = mirrorPos.clone().sub(look).reflect(n).negate().add(mirrorPos);
    const up = new THREE.Vector3(0, 1, 0).applyMatrix4(rot).reflect(n);
    const c = this.cam;
    c.position.copy(view); c.up.copy(up); c.lookAt(target);
    c.far = camera.far; c.near = camera.near;
    c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.textureMatrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // oblique clip plane
    const plane = this._plane.clone().applyMatrix4(c.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = c.projectionMatrix, q = new THREE.Vector4();
    q.x = (Math.sign(clip.x) + p.elements[8]) / p.elements[0];
    q.y = (Math.sign(clip.y) + p.elements[9]) / p.elements[5];
    q.z = -1.0; q.w = (1.0 + p.elements[10]) / p.elements[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    p.elements[2] = clip.x; p.elements[6] = clip.y; p.elements[10] = clip.z + 1.0 - 0.003; p.elements[14] = clip.w;

    const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
    const prevRT = renderer.getRenderTarget(); const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c);
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = prevShadow;
    hide.forEach((o, i) => (o.visible = vis[i]));
  }
}

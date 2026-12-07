import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const _m = new THREE.Matrix4();

/** Dismemberment: severed heads are skinned clones whose non-head bones collapse to a point. */
export class Gore {
  constructor(game) { this.game = game; this.pieces = []; }

  severHead(e, vel, spin = new THREE.Vector3(8, 3, 12)) {
    const g = this.game, b = e.rig.b;
    e.visual.updateMatrixWorld(true);
    const clone = SkeletonUtils.clone(e.model);
    g.scene.add(clone);
    // copy current pose
    const src = {}; e.model.traverse((o) => { if (o.isBone) src[o.name] = o; });
    const bones = []; let head = null, headTop = null;
    clone.traverse((o) => {
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.material = o.material; }
      if (!o.isBone) return;
      bones.push(o);
      o.matrixWorld.copy(src[o.name].matrixWorld);
      o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false;
      if (o.name.replace(/^mixamorig:?/, '') === 'Head') head = o;
    });
    const headW = head.matrixWorld.clone();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    headW.decompose(pos, quat, scl);
    // head-local offsets for its descendants
    const desc = new Set(); head.traverse((o) => { if (o.isBone) desc.add(o); });
    const rel = new Map();
    const invHead = headW.clone().invert();
    for (const o of desc) rel.set(o, invHead.clone().multiply(o.matrixWorld));
    // hide the body's head
    b.head.scale.setScalar(0.001); b.head.updateMatrixWorld(true);
    const piece = { clone, bones, head, desc, rel, pos, quat, scl, vel: vel.clone(), spin: spin.clone(), t: 0, rest: false, center: new THREE.Vector3(0, 0.1, 0) };
    this.pieces.push(piece);
    this.writeBones(piece);
    // blood trail from the head
    g.fx.fountain(() => (piece.t < 1.5 ? { pos: this.headPos(piece), dir: new THREE.Vector3(0, -1, 0).applyQuaternion(piece.quat) } : null), 1.5, 90, 0.4);
    return piece;
  }

  headPos(piece) { return piece.pos.clone().add(new THREE.Vector3(0, 0.08, 0).applyQuaternion(piece.quat)); }

  writeBones(piece) {
    const hw = _m.compose(piece.pos, piece.quat, piece.scl);
    const collapse = hw.clone().multiply(new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4));
    for (const o of piece.bones) {
      if (piece.desc.has(o)) o.matrixWorld.multiplyMatrices(hw, piece.rel.get(o));
      else o.matrixWorld.copy(collapse);
    }
  }

  /** exploding head from a headshot */
  headPop(e, dir) {
    const g = this.game, b = e.rig.b;
    const hp = b.head.getWorldPosition(new THREE.Vector3()); hp.y += 0.1;
    b.head.scale.setScalar(0.001);
    g.fx.bloodBurst(hp, dir.clone().add(new THREE.Vector3(0, 0.4, 0)), 3.2, { speed: 1.4 });
    g.fx.gibs(hp, dir, 8);
    g.fx.fountain(() => (e.ragdoll ? { pos: b.neck.getWorldPosition(new THREE.Vector3()), dir: b.neck.getWorldPosition(new THREE.Vector3()).sub(b.spine2.getWorldPosition(new THREE.Vector3())).normalize() } : null), 2.2, 160, 0.6);
  }

  update(dt) {
    const L = this.game.level, fx = this.game.fx;
    for (const p of this.pieces) {
      p.t += dt;
      if (p.rest) continue;
      p.vel.y -= 14 * dt; p.pos.addScaledVector(p.vel, dt);
      const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.spin.x * dt, p.spin.y * dt, p.spin.z * dt));
      p.quat.premultiply(dq);
      const gy = L.groundAt(p.pos.x, p.pos.y + 0.2, p.pos.z) + 0.1;
      if (p.pos.y < gy) {
        p.pos.y = gy;
        if (Math.abs(p.vel.y) > 1.5) { fx.decal(p.pos.x, p.pos.z, 0.6, gy - 0.1); fx.bloodBurst(p.pos, new THREE.Vector3(0, 1, 0), 0.3, { speed: 0.4 }); this.game.audio.thud(); }
        p.vel.y *= -0.3; p.vel.x *= 0.6; p.vel.z *= 0.6; p.spin.multiplyScalar(0.5);
        if (Math.abs(p.vel.y) < 0.5 && Math.abs(p.vel.x) < 0.3) p.rest = true;
      }
      this.writeBones(p);
    }
  }
}

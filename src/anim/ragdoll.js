import * as THREE from 'three';

const PTS = ['hips', 'spine2', 'head', 'lArm', 'lFore', 'lHand', 'rArm', 'rFore', 'rHand', 'lLeg', 'lShin', 'lFoot', 'rLeg', 'rShin', 'rFoot'];
const LINKS = [
  ['hips', 'spine2'], ['spine2', 'head'], ['spine2', 'lArm'], ['spine2', 'rArm'], ['lArm', 'rArm'],
  ['lArm', 'lFore'], ['lFore', 'lHand'], ['rArm', 'rFore'], ['rFore', 'rHand'],
  ['hips', 'lLeg'], ['hips', 'rLeg'], ['lLeg', 'rLeg'], ['lLeg', 'lShin'], ['lShin', 'lFoot'], ['rLeg', 'rShin'], ['rShin', 'rFoot'],
  ['spine2', 'lLeg'], ['spine2', 'rLeg'], ['lArm', 'hips'], ['rArm', 'hips'], ['head', 'lArm'], ['head', 'rArm'],
];
const RADIUS = { head: 0.12, hips: 0.12, spine2: 0.14, lHand: 0.05, rHand: 0.05, lFoot: 0.06, rFoot: 0.06 };

/** Verlet ragdoll driving a Rig. 2.5D: depth is free but softly confined. */
export class Ragdoll {
  constructor(rig, level, impulse, { spin = 0, headless = false } = {}) {
    this.rig = rig; this.level = level; this.headless = headless;
    this.p = {}; this.o = {};
    const b = rig.b;
    rig.model.updateMatrixWorld(true);
    for (const k of PTS) { const v = b[k].getWorldPosition(new THREE.Vector3()); this.p[k] = v; this.o[k] = v.clone(); }
    this.links = LINKS.map(([a, c]) => [a, c, this.p[a].distanceTo(this.p[c])]);
    // initial velocity via previous positions
    const dt = 1 / 60;
    for (const k of PTS) {
      const h = this.p[k].y - this.p.hips.y;
      const extra = new THREE.Vector3(impulse.x * (0.7 + h * 0.4), impulse.y * (0.8 + Math.max(0, h) * 0.3), impulse.z || 0);
      if (spin) extra.x += spin * h;
      this.o[k].sub(extra.multiplyScalar(dt));
    }
    // rest-frame offsets to map particle bases onto bone orientations
    this.rootQ = rig.rootQ.clone();
    this.hipsOff = this.basis('hips', 'spine2', 'lLeg', 'rLeg').invert().multiply(b.hips.getWorldQuaternion(new THREE.Quaternion()));
    this.chestOff = this.basis('spine2', 'head', 'lArm', 'rArm').invert().multiply(b.spine2.getWorldQuaternion(new THREE.Quaternion()));
    this.t = 0; this.sleep = 0;
    this.pinned = null;
  }

  basis(o, up, l, r) {
    const P = this.p;
    const y = P[up].clone().sub(P[o]).normalize();
    const x = P[l].clone().sub(P[r]); x.addScaledVector(y, -x.dot(y)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z);
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }

  step(dt) {
    this.t += dt;
    const P = this.p, O = this.o, L = this.level;
    const g = -15 * dt * dt;
    for (const k of PTS) {
      const p = P[k], o = O[k];
      const vx = (p.x - o.x) * 0.985, vy = (p.y - o.y) * 0.985, vz = (p.z - o.z) * 0.96;
      o.copy(p);
      p.x += vx; p.y += vy + g; p.z += vz;
      p.z += (0 - p.z) * 0.01;
    }
    if (this.pinned) for (const k in this.pinned) P[k].copy(this.pinned[k]);
    for (let it = 0; it < 8; it++) {
      for (const [a, c, len] of this.links) {
        const pa = P[a], pc = P[c];
        const dx = pc.x - pa.x, dy = pc.y - pa.y, dz = pc.z - pa.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = (d - len) / d * 0.5;
        pa.x += dx * diff; pa.y += dy * diff; pa.z += dz * diff;
        pc.x -= dx * diff; pc.y -= dy * diff; pc.z -= dz * diff;
      }
      // keep knees/elbows from inverting badly: soft min distance hand-shoulder, foot-hip
      for (const k of PTS) {
        const p = P[k], r = RADIUS[k] || 0.07;
        const gy = L.groundAt(p.x, p.y + 0.3, p.z) + r;
        if (p.y < gy) {
          p.y = gy;
          const o = O[k]; // friction
          o.x = p.x - (p.x - o.x) * 0.55; o.z = p.z - (p.z - o.z) * 0.55;
        }
        for (const s of L.solids) {
          if (s.oneWay || p.x < s.x0 - r || p.x > s.x1 + r || p.y < s.y0 - r || p.y > s.y1 + r || Math.abs(p.z) > 1.3) continue;
          const dl = p.x - (s.x0 - r), dr = (s.x1 + r) - p.x, db = p.y - (s.y0 - r), dt2 = (s.y1 + r) - p.y;
          const m = Math.min(dl, dr, db, dt2);
          if (m === dt2) p.y = s.y1 + r; else if (m === dl) p.x = s.x0 - r; else if (m === dr) p.x = s.x1 + r; else p.y = s.y0 - r;
        }
      }
      if (this.pinned) for (const k in this.pinned) P[k].copy(this.pinned[k]);
    }
    let e = 0; for (const k of PTS) e += P[k].distanceToSquared(O[k]);
    this.sleep = e < 1e-6 ? this.sleep + dt : 0;
  }

  pose() {
    const r = this.rig, b = r.b, P = this.p;
    // hips
    const hq = this.basis('hips', 'spine2', 'lLeg', 'rLeg').multiply(this.hipsOff);
    const pos = P.hips.clone(); b.hips.parent.worldToLocal(pos); b.hips.position.copy(pos);
    setWorldQ(b.hips, hq);
    const cq = this.basis('spine2', 'head', 'lArm', 'rArm').multiply(this.chestOff);
    // distribute chest rotation through spine
    const hipsW = b.hips.getWorldQuaternion(new THREE.Quaternion());
    const mid = hipsW.clone().slerp(cq, 0.5);
    setWorldQ(b.spine1, mid); setWorldQ(b.spine2, cq);
    if (!this.headless) r.aimAt(b.neck, b.head, P.head, 1);
    r.aimAt(b.lArm, b.lFore, P.lFore); r.aimAt(b.lFore, b.lHand, P.lHand);
    r.aimAt(b.rArm, b.rFore, P.rFore); r.aimAt(b.rFore, b.rHand, P.rHand);
    r.aimAt(b.lLeg, b.lShin, P.lShin); r.aimAt(b.lShin, b.lFoot, P.lFoot);
    r.aimAt(b.rLeg, b.rShin, P.rShin); r.aimAt(b.rShin, b.rFoot, P.rFoot);
  }

  push(k, v) { this.p[k].add(v); }
}

function setWorldQ(bone, q) {
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.quaternion.copy(pq.multiply(q));
  bone.updateMatrixWorld(true);
}

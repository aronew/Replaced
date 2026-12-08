import * as THREE from 'three';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _e = new THREE.Euler();
const D2R = Math.PI / 180;

const NAMES = {
  hips: 'Hips', spine: 'Spine', spine1: 'Spine1', spine2: 'Spine2', neck: 'Neck', head: 'Head',
  lSh: 'LeftShoulder', lArm: 'LeftArm', lFore: 'LeftForeArm', lHand: 'LeftHand',
  rSh: 'RightShoulder', rArm: 'RightArm', rFore: 'RightForeArm', rHand: 'RightHand',
  lLeg: 'LeftUpLeg', lShin: 'LeftLeg', lFoot: 'LeftFoot', lToe: 'LeftToeBase',
  rLeg: 'RightUpLeg', rShin: 'RightLeg', rFoot: 'RightFoot', rToe: 'RightToeBase',
};

/**
 * Procedural pose layer over a Mixamo skeleton. Poses are authored in character space
 * (+Z forward, +Y up, +X = character's left) as limb directions and euler offsets, so they are rig-agnostic.
 */
export class Rig {
  constructor(model, root) {
    this.model = model; this.root = root;
    this.b = {};
    model.traverse((o) => {
      if (!o.isBone) return;
      for (const k in NAMES) if (o.name.endsWith(NAMES[k]) && o.name.replace(/^mixamorig:?/, '') === NAMES[k]) this.b[k] = o;
    });
    this.rootQ = new THREE.Quaternion();
  }

  charToWorldDir(d, out) { return out.set(d[0], d[1], d[2]).normalize().applyQuaternion(this.rootQ); }

  /** rotate bone by a world-space delta quaternion */
  rotateWorld(bone, dq, w = 1) {
    bone.getWorldQuaternion(_q2);
    _q3.copy(dq).multiply(_q2);                        // new world
    bone.parent.getWorldQuaternion(_q2).invert();
    _q3.premultiply(_q2);                             // to local
    if (w >= 1) bone.quaternion.copy(_q3); else bone.quaternion.slerp(_q3, w);
    bone.updateMatrixWorld(true);
  }

  /** char-space euler (degrees) -> world delta */
  eulerDelta(arr, scale = 1) {
    _e.set(arr[0] * D2R * scale, arr[1] * D2R * scale, arr[2] * D2R * scale, 'YXZ');
    _q.setFromEuler(_e);
    return _q.premultiply(this.rootQ).multiply(_q2.copy(this.rootQ).invert());
  }

  /** aim bone so the segment bone->child points along world dir */
  aim(bone, child, dirWorld, w = 1) {
    bone.getWorldPosition(_v); child.getWorldPosition(_v2);
    _v2.sub(_v).normalize();
    const dq = new THREE.Quaternion().setFromUnitVectors(_v2, dirWorld);
    this.rotateWorld(bone, dq, w);
  }

  aimAt(bone, child, targetPos, w = 1) {
    bone.getWorldPosition(_v3);
    const d = targetPos.clone().sub(_v3); if (d.lengthSq() < 1e-8) return;
    this.aim(bone, child, d.normalize(), w);
  }

  apply(p, w = 1) {
    if (!p || w <= 0.001) return;
    const b = this.b;
    this.root.getWorldQuaternion(this.rootQ);
    this.root.updateMatrixWorld(true);
    if (p.hips) {
      const h = p.hips;
      if (h.rot) this.rotateWorld(b.hips, this.eulerDelta(h.rot, w), 1);
      if (h.y || h.fwd || h.side) {
        _v.set(h.side || 0, h.y || 0, h.fwd || 0).multiplyScalar(w).applyQuaternion(this.rootQ);
        b.hips.getWorldPosition(_v2).add(_v);
        b.hips.parent.worldToLocal(_v2);
        b.hips.position.copy(_v2);
        b.hips.updateMatrixWorld(true);
      }
    }
    if (p.spine) for (const k of ['spine', 'spine1', 'spine2']) this.rotateWorld(b[k], this.eulerDelta(p.spine, w / 3), 1);
    if (p.chest) this.rotateWorld(b.spine2, this.eulerDelta(p.chest, w), 1);
    if (p.head) this.rotateWorld(b.head, this.eulerDelta(p.head, w), 1);
    const dir = new THREE.Vector3();
    const limb = (key, bone, child) => { if (p[key]) this.aim(b[bone], b[child], this.charToWorldDir(p[key], dir), w); };
    limb('lArm', 'lArm', 'lFore'); limb('lFore', 'lFore', 'lHand');
    limb('rArm', 'rArm', 'rFore'); limb('rFore', 'rFore', 'rHand');
    limb('lLeg', 'lLeg', 'lShin'); limb('lShin', 'lShin', 'lFoot');
    limb('rLeg', 'rLeg', 'rShin'); limb('rShin', 'rShin', 'rFoot');
    if (p.lFoot) limb('lFoot', 'lFoot', 'lToe');
    if (p.rFoot) limb('rFoot', 'rFoot', 'rToe');
    if (p.lHand) this.rotateWorld(b.lHand, this.eulerDelta(p.lHand, w), 1);
    if (p.rHand) this.rotateWorld(b.rHand, this.eulerDelta(p.rHand, w), 1);
  }
}

// ---------- pose math
const VEC_KEYS = ['lArm', 'lFore', 'rArm', 'rFore', 'lLeg', 'lShin', 'rLeg', 'rShin', 'blade', 'gun', 'lFoot', 'rFoot'];
const EUL_KEYS = ['spine', 'chest', 'head', 'lHand', 'rHand'];

export function lerpPose(a, b, t) {
  const o = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k], vb = b[k];
    if (k === 'hips') {
      const ha = va || {}, hb = vb || {};
      o.hips = {
        y: lerp(ha.y || 0, hb.y || 0, t), fwd: lerp(ha.fwd || 0, hb.fwd || 0, t), side: lerp(ha.side || 0, hb.side || 0, t),
        rot: (ha.rot || hb.rot) ? lerp3(ha.rot || [0, 0, 0], hb.rot || [0, 0, 0], t) : undefined,
      };
    } else if (k === 'spin') {
      o.spin = lerp(va || 0, vb || 0, t);
    } else if (VEC_KEYS.includes(k)) {
      if (va && vb) { const v = lerp3(va, vb, t); const l = Math.hypot(...v) || 1; o[k] = v.map((x) => x / l); }
      else o[k] = t < 0.5 ? va : vb;
      if (!va && vb) o[k] = vb; if (va && !vb) o[k] = va;
    } else if (EUL_KEYS.includes(k)) {
      o[k] = lerp3(va || [0, 0, 0], vb || [0, 0, 0], t);
    } else o[k] = t < 0.5 ? (va ?? vb) : (vb ?? va);
  }
  return o;
}
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export const ease = {
  linear: (t) => t, out: (t) => 1 - (1 - t) ** 3, in: (t) => t * t * t, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  snap: (t) => 1 - (1 - t) ** 5, back: (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};

/** Keyframed pose clip: keys [{t, p, e}] evaluated with per-segment easing. */
export class PoseClip {
  constructor(keys, { duration, blendIn = 0.06, blendOut = 0.12, events = [], loop = false } = {}) {
    this.keys = keys; this.duration = duration ?? keys[keys.length - 1].t; this.blendIn = blendIn; this.blendOut = blendOut;
    this.events = events; this.loop = loop;
  }
  sample(t) {
    const k = this.keys;
    if (this.loop) t = t % this.duration;
    if (t <= k[0].t) return k[0].p;
    for (let i = 0; i < k.length - 1; i++) {
      if (t <= k[i + 1].t) {
        const u = (t - k[i].t) / (k[i + 1].t - k[i].t);
        return lerpPose(k[i].p, k[i + 1].p, (ease[k[i + 1].e || 'inOut'])(u));
      }
    }
    return k[k.length - 1].p;
  }
  weight(t) {
    if (this.loop) return Math.min(1, t / this.blendIn);
    const a = this.blendIn > 0 ? Math.min(1, t / this.blendIn) : 1;
    const b = this.blendOut > 0 ? Math.min(1, (this.duration - t) / this.blendOut) : 1;
    return Math.max(0, Math.min(a, b));
  }
}

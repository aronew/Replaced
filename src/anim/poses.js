import { PoseClip } from './rig.js';

// Character space: +Z forward, +Y up, +X = character's LEFT.  Euler arrays are degrees: [pitch(+ = bend forward), yaw(+ = turn left), roll].
export const P = {
  guard: {
    rArm: [-0.32, -0.9, 0.2], rFore: [-0.15, -0.45, 0.85], blade: [-0.12, -0.42, -1],
    lArm: [0.3, -0.85, 0.35], lFore: [0.2, -0.25, 1], spine: [10, -14, 0], head: [-4, 12, 0],
    lLeg: [0.1, -1, 0.18], lShin: [0, -1, -0.08], rLeg: [-0.1, -1, -0.16], rShin: [0, -1, -0.14],
  },
  runGuard: {
    rArm: [-0.4, -0.7, -0.4], rFore: [-0.1, -0.3, 0.5], blade: [-0.1, -0.3, -1],
  },
  jumpUp: {
    lLeg: [0.05, -0.25, 1], lShin: [0, -1, 0.15], rLeg: [-0.1, -0.85, -0.3], rShin: [0, -0.7, -0.75],
    lArm: [0.7, 0.4, 0.3], lFore: [0.3, 0.8, 0.4], rArm: [-0.7, 0.1, -0.4], rFore: [-0.3, 0.5, -0.5], blade: [-0.2, -0.6, -1], spine: [12, 0, 0],
  },
  fall: {
    lLeg: [0.1, -0.7, 0.6], lShin: [0, -1, -0.2], rLeg: [-0.1, -0.9, 0.1], rShin: [0, -0.8, -0.6],
    lArm: [0.8, 0.5, 0.0], lFore: [0.5, 0.7, 0.2], rArm: [-0.8, 0.3, -0.2], rFore: [-0.5, 0.4, -0.3], blade: [-0.2, -0.5, -1], spine: [6, 0, 0],
  },
  flip: {
    hips: { rot: [0, 0, 0] }, lLeg: [0, 0.2, 1], lShin: [0, -1, 0], rLeg: [0, 0.2, 1], rShin: [0, -1, 0], spine: [40, 0, 0],
    lArm: [0.3, -0.5, 0.8], rArm: [-0.3, -0.5, 0.8], blade: [0, -0.4, -1],
  },
  land: {
    hips: { y: -0.35 }, lLeg: [0.12, -0.55, 0.8], lShin: [0, -1, -0.15], rLeg: [-0.12, -0.55, 0.8], rShin: [0, -1, -0.15], spine: [30, 0, 0],
    lArm: [0.5, -0.7, 0.4], rArm: [-0.6, -0.5, -0.4], blade: [-0.3, -0.2, -1],
  },
  slide: {
    hips: { y: -0.62, rot: [-28, 0, 0] }, lLeg: [0.05, -0.3, 1], lShin: [0, -0.32, 1], rLeg: [-0.12, -0.85, 0.45], rShin: [0, 0.05, -1],
    lArm: [0.55, -0.7, -0.4], lFore: [0.3, -0.9, -0.2], rArm: [-0.6, 0.2, -0.3], rFore: [-0.2, 0.4, 0.6], blade: [-0.1, 0.1, -1], spine: [22, 0, 0], head: [-5, 0, 0],
  },
  roll: {
    hips: { y: -0.6, rot: [0, 0, 0] }, lLeg: [0, 0.3, 1], lShin: [0, -1, -0.3], rLeg: [0, 0.3, 1], rShin: [0, -1, -0.3], spine: [60, 0, 0], head: [30, 0, 0],
    lArm: [0.3, -0.6, 0.7], rArm: [-0.3, -0.6, 0.7], blade: [0, -0.5, -1],
  },
  hang: {
    hips: { y: 0, fwd: -0.1 },
    lArm: [0.22, 1, 0.12], lFore: [0.05, 1, 0.15], rArm: [-0.22, 1, 0.12], rFore: [-0.05, 1, 0.15],
    lLeg: [0.05, -1, 0.15], lShin: [0, -1, -0.05], rLeg: [-0.05, -0.95, 0.25], rShin: [0, -1, 0.0], spine: [-4, 0, 0], head: [-15, 0, 0], blade: [0, -1, -0.2],
  },
  pullup: {
    hips: { y: 0.2, fwd: 0.1 },
    lArm: [0.3, 0.1, 0.9], lFore: [0, -1, 0.2], rArm: [-0.3, 0.1, 0.9], rFore: [0, -1, 0.2],
    lLeg: [0.05, -0.3, 1], lShin: [0, -1, 0], rLeg: [-0.05, -0.95, 0.1], rShin: [0, -0.9, -0.4], spine: [35, 0, 0], head: [-20, 0, 0], blade: [0, -1, -0.3],
  },
  // tucked somersault: knees to chest, hands on shins
  tuck: {
    lLeg: [0.14, 0.45, 0.9], lShin: [0, -0.85, -0.55], rLeg: [-0.14, 0.4, 0.92], rShin: [0, -0.85, -0.5],
    lArm: [0.35, -0.15, 0.95], lFore: [-0.05, -0.75, 0.4], rArm: [-0.35, -0.1, 0.95], rFore: [0.05, -0.75, 0.45],
    spine: [48, 0, 0], head: [32, 0, 0], blade: [0, -0.35, -1],
  },
  // low combat crouch: weight on the back knee, blade held low and ready
  crouch: {
    hips: { y: -0.72, fwd: -0.04 }, lLeg: [0.14, -0.3, 0.95], lShin: [0, -1, -0.05], rLeg: [-0.14, -0.85, -0.5], rShin: [0, -0.05, -1],
    spine: [24, -12, 0], head: [-14, 10, 0],
    rArm: [-0.45, -0.75, 0.45], rFore: [-0.1, -0.35, 1], blade: [-0.15, -0.25, -1], lArm: [0.4, -0.7, 0.5], lFore: [0.15, -0.2, 1],
  },
  hurt: { spine: [-22, 8, 5], head: [-25, 0, 0], lArm: [0.6, -0.3, 0.4], rArm: [-0.6, -0.4, -0.2], hips: { fwd: -0.08 } },
  hurtB: { spine: [25, -6, -4], head: [20, 0, 0], lArm: [0.5, -0.7, -0.4], rArm: [-0.5, -0.7, -0.4] },
  kneel: {
    hips: { y: -0.62, rot: [8, 0, 0] }, lLeg: [0.12, -0.05, 1], lShin: [0, -1, 0.0], rLeg: [-0.12, -1, -0.05], rShin: [0, -0.05, -1],
    spine: [30, 0, 0], head: [25, 0, 0], lArm: [0.4, -0.9, 0.3], lFore: [0, -0.8, 0.6], rArm: [-0.4, -0.95, 0.1], rFore: [0, -1, 0.3],
  },
};

const S = (keys, opts) => new PoseClip(keys, opts);
const blend = (a, b) => ({ ...a, ...b });

// ------- sword combo (4 hits). blade dir = sword axis from hilt in char space.
// Every cut is authored in the screen plane (Y/Z) so it reads from the side, with a held anticipation,
// a snap through the strike and a full-body stance (legs keyed) that lunges into the hit.
const READY = { lLeg: [0.1, -0.9, 0.38], lShin: [0, -1, -0.1], rLeg: [-0.1, -0.88, -0.4], rShin: [0, -0.8, -0.55], hips: { y: -0.16 } };
const LUNGE = { lLeg: [0.1, -0.72, 0.7], lShin: [0, -1, -0.04], rLeg: [-0.1, -0.7, -0.65], rShin: [0, -0.55, -0.82], hips: { y: -0.3, fwd: 0.2 } };
const RISE = { lLeg: [0.08, -0.96, 0.22], lShin: [0, -1, 0], rLeg: [-0.08, -0.84, -0.5], rShin: [0, -0.7, -0.7], hips: { y: -0.02, fwd: 0.12 } };
const LOWSET = { lLeg: [0.12, -0.45, 0.88], lShin: [0, -1, -0.04], rLeg: [-0.12, -0.78, -0.55], rShin: [0, -0.12, -1], hips: { y: -0.52, fwd: 0.06 } };
const LGUARD_BACK = { lArm: [0.32, -0.85, -0.38], lFore: [0.22, -0.35, 0.9] };
export const SWORD = [
  S([ // 1: rising cut, low-back to high-front
    { t: 0, p: { ...READY, spine: [14, -35, 0], head: [-6, 25, 0], rArm: [-0.35, -0.75, -0.55], rFore: [-0.25, -0.55, -0.8], blade: [-0.1, -0.45, -1], lArm: [0.35, -0.45, 0.8], lFore: [0.1, 0, 1] } },
    { t: 0.05, p: { ...READY, spine: [17, -44, 0], head: [-6, 30, 0], rArm: [-0.35, -0.8, -0.5], rFore: [-0.25, -0.65, -0.72], blade: [-0.1, -0.62, -0.88], lArm: [0.35, -0.4, 0.82], lFore: [0.1, 0.05, 1] }, e: 'out' },
    { t: 0.09, p: { ...LUNGE, spine: [10, 10, 0], head: [-4, 0, 0], rArm: [-0.2, -0.5, 0.85], rFore: [-0.05, -0.25, 1], blade: [0, -0.2, 1], ...LGUARD_BACK }, e: 'snap' },
    { t: 0.14, p: { ...RISE, spine: [-6, 28, 0], head: [-12, 0, 0], rArm: [-0.15, 0.55, 0.8], rFore: [0, 0.8, 0.55], blade: [0.05, 0.85, 0.5], ...LGUARD_BACK }, e: 'out' },
    { t: 0.32, p: { ...RISE, spine: [-4, 24, 0], head: [-8, 0, 0], rArm: [-0.2, 0.5, 0.75], rFore: [0, 0.72, 0.6], blade: [0, 0.95, 0.25], ...LGUARD_BACK }, e: 'out' },
  ], { duration: 0.4, blendIn: 0.04, blendOut: 0.12, events: [{ t: 0.08, type: 'hit', dmg: 22, reach: 2.4, kb: 3, dir: [1, 0.45] }] }),
  S([ // 2: overhead chop, blade wound behind the head and brought down through the target
    { t: 0, p: { ...RISE, spine: [-6, 22, 0], rArm: [-0.15, 0.8, 0.5], rFore: [0, 0.9, 0.3], blade: [0, 0.97, -0.2], ...LGUARD_BACK } },
    { t: 0.07, p: { ...READY, spine: [-14, -10, 0], head: [-10, 0, 0], rArm: [-0.15, 0.9, -0.25], rFore: [0, 0.5, -0.85], blade: [0, 0.1, -1], lArm: [0.3, 0.75, 0.45], lFore: [0, 0.9, 0.25] }, e: 'out' },
    { t: 0.1, p: { ...READY, spine: [6, 0, 0], head: [-8, 0, 0], rArm: [-0.15, 0.75, 0.6], rFore: [0, 0.55, 0.82], blade: [0, 0.85, 0.5], lArm: [0.35, 0.3, 0.8], lFore: [0, 0.3, 1] }, e: 'linear' },
    { t: 0.13, p: { ...LUNGE, hips: { y: -0.36, fwd: 0.26 }, spine: [32, 16, 0], head: [-18, 0, 0], rArm: [-0.15, -0.15, 1], rFore: [0, -0.35, 1], blade: [0, -0.55, 0.85], ...LGUARD_BACK }, e: 'snap' },
    { t: 0.2, p: { ...LUNGE, hips: { y: -0.38, fwd: 0.26 }, spine: [35, 16, 0], head: [-18, 0, 0], rArm: [-0.12, -0.35, 0.95], rFore: [0, -0.62, 0.8], blade: [0.05, -0.9, 0.4], ...LGUARD_BACK }, e: 'out' },
    { t: 0.36, p: { ...LUNGE, hips: { y: -0.34, fwd: 0.24 }, spine: [30, 14, 0], head: [-14, 0, 0], rArm: [-0.12, -0.4, 0.9], rFore: [0, -0.65, 0.75], blade: [0.05, -0.92, 0.35], ...LGUARD_BACK } },
  ], { duration: 0.42, blendIn: 0.03, blendOut: 0.12, events: [{ t: 0.115, type: 'hit', dmg: 24, reach: 2.4, kb: 2.5, dir: [1, -0.25] }] }),
  S([ // 3: launcher: drop low, then rip the blade straight up and rise onto the toes
    { t: 0, p: { hips: { y: -0.3, fwd: 0.2 }, spine: [24, -10, 0], rArm: [-0.12, -0.4, 0.9], rFore: [0, -0.65, 0.75], blade: [0.05, -0.92, 0.35] } },
    { t: 0.08, p: { ...LOWSET, spine: [30, -30, 0], head: [-20, 20, 0], rArm: [-0.3, -0.9, -0.3], rFore: [-0.2, -0.6, -0.75], blade: [-0.05, -0.8, -0.6], lArm: [0.4, -0.5, 0.75], lFore: [0.1, 0.2, 1] }, e: 'out' },
    { t: 0.12, p: { ...LOWSET, hips: { y: -0.42, fwd: 0.16 }, spine: [16, 0, 0], head: [-14, 0, 0], rArm: [-0.2, -0.4, 0.9], rFore: [0, -0.1, 1], blade: [0, 0, 1], ...LGUARD_BACK }, e: 'linear' },
    { t: 0.17, p: { ...RISE, hips: { y: 0.1, fwd: 0.16 }, lLeg: [0.08, -1, 0.08], rShin: [0, -0.5, -0.86], spine: [-18, 20, 0], head: [-25, 0, 0], rArm: [-0.15, 0.9, 0.35], rFore: [0, 1, 0.1], blade: [0, 1, -0.15], ...LGUARD_BACK }, e: 'snap' },
    { t: 0.42, p: { ...RISE, hips: { y: 0.0, fwd: 0.12 }, spine: [-12, 18, 0], head: [-18, 0, 0], rArm: [-0.15, 0.85, 0.4], rFore: [0, 0.95, 0.2], blade: [0, 1, -0.1], ...LGUARD_BACK }, e: 'out' },
  ], { duration: 0.5, blendIn: 0.04, blendOut: 0.14, events: [{ t: 0.145, type: 'hit', dmg: 28, reach: 2.4, kb: 4, dir: [0.35, 1], heavy: true, stagger: 70 }] }),
  S([ // 4: whirlwind: a full 360 sweep with the blade flat, then a leaping cleave
    { t: 0, p: { hips: { y: 0 }, rArm: [-0.15, 0.85, 0.4], rFore: [0, 0.95, 0.2], blade: [0, 1, -0.1], spin: 0 } },
    { t: 0.08, p: { ...READY, spine: [10, -30, 0], rArm: [-0.55, -0.25, 0.8], rFore: [-0.3, -0.1, 0.95], blade: [-0.4, -0.05, 0.9], lArm: [0.6, -0.3, 0.7], lFore: [0.3, 0, 1], spin: 0 }, e: 'out' },
    { t: 0.24, p: { ...READY, hips: { y: -0.2 }, spine: [10, 20, 0], rArm: [-0.2, -0.15, 1], rFore: [0, 0, 1], blade: [0.1, 0, 1], lArm: [0.6, -0.4, -0.5], lFore: [0.3, -0.4, -0.8], spin: 360 }, e: 'linear' },
    { t: 0.33, p: { ...RISE, hips: { y: 0.08, fwd: 0.1 }, spine: [-16, 0, 0], head: [-12, 0, 0], rArm: [-0.15, 0.95, -0.2], rFore: [0, 0.6, -0.8], blade: [0, 0.4, -0.92], lArm: [0.3, 0.8, 0.4], lFore: [0, 0.9, 0.3], spin: 360 }, e: 'out' },
    { t: 0.37, p: { ...RISE, hips: { y: 0.05, fwd: 0.16 }, spine: [4, 0, 0], rArm: [-0.15, 0.75, 0.6], rFore: [0, 0.55, 0.82], blade: [0, 0.85, 0.5], lArm: [0.35, 0.3, 0.8], lFore: [0, 0.3, 1], spin: 360 }, e: 'linear' },
    { t: 0.41, p: { ...LUNGE, hips: { y: -0.44, fwd: 0.32 }, spine: [38, 10, 0], head: [-20, 0, 0], rArm: [-0.15, -0.2, 1], rFore: [0, -0.45, 0.9], blade: [0, -0.65, 0.75], ...LGUARD_BACK, spin: 360 }, e: 'snap' },
    { t: 0.6, p: { ...LUNGE, hips: { y: -0.42, fwd: 0.3 }, spine: [36, 10, 0], head: [-16, 0, 0], rArm: [-0.12, -0.35, 0.95], rFore: [0, -0.6, 0.8], blade: [0.05, -0.88, 0.45], ...LGUARD_BACK, spin: 360 } },
  ], { duration: 0.66, blendIn: 0.04, blendOut: 0.14, events: [{ t: 0.17, type: 'hit', dmg: 18, reach: 2.8, kb: 3, dir: [1, 0.2] }, { t: 0.395, type: 'hit', dmg: 34, reach: 2.7, kb: 7, dir: [1, -0.15], heavy: true }] }),
];

// air plunge: blade reversed straight down under the body
export const PLUNGE = S([
  { t: 0, p: { rArm: [-0.25, 1, 0.0], rFore: [0, 0.9, -0.5], blade: [0, 0.3, -1], spine: [-15, -10, 0], lArm: [0.4, 0.8, 0.3], lFore: [0, 0.8, 0.5] } },
  { t: 0.1, p: { rArm: [-0.2, 1, -0.15], rFore: [0, 0.6, -0.9], blade: [0, -0.2, -1], spine: [-22, -10, 0], hips: { y: 0.05 }, lArm: [0.4, 0.8, 0.3], lFore: [0, 0.8, 0.5] }, e: 'out' },
  { t: 0.19, p: { rArm: [-0.1, -0.2, 1], rFore: [0, -0.55, 1], blade: [0, -0.75, 0.75], spine: [38, 0, 0], hips: { y: -0.28, fwd: 0.25 }, lArm: [0.4, -0.8, 0.2], lLeg: [0.1, -0.6, 0.75], lShin: [0, -1, -0.1], rLeg: [-0.1, -0.8, -0.5], rShin: [0, -0.7, -0.7] }, e: 'snap' },
  { t: 0.42, p: { rArm: [-0.1, -0.3, 1], rFore: [0, -0.7, 0.8], blade: [0, -0.9, 0.4], spine: [32, 0, 0], hips: { y: -0.25, fwd: 0.25 }, lArm: [0.4, -0.8, 0.2], lLeg: [0.1, -0.6, 0.75], lShin: [0, -1, -0.1], rLeg: [-0.1, -0.8, -0.5], rShin: [0, -0.7, -0.7] } },
], { duration: 0.5, blendIn: 0.04, blendOut: 0.14, events: [{ t: 0.16, type: 'hit', dmg: 30, reach: 2.5, kb: 4, dir: [1, -0.3], heavy: true }] });

// ------- hand-to-hand
export const MELEE = [
  S([ // jab
    { t: 0, p: { lArm: [0.4, -0.5, 0.6], lFore: [0.1, 0.6, 0.8], spine: [8, -10, 0] } },
    { t: 0.07, p: { lArm: [0.05, 0.12, 1], lFore: [0, 0.1, 1], spine: [12, -28, 0], hips: { fwd: 0.15 }, head: [0, 10, 0] }, e: 'snap' },
    { t: 0.2, p: { lArm: [0.3, -0.4, 0.7], lFore: [0, 0.6, 0.8], spine: [8, -12, 0] } },
  ], { duration: 0.24, blendIn: 0.03, blendOut: 0.08, events: [{ t: 0.06, type: 'hit', dmg: 8, reach: 1.6, kb: 1.5, dir: [1, 0.1], blunt: true, stagger: 22 }] }),
  S([ // cross with sword hand pommel
    { t: 0, p: { rArm: [-0.5, -0.5, 0.3], rFore: [0, 0.5, 0.8], spine: [8, -20, 0], blade: [0, 1, -0.3] } },
    { t: 0.08, p: { rArm: [-0.02, 0.15, 1], rFore: [0, 0.15, 1], spine: [14, 32, 0], hips: { fwd: 0.22 }, blade: [0, 1, 0.1], lArm: [0.5, -0.4, 0.3] }, e: 'snap' },
    { t: 0.24, p: { rArm: [-0.4, -0.4, 0.6], rFore: [0, 0.4, 0.9], spine: [10, 10, 0], blade: [0, 1, 0] } },
  ], { duration: 0.28, blendIn: 0.03, blendOut: 0.1, events: [{ t: 0.07, type: 'hit', dmg: 10, reach: 1.7, kb: 2.2, dir: [1, 0.1], blunt: true, stagger: 28 }] }),
  S([ // roundhouse kick
    { t: 0, p: { rLeg: [-0.3, -0.6, 0.4], rShin: [0, -1, -0.4], spine: [-5, 20, 0], lArm: [0.7, -0.2, 0.4], rArm: [-0.7, -0.2, -0.2], blade: [-0.2, -0.5, -1] } },
    { t: 0.12, p: { hips: { rot: [0, -25, -15], fwd: 0.1 }, rLeg: [0.05, 0.25, 1], rShin: [0.15, 0.3, 1], rFoot: [0, 0.4, 1], spine: [-25, 25, 10], lArm: [0.8, 0.2, 0.2], rArm: [-0.8, -0.1, -0.3], blade: [-0.3, -0.5, -1], lLeg: [0, -1, -0.15] }, e: 'snap' },
    { t: 0.3, p: { hips: { rot: [0, -10, -5] }, rLeg: [-0.05, -0.5, 0.7], rShin: [0, -1, 0.1], spine: [-8, 10, 0], lArm: [0.6, -0.4, 0.3], blade: [-0.2, -0.5, -1] } },
  ], { duration: 0.38, blendIn: 0.04, blendOut: 0.12, events: [{ t: 0.1, type: 'hit', dmg: 14, reach: 2.0, kb: 6, dir: [1, 0.35], blunt: true, stagger: 45, heavy: true }] }),
];

// low sweeping slash used from a slide or a crouch: blade starts behind the hip and cuts flat through the shins
export const LOW_SLASH = S([
  { t: 0, p: { rArm: [-0.8, -0.35, -0.5], rFore: [-0.6, -0.2, -0.75], blade: [-0.75, -0.15, -0.65], spine: [14, -40, 0], lArm: [0.7, -0.2, 0.5] } },
  { t: 0.05, p: { rArm: [-0.85, -0.3, -0.45], rFore: [-0.7, -0.15, -0.7], blade: [-0.85, -0.1, -0.5], spine: [12, -48, 0], lArm: [0.75, -0.15, 0.5] }, e: 'out' },
  { t: 0.13, p: { rArm: [0.25, -0.35, 0.95], rFore: [0.7, -0.3, 0.65], blade: [0.95, -0.12, 0.3], spine: [18, 40, 0], lArm: [0.8, -0.1, -0.4] }, e: 'snap' },
  { t: 0.3, p: { rArm: [0.55, -0.4, 0.6], rFore: [0.85, -0.35, 0.2], blade: [0.7, -0.2, -0.65], spine: [16, 34, 0], lArm: [0.8, -0.1, -0.4] }, e: 'out' },
], { duration: 0.38, blendIn: 0.03, blendOut: 0.12, events: [{ t: 0.09, type: 'hit', dmg: 26, reach: 2.5, kb: 4.5, dir: [1, 0.55], low: true, stagger: 60 }] });

export const SHOOT = S([
  { t: 0, p: { lArm: [0.15, 0.05, 1], lFore: [0.02, 0.05, 1], spine: [2, -25, 0], head: [0, 20, 0], gun: [0, 0, 1] } },
  { t: 0.04, p: { lArm: [0.15, 0.25, 1], lFore: [0.02, 0.45, 1], spine: [-4, -25, 0], head: [0, 20, 0], gun: [0, 0.45, 1], hips: { fwd: -0.05 } }, e: 'snap' },
  { t: 0.16, p: { lArm: [0.15, 0.05, 1], lFore: [0.02, 0.05, 1], spine: [2, -25, 0], head: [0, 20, 0], gun: [0, 0, 1] } },
], { duration: 0.2, blendIn: 0.05, blendOut: 0.15 });

export const LAND = S([{ t: 0, p: P.land }, { t: 0.18, p: P.land }], { duration: 0.22, blendIn: 0.0, blendOut: 0.16 });

export const ROLL = S([
  { t: 0, p: { ...P.roll, hips: { y: -0.4, rot: [0, 0, 0] } } },
  { t: 0.32, p: { ...P.roll, hips: { y: -0.65, rot: [360, 0, 0], fwd: 0 } }, e: 'linear' },
  { t: 0.45, p: { ...P.land } },
], { duration: 0.5, blendIn: 0.04, blendOut: 0.12 });

export const MANTLE = S([
  { t: 0, p: P.hang },
  { t: 0.16, p: P.pullup, e: 'out' },
  { t: 0.32, p: { ...P.land, hips: { y: -0.3 } } },
], { duration: 0.38, blendIn: 0.0, blendOut: 0.1 });

export const HURT = S([{ t: 0, p: {} }, { t: 0.05, p: P.hurt, e: 'snap' }, { t: 0.3, p: {} }], { duration: 0.32, blendIn: 0.0, blendOut: 0.1 });
export const HURT_B = S([{ t: 0, p: {} }, { t: 0.05, p: P.hurtB, e: 'snap' }, { t: 0.3, p: {} }], { duration: 0.32, blendIn: 0.0, blendOut: 0.1 });

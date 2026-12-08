import * as THREE from 'three';
import { PoseClip } from '../anim/rig.js';
import { P } from '../anim/poses.js';

const S = (keys, o) => new PoseClip(keys, o);

// -------- player clips
const FIN_DECAP = S([
  { t: 0, p: { ...P.guard } },
  { t: 0.3, p: { rArm: [-0.9, 0.45, -0.4], rFore: [-0.6, 0.6, 0.1], blade: [-0.5, 0.5, -1], spine: [0, -60, 0], lArm: [0.8, 0.2, 0.5], lFore: [0.6, 0.5, 0.6], hips: { y: -0.15, rot: [0, -20, 0] }, lLeg: [0.15, -0.8, 0.5], lShin: [0, -1, -0.1], rLeg: [-0.15, -0.9, -0.4], rShin: [0, -0.8, -0.6] }, e: 'out' },
  { t: 0.42, p: { rArm: [0.45, 0.05, 1], rFore: [0.9, 0, 0.35], blade: [1, -0.02, 0.2], spine: [5, 55, 0], lArm: [0.7, -0.5, -0.5], hips: { y: -0.3, rot: [0, 25, 0], fwd: 0.25 }, lLeg: [0.15, -0.7, 0.65], lShin: [0, -1, -0.05], rLeg: [-0.15, -0.8, -0.6], rShin: [0, -0.6, -0.8] }, e: 'snap' },
  { t: 1.0, p: { rArm: [0.6, -0.1, 0.7], rFore: [0.9, -0.1, 0.1], blade: [0.7, -0.3, -0.6], spine: [8, 50, 0], lArm: [0.7, -0.5, -0.5], hips: { y: -0.3, rot: [0, 25, 0], fwd: 0.25 }, lLeg: [0.15, -0.7, 0.65], lShin: [0, -1, -0.05], rLeg: [-0.15, -0.8, -0.6], rShin: [0, -0.6, -0.8] }, e: 'out' },
  { t: 1.55, p: { rArm: [-0.6, -0.65, 0.4], rFore: [-0.3, -0.5, 0.8], blade: [-0.3, -0.9, 0.3], spine: [5, 0, 0], lArm: [0.4, -0.85, 0.2], hips: { y: -0.05 } } },
  { t: 1.75, p: { rArm: [-0.65, -0.7, 0.2], rFore: [-0.4, -0.85, 0.3], blade: [-0.4, -1, 0.0], spine: [3, 0, 0], lArm: [0.4, -0.85, 0.2] }, e: 'snap' },
  { t: 2.2, p: { ...P.guard } },
], { duration: 2.3, blendIn: 0.1, blendOut: 0.2 });

const FIN_IMPALE = S([
  { t: 0, p: { ...P.guard } },
  { t: 0.28, p: { rArm: [-0.4, -0.1, -0.8], rFore: [-0.1, 0.1, 1], blade: [0, 0.02, 1], spine: [-5, -30, 0], lArm: [0.6, 0.2, 0.7], lFore: [0.1, 0.1, 1], hips: { y: -0.1, fwd: -0.15 } }, e: 'out' },
  { t: 0.36, p: { rArm: [-0.15, 0.05, 1], rFore: [0, 0.05, 1], blade: [0, 0.0, 1], spine: [18, 25, 0], lArm: [0.5, 0.2, 0.8], lFore: [0, 0.3, 1], hips: { y: -0.22, fwd: 0.4 }, lLeg: [0.12, -0.6, 0.75], lShin: [0, -1, -0.1], rLeg: [-0.12, -0.75, -0.6], rShin: [0, -0.6, -0.8] }, e: 'snap' },
  { t: 0.9, p: { rArm: [-0.15, 0.25, 1], rFore: [0, 0.35, 1], blade: [0, 0.3, 1], spine: [5, 20, 0], lArm: [0.4, 0.4, 0.8], lFore: [0, 0.6, 0.9], hips: { y: -0.15, fwd: 0.35 }, lLeg: [0.12, -0.6, 0.75], lShin: [0, -1, -0.1], rLeg: [-0.12, -0.75, -0.6], rShin: [0, -0.6, -0.8] }, e: 'inOut' },
  { t: 1.15, p: { rArm: [-0.4, -0.2, -0.3], rFore: [0, 0.2, 0.8], blade: [0, 0.4, 0.9], spine: [-20, 10, 0], hips: { rot: [0, 0, -10], fwd: 0.1 }, lArm: [0.7, 0.1, 0.3], rLeg: [0, 0.15, 1], rShin: [0, 0.2, 1], lLeg: [0, -1, -0.2] }, e: 'snap' },
  { t: 1.6, p: { ...P.guard } },
], { duration: 1.7, blendIn: 0.1, blendOut: 0.15 });

const FIN_EXEC = S([
  { t: 0, p: { ...P.guard } },
  { t: 0.35, p: { lArm: [0.15, -0.55, 0.8], lFore: [0.05, -0.75, 0.65], gun: [0, -0.75, 0.65], spine: [22, -20, 0], head: [25, 15, 0], hips: { y: -0.05 } }, e: 'out' },
  { t: 0.8, p: { lArm: [0.15, -0.55, 0.8], lFore: [0.05, -0.75, 0.65], gun: [0, -0.75, 0.65], spine: [22, -20, 0], head: [25, 15, 0], hips: { y: -0.05 } } },
  { t: 0.86, p: { lArm: [0.15, -0.3, 0.9], lFore: [0.05, -0.2, 0.95], gun: [0, -0.2, 0.95], spine: [14, -20, 0], head: [20, 15, 0] }, e: 'snap' },
  { t: 1.1, p: { lArm: [0.15, -0.55, 0.8], lFore: [0.05, -0.75, 0.65], gun: [0, -0.75, 0.65], spine: [22, -20, 0], head: [25, 15, 0] } },
  { t: 1.16, p: { lArm: [0.15, -0.3, 0.9], lFore: [0.05, -0.2, 0.95], gun: [0, -0.2, 0.95], spine: [14, -20, 0], head: [20, 15, 0] }, e: 'snap' },
  { t: 1.7, p: { ...P.guard } },
], { duration: 1.8, blendIn: 0.1, blendOut: 0.2 });

const FIN_STOMP = S([
  { t: 0, p: { ...P.guard } },
  { t: 0.3, p: { rArm: [-0.2, 1, 0.1], rFore: [0, 1, 0.2], blade: [0, -1, 0.1], lArm: [0.2, 1, 0.1], lFore: [0, 1, 0.2], spine: [-10, 0, 0], hips: { y: 0.05 } }, e: 'out' },
  { t: 0.4, p: { rArm: [-0.1, -0.3, 1], rFore: [0, -0.9, 0.4], blade: [0, -1, 0.15], lArm: [0.1, -0.3, 1], lFore: [0, -0.9, 0.4], spine: [45, 0, 0], hips: { y: -0.45, fwd: 0.15 }, lLeg: [0.12, -0.5, 0.85], lShin: [0, -1, 0], rLeg: [-0.12, -0.9, -0.3], rShin: [0, -0.2, -1] }, e: 'snap' },
  { t: 1.1, p: { rArm: [-0.1, -0.3, 1], rFore: [0, -0.9, 0.4], blade: [0, -1, 0.15], lArm: [0.1, -0.3, 1], lFore: [0, -0.9, 0.4], spine: [45, 0, 0], hips: { y: -0.45, fwd: 0.15 }, lLeg: [0.12, -0.5, 0.85], lShin: [0, -1, 0], rLeg: [-0.12, -0.9, -0.3], rShin: [0, -0.2, -1] } },
  { t: 1.35, p: { rArm: [-0.2, 0.4, 0.8], rFore: [0, 0.8, 0.5], blade: [0, 0.6, 0.8], spine: [10, 0, 0], hips: { y: -0.1 } }, e: 'out' },
  { t: 1.7, p: { ...P.guard } },
], { duration: 1.8, blendIn: 0.1, blendOut: 0.2 });

// -------- victim clips
const KNEEL_HOLD = S([{ t: 0, p: P.kneel }, { t: 0.5, p: { ...P.kneel, spine: [36, 4, 0], head: [30, 0, 0] } }, { t: 1, p: P.kneel }], { duration: 1, loop: true, blendIn: 0.15 });
const STAND_REEL = S([{ t: 0, p: { ...P.hurt, lArm: [0.6, -0.6, 0.4], rArm: [-0.6, -0.6, 0.4] } }, { t: 0.5, p: { ...P.hurt, spine: [-15, 4, 0] } }, { t: 1, p: P.hurt }], { duration: 1, loop: true, blendIn: 0.15 });
const IMPALED = S([
  { t: 0, p: { spine: [40, 0, 0], head: [30, 0, 0], lArm: [0.4, -0.3, 0.9], lFore: [0, -0.5, 0.8], rArm: [-0.4, -0.3, 0.9], rFore: [0, -0.5, 0.8], hips: { fwd: -0.1 } } },
  { t: 0.6, p: { spine: [25, 0, 0], head: [-10, 0, 0], lArm: [0.5, -0.8, 0.3], rArm: [-0.5, -0.8, 0.3], lLeg: [0.05, -1, 0.15], lShin: [0, -1, -0.1], rLeg: [-0.05, -1, 0.05], rShin: [0, -1, -0.2], hips: { fwd: -0.1 } } },
], { duration: 0.6, blendIn: 0.04 });
const LYING = S([{ t: 0, p: { hips: { y: -0.82, rot: [-88, 0, 0], fwd: -0.3 }, lLeg: [0.1, 0.25, 1], lShin: [0, 0.0, 1], rLeg: [-0.15, 0.3, 1], rShin: [0, -0.3, 1], spine: [-2, 0, 0], lArm: [0.9, 0, -0.3], lFore: [0.6, 0, -0.8], rArm: [-0.9, 0, -0.2], rFore: [-0.5, 0, -0.8], head: [35, 0, 0] } }, { t: 1, p: { hips: { y: -0.82, rot: [-88, 0, 0], fwd: -0.3 }, lLeg: [0.1, 0.25, 1], lShin: [0, 0.0, 1], rLeg: [-0.15, 0.3, 1], rShin: [0, -0.3, 1], spine: [-2, 0, 0], lArm: [0.9, 0, -0.3], lFore: [0.6, 0, -0.8], rArm: [-0.9, 0, -0.2], rFore: [-0.5, 0, -0.8], head: [35, 0, 0] } }], { duration: 1, loop: true, blendIn: 0.0 });

export class Finishers {
  constructor(game) { this.game = game; this.active = null; this.n = 0; }

  candidate() {
    const g = this.game, pl = g.player;
    let best = null, bd = 2.8;
    for (const e of g.enemies) {
      if (!e.finishable) continue;
      const d = Math.abs(e.x - pl.x);
      if (d < bd && Math.abs(e.y - pl.y) < 1) { bd = d; best = e; }
    }
    return best;
  }

  tryStart() {
    if (this.active) return false;
    const e = this.candidate(); if (!e) return false;
    const g = this.game, pl = g.player;
    let kind;
    if (e.state === 'down') kind = pl.ammo > 0 ? 'exec' : 'stomp';
    else kind = (this.n++ % 2 === 0) ? 'decap' : 'impale';
    this.start(kind, e);
    return true;
  }

  start(kind, e) {
    const g = this.game, pl = g.player;
    const side = Math.sign(e.x - pl.x) || pl.facing;
    pl.state = 'finisher'; e.state = 'finisher';
    pl.facing = side; e.facing = -side; pl.vx = pl.vy = e.vx = e.vy = 0;
    if (pl.trail) pl.trail.active = false;
    const gap = kind === 'exec' || kind === 'stomp' ? 0.85 : kind === 'impale' ? 1.25 : 1.3;
    pl.x = e.x - side * gap; pl.y = e.y;
    if (kind === 'exec' || kind === 'stomp') { e.facing = side; } // lying with feet away
    const T = [];
    const at = (t, fn) => T.push({ t, fn, done: false });
    const mid = () => new THREE.Vector3((pl.x + e.x) / 2, e.y, 0);
    const cam = g.camera;
    g.post.params.letterbox = 0;
    this.active = { kind, e, t: 0, T, side, end: 0 };
    g.audio.finisherStart();
    g.hud.hideFinisher();
    if (kind === 'decap') {
      pl.play(FIN_DECAP, { lock: true }); e.play(KNEEL_HOLD, { lock: true });
      cam.cinematic({ focus: mid().add(new THREE.Vector3(0, 0.9, 0)), offset: new THREE.Vector3(-side * 1.2, 0.15, 4.2), fov: 32, blend: 0.35 });
      at(0.25, () => { g.fx.trail(() => (pl.action ? pl.bladePoints() : null), pl.sword.userData.glow); g.audio.swing(1.4); });
      at(0.4, () => {
        const neck = e.rig.b.neck.getWorldPosition(new THREE.Vector3());
        g.gore.severHead(e, new THREE.Vector3(side * 2.6, 4.2, 0.9), new THREE.Vector3(10, 2, side * 14));
        e.headless = true;
        g.fx.bloodBurst(neck, new THREE.Vector3(side, 0.8, 0.2), 2.6, { speed: 1.2 });
        g.fx.impactFlash(neck, [0.6, 0.95, 1], 1.0);
        g.fx.fountain(() => (e.dead && e.ragdoll && this.active?.e !== e ? null : { pos: e.rig.b.neck.getWorldPosition(new THREE.Vector3()), dir: e.rig.b.neck.getWorldPosition(new THREE.Vector3()).sub(e.rig.b.spine2.getWorldPosition(new THREE.Vector3())).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize() }), 3.4, 420, 1.25);
        g.audio.slice(true); g.audio.gore();
        g.slowmo(0.12, 0.9); g.hitstop(0.08); cam.shake(0.45); cam.punch(0.25);
        g.post.params.radial = 0.9; g.post.params.flash = 0.35; g.post.params.blood = Math.min(0.55, g.post.params.blood + 0.35);
        cam.cinematic({ focus: neck.clone().add(new THREE.Vector3(side * 0.4, 0.1, 0)), offset: new THREE.Vector3(side * 1.4, -0.25, 3.3), fov: 28, blend: 0.25 });
      });
      at(1.0, () => { cam.cinematic({ focus: mid().add(new THREE.Vector3(0, 0.8, 0)), offset: new THREE.Vector3(-side * 0.6, 0.6, 5.6), fov: 34, blend: 0.8 }); });
      at(1.6, () => { g.audio.flick(); const tip = pl.bladePoints()[1]; g.fx.bloodBurst(tip, new THREE.Vector3(side * 0.3, -1, 0), 0.35, { mist: false, speed: 0.6 }); });
      at(1.9, () => this.killVictim(e, new THREE.Vector3(side * 1.2, 0.3, 0.2)));
      this.active.end = 2.3;
    } else if (kind === 'impale') {
      pl.play(FIN_IMPALE, { lock: true }); e.play(STAND_REEL, { lock: true });
      cam.cinematic({ focus: mid().add(new THREE.Vector3(0, 1.1, 0)), offset: new THREE.Vector3(side * 1.6, 0.0, 4.4), fov: 32, blend: 0.35 });
      at(0.3, () => g.audio.swing(1.2));
      at(0.35, () => {
        e.play(IMPALED, { lock: true, hold: true });
        const chest = e.rig.b.spine2.getWorldPosition(new THREE.Vector3());
        const back = chest.clone().add(new THREE.Vector3(side * 0.35, 0, 0));
        g.fx.bloodBurst(back, new THREE.Vector3(side, 0.15, 0), 2.4, { speed: 1.3 });
        g.fx.gibs(back, new THREE.Vector3(side, 0.3, 0), 5);
        g.fx.impactFlash(back, [1, 0.3, 0.25], 0.9);
        g.fx.fountain(() => (this.active ? { pos: e.rig.b.spine2.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(side * 0.25, 0, 0.05)), dir: new THREE.Vector3(side, -0.2, 0.1).normalize() } : null), 1.2, 220, 0.8);
        g.audio.stab(); g.audio.gore();
        g.slowmo(0.15, 0.8); g.hitstop(0.1); cam.shake(0.4); cam.punch(0.3);
        g.post.params.radial = 0.8; g.post.params.flash = 0.25;
        cam.cinematic({ focus: chest.clone(), offset: new THREE.Vector3(-side * 1.3, 0.25, 3.1), fov: 27, blend: 0.25 });
      });
      at(0.5, () => { this.liftT = 0; });
      at(1.12, () => {
        g.audio.kick();
        this.killVictim(e, new THREE.Vector3(side * 11, 4.5, 0.5));
        g.fx.bloodBurst(e.center, new THREE.Vector3(side, 0.2, 0), 1.4);
        g.hitstop(0.09); cam.shake(0.5); g.post.params.radial = 0.6;
        cam.cinematic({ focus: mid().add(new THREE.Vector3(side * 2, 0.8, 0)), offset: new THREE.Vector3(0, 1.2, 7.5), fov: 34, blend: 0.6 });
      });
      this.active.end = 1.9;
    } else if (kind === 'exec') {
      pl.gunT = 2.2; pl.play(FIN_EXEC, { lock: true }); e.play(LYING, { lock: true });
      cam.cinematic({ focus: mid().add(new THREE.Vector3(0, 0.5, 0)), offset: new THREE.Vector3(-side * 1.0, 1.1, 3.6), fov: 30, blend: 0.4 });
      const shot = (n) => () => {
        pl.ammo = Math.max(0, pl.ammo - 1);
        const muzzle = pl.pistol.localToWorld(pl.pistol.userData.muzzle.clone());
        const head = e.rig.b.head.getWorldPosition(new THREE.Vector3());
        const dir = head.clone().sub(muzzle).normalize();
        g.fx.muzzle(muzzle, dir); g.fx.tracer(muzzle, head); g.audio.gun(1.2);
        g.fx.shell(muzzle.clone(), new THREE.Vector3(-side * 1.5, 2.5, 0.5));
        g.fx.bloodBurst(head, new THREE.Vector3(side * 0.3, 1, 0.3), n ? 1.4 : 3, { speed: 1.1 });
        g.fx.decal(head.x + side * 0.2, head.z, 1.6, e.y);
        if (!n) { g.gore.headPop(e, new THREE.Vector3(side * 0.3, 1, 0)); e.headless = true; g.audio.gore(); g.post.params.blood = Math.min(1, g.post.params.blood + 0.3); }
        g.hitstop(0.1); g.slowmo(0.2, 0.5); cam.shake(0.4); cam.punch(0.2); g.post.params.flash = 0.5; g.post.params.radial = 0.5;
        e.twitch = 0.6;
      };
      at(0.82, shot(0)); at(1.12, shot(1));
      at(1.5, () => this.killVictim(e, new THREE.Vector3(0, 0.5, 0)));
      this.active.end = 1.8;
    } else if (kind === 'stomp') {
      pl.play(FIN_STOMP, { lock: true }); e.play(LYING, { lock: true });
      cam.cinematic({ focus: mid().add(new THREE.Vector3(0, 0.6, 0)), offset: new THREE.Vector3(side * 1.2, 1.0, 3.8), fov: 30, blend: 0.4 });
      at(0.38, () => {
        const chest = e.rig.b.spine2.getWorldPosition(new THREE.Vector3());
        g.fx.bloodBurst(chest, new THREE.Vector3(0, 1, 0), 2.5, { speed: 1.1 }); g.fx.gibs(chest, new THREE.Vector3(0, 1, 0), 5);
        g.fx.fountain(() => (this.active ? { pos: e.rig.b.spine2.getWorldPosition(new THREE.Vector3()), dir: new THREE.Vector3(0, 1, 0) } : null), 0.9, 260, 0.9);
        g.fx.decal(chest.x, chest.z, 1.8, e.y);
        g.audio.stab(); g.audio.gore(); g.hitstop(0.1); g.slowmo(0.15, 0.7); cam.shake(0.5); cam.punch(0.3); g.post.params.radial = 0.8; g.post.params.flash = 0.3;
        e.twitch = 0.8;
      });
      at(1.4, () => this.killVictim(e, new THREE.Vector3(0, 0.5, 0)));
      this.active.end = 1.8;
    }
  }

  killVictim(e, impulse) {
    const g = this.game;
    if (e.dead) return;
    e.dead = true; e.state = 'dead'; e.dropped = true;
    e.startRagdoll(impulse);
    g.props?.dropWeapon(e.weapon, new THREE.Vector3(impulse.x * 0.3, 3, 0.5));
    g.onEnemyKilled(e, { kind: 'finisher' });
  }

  update(dt, realDt) {
    const a = this.active; if (!a) return;
    const g = this.game, pl = g.player, e = a.e;
    a.t += dt;
    for (const ev of a.T) if (!ev.done && a.t >= ev.t) { ev.done = true; ev.fn(); }
    g.post.params.letterbox += (1 - g.post.params.letterbox) * Math.min(1, realDt * 6);
    if (a.kind === 'impale' && this.liftT !== undefined && !e.dead) { this.liftT += dt; e.y = Math.min(0.35, this.liftT * 0.9) * Math.sin(Math.min(1, this.liftT / 0.6) * Math.PI * 0.5); }
    if (e.twitch > 0) { e.twitch -= dt; e.layer({ spine: [Math.sin(a.t * 70) * 6 * e.twitch, 0, 0], lArm: [0.9, Math.sin(a.t * 50) * 0.3, -0.3] }, e.twitch); }
    if (a.t >= a.end) {
      if (!e.dead) this.killVictim(e, new THREE.Vector3(0, 0, 0));
      this.liftT = undefined;
      pl.state = 'move'; pl.action = null;
      g.camera.release();
      this.active = null;
      g.hud.popup(['BRUTAL', 'SAVAGE', 'MERCILESS', 'OVERKILL'][Math.floor(Math.random() * 4)], '#ff3b3b');
      g.player.hp = Math.min(g.player.maxHp, g.player.hp + 20);
      g.player.ammo = Math.min(24, g.player.ammo + 3);
    }
  }
}

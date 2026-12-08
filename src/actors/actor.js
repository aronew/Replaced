import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Rig } from '../anim/rig.js';
import { Ragdoll } from '../anim/ragdoll.js';

const GRAV = 26;

export class Actor {
  constructor(game, gltf, { scale = 1, clipNames, clipSource } = {}) {
    this.game = game;
    this.visual = new THREE.Group();
    this.model = SkeletonUtils.clone(gltf.scene);
    this.model.scale.multiplyScalar(scale);
    this.visual.add(this.model);
    game.scene.add(this.visual);
    this.meshes = [];
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; this.meshes.push(o); } });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.loco = {};
    for (const [key, name] of Object.entries(clipNames)) {
      const clip = (clipSource || gltf).animations.find((a) => a.name === name);
      if (!clip) continue;
      const a = this.mixer.clipAction(clip); a.play(); a.setEffectiveWeight(key === 'idle' ? 1 : 0); this.loco[key] = a;
    }
    this.rig = new Rig(this.model, this.visual);
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.facing = 1; this.yaw = Math.PI / 2;
    this.w = 0.55; this.h = 1.8; this.onGround = true; this.wasGround = true;
    this.hp = 100; this.maxHp = 100; this.dead = false;
    this.action = null; this.state = 'idle'; this.stateT = 0;
    this.speedBlend = 0;
    this.poseLayers = [];
    this.timeScale = 1;
    this.hitFlash = 0;
    this.ragdoll = null;
  }

  get center() { return new THREE.Vector3(this.x, this.y + 1.1, 0); }
  boneWorld(k, out = new THREE.Vector3()) { return this.rig.b[k].getWorldPosition(out); }

  play(clip, opts = {}) {
    this.action = { clip, t: 0, fired: new Set(), ...opts };
  }

  physics(dt) {
    const L = this.game.level;
    this.wasGround = this.onGround;
    if (!this.noGravity) this.vy -= GRAV * dt;
    // horizontal
    let nx = this.x + this.vx * dt;
    const hw = this.w / 2;
    const top = this.y + this.h;
    for (const s of L.solids) {
      if (s.oneWay) continue;
      if (top <= s.y0 + 0.02 || this.y >= s.y1 - 0.02) continue;
      if (this.vx > 0 && this.x + hw <= s.x0 + 0.01 && nx + hw > s.x0) { nx = s.x0 - hw; this.vx = 0; this.hitWall = s; }
      else if (this.vx < 0 && this.x - hw >= s.x1 - 0.01 && nx - hw < s.x1) { nx = s.x1 + hw; this.vx = 0; this.hitWall = s; }
    }
    nx = Math.max(L.min + hw, Math.min(L.max - hw, nx));
    this.x = nx;
    // vertical
    let ny = this.y + this.vy * dt;
    this.onGround = false;
    if (ny <= 0) { ny = 0; this.vy = Math.max(0, this.vy); this.onGround = true; this.ground = null; }
    for (const s of L.solids) {
      if (this.x + hw <= s.x0 || this.x - hw >= s.x1) continue;
      if (this.vy <= 0 && this.y >= s.y1 - 0.05 && ny <= s.y1) {
        if (s.oneWay && this.dropThrough > 0) continue;
        ny = s.y1; this.vy = 0; this.onGround = true; this.ground = s;
      } else if (!s.oneWay && this.vy > 0 && top <= s.y0 + 0.05 && ny + this.h > s.y0) { ny = s.y0 - this.h; this.vy = 0; }
    }
    this.y = ny;
    if (this.dropThrough > 0) this.dropThrough -= dt;
  }

  /** locomotion blend from horizontal speed */
  updateLoco(dt, speed, runSpeed = 7) {
    const s = Math.min(1, Math.abs(speed) / runSpeed);
    this.speedBlend += (s - this.speedBlend) * Math.min(1, dt * 10);
    const sb = this.speedBlend;
    const wi = Math.max(0, 1 - sb * 3), ww = Math.max(0, 1 - Math.abs(sb - 0.33) * 3), wr = Math.max(0, (sb - 0.33) * 1.5);
    const tot = wi + ww + wr || 1;
    this.loco.idle?.setEffectiveWeight(wi / tot);
    this.loco.walk?.setEffectiveWeight(ww / tot);
    this.loco.run?.setEffectiveWeight(wr / tot);
    if (this.loco.run) this.loco.run.timeScale = 0.8 + sb * 0.45;
  }

  animate(dt) {
    // turn
    const targetYaw = this.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    const dy = targetYaw - this.yaw;
    this.yaw += dy * Math.min(1, dt * (this.turnRate || 16));
    // whole-body spin authored in a clip (degrees); turns the character root so limbs follow
    let spin = 0;
    if (this.action && !this.ragdoll) { const a = this.action; const sp = a.clip.sample(a.t).spin; if (sp) spin = (sp % 360) * a.clip.weight(a.t) * Math.PI / 180; }
    this.visual.rotation.y = this.yaw - spin * this.facing;
    this.visual.position.set(this.x, this.y, this.z || 0);
    if (this.ragdoll) {
      this.mixer.update(0);
      this.visual.updateMatrixWorld(true);
      this.ragdoll.pose();
      return;
    }
    this.mixer.update(dt);
    this.visual.updateMatrixWorld(true);
    for (const [pose, w] of this.poseLayers) this.rig.apply(pose, w);
    this.poseLayers.length = 0;
    if (this.action) {
      const a = this.action, c = a.clip;
      const p = c.sample(a.t);
      this.rig.apply(p, c.weight(a.t) * (a.weight ?? 1));
      this.currentPose = p;
    } else this.currentPose = null;
  }

  /** advance action time & fire events */
  tickAction(dt) {
    const a = this.action; if (!a) return;
    a.t += dt * (a.speed || 1);
    if (a.hold) a.t = Math.min(a.t, a.clip.duration - (a.clip.blendOut || 0) - 1e-3);
    for (const ev of a.clip.events) {
      if (a.t >= ev.t && !a.fired.has(ev)) { a.fired.add(ev); this.onEvent?.(ev, a); }
    }
    if (!a.clip.loop && a.t >= a.clip.duration) { const done = a.onDone; this.action = null; done?.(); }
  }

  layer(pose, w) { this.poseLayers.push([pose, w]); }

  startRagdoll(impulse, opts = {}) {
    this.visual.updateMatrixWorld(true);
    this.rig.root.getWorldQuaternion(this.rig.rootQ);
    this.ragdoll = new Ragdoll(this.rig, this.game.level, impulse, opts);
    this.action = null;
  }

  dispose() { this.game.scene.remove(this.visual); }
}

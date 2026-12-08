import * as THREE from 'three';
import { Actor } from './actor.js';
import { P, HURT, HURT_B } from '../anim/poses.js';
import { PoseClip } from '../anim/rig.js';
import { makeRifle, makeMachete } from './weapons.js';

const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);

const RIFLE_HOLD = { rArm: [-0.2, -0.55, 0.75], rFore: [0.35, 0.15, 1], lArm: [0.35, -0.45, 0.8], lFore: [-0.35, 0.25, 1], gun: [0, -0.15, 1], spine: [5, 0, 0] };
const RIFLE_AIM = { rArm: [-0.3, -0.12, 1], rFore: [0.3, 0.05, 1], lArm: [0.3, -0.05, 1], lFore: [-0.3, 0.05, 1], gun: [0, 0, 1], spine: [0, -12, 0], head: [5, 10, 0] };
const BLADE_GUARD = { rArm: [-0.4, -0.6, 0.55], rFore: [-0.1, 0.4, 1], blade: [0.1, 0.55, 0.9], lArm: [0.45, -0.75, 0.4], lFore: [0.1, 0.1, 1], spine: [10, 0, 0] };

const ENEMY_SLASH = new PoseClip([
  { t: 0, p: BLADE_GUARD },
  { t: 0.42, p: { rArm: [-0.3, 1, -0.2], rFore: [0, 0.7, -0.8], blade: [0, -0.1, -1], spine: [-18, -20, 0], lArm: [0.6, 0.3, 0.6], hips: { fwd: -0.1 } }, e: 'out' },
  { t: 0.54, p: { rArm: [0.1, -0.3, 1], rFore: [0.2, -0.6, 1], blade: [0.3, -0.8, 0.6], spine: [35, 15, 0], hips: { y: -0.2, fwd: 0.35 }, lArm: [0.5, -0.7, -0.3] }, e: 'snap' },
  { t: 0.95, p: { rArm: [0.1, -0.4, 0.9], rFore: [0.2, -0.7, 0.8], blade: [0.3, -0.9, 0.4], spine: [30, 10, 0], hips: { y: -0.18, fwd: 0.3 }, lArm: [0.5, -0.7, -0.3] } },
], { duration: 1.05, blendIn: 0.08, blendOut: 0.15, events: [{ t: 0.1, type: 'telegraph' }, { t: 0.5, type: 'slash', dmg: 18, reach: 2.0 }] });

const KNOCKDOWN = new PoseClip([
  { t: 0, p: { hips: { y: -0.1, rot: [-20, 0, 0] }, spine: [-20, 0, 0], lArm: [0.7, 0.3, 0.3], rArm: [-0.7, 0.3, 0.3] } },
  { t: 0.35, p: { hips: { y: -0.82, rot: [-88, 0, 0], fwd: -0.3 }, lLeg: [0.1, 0.15, 1], lShin: [0, 0.1, 1], rLeg: [-0.15, 0.3, 1], rShin: [0, -0.2, 1], spine: [-6, 0, 0], lArm: [0.9, 0, -0.3], lFore: [0.6, 0, -0.8], rArm: [-0.9, 0, -0.2], rFore: [-0.5, 0, -0.8], head: [20, 0, 0] }, e: 'in' },
  { t: 1.6, p: { hips: { y: -0.82, rot: [-88, 0, 0], fwd: -0.3 }, lLeg: [0.1, 0.25, 1], lShin: [0, 0.0, 1], rLeg: [-0.15, 0.3, 1], rShin: [0, -0.3, 1], spine: [-2, 0, 0], lArm: [0.9, 0, -0.3], lFore: [0.6, 0, -0.8], rArm: [-0.9, 0, -0.2], rFore: [-0.5, 0, -0.8], head: [35, 0, 0] } },
  { t: 2.1, p: { ...P.kneel } },
  { t: 2.5, p: {} },
], { duration: 2.55, blendIn: 0.03, blendOut: 0.2 });

export class Enemy extends Actor {
  constructor(game, spawn) {
    const heavy = spawn.type === 'heavy';
    super(game, game.assets.models.soldier, { scale: heavy ? 1.18 : 1, clipNames: { idle: 'Idle', walk: 'Walk', run: 'Run' } });
    // the soldier asset is authored facing -Z while poses and yaw assume +Z forward (like the player rig)
    this.model.rotation.y += Math.PI;
    this.type = spawn.type; this.heavy = heavy;
    this.x = spawn.x; this.y = spawn.y || 0; this.facing = -1; this.yaw = -Math.PI / 2;
    this.hp = this.maxHp = heavy ? 260 : spawn.type === 'blade' ? 70 : 60;
    this.stagger = 0; this.state = 'idle'; this.stateT = 0;
    this.cd = 1 + Math.random(); this.alerted = false;
    this.w = heavy ? 0.75 : 0.55; this.h = heavy ? 2.1 : 1.8;
    this.restyle();
    if (this.type === 'blade') { this.weapon = makeMachete(); this.bladeDir = new THREE.Vector3(0, 1, 0); }
    else { this.weapon = makeRifle(); if (heavy) this.weapon.scale.setScalar(1.3); }
    game.scene.add(this.weapon);
    // laser sight
    this.laser = new THREE.Mesh(new THREE.BoxGeometry(1, 0.005, 0.005).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.03).multiplyScalar(3), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.laser.visible = false; game.scene.add(this.laser);
    this.mixer.timeScale = 0.9 + Math.random() * 0.2;
    for (const a of Object.values(this.loco)) a.time = Math.random() * a.getClip().duration;
  }

  restyle() {
    for (const m of this.meshes) {
      const mat = m.material.clone();
      if (/visor/i.test(mat.name) || /visor/i.test(m.name)) {
        mat.emissive = new THREE.Color(1, 0.08, 0.04); mat.emissiveIntensity = 3.5; mat.color = new THREE.Color(0.1, 0, 0); mat.roughness = 0.1; mat.metalness = 0.5;
      } else {
        mat.color = new THREE.Color(this.heavy ? 0x6a6050 : 0x7a8088); mat.roughness = 0.55; mat.metalness = 0.35; mat.envMapIntensity = 1.2;
        // fresnel kicker so silhouettes separate from the dark street (warm, picks up sodium and neon)
        mat.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float rimF = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
            float keyL = max(dot(normalize(vNormal), normalize(vec3(-0.45, 0.55, 0.7))), 0.0);
            totalEmissiveRadiance += vec3(1.0, 0.5, 0.32) * rimF * 0.22 + diffuseColor.rgb * vec3(0.7, 0.72, 0.8) * keyL * 0.1;`);
        };
      }
      m.material = mat;
    }
    this.mats = this.meshes.map((m) => m.material);
  }

  get finishable() { return !this.dead && (this.state === 'staggered' || this.state === 'down'); }

  update(dt) {
    const g = this.game, pl = g.player;
    this.stateT += dt; this.cd -= dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 16);
    const hf = this.hitFlash * this.hitFlash;
    for (const m of this.mats) if (m.emissive && !/visor/i.test(m.name)) m.emissive.setRGB(hf * 0.22, hf * 0.2, hf * 0.19);
    if (this.dead) {
      this.vx *= 0.9; this.laser.visible = false;
      if (this.ragdoll) { this.ragdoll.step(dt); }
      this.animate(dt); this.attachWeapon(dt);
      return;
    }
    if (this.state === 'finisher') { this.laser.visible = false; this.tickAction(dt); this.animate(dt); this.attachWeapon(dt); return; }
    const dx = pl.x - this.x, adx = Math.abs(dx), dy = pl.y - this.y;
    this.laser.visible = false;
    let moveTarget = 0;
    switch (this.state) {
      case 'idle':
        if ((adx < 15 && Math.abs(dy) < 3.5 && !pl.dead) || this.alerted) { this.state = 'combat'; this.stateT = 0; g.audio.alert(); this.alertFlash = 1; }
        break;
      case 'combat': {
        if (pl.dead) { this.state = 'idle'; break; }
        this.facing = Math.sign(dx) || this.facing;
        if (this.type === 'blade') {
          moveTarget = adx > 1.7 ? Math.sign(dx) * 5.2 : 0;
          if (adx < 2.1 && Math.abs(dy) < 1.2 && this.cd <= 0) { this.state = 'attack'; this.stateT = 0; this.play(ENEMY_SLASH, { lock: true }); this.cd = 1.4 + Math.random(); }
        } else {
          const want = this.heavy ? 7 : 8.5;
          moveTarget = adx > want + 2 ? Math.sign(dx) * 3.4 : adx < want - 3.5 ? -Math.sign(dx) * 2.4 : 0;
          if (adx < 18 && this.cd <= 0 && Math.abs(dy) < 4) { this.state = 'aim'; this.stateT = 0; this.shots = this.heavy ? 5 : 3; }
        }
        break;
      }
      case 'aim': {
        this.facing = Math.sign(dx) || this.facing;
        this.layer(RIFLE_AIM, Math.min(1, this.stateT / 0.15));
        this.laser.visible = Math.sin(this.stateT * 60) > -0.6;
        if (this.stateT > (this.heavy ? 0.9 : 0.75)) { this.state = 'fire'; this.stateT = 0; this.fireT = 0; }
        break;
      }
      case 'fire': {
        this.layer(RIFLE_AIM, 1);
        this.fireT -= dt;
        if (this.fireT <= 0 && this.shots > 0) { this.shoot(); this.shots--; this.fireT = this.heavy ? 0.1 : 0.13; }
        if (this.shots <= 0 && this.fireT <= -0.25) { this.state = 'combat'; this.cd = 1.4 + Math.random() * 1.4; }
        break;
      }
      case 'attack':
        if (!this.action) { this.state = 'combat'; }
        break;
      case 'hurt':
        if (!this.action) this.state = 'combat';
        break;
      case 'staggered':
        this.layer({ ...P.kneel, spine: [30 + Math.sin(this.stateT * 6) * 6, Math.sin(this.stateT * 3) * 8, 0] }, Math.min(1, this.stateT / 0.2));
        if (this.stateT > 3.2) { this.state = 'combat'; this.stagger = 0; this.cd = 0.5; }
        break;
      case 'down':
        if (!this.action) { this.state = 'combat'; this.tripped = false; this.stagger = 0; }
        break;
    }
    if (this.state === 'combat' || this.state === 'idle') {
      if (this.type !== 'blade') this.layer(RIFLE_HOLD, 1); else this.layer(BLADE_GUARD, 0.9);
    }
    if (this.state === 'hurt' && this.type !== 'blade') this.layer(RIFLE_HOLD, 0.6);
    // edge avoidance on platforms
    if (moveTarget && this.onGround && this.ground) {
      const nx = this.x + Math.sign(moveTarget) * 0.6;
      if (nx < this.ground.x0 || nx > this.ground.x1) moveTarget = 0;
    }
    // separation from other enemies
    for (const o of g.enemies) if (o !== this && !o.dead && Math.abs(o.x - this.x) < 0.9 && Math.abs(o.y - this.y) < 1) moveTarget += Math.sign(this.x - o.x || 1) * 1.5;
    const busy = this.state === 'attack' || this.state === 'hurt' || this.state === 'staggered' || this.state === 'down' || this.state === 'aim' || this.state === 'fire';
    if (busy && this.state !== 'attack') moveTarget = 0;
    if (this.state === 'attack' && this.action && this.action.t > 0.45 && this.action.t < 0.6) moveTarget = this.facing * 6;
    else if (this.state === 'attack') moveTarget = 0;
    const acc = 30;
    this.vx += THREE.MathUtils.clamp(moveTarget - this.vx, -acc * dt, acc * dt);
    this.physics(dt);
    this.updateLoco(dt, this.onGround ? this.vx : 0, 5.5);
    this.tickAction(dt);
    this.animate(dt);
    this.attachWeapon(dt);
    if (this.laser.visible) {
      const m = this.weapon.localToWorld(this.weapon.userData.muzzle.clone());
      const t = pl.center; t.y = pl.y + 1.3;
      const d = t.sub(m); const len = Math.min(30, d.length() + 0.5);
      this.laser.position.copy(m); this.laser.scale.x = len; this.laser.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
    }
  }

  attachWeapon(dt) {
    const b = this.rig.b;
    if (this.type === 'blade') {
      const hp = b.rHand.getWorldPosition(new THREE.Vector3());
      let dir;
      if (this.ragdoll || this.state === 'finisher') { const q = b.rHand.getWorldQuaternion(new THREE.Quaternion()); dir = new THREE.Vector3(0, 1, 0).applyQuaternion(q); }
      else { const bd = this.currentPose?.blade || BLADE_GUARD.blade; dir = new THREE.Vector3(...bd).normalize().applyQuaternion(this.rig.rootQ); }
      this.bladeDir.lerp(dir, Math.min(1, dt * 25 || 1)).normalize();
      this.weapon.position.copy(hp); this.weapon.quaternion.setFromUnitVectors(UP, this.bladeDir);
      if (this.dropped) this.weapon.visible = false;
    } else {
      const rh = b.rHand.getWorldPosition(new THREE.Vector3());
      const lh = b.lHand.getWorldPosition(new THREE.Vector3());
      if (this.ragdoll || this.dropped) { this.weapon.visible = !this.dropped; this.weapon.position.copy(rh); const q = b.rHand.getWorldQuaternion(new THREE.Quaternion()); this.weapon.quaternion.copy(q); return; }
      const gd = this.currentPose?.gun || (this.state === 'aim' || this.state === 'fire' ? RIFLE_AIM.gun : RIFLE_HOLD.gun);
      const d = new THREE.Vector3(...gd).normalize().applyQuaternion(this.rig.rootQ);
      if (this.state === 'aim' || this.state === 'fire') { const t = this.game.player.center; t.y = this.game.player.y + 1.3; d.copy(t.sub(rh)).normalize(); }
      this.weapon.position.copy(rh).lerp(lh, 0.35);
      this.weapon.quaternion.setFromUnitVectors(FWD, d);
    }
  }

  shoot() {
    const g = this.game, pl = g.player;
    const m = this.weapon.localToWorld(this.weapon.userData.muzzle.clone());
    const t = pl.center; t.y = pl.y + 1.25 + (Math.random() - 0.5) * 0.25;
    const dir = t.sub(m); dir.z = 0; dir.normalize();
    g.fx.muzzle(m, dir, [1, 0.55, 0.3]);
    g.fx.shell(m.clone(), new THREE.Vector3(-this.facing * 1.5, 2.5, 0.5));
    g.audio.gun(0.7, this.x);
    g.combat.enemyBullet(this, m, dir);
    this.vx -= this.facing * 0.4;
  }

  onEvent(ev) {
    const g = this.game, pl = g.player;
    if (ev.type === 'telegraph') { g.fx.impactFlash(this.weapon.localToWorld(new THREE.Vector3(0, 0.6, 0)), [1, 0.2, 0.1], 0.25); g.audio.telegraph(); }
    if (ev.type === 'slash') g.combat.enemySlash(this, ev);
  }

  damage(dmg, from, hit = {}) {
    const g = this.game;
    if (this.dead) return;
    this.alerted = true;
    if (this.state === 'idle') this.state = 'combat';
    this.hp -= dmg; this.hitFlash = 1;
    this.stagger += hit.stagger ?? dmg * 1.1;
    const dir = hit.dir || new THREE.Vector3(Math.sign(this.x - from.x) || 1, 0.3, 0);
    if (this.hp <= 0) { this.die(dir, hit); return; }
    this.vx = dir.x * (hit.kb || 2) * (this.heavy ? 0.4 : 1);
    if (hit.kb > 5 && !this.heavy) this.vy = 3;
    const stagMax = this.heavy ? 160 : 100;
    if (this.stagger >= stagMax && this.state !== 'staggered' && this.state !== 'down') {
      this.state = 'staggered'; this.stateT = 0; this.action = null; this.stagger = 0; g.audio.stagger();
      g.hud.flashFinisher();
    } else if (this.state !== 'staggered' && this.state !== 'down' && (!this.heavy || hit.heavy)) {
      this.state = 'hurt'; this.play(Math.random() < 0.5 ? HURT : HURT_B, { lock: true });
    }
  }

  trip(by) {
    if (this.heavy || this.state === 'down') return;
    this.tripped = true; this.state = 'down'; this.stateT = 0;
    this.play(KNOCKDOWN, { lock: true });
    this.vx = by.facing * 2; this.game.audio.hit(0.8); this.game.camera.shake(0.15);
    this.game.fx.sparks(this.center, new THREE.Vector3(by.facing, 0.5, 0), 6, [1, 1, 1], 0.4);
    this.game.hud.flashFinisher();
  }

  die(dir, hit = {}) {
    const g = this.game;
    this.dead = true; this.state = 'dead'; this.laser.visible = false;
    const power = hit.kb || 3;
    this.startRagdoll(new THREE.Vector3(dir.x * power * 1.3, 2 + dir.y * power, (Math.random() - 0.5) * 2), { spin: hit.heavy ? 3 : 0 });
    g.onEnemyKilled(this, hit);
    // drop weapon physically
    this.dropped = true;
    g.props?.dropWeapon(this.weapon, new THREE.Vector3(dir.x * 3, 4, (Math.random() - 0.5) * 2));
  }
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const hull = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.38, metalness: 0.85, envMapIntensity: 1.4 });
  hull.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float keyL = max(dot(normalize(vNormal), normalize(vec3(-0.45, 0.55, 0.7))), 0.0);
      float rimF = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * keyL * 0.18 + vec3(1.0, 0.35, 0.25) * rimF * 0.25;`);
  };
  const dark = new THREE.MeshStandardMaterial({ color: 0x121317, roughness: 0.5, metalness: 0.7 });
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.08, 0.04).multiplyScalar(6) });
  const navR = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.05).multiplyScalar(5) });
  const navG = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1, 0.5).multiplyScalar(4) });
  const blur = new THREE.MeshBasicMaterial({ color: 0x8a96a8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.3)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  SHARED = { hull, dark, eye, navR, navG, blur, glowTex: new THREE.CanvasTexture(c) };
  return SHARED;
}

/** Quad-rotor security drone: hovers above the street, keeps its distance and fires telegraphed bursts. */
export class Drone {
  constructor(game, spawn) {
    this.game = game; this.type = 'drone'; this.mech = true; this.heavy = false;
    this.x = spawn.x; this.baseY = spawn.y || 0; this.y = this.baseY + 3.6;
    this.vx = 0; this.vy = 0; this.w = 0.9; this.h = 0.55; this.headLine = 9; // no headshots on a drone
    this.hp = this.maxHp = 45; this.dead = false; this.state = 'idle'; this.stateT = 0; this.facing = -1;
    this.cd = 1.2 + Math.random() * 1.5; this.t = Math.random() * 10; this.hitFlash = 0; this.side = 1;
    const S = shared();
    const v = this.visual = new THREE.Group();
    const tilt = this.tilt = new THREE.Group(); v.add(tilt);
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.2, 0.46, 2, 0.06), S.hull); tilt.add(body);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), S.hull); top.scale.set(1.2, 0.6, 1); top.position.y = 0.08; tilt.add(top);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), S.dark); pod.position.set(0, -0.14, 0.05); tilt.add(pod);
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), S.eye.clone()); this.eye.position.set(0, -0.16, 0.16); tilt.add(this.eye);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 8), S.dark); barrel.rotation.z = Math.PI / 2; barrel.position.set(0.18, -0.2, 0); tilt.add(barrel);
    this.muzzleLocal = new THREE.Vector3(0.36, -0.2, 0);
    this.rotors = [];
    for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.05), S.dark);
      arm.position.set(ax * 0.3, 0.02, az * 0.24); arm.rotation.y = Math.atan2(az * 0.24, ax * 0.3) * -1; tilt.add(arm);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 20), S.dark); ring.rotation.x = Math.PI / 2; ring.position.set(ax * 0.44, 0.06, az * 0.34); tilt.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), S.blur); disc.rotation.x = -Math.PI / 2; disc.position.copy(ring.position); tilt.add(disc);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.008, 0.035), S.dark); blade.position.copy(ring.position); blade.position.y += 0.01; tilt.add(blade);
      this.rotors.push(blade);
      const nav = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), az > 0 ? S.navR : S.navG); nav.position.set(ax * 0.62, 0.06, az * 0.34); tilt.add(nav);
    }
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTex, color: new THREE.Color(1, 0.15, 0.08).multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.glow.scale.setScalar(0.7); this.glow.position.copy(this.eye.position); tilt.add(this.glow);
    v.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    v.scale.setScalar(1.25);
    game.scene.add(v);
    this.weapon = new THREE.Object3D(); // engine bookkeeping parity with soldiers
    this.laser = new THREE.Mesh(new THREE.BoxGeometry(1, 0.006, 0.006).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.03).multiplyScalar(3), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.laser.visible = false; game.scene.add(this.laser);
    this.sync();
  }

  get center() { return new THREE.Vector3(this.x, this.y + this.h / 2, 0); }
  get finishable() { return false; }
  trip() {}
  dispose() { this.game.scene.remove(this.visual, this.laser); }

  muzzle() { this.visual.updateMatrixWorld(true); return this.tilt.localToWorld(this.muzzleLocal.clone()); }

  update(dt) {
    const g = this.game, pl = g.player;
    this.t += dt; this.stateT += dt; this.cd -= dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 8);
    for (const r of this.rotors) r.rotation.y += dt * (this.dead ? 8 : 60);
    if (this.dead) { this.updateDead(dt); return; }
    const dx = pl.x - this.x, adx = Math.abs(dx);
    this.laser.visible = false;
    let tx = this.x, ty = this.baseY + 3.6 + Math.sin(this.t * 1.7) * 0.25;
    if (this.state === 'idle') {
      if (adx < 17 && Math.abs(pl.y - this.y) < 7 && !pl.dead) { this.state = 'combat'; this.stateT = 0; g.audio.alert(); }
    } else {
      // hold a firing position up and to one side of the player; swap sides now and then
      if (this.stateT > 4 + Math.random() * 3 && this.state === 'combat') { this.side = -this.side; this.stateT = 0; }
      const want = Math.sign(this.x - pl.x) || this.side;
      tx = pl.x + want * 6.5 + Math.sin(this.t * 0.9) * 1.2;
      ty = Math.max(pl.y + 3.1, this.baseY + 2.8) + Math.sin(this.t * 2.1) * 0.3;
      // after a volley it sags in close and low to cool down: the window to jump up and cut it out of the air
      if (this.sagT > 0) { this.sagT -= dt; tx = pl.x + want * 2.3; ty = pl.y + 1.35 + Math.sin(this.t * 3) * 0.15; }
      this.facing = Math.sign(dx) || this.facing;
      if (this.state === 'combat' && this.cd <= 0 && adx < 15 && !pl.dead) { this.state = 'charge'; this.stateT = 0; g.audio.telegraph(); }
      if (this.state === 'charge') {
        tx = this.x; ty = this.y;
        this.laser.visible = Math.sin(this.stateT * 50) > -0.4;
        if (this.stateT > 0.6) { this.state = 'fire'; this.stateT = 0; this.shots = 3; this.fireT = 0; }
      }
      if (this.state === 'fire') {
        tx = this.x; ty = this.y;
        this.fireT -= dt;
        if (this.fireT <= 0 && this.shots > 0) { this.shoot(); this.shots--; this.fireT = 0.14; }
        if (this.shots <= 0 && this.fireT < -0.2) { this.state = 'combat'; this.stateT = 0; this.cd = 2.4 + Math.random() * 1.2; this.sagT = 1.6; }
      }
    }
    // sector drones stay inside the sealed arena
    if (this.bounds) tx = THREE.MathUtils.clamp(tx, this.bounds[0] + 1, this.bounds[1] - 1);
    // critically damped spring towards the target point
    const k = 5, c = 2 * Math.sqrt(k) * 1.1;
    this.vx += ((tx - this.x) * k - this.vx * c) * dt;
    this.vy += ((ty - (this.y + 0.3)) * k - this.vy * c) * dt;
    this.vx = THREE.MathUtils.clamp(this.vx, -9, 9);
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.sync();
    const charge = this.state === 'charge' ? 1 + this.stateT * 4 : 1;
    this.eye.material.color.setRGB(1, 0.08, 0.04).multiplyScalar(6 * charge + this.hitFlash * 8);
    this.glow.material.color.setRGB(1, 0.15, 0.08).multiplyScalar(2 * charge);
    this.glow.scale.setScalar(0.7 * (this.state === 'charge' ? 1.6 : 1));
    if (this.laser.visible) {
      const m = this.muzzle(); const t = pl.center; t.y = pl.y + 0.9;
      const d = t.sub(m); const len = Math.min(30, d.length() + 0.5);
      this.laser.position.copy(m); this.laser.scale.x = len; this.laser.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
    }
  }

  sync() {
    const v = this.visual;
    v.position.set(this.x, this.y + this.h / 2, 0);
    // bank into the motion, nose toward the player
    this.tilt.rotation.z = THREE.MathUtils.lerp(this.tilt.rotation.z, -this.vx * 0.06 + (this.dead ? 0 : 0), 0.2);
    this.tilt.rotation.y = THREE.MathUtils.lerp(this.tilt.rotation.y, this.facing > 0 ? 0 : Math.PI, 0.12);
    this.tilt.rotation.x = Math.sin(this.t * 2.3) * 0.05;
  }

  shoot() {
    const g = this.game, pl = g.player;
    const m = this.muzzle();
    const t = pl.center; t.y = pl.y + 0.85 + (Math.random() - 0.5) * 0.3;
    const dir = t.sub(m); dir.z = 0; dir.normalize();
    g.fx.muzzle(m, dir, [1, 0.3, 0.2]);
    g.audio.gun(0.45, this.x);
    g.combat.enemyBullet(this, m, dir);
    this.vx -= dir.x * 0.8; this.vy -= dir.y * 0.8;
  }

  damage(dmg, from, hit = {}) {
    const g = this.game;
    if (this.dead) return;
    if (this.state === 'idle') this.state = 'combat';
    this.hp -= dmg; this.hitFlash = 1;
    const dir = hit.dir || new THREE.Vector3(Math.sign(this.x - from.x) || 1, 0.3, 0);
    this.vx += dir.x * (hit.kb || 2) * 1.2; this.vy += dir.y * (hit.kb || 2) + 1;
    g.fx.sparks(this.center, dir, 10, [1, 0.75, 0.4], 0.8, false);
    if (this.hp <= 0) this.die(dir, hit);
    else if (this.state === 'charge' && (hit.kb || 0) > 3) { this.state = 'combat'; this.cd = 0.8; } // heavy hits break the charge
  }

  die(dir, hit) {
    const g = this.game;
    this.dead = true; this.state = 'dead'; this.laser.visible = false;
    this.vx = dir.x * 4; this.vy = 3 + Math.abs(dir.y) * 2; this.spin = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6);
    g.fx.sparks(this.center, dir, 30, [1, 0.6, 0.25], 1.2);
    g.fx.impactFlash(this.center, [1, 0.55, 0.25], 0.8);
    g.audio.explode?.(0.5);
    g.onEnemyKilled(this, hit);
    this.smokeT = 0;
  }

  updateDead(dt) {
    const g = this.game;
    if (this.exploded) { this.wreckT += dt; if (this.wreckT > 0.05) this.visual.visible = false; return; }
    this.vy -= 16 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    this.tilt.rotation.z += this.spin * dt; this.tilt.rotation.x += this.spin * 0.4 * dt;
    this.visual.position.set(this.x, this.y + this.h / 2, 0);
    this.smokeT -= dt;
    if (this.smokeT <= 0) { this.smokeT = 0.03; g.fx.sparks(this.center, new THREE.Vector3(0, 1, 0), 2, [1, 0.5, 0.2], 0.4, false); }
    const gy = g.level.groundAt(this.x, this.y + 0.5, 0);
    if (this.y <= gy) {
      // crash: fireball, debris, shockwave shake
      this.exploded = true; this.wreckT = 0;
      const p = new THREE.Vector3(this.x, gy + 0.3, 0.2);
      g.fx.impactFlash(p, [1, 0.55, 0.2], 2.2);
      g.fx.sparks(p, new THREE.Vector3(0, 1, 0), 60, [1, 0.55, 0.2], 1.8);
      g.fx.sparks(p, new THREE.Vector3(this.vx > 0 ? 1 : -1, 0.5, 0), 20, [1, 0.85, 0.6], 2.4, false);
      g.camera.shake(0.45); g.audio.explode?.(1);
      // the blast hurts anything standing on top of it
      for (const e of g.enemies) if (e !== this && !e.dead && !e.mech && Math.abs(e.x - this.x) < 2.2 && Math.abs(e.y - gy) < 1.5) e.damage(50, this, { kb: 6, dir: new THREE.Vector3(Math.sign(e.x - this.x) || 1, 0.6, 0), heavy: true, kind: 'blast' });
    }
  }
}

import * as THREE from 'three';
import { Actor } from './actor.js';
import { P, SWORD, MELEE, SHOOT, LAND, ROLL, MANTLE, HURT, LOW_SLASH, PLUNGE } from '../anim/poses.js';
import { makeKatana, makePistol } from './weapons.js';

const RUN = 7.2, ACC = 60, AIR_ACC = 30, JUMP = 10.2, CROUCH_RUN = 2.6;
export const MAX_AMMO = 24;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);

export class Player extends Actor {
  constructor(game) {
    super(game, game.assets.models.xbot, { clipNames: { idle: 'idle', walk: 'walk', run: 'run' } });
    this.restyle();
    this.hp = this.maxHp = 160;
    this.sword = makeKatana(); game.scene.add(this.sword);
    this.pistol = makePistol(game.assets); game.scene.add(this.pistol);
    this.bladeDir = new THREE.Vector3(0, 0.3, 1).normalize();
    this.combo = 0; this.comboT = 0; this.queued = null;
    this.ammo = 12; this.gunT = 0; this.shootCD = 0;
    this.iframes = 0; this.coyote = 0; this.jumpBuf = 0; this.airJumps = 1;
    this.kills = 0; this.comboCount = 0; this.comboTimer = 0;
    this.state = 'move';
    this.scarf = new Scarf(game, this);
    this.coat = new Coat(game, this);
    this.trail = null;
  }

  restyle() {
    // street operative: keep the base albedo, darken and desaturate it toward tactical blacks, add emissive circuitry accents
    for (const m of this.meshes) {
      const joints = /Joints/i.test(m.name);
      const mat = new THREE.MeshPhysicalMaterial({ color: joints ? 0x1a1c22 : 0xb9bec8, roughness: joints ? 0.32 : 0.7, metalness: joints ? 0.55 : 0.05, sheen: joints ? 0 : 0.8, sheenRoughness: 0.45, sheenColor: new THREE.Color(0.22, 0.26, 0.34), clearcoat: joints ? 0.6 : 0, envMapIntensity: 0.9 });
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;')
          .replace('#include <map_fragment>', `#include <map_fragment>
          ${joints ? '' : `
          // tactical suit: quilted panel seams + fabric weave
          vec3 op = vObjP * 0.01;
          float seam = smoothstep(0.012, 0.0, abs(fract(op.y * 9.0) - 0.5) - 0.47) * step(0.9, op.y) * step(op.y, 1.45);
          float weave = sin(op.x * 900.0) * sin(op.y * 900.0) * 0.04;
          diffuseColor.rgb *= (1.0 - seam * 0.55) * (1.0 + weave);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16,0.17,0.2), smoothstep(0.62, 0.5, op.y)); // darker trousers
          `}`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 4.0);
          // character key: a camera-side soft key (view space) so the hero reads against the backlit street
          float keyL = max(dot(normalize(vNormal), normalize(vec3(-0.45, 0.55, 0.7))), 0.0);
          totalEmissiveRadiance += vec3(0.25, 0.7, 1.0) * fres * 0.3 + diffuseColor.rgb * (vec3(0.85, 0.82, 0.78) * keyL * 0.32 + vec3(0.04, 0.045, 0.055));`);
      };
      m.material = mat;
    }
    this.shellMat = this.meshes[0].material;
    const b = this.rig.b;
    const s = 1 / b.head.getWorldScale(new THREE.Vector3()).x;
    // visor band across the eyes
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.95, 1).multiplyScalar(6) }));
    visor.scale.setScalar(s); visor.position.set(0, 0.075 * s, 0.085 * s); b.head.add(visor);
    // back-mounted saya (sheath) and spine glow strip
    const saya = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.95, 8), new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.35, metalness: 0.6 }));
    saya.scale.setScalar(s); saya.position.set(0.05 * s, 0.1 * s, -0.16 * s); saya.rotation.z = 0.75; b.spine2.add(saya);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.3, 0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.95, 1).multiplyScalar(4) }));
    strip.scale.setScalar(s); strip.position.set(0, 0.0, -0.13 * s); b.spine1.add(strip);
  }

  get hurtbox() { const h = this.state === 'slide' ? 0.9 : this.crouch ? 1.05 : this.h; return { x0: this.x - 0.3, x1: this.x + 0.3, y0: this.y, y1: this.y + h }; }

  update(dt, input) {
    const g = this.game;
    this.stateT += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.shootCD = Math.max(0, this.shootCD - dt);
    this.gunT = Math.max(0, this.gunT - dt);
    this.comboTimer -= dt; if (this.comboTimer <= 0) this.comboCount = 0;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    if (this.dead) { this.physics(dt); this.animate(dt); this.ragdoll?.step(dt); this.attach(dt); this.scarf.update(dt); this.coat.update(dt); return; }
    if (this.state === 'finisher') { this.tickAction(dt); this.animate(dt); this.attach(dt); this.scarf.update(dt); this.coat.update(dt); return; }

    const mx = input.axisX;
    const busy = !!this.action && this.action.lock;
    // ---------------- states
    if (this.state === 'hang') {
      this.vx = 0; this.vy = 0; this.noGravity = true;
      this.layer(P.hang, 1);
      if (input.pressed('jump') || (input.axisY > 0.5 && this.stateT > 0.15) || (mx * this.facing > 0.5 && this.stateT > 0.25)) {
        this.state = 'mantle'; this.stateT = 0; const s = this.ledge;
        this.play(MANTLE, { lock: true, onDone: () => {
          this.x = this.facing > 0 ? s.x0 + 0.45 : s.x1 - 0.45; this.y = s.y1; this.state = 'move'; this.noGravity = false; this.mantleOff = null;
        } });
        g.audio.grunt();
      } else if (input.axisY < -0.5 || input.pressed('roll')) { this.state = 'move'; this.noGravity = false; this.ledgeCD = 0.35; }
    } else if (this.state === 'mantle') {
      // move up over the edge during clip
      const s = this.ledge, t = Math.min(1, this.stateT / 0.34);
      const tx = this.facing > 0 ? s.x0 + 0.45 : s.x1 - 0.45;
      this.x = THREE.MathUtils.lerp(this.hangX, tx, THREE.MathUtils.smoothstep(t, 0.35, 1));
      this.y = THREE.MathUtils.lerp(s.y1 - 1.95, s.y1, THREE.MathUtils.smoothstep(t, 0, 0.75));
    } else if (this.state === 'slide') {
      this.h = 0.9;
      this.vx *= Math.exp(-dt * 1.4);
      this.layer(P.slide, Math.min(1, this.stateT / 0.08));
      if (this.onGround && Math.random() < 0.5) g.fx.sparks(new THREE.Vector3(this.x - this.facing * 0.1, this.y + 0.05, 0.1), new THREE.Vector3(-this.facing, 0.5, 0), 1, [0.25, 0.35, 0.5], 0.4, false);
      // slide-kick trips enemies
      for (const e of g.enemies) if (!e.dead && !e.tripped && Math.abs(e.x - (this.x + this.facing * 0.6)) < 0.7 && Math.abs(e.y - this.y) < 1) { e.trip(this); }
      // slide attacks: fire forward, or cut low without breaking the slide
      if (input.pressed('shoot') && this.shootCD <= 0) { this.fire(true); this.slideExt = Math.min(0.35, (this.slideExt || 0) + 0.12); }
      if (input.pressed('sword') && !(this.action && this.action.clip === LOW_SLASH && this.action.t < 0.25)) { this.lowSlash(); this.slideExt = Math.min(0.35, (this.slideExt || 0) + 0.2); this.vx = this.facing * Math.max(Math.abs(this.vx), 7); }
      const blocked = this.blockedAbove();
      if (blocked && Math.abs(this.vx) < 3.5) this.vx = this.facing * 3.5; // crawl out from under low cover
      if ((this.stateT > 0.6 + (this.slideExt || 0) && !blocked) || (Math.abs(this.vx) < 1.2 && !blocked)) { this.state = 'move'; this.h = 1.8; }
      if (input.pressed('jump') && !blocked) { this.state = 'move'; this.h = 1.8; this.vy = JUMP * 0.95; this.vx = this.facing * RUN * 1.25; g.audio.jump(); }
    } else if (this.state === 'roll') {
      this.vx = this.facing * 9.5 * (1 - this.stateT / 0.5);
      if (!this.action) { this.state = 'move'; this.h = 1.8; }
    } else if (this.state === 'move') {
      this.noGravity = false;
      // facing
      if (!busy && Math.abs(mx) > 0.2) this.facing = Math.sign(mx);
      // duck: hold down while (nearly) still on the ground; stays down under low cover
      const wantCrouch = this.onGround && input.held('down') && Math.abs(this.vx) < 3.2;
      this.crouch = wantCrouch || (this.crouch && this.onGround && this.blockedAbove());
      const target = busy ? 0 : mx * (this.crouch ? CROUCH_RUN : RUN);
      const a = this.onGround ? ACC : AIR_ACC;
      this.vx += THREE.MathUtils.clamp(target - this.vx, -a * dt, a * dt);
      if (busy && this.onGround) this.vx *= Math.exp(-dt * 10);
      // jump
      this.coyote = this.onGround ? 0.1 : this.coyote - dt;
      this.jumpBuf = input.pressed('jump') ? 0.12 : this.jumpBuf - dt;
      if (this.onGround) this.airJumps = 1;
      if (this.jumpBuf > 0 && !busy) {
        if (input.axisY < -0.5 && this.onGround && this.ground?.oneWay) { this.dropThrough = 0.25; this.jumpBuf = 0; }
        else if (this.coyote > 0) { this.vy = JUMP; this.coyote = 0; this.jumpBuf = 0; g.audio.jump(); this.jumpFx(); }
        else if (this.airJumps > 0) { this.airJumps--; this.vy = JUMP * 0.9; this.jumpBuf = 0; this.flipT = 0; g.audio.jump(); this.jumpFx(); }
      }
      if (!input.held('jump') && this.vy > 0) this.vy -= 30 * dt; // variable height
      // slide
      if (input.pressed('slide') && this.onGround && (Math.abs(this.vx) > 3 || Math.abs(mx) > 0.5) && !busy) {
        this.crouch = false; this.slideExt = 0;
        this.state = 'slide'; this.stateT = 0; this.h = 0.9; if (Math.abs(mx) > 0.5) this.facing = Math.sign(mx); this.vx = this.facing * Math.max(Math.abs(this.vx) * 1.35, 10); this.action = null; g.audio.slide();
      }
      if (input.pressed('roll') && this.onGround && !busy) {
        this.state = 'roll'; this.stateT = 0; this.iframes = 0.45; this.play(ROLL, { lock: true }); g.audio.roll();
      }
      // ledge grab
      this.ledgeCD = Math.max(0, (this.ledgeCD || 0) - dt);
      if (!this.onGround && this.vy < 2 && !busy && this.ledgeCD <= 0) this.tryLedge();
      // pose layers
      if (!this.onGround) {
        if (this.flipT !== undefined && this.flipT < 0.52) {
          this.flipT += dt;
          const ft = Math.min(1, this.flipT / 0.5);
          // ease in-out rotation: slow take-off, fast tucked middle, open out to spot the landing
          const e = ft < 0.5 ? 4 * ft * ft * ft : 1 - Math.pow(-2 * ft + 2, 3) / 2;
          const tuck = Math.sin(Math.min(1, ft * 1.15) * Math.PI);
          const pose = {};
          for (const k in P.tuck) pose[k] = P.tuck[k].map((v, i) => v * tuck + (P.jumpUp[k] ? P.jumpUp[k][i] : P.fall[k] ? P.fall[k][i] : v) * (1 - tuck));
          pose.hips = { rot: [e * 360, 0, 0], y: 0.35 * tuck };
          this.layer(pose, 1);
        } else this.layer(this.vy > 0 ? P.jumpUp : P.fall, 0.95);
      } else {
        this.flipT = undefined;
        if (this.crouch) {
          const bob = Math.abs(this.vx) > 0.5 ? Math.abs(Math.sin(this.stateT * 11)) * 0.06 : 0;
          this.crouchW = Math.min(1, (this.crouchW || 0) + 0.2);
          this.layer({ ...P.crouch, hips: { ...P.crouch.hips, y: P.crouch.hips.y + bob } }, this.crouchW);
        } else {
          this.crouchW = 0;
          this.layer(this.speedBlend > 0.3 ? P.runGuard : P.guard, this.speedBlend > 0.3 ? 0.65 : 1);
        }
      }
      // landing
      if (this.onGround && !this.wasGround && this.lastVy < -12 && !this.action) { this.play(LAND); g.camera.shake(0.15); g.audio.land(); this.landFx(); }
      // attacks
      this.handleAttacks(input);
    }
    if (this.state !== 'slide' && this.state !== 'roll') this.h = this.crouch ? 1.1 : 1.8;
    if (this.state !== 'move') this.crouch = false;

    this.lastVy = this.vy;
    this.physics(dt);
    this.updateLoco(dt, this.onGround && this.state === 'move' ? this.vx : 0);
    this.tickAction(dt);
    this.animate(dt);
    this.attach(dt);
    this.scarf.update(dt);
    this.coat.update(dt);
  }

  blockedAbove() {
    for (const s of this.game.level.solids) if (!s.oneWay && this.x + 0.3 > s.x0 && this.x - 0.3 < s.x1 && s.y0 < this.y + 1.8 && s.y0 > this.y + 0.5) return true;
    return false;
  }

  tryLedge() {
    for (const s of this.game.level.solids) {
      if (!s.ledge || s.oneWay) continue;
      const edgeX = this.facing > 0 ? s.x0 : s.x1;
      const handX = this.x + this.facing * 0.3;
      if (Math.abs(handX - edgeX) > 0.32) continue;
      const handY = this.y + 2.0;
      if (handY < s.y1 - 0.1 || handY > s.y1 + 0.7) continue;
      // something above the ledge?
      this.state = 'hang'; this.stateT = 0; this.ledge = s; this.action = null;
      this.x = edgeX - this.facing * 0.33; this.hangX = this.x; this.y = s.y1 - 1.95; this.vx = 0; this.vy = 0;
      this.game.audio.grab(); this.game.camera.shake(0.06);
      return true;
    }
    return false;
  }

  handleAttacks(input) {
    const g = this.game;
    const a = this.action;
    const canChain = !a || (a.kind && a.t > a.clip.duration * 0.4);
    const req = input.pressed('sword') ? 'sword' : input.pressed('melee') ? 'melee' : input.pressed('shoot') ? 'shoot' : input.pressed('finish') ? 'finish' : null;
    if (req) this.queued = { req, t: 0.25 };
    if (this.queued) { this.queued.t -= 1 / 60; if (this.queued.t <= 0) this.queued = null; }
    if (!this.queued || !canChain) return;
    const q = this.queued.req;
    if (q === 'finish') { this.queued = null; g.finishers.tryStart(); return; }
    if (q === 'shoot') {
      if (this.shootCD > 0) return;
      this.queued = null; this.fire(); return;
    }
    this.queued = null;
    const list = q === 'sword' ? SWORD : MELEE;
    if (a && a.kind === q) this.combo = (this.combo + 1) % list.length; else this.combo = 0;
    if (this.comboT <= 0 && (!a || a.kind !== q)) this.combo = 0;
    let clip = list[this.combo];
    if (q === 'sword' && this.crouch) { this.lowSlash(); return; }
    // airborne: slash a drone in reach (with a little hang time to juggle it), otherwise plunge
    const airT = !this.onGround && this.game.enemies.find((e) => e.mech && !e.dead && Math.abs(e.x - this.x) < 3.2 && e.y + e.h > this.y + 0.3 && e.y < this.y + 3.2);
    if (q === 'sword' && airT) { clip = SWORD[this.combo % 2]; this.vy = Math.max(this.vy, 2.5); this.facing = Math.sign(airT.x - this.x) || this.facing; }
    else if (q === 'sword' && !this.onGround) { clip = PLUNGE; this.vy = Math.min(this.vy, -4); this.plunge = true; }
    // auto-face nearest enemy in front/behind
    const tgt = this.nearestEnemy(3.5);
    if (tgt && !this.game.input.axisX) this.facing = Math.sign(tgt.x - this.x) || this.facing;
    this.play(clip, { kind: q, lock: true, speed: 1.0 });
    this.comboT = 0.6;
    this.vx = this.facing * (q === 'sword' ? 4.5 : 3.5);
    g.audio.swing(q === 'sword' ? 1 : 0.6);
    if (q === 'sword') {
      if (this.trail) this.trail.active = false;
      const tr = g.fx.trail(() => (this.action && this.action.clip === clip ? this.bladePoints() : null), this.sword.userData.glow);
      this.trail = tr;
    }
  }

  lowSlash() {
    const g = this.game;
    const tgt = this.nearestEnemy(3.5);
    if (tgt && this.state !== 'slide' && !g.input.axisX) this.facing = Math.sign(tgt.x - this.x) || this.facing;
    this.play(LOW_SLASH, { kind: 'sword', lock: this.state !== 'slide' });
    g.audio.swing(1);
    if (this.trail) this.trail.active = false;
    this.trail = g.fx.trail(() => (this.action && this.action.clip === LOW_SLASH ? this.bladePoints() : null), this.sword.userData.glow);
  }

  nearestEnemy(range) {
    let best = null, bd = range;
    for (const e of this.game.enemies) { if (e.dead) continue; const d = Math.abs(e.x - this.x) + Math.abs(e.y - this.y) * 2; if (d < bd) { bd = d; best = e; } }
    return best;
  }

  onEvent(ev) {
    if (ev.type === 'hit') this.game.combat.playerHit(this, ev);
  }

  fire(keepFacing = false) {
    const g = this.game;
    if (this.ammo <= 0) { g.audio.click(); this.shootCD = 0.3; g.hud.popup('NO AMMO', '#ff6a50'); return; }
    this.ammo--; this.shootCD = 0.16; this.gunT = 0.9;
    let tgt = this.nearestEnemy(22);
    if (tgt && keepFacing && Math.sign(tgt.x - this.x) !== this.facing) tgt = null;
    if (tgt) this.facing = Math.sign(tgt.x - this.x) || this.facing;
    this.play(SHOOT, { kind: 'shoot', lock: false });
    // compute muzzle after pose: approximate from shoulder height
    this.animate(0);
    this.attach(0);
    const muzzle = this.pistol.localToWorld(this.pistol.userData.muzzle.clone());
    const dir = new THREE.Vector3(this.facing, 0, 0);
    if (tgt) { const c = tgt.center; c.y = Math.max(c.y + 0.3, tgt.y + 1.2); dir.subVectors(c, muzzle); dir.z = 0; dir.normalize(); }
    g.fx.muzzle(muzzle, dir, [1, 0.75, 0.4]);
    g.fx.shell(muzzle.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3(-this.facing * (1 + Math.random()), 2.5 + Math.random(), (Math.random() - 0.5)));
    g.audio.gun(1);
    g.camera.shake(0.12); g.camera.kick(-this.facing * 0.1);
    g.combat.playerShot(muzzle, dir);
  }

  bladePoints() {
    const s = this.sword;
    const a = s.localToWorld(new THREE.Vector3(0, 0.25, 0));
    const b = s.localToWorld(new THREE.Vector3(0, s.userData.length, 0));
    return [a, b];
  }

  attach(dt) {
    const hand = this.rig.b.rHand;
    hand.updateWorldMatrix(true, false);
    const hp = hand.getWorldPosition(_v);
    const target = this.currentPose?.blade || (this.state === 'slide' ? P.slide.blade : this.state === 'hang' || this.state === 'mantle' ? P.hang.blade : this.onGround ? (this.speedBlend > 0.3 ? P.runGuard.blade : P.guard.blade) : P.fall.blade);
    const tw = _v2.set(target[0], target[1], target[2]).normalize().applyQuaternion(this.rig.rootQ);
    if (this.ragdoll) { hand.getWorldQuaternion(_q); tw.set(0, 1, 0).applyQuaternion(_q); }
    this.bladeDir.lerp(tw, dt > 0 ? Math.min(1, dt * 30) : 1).normalize();
    // offset grip into the palm
    const fwd = new THREE.Vector3(0, 0, 0.0); hand.getWorldQuaternion(_q);
    this.sword.position.copy(hp).add(new THREE.Vector3(0, -0.02, 0).applyQuaternion(_q)).addScaledVector(this.bladeDir, 0.05);
    this.sword.quaternion.setFromUnitVectors(UP, this.bladeDir);
    // edge faces travel direction: roll around blade axis so +X points along facing
    const side = new THREE.Vector3(this.facing, 0, 0); side.addScaledVector(this.bladeDir, -side.dot(this.bladeDir));
    if (side.lengthSq() > 1e-4) {
      side.normalize();
      const curX = new THREE.Vector3(1, 0, 0).applyQuaternion(this.sword.quaternion);
      const ang = Math.atan2(new THREE.Vector3().crossVectors(curX, side).dot(this.bladeDir), curX.dot(side));
      this.sword.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.bladeDir, ang));
    }
    this.edgeHeat = Math.max((this.edgeHeat || 0) - dt * 3, this.action?.kind === 'sword' ? 1 : 0);
    this.sword.userData.edgeMat.color.copy(this.sword.userData.glow).multiplyScalar(2.2 + this.edgeHeat * 7);
    // pistol: in left hand while shooting, else holstered at left thigh
    if (this.gunT > 0 || this.action?.kind === 'shoot') {
      const lh = this.rig.b.lHand.getWorldPosition(new THREE.Vector3());
      const gd = this.currentPose?.gun || [0, 0, 1];
      const d = new THREE.Vector3(gd[0], gd[1], gd[2]).normalize().applyQuaternion(this.rig.rootQ);
      this.pistol.position.copy(lh).add(new THREE.Vector3(0, -0.03, 0));
      this.pistol.quaternion.setFromUnitVectors(FWD, d);
    } else {
      const th = this.rig.b.lLeg; th.updateWorldMatrix(true, false);
      const p = th.localToWorld(new THREE.Vector3(0, 0, 0)); const knee = this.rig.b.lShin.getWorldPosition(new THREE.Vector3());
      p.lerp(knee, 0.35); p.add(new THREE.Vector3(0, 0, 0.12).applyQuaternion(this.rig.rootQ));
      this.pistol.position.copy(p);
      const down = knee.sub(th.getWorldPosition(new THREE.Vector3())).normalize();
      this.pistol.quaternion.setFromUnitVectors(FWD, down);
    }
  }

  jumpFx() { const fx = this.game.fx; for (let i = 0; i < 12; i++) fx.blood.spawn(this.x, this.y + 0.05, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5), { life: 0.5, size: 0.015, color: [0.35, 0.4, 0.5], drag: 1, grav: 10, kind: 2 }); }
  landFx() { const fx = this.game.fx; for (let i = 0; i < 24; i++) { const a = Math.random() * Math.PI; fx.blood.spawn(this.x, this.y + 0.05, (Math.random() - 0.5) * 0.4, Math.cos(a) * 3.5, Math.sin(a) * 2.2, (Math.random() - 0.5) * 2, { life: 0.6, size: 0.014, color: [0.3, 0.35, 0.45], drag: 1, grav: 12, kind: 2 }); } }

  damage(amount, from, opts = {}) {
    const g = this.game;
    if (this.dead || this.iframes > 0 || this.state === 'finisher') return false;
    this.hp -= amount; this.hitFlash = 1; this.iframes = 0.35;
    g.style?.hurt();
    g.camera.shake(0.3); g.post.params.hurt = Math.min(1, g.post.params.hurt + 0.5);
    g.audio.hurt();
    const dir = new THREE.Vector3(Math.sign(this.x - from.x) || 1, 0.4, 0);
    g.fx.bloodBurst(this.center, dir, 0.4);
    g.fx.sparks(this.center, dir, 10, [0.5, 0.9, 1], 0.6, false);
    if (this.state === 'hang' || this.state === 'mantle') { this.state = 'move'; this.noGravity = false; }
    if (this.hp <= 0) { this.die(dir); return true; }
    this.vx = dir.x * 4; if (this.state === 'move') this.play(HURT, { lock: true });
    return true;
  }

  die(dir) {
    this.dead = true; this.state = 'dead';
    this.startRagdoll(new THREE.Vector3(dir.x * 5, 4, 0));
    this.game.onPlayerDeath();
  }
}

/** Verlet ribbon scarf pinned to the neck: secondary motion that sells speed. */
class Scarf {
  constructor(game, owner) {
    this.owner = owner; this.N = 14; this.seg = 0.075;
    this.p = []; this.o = [];
    for (let i = 0; i < this.N; i++) { this.p.push(new THREE.Vector3()); this.o.push(new THREE.Vector3()); }
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 2 * 3);
    const idx = []; for (let i = 0; i < this.N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const uv = new Float32Array(this.N * 4); for (let i = 0; i < this.N; i++) uv.set([i / (this.N - 1), 0, i / (this.N - 1), 1], i * 4);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo = geo;
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xb3121c, roughness: 0.75, side: THREE.DoubleSide, emissive: 0x200003 }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    game.scene.add(this.mesh);
    this.init = false;
  }
  update(dt) {
    const b = this.owner.rig.b;
    const anchor = b.neck.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.02, 0).applyQuaternion(this.owner.rig.rootQ));
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(this.owner.rig.rootQ);
    anchor.addScaledVector(back, 0.08);
    if (!this.init) { for (let i = 0; i < this.N; i++) { this.p[i].copy(anchor).addScaledVector(back, i * this.seg); this.o[i].copy(this.p[i]); } this.init = true; }
    const t = performance.now() / 1000;
    const steps = 2, h = Math.min(dt, 1 / 30) / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < this.N; i++) {
        const p = this.p[i], o = this.o[i];
        const v = p.clone().sub(o).multiplyScalar(0.96);
        o.copy(p);
        p.add(v); p.y -= 9.8 * h * h * 0.6;
        // wind + flutter
        p.x += (-0.6 + Math.sin(t * 7 + i * 0.7) * 0.4) * h * h * 8; p.z += Math.sin(t * 11 + i) * h * h * 6;
      }
      this.p[0].copy(anchor);
      for (let it = 0; it < 4; it++) for (let i = 1; i < this.N; i++) {
        const a = this.p[i - 1], c = this.p[i]; const d = c.clone().sub(a); const l = d.length() || 1e-5;
        c.copy(a).addScaledVector(d, this.seg / l);
        if (c.y < 0.02) c.y = 0.02;
      }
    }
    for (let i = 0; i < this.N; i++) {
      const w = 0.07 * (1 - i / this.N * 0.5);
      const p = this.p[i];
      const nxt = this.p[Math.min(i + 1, this.N - 1)], prv = this.p[Math.max(i - 1, 0)];
      const tan = nxt.clone().sub(prv).normalize();
      const side = new THREE.Vector3(0, 0, 1).cross(tan).normalize().multiplyScalar(w * 0.5);
      if (side.lengthSq() < 1e-6) side.set(0, w * 0.5, 0);
      const twist = new THREE.Vector3(0, 0, w * 0.35 * Math.sin(i * 0.6 + t * 5));
      this.pos.set([p.x - side.x + twist.x, p.y - side.y, p.z - side.z + twist.z], i * 6);
      this.pos.set([p.x + side.x - twist.x, p.y + side.y, p.z + side.z - twist.z], i * 6 + 3);
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}

/** Long coat skirt: a verlet cloth grid pinned around the hips, colliding with the legs. */
class Coat {
  constructor(game, owner) {
    this.owner = owner;
    const C = this.C = 13, R = this.R = 8;
    this.segV = 0.092;
    this.p = []; this.o = [];
    for (let i = 0; i < C * R; i++) { this.p.push(new THREE.Vector3()); this.o.push(new THREE.Vector3()); }
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(C * R * 3);
    const uv = new Float32Array(C * R * 2), idx = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      uv.set([c / (C - 1), 1 - r / (R - 1)], (r * C + c) * 2);
      if (r < R - 1 && c < C - 1) { const a = r * C + c; idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
    }
    geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo = geo;
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x9da3ad, roughness: 0.7, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.4, 0.45, 0.55), side: THREE.DoubleSide, envMapIntensity: 1.0, emissive: 0x08090b });
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float hem = smoothstep(0.06, 0.0, vUv2c.y);
        float seamC = smoothstep(0.015, 0.0, abs(fract(vUv2c.x * 4.0) - 0.5) - 0.48);
        diffuseColor.rgb *= (1.0 - seamC * 0.5) * (1.0 + hem * 0.6);`)
        .replace('#include <common>', '#include <common>\nvarying vec2 vUv2c;');
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2c;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv2c = uv;');
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    game.scene.add(this.mesh);
    this.init = false; this.restH = [];
  }
  pin(c, out) {
    const rig = this.owner.rig, b = rig.b;
    const a = THREE.MathUtils.lerp(-2.25, 2.25, c / (this.C - 1));
    b.hips.getWorldPosition(out);
    _v.set(Math.sin(a) * 0.2, 0.06, -Math.cos(a) * 0.16).applyQuaternion(rig.rootQ);
    return out.add(_v);
  }
  update(dt) {
    const { C, R } = this, rig = this.owner.rig, b = rig.b;
    const pins = []; for (let c = 0; c < C; c++) pins.push(this.pin(c, new THREE.Vector3()));
    const down = new THREE.Vector3(0, -1, 0);
    if (!this.init) {
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; this.p[i].copy(pins[c]).addScaledVector(down, r * this.segV); this.o[i].copy(this.p[i]); }
      const base = pins[0].distanceTo(pins[1]);
      for (let r = 0; r < R; r++) this.restH.push(base * (1 + r * 0.07));
      this.init = true;
    }
    // leg capsules for collision
    const caps = [];
    for (const [a, c2] of [['lLeg', 'lShin'], ['lShin', 'lFoot'], ['rLeg', 'rShin'], ['rShin', 'rFoot']]) caps.push([b[a].getWorldPosition(new THREE.Vector3()), b[c2].getWorldPosition(new THREE.Vector3())]);
    const t = performance.now() / 1000;
    const vx = this.owner.vx || 0;
    const steps = 3, h = Math.min(dt, 1 / 30) / steps;
    const seg = new THREE.Vector3(), cp = new THREE.Vector3(), d = new THREE.Vector3();
    for (let s = 0; s < steps; s++) {
      for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
        const i = r * C + c, p = this.p[i], o = this.o[i];
        d.copy(p).sub(o).multiplyScalar(0.965); o.copy(p); p.add(d);
        p.y -= 9.8 * h * h;
        const k = r / R;
        p.x += (-vx * 0.9 + Math.sin(t * 6 + c * 0.6 + r) * 0.8) * h * h * 6 * k;
        p.z += Math.sin(t * 9 + c) * h * h * 3 * k;
      }
      for (let c = 0; c < C; c++) this.p[c].copy(pins[c]);
      for (let it = 0; it < 5; it++) {
        for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
          const a = this.p[(r - 1) * C + c], q = this.p[r * C + c];
          d.copy(q).sub(a); const l = d.length() || 1e-5; q.copy(a).addScaledVector(d, this.segV / l);
        }
        for (let r = 1; r < R; r++) for (let c = 1; c < C; c++) {
          const a = this.p[r * C + c - 1], q = this.p[r * C + c];
          d.copy(q).sub(a); const l = d.length() || 1e-5; const diff = (l - this.restH[r]) / l * 0.5;
          a.addScaledVector(d, diff); q.addScaledVector(d, -diff);
        }
        for (let i = C; i < C * R; i++) {
          const p = this.p[i];
          for (const [a, e] of caps) {
            seg.copy(e).sub(a); const L2 = seg.lengthSq() || 1e-6;
            const tt = THREE.MathUtils.clamp(cp.copy(p).sub(a).dot(seg) / L2, 0, 1);
            cp.copy(a).addScaledVector(seg, tt); d.copy(p).sub(cp); const dl = d.length();
            if (dl < 0.12) p.copy(cp).addScaledVector(dl > 1e-5 ? d.divideScalar(dl) : _v.set(0, 0, -1).applyQuaternion(rig.rootQ), 0.12);
          }
          if (p.y < 0.03) p.y = 0.03;
        }
      }
    }
    for (let i = 0; i < C * R; i++) this.pos.set([this.p[i].x, this.p[i].y, this.p[i].z], i * 3);
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}

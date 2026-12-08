import * as THREE from 'three';
import { MAX_AMMO } from '../actors/player.js';

/**
 * Ammo clips and med-injectors dropped by enemies. They pop out, bounce, idle with a pulsing glow
 * and get pulled in when the player is close.
 */
export class Pickups {
  constructor(game) {
    this.game = game; this.list = [];
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.4, metalness: 0.8 });
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.62, 0.2).multiplyScalar(5) });
    const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1, 0.75).multiplyScalar(5) });
    const white = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.35, metalness: 0.2 });
    // ammo: a pistol magazine with a lit round counter
    const ammo = new THREE.Group();
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.06), dark); mag.rotation.z = 0.12; ammo.add(mag);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.065), amber); strip.position.set(0.03, 0, 0); strip.rotation.z = 0.12; ammo.add(strip);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.08), dark); base.position.y = -0.14; ammo.add(base);
    // health: a med injector
    const med = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10), white); med.add(body);
    const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), cyan); vial.position.y = 0.02; med.add(vial);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), dark); cap.position.y = 0.15; med.add(cap);
    this.proto = { ammo, med };
    this.glowCol = { ammo: new THREE.Color(1, 0.6, 0.2), med: new THREE.Color(0.3, 1, 0.75) };
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64); this.glowTex = new THREE.CanvasTexture(c);
  }

  spawn(kind, pos, vel = new THREE.Vector3((Math.random() - 0.5) * 3, 5 + Math.random() * 2, 0)) {
    const o = this.proto[kind].clone(); o.position.copy(pos); o.position.z = 0.3;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: this.glowCol[kind].clone().multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.setScalar(0.9); o.add(glow);
    this.game.scene.add(o);
    this.list.push({ kind, o, glow, v: vel.clone(), t: 0, rest: false, spin: (Math.random() - 0.5) * 12 });
  }

  clear() { for (const p of this.list) this.game.scene.remove(p.o); this.list = []; }

  update(dt) {
    const g = this.game, pl = g.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i], o = p.o;
      p.t += dt;
      const target = new THREE.Vector3(pl.x, pl.y + 0.9, 0.3);
      const d = target.clone().sub(o.position), dist = d.length();
      const want = p.kind === 'ammo' ? pl.ammo < MAX_AMMO : pl.hp < pl.maxHp;
      if (!pl.dead && want && p.t > 0.45 && dist < 2.4) {
        // magnet
        p.rest = false; p.v.lerp(d.normalize().multiplyScalar(14), Math.min(1, dt * 10));
        o.position.addScaledVector(p.v, dt);
        if (dist < 0.55) { this.collect(p); g.scene.remove(o); this.list.splice(i, 1); continue; }
      } else if (!p.rest) {
        p.v.y -= 18 * dt; o.position.addScaledVector(p.v, dt); o.rotation.z += p.spin * dt;
        const gy = g.level.groundAt(o.position.x, o.position.y + 0.3, 0) + 0.16;
        if (o.position.y < gy) {
          o.position.y = gy;
          if (Math.abs(p.v.y) > 2) g.audio.shell();
          p.v.y *= -0.35; p.v.x *= 0.55; p.spin *= 0.5;
          if (Math.abs(p.v.y) < 0.6) { p.rest = true; p.restY = gy; }
        }
      } else {
        // idle: hover, turn and pulse
        o.position.y = p.restY + 0.12 + Math.sin(p.t * 3) * 0.05; o.rotation.y += dt * 2.2; o.rotation.z *= 0.9;
      }
      const pulse = 0.7 + 0.3 * Math.sin(p.t * 6);
      p.glow.material.opacity = pulse * (p.t > 22 ? (Math.sin(p.t * 20) > 0 ? 1 : 0.2) : 1);
      if (p.t > 26) { g.scene.remove(o); this.list.splice(i, 1); }
    }
  }

  collect(p) {
    const g = this.game, pl = g.player;
    if (p.kind === 'ammo') {
      const n = Math.min(MAX_AMMO - pl.ammo, 6);
      pl.ammo += n; g.hud.popup(`+${n} RNDS`, '#ffb060');
    } else {
      const n = Math.min(pl.maxHp - pl.hp, 35);
      pl.hp += n; g.hud.popup(`+${Math.round(n)} INTEGRITY`, '#5fffc0');
    }
    g.fx.sparks(p.o.position, new THREE.Vector3(0, 1, 0), 8, p.kind === 'ammo' ? [1, 0.6, 0.2] : [0.3, 1, 0.75], 0.5, false);
    g.audio.pickup?.();
  }
}

import * as THREE from 'three';

export class Combat {
  constructor(game) { this.game = game; this.bullets = []; }

  playerHit(pl, ev) {
    const g = this.game;
    let any = false;
    for (const e of g.enemies) {
      if (e.dead || e.state === 'finisher') continue;
      const dx = e.x - pl.x, dy = (e.y + (e.mech ? e.h / 2 : 0.9)) - (pl.y + 0.9);
      if (dx * pl.facing < -0.4 || Math.abs(dx) > ev.reach + e.w * 0.5 || Math.abs(dy) > 1.5) continue;
      any = true;
      const dir = new THREE.Vector3(ev.dir[0] * pl.facing, ev.dir[1], 0).normalize();
      const hitPos = e.center.clone(); hitPos.y = e.y + (ev.dir[1] < -0.1 ? 1.25 : 1.15); hitPos.x -= pl.facing * 0.1; hitPos.z = 0.15;
      const dmg = ev.dmg * (e.state === 'staggered' || e.state === 'down' ? 1.5 : 1);
      e.damage(dmg, pl, { kb: ev.kb, dir, heavy: ev.heavy, stagger: ev.stagger ?? ev.dmg * 1.2, blunt: ev.blunt, kind: ev.blunt ? 'blunt' : 'slash' });
      if (e.mech) {
        g.fx.sparks(hitPos, dir, 26, [1, 0.75, 0.4], 1.1);
        g.fx.impactFlash(hitPos, [1, 0.8, 0.5], 0.4);
        g.audio.clang();
      } else if (ev.blunt) {
        g.fx.impactFlash(hitPos, [1, 0.95, 0.85], 0.35);
        g.fx.bloodBurst(hitPos, dir, 0.25, { speed: 0.6 });
        g.audio.punch(ev.heavy);
      } else {
        g.fx.bloodBurst(hitPos, dir, ev.heavy ? 1.6 : 1.0);
        g.fx.impactFlash(hitPos, [0.6, 0.95, 1], 0.3);
        g.fx.sparks(hitPos, dir, 6, [0.5, 0.9, 1], 0.6);
        if (Math.random() < 0.5) g.fx.gibs(hitPos, dir, ev.heavy ? 3 : 1);
        g.audio.slice(ev.heavy);
      }
      g.hitstop(ev.heavy ? 0.11 : 0.065);
      g.camera.shake(ev.heavy ? 0.35 : 0.18); g.camera.kick(pl.facing * 0.08);
      g.registerHit(ev.heavy ? 5 : 3);
    }
    // slashes also cut bullets out of the air
    if (!ev.blunt) for (const b of this.bullets) {
      if (b.owner === pl) continue;
      const dx = b.pos.x - pl.x;
      if (dx * pl.facing > -0.3 && Math.abs(dx) < ev.reach + 0.5 && Math.abs(b.pos.y - (pl.y + 1.2)) < 1.2) this.deflect(b);
    }
    if (!any) g.audio.whoosh?.();
  }

  playerShot(muzzle, dir) {
    const g = this.game;
    let best = null, bestT = 30;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const t = (e.x - muzzle.x) / (dir.x || 1e-5);
      if (t < 0 || t > bestT) continue;
      const y = muzzle.y + dir.y * t;
      if (y < e.y - 0.1 || y > e.y + e.h + 0.1) continue;
      bestT = t; best = { e, y };
    }
    // walls
    for (const s of g.level.solids) {
      if (s.oneWay) continue;
      const edge = dir.x > 0 ? s.x0 : s.x1; const t = (edge - muzzle.x) / (dir.x || 1e-5);
      if (t < 0 || t > bestT) continue;
      const y = muzzle.y + dir.y * t; if (y < s.y0 || y > s.y1) continue;
      bestT = t; best = { wall: s, y };
    }
    const end = muzzle.clone().addScaledVector(dir, bestT);
    g.fx.tracer(muzzle, end);
    if (!best) return;
    if (best.wall) { g.fx.sparks(end, new THREE.Vector3(-dir.x, 0.3, 0), 14); g.audio.ricochet(); return; }
    const e = best.e;
    const head = best.y > e.y + e.h * (e.headLine ?? 0.84);
    // damage falloff: full within ~6 m, down to 30% past ~19 m. Shooting from afar is a poor trade; close the distance.
    const range = Math.abs(e.x - muzzle.x);
    const fall = THREE.MathUtils.clamp(1 - (range - 6) / 13, 0.3, 1);
    end.z = 0.1;
    if (e.mech) { g.fx.sparks(end, dir.clone().negate().setY(0.4), 16, [1, 0.8, 0.45], 1); }
    else {
      g.fx.bloodBurst(end, dir, head ? 1.8 : 1.0, { speed: 1.3 });
      g.fx.bloodBurst(end, dir.clone().negate().add(new THREE.Vector3(0, 0.3, 0)), 0.25, { speed: 0.5 });
      if (head) g.fx.gibs(end, dir, 3);
    }
    g.fx.impactFlash(end, [1, 0.6, 0.4], 0.2);
    e.damage((head ? 120 : 34) * fall, g.player, { kb: (head ? 6 : 3.5) * fall, dir: dir.clone().setY(0.3), stagger: 30 * fall, heavy: head && fall > 0.7, kind: head ? 'headshot' : 'shot', range });
    if (fall < 0.6 && !e.dead) g.hud.hitmark?.('far');
    g.audio.bulletHit(head);
    g.hitstop(head ? 0.12 : 0.04);
    if (head && e.dead) { g.gore.headPop(e, dir); g.slowmo(0.25, 0.5); }
    g.registerHit();
  }

  enemyBullet(owner, pos, dir) {
    const g = this.game;
    const m = new THREE.Mesh(g.fx.tracerGeo, g.fx.tracerMat);
    m.scale.x = 1.6; m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    g.scene.add(m);
    this.bullets.push({ pos: pos.clone(), vel: dir.clone().multiplyScalar(owner.heavy ? 40 : 34), owner, life: 1.2, mesh: m });
  }

  deflect(b) {
    const g = this.game;
    const target = b.owner.dead ? null : b.owner;
    const dir = target ? target.center.sub(b.pos).normalize() : b.vel.clone().negate().normalize();
    b.vel.copy(dir).multiplyScalar(60); b.owner = g.player; b.life = 1;
    b.mesh.material = g.fx.deflectMat || (g.fx.deflectMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.95, 1).multiplyScalar(16), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    g.fx.sparks(b.pos, dir, 24, [0.6, 0.95, 1], 1.2);
    g.fx.impactFlash(b.pos, [0.6, 0.95, 1], 0.5);
    g.audio.deflect();
    g.style.add(14, 'deflect');
    g.hitstop(0.08); g.slowmo(0.35, 0.25);
  }

  enemySlash(e, ev) {
    const g = this.game, pl = g.player;
    const dx = pl.x - e.x;
    if (dx * e.facing < -0.2 || Math.abs(dx) > ev.reach || Math.abs(pl.y - e.y) > 1.3 || pl.dead) return;
    // parry: player mid sword swing facing the attacker
    const a = pl.action;
    if (a && a.kind === 'sword' && a.t < 0.3 && pl.facing === -e.facing) {
      const p = pl.center.lerp(e.center, 0.5); p.y += 0.25;
      g.fx.sparks(p, new THREE.Vector3(0, 1, 0), 50, [1, 0.8, 0.5], 1.3);
      g.fx.impactFlash(p, [1, 0.9, 0.7], 0.8);
      g.audio.clang();
      e.stagger += 120; e.damage(4, pl, { kb: 4, stagger: 100 });
      pl.vx = -pl.facing * 3;
      g.hitstop(0.14); g.slowmo(0.3, 0.35); g.camera.shake(0.4);
      g.hud.popup('PARRY', '#7fe9ff'); g.style.add(18, 'parry');
      return;
    }
    if (pl.state === 'slide' || pl.iframes > 0) return;
    pl.damage(ev.dmg, e);
  }

  update(dt) {
    const g = this.game, pl = g.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const prev = b.pos.clone();
      b.pos.addScaledVector(b.vel, dt); b.life -= dt;
      b.mesh.position.copy(b.pos); b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.vel.clone().normalize().negate());
      let kill = b.life <= 0;
      if (!kill && b.owner !== pl && !pl.dead) {
        const hb = pl.hurtbox;
        const minx = Math.min(prev.x, b.pos.x), maxx = Math.max(prev.x, b.pos.x);
        if (maxx > hb.x0 && minx < hb.x1 && b.pos.y > hb.y0 && b.pos.y < hb.y1) {
          const a = pl.action;
          if (a && a.kind === 'sword' && a.t < 0.32 && Math.sign(b.owner.x - pl.x) === pl.facing) { this.deflect(b); continue; }
          if (pl.iframes > 0) { /* dodge through */ }
          else { pl.damage(b.owner.heavy ? 12 : 9, b.owner); kill = true; }
        }
      }
      if (!kill && b.owner === pl) {
        for (const e of g.enemies) {
          if (e.dead) continue;
          if (Math.abs(b.pos.x - e.x) < 0.45 && b.pos.y > e.y && b.pos.y < e.y + e.h) {
            const d = b.vel.clone().normalize();
            if (e.mech) g.fx.sparks(b.pos, d, 20, [1, 0.75, 0.4], 1); else g.fx.bloodBurst(b.pos, d, 1.2);
            e.damage(60, pl, { kb: 5, dir: d, stagger: 60, heavy: true, kind: 'deflect' });
            g.audio.bulletHit(true); kill = true; break;
          }
        }
      }
      if (!kill) for (const s of g.level.solids) {
        if (s.oneWay) continue;
        if (b.pos.x > s.x0 && b.pos.x < s.x1 && b.pos.y > s.y0 && b.pos.y < s.y1) { g.fx.sparks(b.pos, b.vel.clone().normalize().negate(), 10); kill = true; break; }
      }
      if (!kill && b.pos.y < 0) { g.fx.sparks(b.pos, new THREE.Vector3(0, 1, 0), 8); kill = true; }
      if (kill) { g.scene.remove(b.mesh); this.bullets.splice(i, 1); }
    }
  }
}

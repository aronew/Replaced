/** Autopilot used for attract mode and automated captures: runs the level and fights. */
export class Bot {
  constructor(game) { this.g = game; this.t = 0; this.jumpHold = 0; this.atkT = 0; this.mode = 0; }
  update(dt) {
    const g = this.g, p = g.player, I = g.input;
    this.t += dt; I.virtual.clear(); I.virtualAxis = 0;
    if (!g.started || p.dead) return;
    const ahead = g.enemies.filter((e) => !e.dead && Math.abs(e.y - p.y) < 2.5).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    let ax = 1;
    if (g.finishers.candidate() && !g.finishers.active) { I.virtual.add('finish'); }
    if (ahead) {
      const d = ahead.x - p.x, ad = Math.abs(d);
      const obstacle = g.level.solids.some((s) => !s.oneWay && s.x1 > Math.min(p.x, ahead.x) && s.x0 < Math.max(p.x, ahead.x) && s.y0 <= p.y + 1.6 && s.y1 > p.y + 0.3);
      if (obstacle) ax = Math.sign(d) || 1; else if (ad < 1.6) ax = 0; else if (ad < 12) ax = Math.sign(d);
      if (ad < 2.4 && !obstacle) {
        this.atkT -= dt;
        if (this.atkT <= 0) { const r = Math.random(); I.virtual.add(r < 0.6 ? 'sword' : 'melee'); this.atkT = 0.12; }
      } else if (ad < 14 && ahead.type !== 'blade' && p.ammo > 4 && Math.random() < 0.02) I.virtual.add('shoot');
      if (ad > 3 && ad < 5 && p.onGround && Math.random() < 0.02) I.virtual.add('slide');
    }
    // drones: shoot them down when one is close overhead
    const drone = g.enemies.find((e) => e.mech && !e.dead && Math.abs(e.x - p.x) < 11);
    if (drone && p.ammo > 0 && Math.random() < 0.06) I.virtual.add('shoot');
    if (drone && !ahead) { const d = drone.x - p.x; ax = Math.abs(d) > 2 ? Math.sign(d) : 0; }
    if (drone && Math.abs(drone.x - p.x) < 3.5 && drone.y - p.y < 3.2) {
      if (p.onGround && Math.random() < 0.1) this.jumpHold = 0.35;
      else if (!p.onGround && p.vy < 2) I.virtual.add('sword');
    }
    // traversal
    const front = g.level.solids.find((s) => !s.oneWay && s.x0 > p.x && s.x0 - p.x < 1.4 && s.y1 > p.y + 0.3 && s.y0 <= p.y + 0.2);
    const gate = g.level.solids.find((s) => !s.oneWay && s.x0 > p.x && s.x0 - p.x < 2.6 && s.y0 > p.y + 0.8 && s.y0 < p.y + 1.7);
    if (gate && p.state === 'move' && p.onGround) { I.virtual.add('slide'); this.jumpHold = 0; }
    else if (front && p.state === 'move') { if (front.y0 > p.y + 0.8) I.virtual.add('slide'); else this.jumpHold = 0.35; }
    if (p.state === 'hang') I.virtual.add('jump');
    if (this.jumpHold > 0) { this.jumpHold -= dt; if (this.jumpHold > 0.3 || this.jumpHold < 0.05) I.virtual.add('jump'); }
    I.virtualAxis = ax;
  }
}

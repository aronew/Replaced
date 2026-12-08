/**
 * Style meter: rewards aggression and variety, decays when idle and crashes when hit.
 * The rank multiplies every point scored, so a clean, varied fight is worth far more than a slow one.
 */
export const RANKS = [
  { n: 'D', at: 0, word: 'DULL' }, { n: 'C', at: 18, word: 'CRUEL' }, { n: 'B', at: 40, word: 'BRUTAL' },
  { n: 'A', at: 66, word: 'ATROCIOUS' }, { n: 'S', at: 95, word: 'SAVAGE' }, { n: 'SS', at: 125, word: 'SADISTIC' }, { n: 'SSS', at: 160, word: 'SIGNAL LOST' },
];
const MAX = 190;

export class Style {
  constructor(game) { this.g = game; this.reset(); }
  reset() { this.v = 0; this.recent = []; this.idle = 0; this.rankI = 0; }
  get rank() { return RANKS[this.rankI]; }
  /** fraction through the current rank, for the meter bar */
  get frac() { const r = RANKS[this.rankI], n = RANKS[this.rankI + 1]; return n ? (this.v - r.at) / (n.at - r.at) : Math.min(1, (this.v - r.at) / 30); }
  mult() { return 1 + this.rankI * 0.5; }

  /** kind: slash | blunt | shot | headshot | finisher | deflect | parry | air | slide */
  add(amount, kind) {
    if (kind) {
      // variety: the same move over and over is worth less
      const rep = this.recent.filter((k) => k === kind).length;
      amount *= rep === 0 ? 1.5 : rep === 1 ? 1 : rep === 2 ? 0.6 : 0.3;
      this.recent.push(kind); if (this.recent.length > 6) this.recent.shift();
    }
    this.v = Math.min(MAX, this.v + amount); this.idle = 0;
    this.updateRank();
  }
  hurt() { this.v = Math.max(0, this.v - 45); this.recent.length = 0; this.updateRank(); }
  updateRank() {
    let i = 0; while (i + 1 < RANKS.length && this.v >= RANKS[i + 1].at) i++;
    if (i > this.rankI) this.g.hud.rankUp?.(RANKS[i]);
    this.rankI = i;
  }
  update(dt) {
    this.idle += dt;
    if (this.idle > 1.2) this.v = Math.max(0, this.v - dt * (4 + this.v * 0.06));
    this.updateRank();
  }
}

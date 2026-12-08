import * as THREE from 'three';
import { Enemy } from '../actors/enemy.js';
import { Drone } from '../actors/drone.js';

/**
 * Core loop: the street is split into sectors (a level can bring its own: level.sectors, level.extract). Walking into one seals it behind laser barriers,
 * the resident squad engages, reinforcement waves drop in, and clearing it opens the way,
 * pays out score and health, and stores a checkpoint. Clearing the last sector opens extraction.
 */
export const SECTORS = [
  {
    name: 'CURFEW LINE', x0: 13, x1: 39.5, y: 0, cp: { x: 37, y: 0 },
    squad: [{ x: 22, type: 'rifle' }, { x: 27, type: 'blade' }, { x: 35, type: 'rifle' }],
    waves: [[{ x: 38, type: 'blade', drop: true }, { x: 15, type: 'blade', drop: true }, { x: 36, y: 4, type: 'drone' }]],
  },
  {
    name: 'SKYWALK', x0: 52.5, x1: 81.5, y: 5.2, cp: { x: 80, y: 5.2 },
    squad: [{ x: 60, y: 5.25, type: 'blade' }, { x: 72, y: 5.25, type: 'rifle' }, { x: 78, y: 7.5, type: 'drone' }],
    waves: [[{ x: 80, y: 5.25, type: 'rifle', drop: true }, { x: 55, y: 5.25, type: 'blade', drop: true }, { x: 66, y: 9, type: 'drone' }]],
  },
  {
    name: 'CHECKPOINT 9', x0: 89.5, x1: 113.5, y: 0, cp: { x: 111, y: 0 },
    squad: [{ x: 98, type: 'blade' }, { x: 104, type: 'rifle' }, { x: 108, type: 'blade' }, { x: 112, y: 4, type: 'drone' }],
    waves: [[{ x: 111, type: 'heavy', drop: true }, { x: 92, y: 4, type: 'drone' }, { x: 100, type: 'rifle', drop: true }]],
  },
  {
    name: 'LOADING YARD', x0: 121, x1: 145.5, y: 0, cp: { x: 143, y: 0 },
    squad: [{ x: 128, type: 'rifle' }, { x: 132, type: 'blade' }, { x: 138, type: 'heavy' }],
    waves: [[{ x: 144, type: 'blade', drop: true }, { x: 123, type: 'blade', drop: true }, { x: 136, y: 4.5, type: 'drone' }]],
  },
  {
    name: 'EXTRACTION', x0: 158.5, x1: 167.5, y: 0, last: true,
    squad: [{ x: 163, type: 'rifle' }, { x: 166, type: 'blade' }, { x: 156, y: 7.5, type: 'drone' }, { x: 161, type: 'rifle' }],
    waves: [
      [{ x: 166, type: 'rifle', drop: true }, { x: 160, type: 'blade', drop: true }, { x: 162, y: 5, type: 'drone' }],
      [{ x: 166, type: 'heavy', drop: true }, { x: 160, y: 5, type: 'drone' }, { x: 164, y: 6, type: 'drone' }],
    ],
  },
];

const barrierVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const barrierFS = `
uniform float time; uniform float amt; uniform vec3 col; varying vec2 vUv;
float h(float x){ return fract(sin(x*91.7)*43758.5); }
void main(){
  float x = vUv.x, y = vUv.y;
  // three emitter beams, each with its own flicker
  float beams = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i), c = 0.2 + fi * 0.3;
    float fl = 0.75 + 0.25 * h(floor(time * 30.0) + fi * 7.0);
    beams += smoothstep(0.07, 0.0, abs(x - c)) * fl;
  }
  // soft haze between the beams and one bright sweep running up the curtain
  float haze = smoothstep(0.5, 0.0, abs(x - 0.5)) * 0.18;
  float sweep = exp(-pow((fract(y * 1.5 - time * 0.35) - 0.5) * 18.0, 2.0)) * 0.8;
  float base = smoothstep(0.12, 0.0, y) * 1.5;   // hot glow at the emitter
  float v = (beams * (1.0 + sweep) + haze * (1.0 + sweep * 3.0) + base * haze * 4.0) * amt;
  v *= smoothstep(1.0, 0.55, y);
  gl_FragColor = vec4(col * v * 3.0, 1.0);
}`;

export class Encounters {
  constructor(game) {
    this.g = game; this.cleared = new Set(); this.active = null; this.barriers = [];
    this.mat = new THREE.ShaderMaterial({ vertexShader: barrierVS, fragmentShader: barrierFS, uniforms: { time: game.uniforms.time, amt: { value: 1 }, col: { value: new THREE.Color(1, 0.12, 0.06) } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.geo = new THREE.PlaneGeometry(0.7, 16).translate(0, 8, 0);
    this.capGeo = new THREE.BoxGeometry(0.5, 0.25, 0.8);
    this.capMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5, metalness: 0.7, emissive: new THREE.Color(1, 0.1, 0.05), emissiveIntensity: 0.6 });
    this.extractOpen = false;
    // extraction beacon: a cyan light curtain at the gate, lit once the last sector falls
    const bm = this.mat.clone(); bm.uniforms = { time: game.uniforms.time, amt: { value: 1 }, col: { value: new THREE.Color(0.25, 0.85, 1) } };
    this.beacon = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 16).translate(0, 8, 0), bm);
    this.sectors = game.level.sectors || SECTORS;
    const ex = game.level.extract || { x: 165, beacon: 166 };
    this.extractX = ex.x;
    this.beacon.position.set(ex.beacon, 0, 0.1); this.beacon.visible = false; game.scene.add(this.beacon);
  }

  /** spawn the resident squads of every sector not yet cleared */
  populate() {
    const g = this.g;
    for (let i = 0; i < this.sectors.length; i++) {
      if (this.cleared.has(i)) continue;
      for (const s of this.sectors[i].squad) { const e = this.spawn(s, false); e.sector = i; if (e.mech) e.bounds = [this.sectors[i].x0, this.sectors[i].x1]; }
    }
  }

  spawn(s, reinforce) {
    const g = this.g;
    const e = s.type === 'drone' ? new Drone(g, { ...s }) : new Enemy(g, { ...s });
    g.enemies.push(e);
    if (reinforce) {
      e.alerted = true; if (e.state === 'idle') e.state = 'combat';
      if (s.drop && s.type !== 'drone') {
        // rappel in from the overpass: fall into frame with a burst of dust on landing
        e.y = (s.y || 0) + 7; e.vy = -2; e.dropIn = true;
        g.fx.impactFlash(new THREE.Vector3(e.x, (s.y || 0) + 6.8, 0.2), [1, 0.3, 0.15], 0.5);
      } else if (s.type === 'drone') { e.x += (Math.random() < 0.5 ? -1 : 1) * 6; }
      g.fx.sparks(new THREE.Vector3(e.x, (s.y || 0) + 0.2, 0.2), new THREE.Vector3(0, 1, 0), 8, [1, 0.35, 0.2], 0.5, false);
    }
    return e;
  }

  reset() {
    for (const b of this.barriers) this.removeBarrier(b);
    this.barriers = []; this.active = null; this.state = null; this.extractOpen = false; this.beacon.visible = false;
  }

  addBarrier(x, y) {
    const g = this.g;
    const grp = new THREE.Group();
    const m = new THREE.Mesh(this.geo, this.mat); m.position.set(0, 0.05, 0); grp.add(m);
    const cap = new THREE.Mesh(this.capGeo, this.capMat); cap.position.set(0, 0.12, 0); grp.add(cap);
    grp.position.set(x, y, 0.05); g.scene.add(grp);
    const solid = g.level.solid(x - 0.25, x + 0.25, y - 30, y + 40, { ledge: false, barrier: true });
    const b = { grp, solid, t: 0 };
    this.barriers.push(b);
    g.fx.sparks(new THREE.Vector3(x, y + 1, 0.2), new THREE.Vector3(0, 1, 0), 20, [1, 0.25, 0.1], 1.0, false);
    return b;
  }

  removeBarrier(b) {
    const g = this.g;
    g.scene.remove(b.grp);
    const i = g.level.solids.indexOf(b.solid); if (i >= 0) g.level.solids.splice(i, 1);
  }

  sectorEnemies(i) { return this.g.enemies.filter((e) => e.sector === i && !e.dead); }

  update(dt) {
    const g = this.g, p = g.player;
    if (!g.started || p.dead) return;
    // enter
    if (this.active === null) {
      for (let i = 0; i < this.sectors.length; i++) {
        const s = this.sectors[i];
        if (this.cleared.has(i)) continue;
        if (p.x > s.x0 + 1.2 && p.x < s.x1 - 0.5 && p.y > s.y - 0.6 && p.y < s.y + 3) { this.engage(i); break; }
      }
    } else {
      const s = this.sectors[this.active], st = this.state;
      st.t += dt;
      // keep everyone in the fight
      for (const e of g.enemies) if (e.sector === this.active && !e.dead && !e.alerted && st.t > 0.6) { e.alerted = true; if (e.state === 'idle') e.state = 'combat'; }
      // reinforcement queue runs on game time so slowmo/hitstop stretch it too
      for (let k = st.queue.length - 1; k >= 0; k--) { const q = st.queue[k]; q.t -= dt; if (q.t <= 0) { st.queue.splice(k, 1); const e = this.spawn(q.s, true); e.sector = st.i; if (e.mech) e.bounds = [s.x0, s.x1]; } }
      const alive = this.sectorEnemies(this.active).length;
      if (alive === 0 && st.queue.length === 0) {
        if (st.wave < s.waves.length) {
          st.wave++;
          g.hud.banner(`REINFORCEMENTS  ${st.wave}/${s.waves.length}`, 'warn');
          g.audio.alert();
          s.waves[st.wave - 1].forEach((w, k) => st.queue.push({ s: w, t: 1.0 + k * 0.3 }));
        } else { this.clear(); return; }
      }
      g.hud.objective(`${s.name}  //  HOSTILES ${alive}  ·  WAVE ${st.wave + 1}/${s.waves.length + 1}`);
    }
    if (this.extractOpen && !g.won && p.x > this.extractX && p.onGround) g.win();
    // barrier power-down animation
    for (let i = this.barriers.length - 1; i >= 0; i--) {
      const b = this.barriers[i];
      if (b.dying !== undefined) { b.dying -= dt; b.grp.scale.y = Math.max(0.001, b.dying / 0.5); if (b.dying <= 0) { this.removeBarrier(b); this.barriers.splice(i, 1); } }
    }
  }

  engage(i) {
    const g = this.g, s = this.sectors[i];
    this.active = i;
    this.state = { i, t: 0, wave: 0, queue: [] };
    this.addBarrier(s.x0, s.y); this.addBarrier(s.x1, s.y);
    for (const e of this.sectorEnemies(i)) { e.alerted = true; }
    g.hud.banner(`${s.name}  —  SECTOR LOCKED`, 'warn');
    g.audio.alert(); g.camera.shake(0.2);
    g.style.add(0); // wake the meter
  }

  clear() {
    const g = this.g, i = this.active, s = this.sectors[i], p = g.player;
    this.cleared.add(i); this.active = null; this.state = null;
    for (const b of this.barriers) if (b.dying === undefined) { b.dying = 0.5; g.fx.sparks(b.grp.position.clone().setY(b.grp.position.y + 1), new THREE.Vector3(0, 1, 0), 24, [1, 0.3, 0.1], 1, false); }
    const bonus = Math.round(500 * g.style.mult());
    g.score += bonus;
    p.hp = Math.min(p.maxHp, p.hp + 25);
    g.hud.banner(`SECTOR CLEAR  +${bonus}`, 'clear');
    g.hud.objective(`${s.name}  //  CLEAR`);
    g.audio.clear?.();
    g.slowmo(0.4, 0.6);
    if (s.last) { this.extractOpen = true; this.beacon.visible = true; setTimeout(() => g.hud.objective('EXTRACTION OPEN  //  MOVE TO THE GATE  →'), 1500); }
    else {
      g.checkpoint = { x: s.cp.x, y: s.cp.y, cleared: new Set(this.cleared), score: g.score, kills: p.kills, ammo: p.ammo };
      setTimeout(() => { if (this.active === null) g.hud.objective('CHECKPOINT SAVED  //  PUSH FORWARD  →'); }, 1600);
    }
  }
}

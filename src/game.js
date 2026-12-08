import * as THREE from 'three';
import { Assets } from './engine/assets.js';
import { Post } from './engine/post.js';
import { PlanarReflection } from './engine/reflection.js';
import { CameraRig } from './engine/camera.js';
import { Input } from './engine/input.js';
import { Audio } from './engine/audio.js';
import { Level, LEVEL_MIN, LEVEL_MAX } from './world/level.js';
import { Rain } from './world/rain.js';
import { buildMist } from './world/mist.js';
import { FX } from './fx/fx.js';
import { Gore } from './fx/gore.js';
import { Player } from './actors/player.js';
import { Enemy } from './actors/enemy.js';
import { Combat } from './actors/combat.js';
import { Finishers } from './actors/finishers.js';
import { HUD } from './ui/hud.js';
import { Bot } from './bot.js';
import { installHeightFog } from './engine/heightFog.js';
import { ContactShadows } from './fx/contact.js';
import { Drone } from './actors/drone.js';
import { Pickups } from './world/pickups.js';
import { Encounters } from './world/encounters.js';
import { Style } from './ui/stylemeter.js';

installHeightFog();

export class Game {
  constructor(container, opts = {}) {
    this.opts = opts;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.capture });
    r.setPixelRatio(Math.min(devicePixelRatio, opts.capture ? 1 : 1.5));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x05070d, 0.0085);
    this.scene.background = new THREE.Color(0x05050a);
    this.camera3 = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 1500);
    this.uniforms = { time: { value: 0 }, rain: { value: 1 }, flashPos: { value: new THREE.Vector4(0, -100, 0, 0) }, flashCol: { value: new THREE.Color(1, 0.7, 0.4) } };
    const w = r.domElement.width, h = r.domElement.height;
    this.post = new Post(r, w, h);
    this.reflection = new PlanarReflection(this.post.w, this.post.h, 0.0);
    this.cameraRig = new CameraRig(this.camera3);
    this.camera = this.cameraRig;
    this.input = new Input();
    this.audio = new Audio();
    this.assets = new Assets(r);
    this.time = 0; this.timeScale = 1; this.hitstopT = 0; this.slowT = 0; this.slowScale = 1;
    this.enemies = []; this.propsList = [];
    this.started = false;
    addEventListener('resize', () => this.resize());
  }

  async init(onProgress) {
    const A = this.assets; A.onProgress = onProgress || (() => {});
    // ?room=<id> loads a painted test room instead of the street (characters + pistol only, no environment kit)
    const room = this.opts.room ? (await import('./rooms/index.js')).createRoom(this, this.opts.room) : null;
    await Promise.all(room ? [
      A.loadGLTF('xbot', 'chars/Xbot.glb'), A.loadGLTF('soldier', 'chars/Soldier.glb'),
      A.loadGLTF('service_pistol', 'models/service_pistol/service_pistol.gltf'),
      A.loadHDR('hdri/night.hdr').then((t) => { this.hdr = t; }), room.load(),
    ] : [
      A.loadGLTF('xbot', 'chars/Xbot.glb'), A.loadGLTF('soldier', 'chars/Soldier.glb'),
      A.loadGLTF('apt', 'models/modular_urban_apartments_facade/modular_urban_apartments_facade.gltf'),
      A.loadGLTF('factory', 'models/modular_factory_facade/modular_factory_facade.gltf'),
      A.loadGLTF('fire_escape', 'models/modular_fire_escape/modular_fire_escape.gltf'),
      ...['street_lamp_01', 'concrete_road_barrier', 'concrete_road_barrier_02', 'metal_trash_can', 'exterior_aircon_unit', 'utility_box_01', 'utility_box_02',
        'service_pistol', 'covered_car', 'old_tyre', 'trashbag', 'fire_hydrant', 'barrel_stove', 'water_manhole_cover', 'security_light', 'Barrel_01', 'cardboard_box_01', 'rollershutter_door',
      ].map((k) => A.loadGLTF(k, `models/${k}/${k}.gltf`)),
      A.loadPBR('asphalt_02'), A.loadPBR('concrete_wall_008'), A.loadPBR('rusty_metal_02'), A.loadPBR('metal_plate'),
      A.loadHDR('hdri/night.hdr').then((t) => { this.hdr = t; }),
    ]);
    if (this.hdr) {
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pm.fromEquirectangular(this.hdr).texture;
      this.scene.environmentIntensity = 0.4;
    }
    this.setupLights();
    this.level = room || new Level(this);
    if (!room) this.level.min = LEVEL_MIN, this.level.max = LEVEL_MAX;
    if (!room) this.level.groundAt = (x, y, z) => {
      let gy = z < -6.1 && z > -11.5 ? 0.18 : 0;
      for (const s of this.level.solids) if (x >= s.x0 && x <= s.x1 && s.y1 <= y + 0.01 && s.y1 > gy && Math.abs(z) < 1.3) gy = s.y1;
      return gy;
    };
    this.level.build();
    this.rain = new Rain(this.scene, this.uniforms, this.level.lamps);
    this.rain.mat.uniforms.lightCol.value = this.level.lampColors;
    buildMist(this.scene, this.uniforms, this.level.lamps, this.level.lampColors, this.level.min, this.level.max);
    this.fx = new FX(this);
    this.contact = new ContactShadows(this);
    this.level.addContactShadows?.(this.contact);
    this.gore = new Gore(this);
    this.combat = new Combat(this);
    this.finishers = new Finishers(this);
    this.pickups = new Pickups(this);
    this.props = { dropWeapon: (obj, vel) => this.dropWeapon(obj, vel) };
    this.hud = new HUD(this);
    this.style = new Style(this);
    this.encounters = new Encounters(this);
    this.reset();
    // warm up shader compilation
    this.renderer.compile(this.scene, this.camera3);
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0x33406a, 0x1a120c, 0.28); this.scene.add(hemi);
    const moon = this.moon = new THREE.DirectionalLight(0x8fa8d8, 0.8);
    moon.position.set(-12, 30, 18); moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048); moon.shadow.camera.left = -22; moon.shadow.camera.right = 22; moon.shadow.camera.top = 16; moon.shadow.camera.bottom = -6;
    moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.02; moon.shadow.radius = 3;
    this.scene.add(moon, moon.target);
    // character rim light that follows the player (cool backlight from the city)
    this.rim = new THREE.SpotLight(0x9fdcff, 40, 14, 0.5, 0.8, 1.5);
    this.scene.add(this.rim, this.rim.target);
    this.fill = new THREE.PointLight(0xff9a6a, 6, 7, 1.6); this.scene.add(this.fill);
  }

  /** fresh run, or (fromCheckpoint) respawn at the last cleared sector with its progress kept */
  reset(fromCheckpoint = false) {
    for (const e of this.enemies) { e.dispose(); this.scene.remove(e.weapon, e.laser); }
    this.enemies = [];
    if (this.player) { this.player.dispose(); this.scene.remove(this.player.sword, this.player.pistol, this.player.scarf.mesh); }
    const cp = fromCheckpoint ? this.checkpoint : null;
    if (!cp) { this.checkpoint = null; this.score = 0; this.deaths = 0; this.runT = 0; this.maxChain = 0; }
    this.player = new Player(this);
    this.player.x = cp ? cp.x : this.opts.startX ?? 2; this.player.y = cp ? cp.y : 0;
    if (cp) { this.score = cp.score; this.player.kills = cp.kills; this.player.ammo = Math.max(cp.ammo, 12); }
    this.encounters.reset();
    this.encounters.cleared = cp ? new Set(cp.cleared) : new Set();
    this.encounters.populate();
    this.style.reset();
    this.pickups.clear();
    this.hud.dead(false); this.hud.el.classList.remove('iswin');
    this.hud.objective(cp ? 'CHECKPOINT RESTORED  //  PUSH FORWARD  →' : 'SECTOR 9  //  REACH THE EXTRACTION GATE  →');
    this.won = false; this.deadT = 0;
    this.post.params.blood = 0; this.post.params.hurt = 0;
  }

  dropWeapon(obj, vel) {
    const c = obj.clone(); c.position.copy(obj.position); c.quaternion.copy(obj.quaternion);
    this.scene.add(c);
    this.propsList.push({ o: c, v: vel.clone(), w: new THREE.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 14 - 7), rest: false });
  }

  hitstop(t) { this.hitstopT = Math.max(this.hitstopT, t); }
  slowmo(scale, dur) { this.slowScale = scale; this.slowT = dur; this.slowDur = dur; }
  registerHit(amount = 3) { const p = this.player; p.comboCount++; p.comboTimer = 2.2; this.style.add(amount); }

  onEnemyKilled(e, hit) {
    const p = this.player; p.kills++;
    this.audio.kill();
    // drops: soldiers carry ammo, blades sometimes carry stims, finishers always pay out
    const at = e.center.clone(); at.y = Math.max(at.y, e.y + 0.8);
    const r = Math.random();
    if (e.type === 'rifle') this.pickups.spawn('ammo', at);
    else if (e.type === 'heavy') { this.pickups.spawn('ammo', at); this.pickups.spawn('ammo', at); this.pickups.spawn('med', at); }
    else if (e.type === 'drone') this.pickups.spawn('ammo', at);
    else if (r < 0.45) this.pickups.spawn('ammo', at);
    if (hit.kind === 'finisher' || (e.type === 'blade' && r > 0.7)) this.pickups.spawn('med', at);
    if (hit.kind !== 'finisher' && Math.random() < 0.6) this.slowmo(0.35, 0.3);
    // style + score: what killed it, and how
    let kind = hit.kind === 'blunt' ? 'fists' : hit.kind === 'headshot' ? 'headshot' : hit.kind === 'shot' ? 'gun' : hit.kind === 'finisher' ? 'finisher' : hit.kind === 'deflect' ? 'deflect' : 'blade';
    if (kind === 'blade' && p.state === 'slide') kind = 'slide';
    else if (!p.onGround && kind !== 'finisher') kind = 'air:' + kind;
    const base = { finisher: 300, headshot: 180, deflect: 220, slide: 160, fists: 140, gun: 90, blade: 120 }[kind.replace('air:', '')] + (kind.startsWith('air:') ? 80 : 0) + (e.heavy ? 200 : 0) + (e.type === 'drone' ? 30 : 0);
    this.style.add(kind === 'finisher' ? 32 : kind === 'gun' ? 9 : 16, kind);
    const pts = Math.round(base * this.style.mult());
    this.score += pts;
    this.hud.scorePop(pts, kind);
  }
  onPlayerDeath() { this.deaths++; this.style.reset(); this.slowmo(0.2, 1.5); setTimeout(() => this.hud.dead(true, !!this.checkpoint), 1600); }
  win() {
    this.won = true;
    const p = this.player;
    const t = this.runT, mm = Math.floor(t / 60), ss = Math.floor(t % 60).toString().padStart(2, '0');
    const timeBonus = Math.max(0, Math.round((420 - t) * 10)), deathPen = this.deaths * 500;
    const total = Math.max(0, this.score + timeBonus - deathPen);
    const grade = total > 24000 ? 'S' : total > 17000 ? 'A' : total > 11000 ? 'B' : total > 6000 ? 'C' : 'D';
    this.audio.clear?.();
    setTimeout(() => this.hud.win({ score: this.score, timeBonus, deathPen, total, time: `${mm}:${ss}`, kills: p.kills, chain: this.maxChain || 0, deaths: this.deaths, grade }), 1200);
  }

  resize() {
    const r = this.renderer; r.setSize(innerWidth, innerHeight);
    const w = r.domElement.width, h = r.domElement.height;
    this.camera3.aspect = innerWidth / innerHeight; this.camera3.updateProjectionMatrix();
    this.post.setSize(w, h); this.reflection.setSize(this.post.w, this.post.h);
  }

  start() {
    this.hud.showTitle(!this.opts.skipTitle);
    const begin = () => { this.started = true; this.hud.showTitle(false); this.audio.start(); removeEventListener('keydown', begin); removeEventListener('mousedown', begin); };
    if (this.opts.skipTitle) this.started = true; else { addEventListener('keydown', begin); addEventListener('mousedown', begin); }
    addEventListener('keydown', (e) => { if (e.code === 'KeyR' && (this.player.dead || this.won)) this.reset(this.player.dead && !this.won); if (e.code === 'KeyT' && (this.player.dead || this.won)) this.reset(false); if (e.code === 'KeyM' && this.audio.master) this.audio.master.gain.value = this.audio.master.gain.value > 0 ? 0 : 0.8; });
    if (this.opts.autoplay) this.bot = new Bot(this);
    let last = performance.now();
    const loop = (now) => {
      const realDt = Math.min(0.05, (now - last) / 1000); last = now;
      this.step(realDt);
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  step(realDt) {
    // time control
    let scale = 1;
    if (this.hitstopT > 0) { this.hitstopT -= realDt; scale = 0.03; }
    if (this.slowT > 0) { this.slowT -= realDt; const k = this.slowT / this.slowDur; scale *= THREE.MathUtils.lerp(1, this.slowScale, Math.min(1, k * 1.5)); }
    const dt = realDt * scale;
    this.dt = dt;
    this.time += dt;
    this.uniforms.time.value = this.time;
    this.input.poll();
    if (this.bot) this.bot.update(realDt);
    const p = this.player;
    if (this.started) {
      this.finishers.update(dt, realDt);
      p.update(dt, this.input);
      for (const e of this.enemies) e.update(dt);
      this.combat.update(dt);
      this.encounters.update(dt);
      this.style.update(dt);
      if (!p.dead && !this.won) this.runT += realDt;
    } else { p.updateLoco(dt, 0); p.animate(dt); p.attach(dt); p.scarf.update(dt); for (const e of this.enemies) e.update(0.0001); }
    this.gore.update(dt);
    this.fx.update(dt);
    this.contact.update();
    this.level.update(dt, this.time);
    this.updateProps(dt);
    this.pickups.update(dt);
    // camera
    this.cameraRig.update(realDt * (scale < 0.1 ? 0.25 : 1), p);
    this.rain.update(this.camera3);
    // lights follow
    this.moon.position.set(p.x - 30, 16, 7); this.moon.target.position.set(p.x + 4, 0, -2);
    this.rim.position.set(p.x + 2, p.y + 5, -6); this.rim.target.position.set(p.x, p.y + 1, 0);
    this.fill.position.set(p.x - 1.5, p.y + 2.5, 3.5);
    // post params
    const pp = this.post.params;
    pp.focus = THREE.MathUtils.lerp(pp.focus, this.cameraRig.focusDist, Math.min(1, realDt * 6));
    pp.focusRange = this.finishers.active ? 1.7 : 3.4;
    pp.maxBlur = this.finishers.active ? 0.8 : 0.32;
    pp.radial *= Math.exp(-realDt * 5); pp.flash *= Math.exp(-realDt * 10);
    pp.hurt = Math.max(p.hp < p.maxHp * 0.3 ? 0.35 + Math.sin(this.time * 5) * 0.1 : 0, pp.hurt - realDt * 1.2);
    pp.blood = Math.max(0, pp.blood - realDt * 0.12);
    pp.desat = THREE.MathUtils.lerp(pp.desat, scale < 0.5 ? 0.35 : 0, Math.min(1, realDt * 8));
    pp.ca = 0.0016 + (scale < 0.5 ? 0.004 : 0);
    if (!this.finishers.active) pp.letterbox = Math.max(0, pp.letterbox - realDt * 3);
    this.hud.update(realDt);
    if (p.comboCount > (this.maxChain || 0)) this.maxChain = p.comboCount;
    // fail-safe: fall/out
    if (p.dead) this.deadT += realDt;
  }

  updateProps(dt) {
    for (const pr of this.propsList) {
      if (pr.rest) continue;
      pr.v.y -= 15 * dt; pr.o.position.addScaledVector(pr.v, dt);
      pr.o.rotation.x += pr.w.x * dt; pr.o.rotation.y += pr.w.y * dt; pr.o.rotation.z += pr.w.z * dt;
      const gy = this.level.groundAt(pr.o.position.x, pr.o.position.y + 0.3, pr.o.position.z) + 0.04;
      if (pr.o.position.y < gy) {
        pr.o.position.y = gy;
        if (Math.abs(pr.v.y) > 1.5) { this.fx.sparks(pr.o.position, new THREE.Vector3(0, 1, 0), 6, [1, 0.7, 0.4], 0.5); this.audio.shell(); }
        pr.v.y *= -0.3; pr.v.x *= 0.5; pr.v.z *= 0.5; pr.w.multiplyScalar(0.4);
        if (Math.abs(pr.v.y) < 0.4) { pr.rest = true; pr.o.rotation.x = Math.PI / 2; pr.o.rotation.z = Math.random() * 6; }
      }
    }
  }

  render() {
    const r = this.renderer;
    const p = this.player;
    // hide things that should not appear in the planar reflection (rain streaks)
    this.reflection.update(r, this.scene, this.camera3, [this.rain.mesh, this.rain.splash, ...this.level.reflectSurfaces]);
    this.post.render(this.scene, this.camera3, this.time);
  }
}

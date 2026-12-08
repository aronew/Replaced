import * as THREE from 'three';
import { Particles } from './particles.js';

const BLOOD = [0.42, 0.012, 0.02];
const BLOOD_DARK = [0.22, 0.004, 0.01];

export class FX {
  constructor(game) {
    this.game = game;
    const scene = game.scene, U = game.uniforms, L = game.level;
    this.blood = new Particles(scene, 7000, 'blood', U, L);
    this.add = new Particles(scene, 5000, 'add', U, L);
    this.blood.onGround = (x, y, z, s, vy) => { if (Math.random() < 0.35) this.decal(x, z, s * (2.5 + Math.random() * 3), y); };
    this.emitters = [];
    this.trails = [];
    this.flashes = [];
    // pooled dynamic lights for muzzle/impact flashes
    this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa66, 0, 9, 1.8); scene.add(l); this.lights.push({ l, t: 0, dur: 0.1, peak: 0 }); }
    this.buildDecals(scene);
    this.buildShells(scene);
    this.buildGibs(scene);
    this.buildSprites(scene);
    this.tracers = [];
    this.tracerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.75, 0.4).multiplyScalar(14), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracerGeo = new THREE.BoxGeometry(1, 0.025, 0.025); this.tracerGeo.translate(0.5, 0, 0);
  }

  // ---------------- blood
  bloodBurst(pos, dir, amount = 1, { mist = true, speed = 1 } = {}) {
    const n = Math.floor(70 * amount);
    for (let i = 0; i < n; i++) {
      const sp = (2 + Math.random() ** 2 * 9) * speed;
      const cone = 0.75;
      const dx = dir.x + (Math.random() - 0.5) * cone * 2, dy = dir.y + (Math.random() - 0.3) * cone * 1.6, dz = (Math.random() - 0.5) * cone * 1.6;
      const l = Math.hypot(dx, dy, dz) || 1;
      const c = Math.random() < 0.4 ? BLOOD_DARK : BLOOD;
      this.blood.spawn(pos.x, pos.y, pos.z, dx / l * sp, dy / l * sp, dz / l * sp, {
        life: 1.2 + Math.random(), size: 0.012 + Math.random() ** 3 * 0.05, color: c, drag: 0.6, grav: 14, kind: 0, stretch: 0.045,
      });
    }
    if (mist) for (let i = 0; i < 10 * amount; i++) {
      const sp = 0.5 + Math.random() * 2.5 * speed;
      this.blood.spawn(pos.x, pos.y, pos.z, dir.x * sp + (Math.random() - 0.5), dir.y * sp + (Math.random() - 0.3), (Math.random() - 0.5), {
        life: 0.4 + Math.random() * 0.5, size: 0.08 + Math.random() * 0.14, grow: 0.9, color: [0.18, 0.006, 0.01], drag: 3, grav: 0.4, kind: 1, stretch: 0, alpha: 0.3,
      });
    }
  }

  /** continuous arterial spray attached to a getter returning {pos, dir} */
  fountain(getter, duration, rate = 260, power = 1) {
    this.emitters.push({ getter, t: 0, duration, rate, power, acc: 0 });
  }

  decal(x, z, size, y = 0) {
    const d = this.decals;
    const i = d.next++ % d.max;
    d.data[i] = { x, z, y, size: 0, target: Math.min(size, 1.8), rot: Math.random() * Math.PI * 2, v: Math.floor(Math.random() * 4) };
    d.dirty = true;
  }

  // ---------------- sparks / impacts
  sparks(pos, dir, n = 24, color = [1, 0.6, 0.25], speed = 1, light = true) {
    for (let i = 0; i < n; i++) {
      const sp = (3 + Math.random() * 10) * speed;
      const dx = dir.x + (Math.random() - 0.5) * 1.6, dy = dir.y + (Math.random() - 0.2) * 1.6, dz = (Math.random() - 0.5) * 1.2;
      const l = Math.hypot(dx, dy, dz) || 1;
      this.add.spawn(pos.x, pos.y, pos.z, dx / l * sp, dy / l * sp, dz / l * sp, {
        life: 0.25 + Math.random() * 0.5, size: 0.012 + Math.random() * 0.012, color: color.map((c) => c * 14), drag: 1.5, grav: 12, kind: 2, stretch: 0.06,
      });
    }
    if (light) this.flashLight(pos, new THREE.Color(color[0], color[1], color[2]), 30, 0.08);
  }

  impactFlash(pos, color = [1, 0.9, 0.8], size = 0.6) {
    this.add.spawn(pos.x, pos.y, pos.z, 0, 0, 0, { life: 0.07, size: size * 0.5, grow: size * 2.2, color: color.map((c) => c * 5), drag: 0, grav: 0, kind: 4 });
    this.add.spawn(pos.x, pos.y, pos.z, 0, 0, 0, { life: 0.14, size: size * 0.3, grow: size * 3.5, color: color.map((c) => c * 0.3), drag: 0, grav: 0, kind: 4 });
  }

  muzzle(pos, dir, color = [1, 0.7, 0.35]) {
    this.add.spawn(pos.x, pos.y, pos.z, dir.x * 0.1, dir.y * 0.1, 0, { life: 0.05, size: 0.22, color: color.map((c) => c * 20), drag: 0, grav: 0, kind: 4 });
    for (let i = 0; i < 6; i++) {
      const s = 4 + Math.random() * 6;
      this.add.spawn(pos.x, pos.y, pos.z, dir.x * s + (Math.random() - 0.5) * 2, dir.y * s + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, { life: 0.06, size: 0.05, color: color.map((c) => c * 16), drag: 2, grav: 0, kind: 2, stretch: 0.03 });
    }
    for (let i = 0; i < 4; i++) this.add.spawn(pos.x, pos.y, pos.z, dir.x * (0.5 + Math.random()), 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3, { life: 0.8, size: 0.06, grow: 0.5, color: [0.04, 0.04, 0.045], drag: 2, grav: -0.5, kind: 3 });
    this.flashLight(pos, new THREE.Color(color[0], color[1], color[2]), 90, 0.06);
  }

  tracer(from, to) {
    const m = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    const d = to.clone().sub(from); const len = d.length();
    m.position.copy(from); m.scale.set(Math.min(len, 6), 1, 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
    this.game.scene.add(m);
    this.tracers.push({ m, from: from.clone(), dir: d, len, t: 0, speed: 160 });
  }

  flashLight(pos, color, intensity, dur) {
    const s = this.lights.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    s.l.position.copy(pos); s.l.color.copy(color); s.peak = intensity; s.t = 0; s.dur = dur; s.l.intensity = intensity;
    const U = this.game.uniforms; U.flashPos.value.set(pos.x, pos.y, pos.z, intensity * 0.02); U.flashCol.value.copy(color);
  }

  shell(pos, vel) {
    const s = this.shells; const i = s.next++ % s.max;
    s.data[i] = { p: pos.clone(), v: vel.clone(), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3(Math.random() * 30, Math.random() * 30, Math.random() * 30), rest: false };
  }

  gibs(pos, dir, n = 6) {
    const g = this.gibsData;
    for (let k = 0; k < n; k++) {
      const i = g.next++ % g.max;
      const sp = 3 + Math.random() * 6;
      g.data[i] = { p: pos.clone(), v: new THREE.Vector3(dir.x * sp + (Math.random() - 0.5) * 3, dir.y * sp + Math.random() * 5, (Math.random() - 0.5) * 3), r: new THREE.Euler(), w: new THREE.Vector3(Math.random() * 20, Math.random() * 20, Math.random() * 20), s: 0.05 + Math.random() * 0.08, t: 0 };
    }
  }

  // ---------------- slash trails
  trail(getPoints, color = new THREE.Color(0.4, 0.95, 1.0), width = 1) {
    const N = 26;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2);
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { color: { value: color }, fade: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 color; uniform float fade; varying vec2 vUv;
        void main(){ float age = vUv.x; float a = pow(1.0 - age, 2.6) * smoothstep(0.3, 0.9, vUv.y);
          float core = smoothstep(0.88, 1.0, vUv.y);
          float streaks = 0.75 + 0.25 * sin(vUv.y * 60.0 + age * 9.0);
          vec3 c = color * (0.32 + core * 2.2) * a * streaks + vec3(1.0) * core * a * 0.7 * (1.0-age) * (1.0-age);
          gl_FragColor = vec4(c * fade, 1.0); }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 9;
    this.game.scene.add(mesh);
    const hist = [];
    const tr = { mesh, hist, N, getPoints, active: true, fade: 1, width };
    this.trails.push(tr);
    return tr;
  }

  // ---------------- internals
  buildDecals(scene) {
    const tex = [];
    for (let v = 0; v < 4; v++) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      let s = 17 + v * 101; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      g.fillStyle = '#fff';
      const blob = (x, y, r) => { g.beginPath(); for (let a = 0; a <= 24; a++) { const ang = a / 24 * Math.PI * 2; const rr = r * (0.75 + rnd() * 0.4); g.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); } g.fill(); };
      blob(128, 128, 60 + rnd() * 20);
      for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, d = 50 + rnd() * 70; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 3 + rnd() * 14); }
      for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2; for (let k = 0; k < 18; k++) blob(128 + Math.cos(a) * (60 + k * 3.5), 128 + Math.sin(a) * (60 + k * 3.5), 7 - k * 0.35); }
      const t = new THREE.CanvasTexture(c); tex.push(t);
    }
    const max = 220;
    this.decals = { max, next: 0, data: [], meshes: [] };
    for (let v = 0; v < 4; v++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a0003, roughness: 0.08, metalness: 0.2, alphaMap: tex[v], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 2 });
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, max);
      im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = 2;
      scene.add(im); this.decals.meshes.push(im);
    }
  }

  buildShells(scene) {
    const geo = new THREE.CylinderGeometry(0.006, 0.006, 0.025, 6); geo.rotateZ(Math.PI / 2);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xc8963c, metalness: 1, roughness: 0.25 }), 120);
    im.count = 0; im.frustumCulled = false; scene.add(im);
    this.shells = { max: 120, next: 0, data: [], mesh: im };
  }

  buildGibs(scene) {
    const geo = new THREE.IcosahedronGeometry(1, 1); { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const k = 0.75 + Math.sin(P.getX(i) * 9 + P.getY(i) * 5) * 0.25; P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } geo.computeVertexNormals(); }
    const im = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x2a0204, roughness: 0.35, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.1 }), 80);
    im.count = 0; im.frustumCulled = false; im.castShadow = true; scene.add(im);
    this.gibsData = { max: 80, next: 0, data: [], mesh: im };
  }

  buildSprites() {}

  update(dt) {
    const L = this.game.level;
    // emitters
    for (let k = this.emitters.length - 1; k >= 0; k--) {
      const e = this.emitters[k]; e.t += dt;
      if (e.t > e.duration) { this.emitters.splice(k, 1); continue; }
      const s = e.getter(); if (!s) continue;
      const pulse = 0.55 + 0.45 * Math.max(0, Math.sin(e.t * 14));
      const decay = 1 - e.t / e.duration;
      e.acc += e.rate * dt * pulse * (0.3 + decay);
      while (e.acc > 1) {
        e.acc--;
        const sp = (3 + Math.random() * 5) * e.power * (0.4 + decay * 0.8) * pulse;
        const d = s.dir;
        this.blood.spawn(s.pos.x, s.pos.y, s.pos.z, d.x * sp + (Math.random() - 0.5) * 1.2, d.y * sp + (Math.random() - 0.5) * 1.2, d.z * sp + (Math.random() - 0.5) * 1.2,
          { life: 1.4, size: 0.012 + Math.random() * 0.028, color: Math.random() < 0.5 ? BLOOD : BLOOD_DARK, drag: 0.4, grav: 13, kind: 0, stretch: 0.05 });
      }
    }
    this.blood.update(dt); this.add.update(dt);
    // lights
    for (const s of this.lights) { s.t += dt; s.l.intensity = s.t < s.dur ? s.peak * (1 - s.t / s.dur) : 0; }
    const U = this.game.uniforms; U.flashPos.value.w *= Math.exp(-dt * 30);
    // decals grow
    const d = this.decals; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const counts = [0, 0, 0, 0];
    for (const im of d.meshes) im.count = 0;
    for (const e of d.data) {
      if (!e) continue;
      e.size += (e.target - e.size) * Math.min(1, dt * 1.5);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.rot);
      sc.set(e.size, 1, e.size);
      m.compose(new THREE.Vector3(e.x, e.y + 0.012 + counts[e.v] * 0.00002, e.z), q, sc);
      const im = d.meshes[e.v]; im.setMatrixAt(counts[e.v]++, m); im.count = counts[e.v];
    }
    for (const im of d.meshes) im.instanceMatrix.needsUpdate = true;
    // shells
    const sh = this.shells; let n = 0;
    for (const s of sh.data) {
      if (!s) continue;
      if (!s.rest) {
        s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
        s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
        const gy = L.groundAt(s.p.x, s.p.y + 0.05, s.p.z) + 0.006;
        if (s.p.y < gy) {
          s.p.y = gy;
          if (Math.abs(s.v.y) > 0.8) { s.v.y *= -0.4; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.6); if (Math.random() < 0.5) this.game.audio?.shell(); }
          else { s.rest = true; s.r.x = Math.PI / 2 * Math.round(s.r.x / (Math.PI / 2)); s.r.z = 0; }
        }
      }
      q.setFromEuler(s.r); m.compose(s.p, q, sc.set(1, 1, 1)); sh.mesh.setMatrixAt(n++, m);
    }
    sh.mesh.count = n; sh.mesh.instanceMatrix.needsUpdate = true;
    // gibs
    const g = this.gibsData; n = 0;
    for (const s of g.data) {
      if (!s) continue;
      s.t += dt;
      s.v.y -= 12 * dt; s.p.addScaledVector(s.v, dt);
      const gy = L.groundAt(s.p.x, s.p.y + 0.1, s.p.z) + s.s * 0.5;
      if (s.p.y < gy) { s.p.y = gy; if (Math.abs(s.v.y) > 1) { this.decal(s.p.x, s.p.z, 0.3 + Math.random() * 0.3, gy - s.s * 0.5); } s.v.y *= -0.25; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.5); }
      else if (Math.random() < 0.3) this.blood.spawn(s.p.x, s.p.y, s.p.z, s.v.x * 0.2, s.v.y * 0.2, 0, { life: 1, size: 0.015, color: BLOOD, drag: 0.5, grav: 12, kind: 0, stretch: 0.04 });
      s.r.x += s.w.x * dt; s.r.y += s.w.y * dt;
      q.setFromEuler(s.r); m.compose(s.p, q, sc.set(s.s, s.s * 0.7, s.s * 0.9)); g.mesh.setMatrixAt(n++, m);
    }
    g.mesh.count = n; g.mesh.instanceMatrix.needsUpdate = true;
    // tracers
    for (let k = this.tracers.length - 1; k >= 0; k--) {
      const t = this.tracers[k]; t.t += dt;
      const head = t.t * t.speed;
      if (head - 4 > t.len) { this.game.scene.remove(t.m); this.tracers.splice(k, 1); continue; }
      const tail = Math.max(0, head - 5), hd = Math.min(head, t.len);
      t.m.position.copy(t.from).addScaledVector(t.dir, tail); t.m.scale.x = Math.max(0.01, hd - tail);
    }
    // trails
    for (let k = this.trails.length - 1; k >= 0; k--) {
      const tr = this.trails[k];
      if (tr.active) { const pts = tr.getPoints(); if (pts) tr.hist.unshift([pts[0].clone(), pts[1].clone()]); else tr.active = false; }
      else { tr.fade -= dt * 8; tr.hist.unshift(tr.hist[0]); }
      if (tr.hist.length > tr.N) tr.hist.length = tr.N;
      if (tr.fade <= 0) { this.game.scene.remove(tr.mesh); tr.mesh.geometry.dispose(); this.trails.splice(k, 1); continue; }
      tr.mesh.material.uniforms.fade.value = Math.max(0, tr.fade);
      const pos = tr.mesh.geometry.attributes.position.array, uv = tr.mesh.geometry.attributes.uv.array;
      const h = tr.hist; const L2 = h.length;
      // catmull-rom-ish densify not needed at 60fps; simple fill
      for (let i = 0; i < tr.N; i++) {
        const e = h[Math.min(i, L2 - 1)];
        pos.set([e[0].x, e[0].y, e[0].z], i * 6); pos.set([e[1].x, e[1].y, e[1].z], i * 6 + 3);
        const age = i / (tr.N - 1);
        uv.set([age, 0, age, 1], i * 4);
      }
      tr.mesh.geometry.attributes.position.needsUpdate = true; tr.mesh.geometry.attributes.uv.needsUpdate = true;
    }
  }
}

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { stripLayout, pbUniforms, PB_GLSL } from './pushbroom.js';
import { ledTexture } from '../world/signs.js';

/**
 * A painted room: collision boxes for gameplay, a rough blockout for depth, and one long painted strip projected onto
 * the blockout. Same interface the game expects from a level (solids, spawns, lamps, update, ...).
 *
 * Without a painting yet, the blockout renders in "clay" so the room is playable while the art is being made.
 * renderGuide() renders the line-art guide strip that the paintings are generated from.
 */

const KIND = { building: 1, ticker: 2, road: 3, sidewalk: 3, sky: 4, neon: 5, lampWarm: 6, lampCool: 6, paint: 7, gate: 8, barrierPlay: 9, dock: 10, catwalk: 11 };
const ALBEDO = {
  sky: 0x161b28, building: 0x4a4f5c, neon: 0xff3ca0, overpass: 0x6a6e74, ticker: 0x0d1014, pillar: 0x5a5e64,
  lampCool: 0xd8f2ff, lampWarm: 0xfff0c8, apc: 0x585c4a, wheel: 0x15161a, car: 0xb8b8bc, carGlass: 0x1c2228,
  barrier: 0x8a8a86, pole: 0x26282c, road: 0x2a2c30, sidewalk: 0x3c3e42, curb: 0x707070, paint: 0xc8c8c0,
  barrierPlay: 0x9a9a94, dumpster: 0x2f5a4a, dock: 0x6c6c68, crate: 0x7a5a3a, catwalk: 0x3a3d42, rail: 0xc8a020,
  post: 0x3a3d42, wall: 0x55585e, gate: 0x6a6e74, planter: 0x4a4a4c, poleNear: 0x1e2024,
};
const EMISSIVE = { lampCool: 2.2, lampWarm: 2.4, neon: 1.6 };

const GUIDE_VS = /* glsl */`
  ${PB_GLSL}
  varying vec3 vW; varying vec3 vN; varying float vD;
  void main(){
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  #ifdef PUSHBROOM
    vec3 pb = pbProject(w.xyz); vD = pb.z;
    gl_Position = vec4(pb.x * 2.0 - 1.0, pb.y * 2.0 - 1.0, clamp(pb.z / 400.0, 0.0, 1.0) * 2.0 - 1.0, 1.0);
  #else
    vD = -(viewMatrix * w).z;
    gl_Position = projectionMatrix * viewMatrix * w;
  #endif
  }`;

const GUIDE_FS = /* glsl */`
  uniform vec3 albedo; uniform float emissive, kind, mode, objId; uniform vec4 bounds; uniform sampler2D tText;
  varying vec3 vW; varying vec3 vN; varying float vD;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec3 n = normalize(vN);
    if (mode > 1.5) { gl_FragColor = vec4(vD, 0.0, 0.0, 1.0); return; }
    if (mode > 0.5) { gl_FragColor = vec4(n * 0.5 + 0.5, objId / 1024.0); return; }
    vec3 base = albedo; float emi = emissive;
    bool front = n.z > 0.5;
    if (kind == 1.0 && front) {                        // building: window grid, storefront band on the ground floor
      vec2 cell = vec2(floor((vW.x - bounds.x) / 3.0), floor((vW.y - 1.0) / 3.2));
      vec2 f = vec2(fract((vW.x - bounds.x) / 3.0), fract((vW.y - 1.0) / 3.2));
      float h = hash(cell + bounds.x);
      if (vW.y < 4.0) { if (vW.y > 0.6 && vW.y < 3.4 && f.x > 0.08 && f.x < 0.92 && h < 0.45) { base = vec3(0.9, 0.62, 0.35); emi = 0.6; } }
      else if (f.x > 0.28 && f.x < 0.72 && f.y > 0.25 && f.y < 0.78 && vW.y < bounds.w - 1.0) {
        base = h < 0.22 ? vec3(0.95, 0.7, 0.4) : h < 0.3 ? vec3(0.55, 0.8, 0.95) : vec3(0.07, 0.08, 0.1);
        emi = h < 0.3 ? 0.7 : 0.0;
      }
    }
    if (kind == 2.0 && front) {                        // ticker text
      vec2 uv = vec2((vW.x - bounds.x) / 32.0, (vW.y - bounds.y) / (bounds.w - bounds.y));
      vec3 t = texture2D(tText, vec2(fract(uv.x), uv.y)).rgb; base = max(base, t); emi = max(emi, dot(t, vec3(0.33)) * 1.2);
    }
    if (kind == 4.0) base = mix(vec3(0.03, 0.035, 0.06), base, clamp(1.0 - (vW.y - 10.0) / 30.0, 0.0, 1.0));
    if (kind == 8.0 && front) base *= 0.75 + 0.25 * step(0.5, fract(vW.y * 3.0));   // shutter slats
    if (kind == 9.0 && front) base = mix(base, vec3(0.75, 0.12, 0.08), step(0.6, fract((vW.x + vW.y) * 1.4)) * step(0.55, vW.y));
    if (kind == 10.0 && vW.y > 1.62 && front) base = vec3(0.8, 0.6, 0.1);
    float lam = 0.32 + 0.68 * max(0.0, dot(n, normalize(vec3(-0.3, 0.65, 0.7))));
    vec3 c = base * lam * (1.0 - min(emi, 1.0)) + base * emi;
    c = mix(c, vec3(0.14, 0.16, 0.22), smoothstep(20.0, 45.0, vD) * 0.4 * (1.0 - min(emi, 1.0)));
    gl_FragColor = vec4(c, 1.0);
  }`;

const PAINT_VS = /* glsl */`
  varying vec3 vW; varying vec3 vN; varying vec4 vReflUv; uniform mat4 reflMatrix;
  void main(){
    vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
    vReflUv = reflMatrix * w; gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const PAINT_FS = /* glsl */`
  ${PB_GLSL}
  uniform sampler2D tPaint, tDepth, tReflect; uniform vec2 depthTexel; uniform float gain, satBoost, reflAmt, time;
  varying vec3 vW; varying vec3 vN; varying vec4 vReflUv;
  // undo the post chain (exposure, saturation, ACES, contrast) so the painting reaches the screen close to as painted
  vec3 invTone(vec3 y){
    y = pow(clamp(y, 0.0, 0.96), vec3(1.0 / 1.12));
    vec3 a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, c = -0.000090537 - 0.238081 * y;
    vec3 v = (-b + sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a);
    return v * 0.6 / 0.86;
  }
  void main(){
    vec3 pb = pbProject(vW);
    vec2 uv = pb.xy;
    float eps = 0.03 * pb.z + 0.12;
    vec3 col; float shade = 1.0;
    vec3 n = normalize(vN);
    if (abs(n.x) > 0.7) {
      // side faces run along the camera axis, so the painting never saw them: stretch the front face's edge, in shade
      col = texture2D(tPaint, uv - vec2(sign(n.x) * 3.0 * depthTexel.x, 0.0)).rgb; shade = 0.45;
    } else if (pb.z > texture2D(tDepth, uv).r + eps) {
      // this surface is hidden behind something nearer in the painting: borrow it from the nearest column where it shows
      // (mirrored across the occluder's edge when possible, so a revealed strip is not one smeared column)
      vec2 best = uv; bool found = false;
      for (int i = 1; i <= 64; i++) {
        vec2 o = vec2(float(i) * 2.0 * depthTexel.x, 0.0);
        if (abs(texture2D(tDepth, uv + o).r - pb.z) < eps) { best = abs(texture2D(tDepth, uv + 2.0 * o).r - pb.z) < eps ? uv + 2.0 * o : uv + o; found = true; break; }
        if (abs(texture2D(tDepth, uv - o).r - pb.z) < eps) { best = abs(texture2D(tDepth, uv - 2.0 * o).r - pb.z) < eps ? uv - 2.0 * o : uv - o; found = true; break; }
      }
      col = texture2D(tPaint, best).rgb; shade = found ? 0.75 : 0.3;
    } else col = texture2D(tPaint, uv).rgb;
    col *= shade;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = max(mix(vec3(l), col, satBoost), 0.0);
    vec3 o = invTone(col) * gain;
  #ifdef FLOOR
    // live reflections of characters, sparks and muzzle flashes on the painted wet ground
    vec2 ruv = vReflUv.xy / vReflUv.w;
    vec3 rc = vec3(0.0);
    for (int i = -3; i <= 3; i++) rc += textureLod(tReflect, ruv + vec2(0.0, float(i) * 0.012), 2.0).rgb;
    o += rc / 7.0 * reflAmt;
  #endif
    gl_FragColor = vec4(o, 1.0);
  }`;

export class PaintedRoom {
  constructor(game, def) {
    this.game = game; this.def = def; this.scene = game.scene;
    this.sectors = def.sectors; this.extract = def.extract;
    this.solids = []; this.spawns = []; this.lamps = []; this.lampColors = []; this.dynamic = []; this.reflectSurfaces = [];
    this.min = def.min; this.max = def.max;
    this.L = stripLayout(def.strip);
    this.meshes = [];
  }

  solid(x0, x1, y0, y1, opts = {}) { const s = { x0, x1, y0, y1, oneWay: false, ledge: true, ...opts }; this.solids.push(s); return s; }

  groundAt(x, y, z) {
    let gy = 0;
    for (const s of this.solids) if (x >= s.x0 && x <= s.x1 && s.y1 <= y + 0.01 && s.y1 > gy && Math.abs(z) < 1.3) gy = s.y1;
    return gy;
  }

  async load() {
    if (new URLSearchParams(location.search).has('clay')) return;
    const url = import.meta.env.BASE_URL + this.def.paint;
    try {
      const tex = await new THREE.TextureLoader().loadAsync(url);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
      this.paintTex = tex;
    } catch { this.paintTex = null; }   // no painting yet: clay blockout
  }

  build() {
    const d = this.def, g = this.game;
    if (d.post) Object.assign(g.post.params, d.post);
    for (const s of d.solids) this.solid(s.x0, s.x1, s.y0, s.y1, s);
    for (const s of d.spawns || []) this.spawns.push({ ...s });
    for (const [x, y, z, k, r, gg, b] of d.lamps) { this.lamps.push(new THREE.Vector4(x, y, z, k)); this.lampColors.push(new THREE.Color(r, gg, b)); }
    // rain / mist / particle shaders take exactly 12 lamps: pad with dark ones far below the floor
    while (this.lamps.length < 12) { this.lamps.push(new THREE.Vector4(0, -500, 0, 0)); this.lampColors.push(new THREE.Color(0, 0, 0)); }
    // real lights so the characters pick up the painted lamps
    for (const [x, y, z, k, r, gg, b] of d.lamps) {
      if (k < 1) continue;
      const l = new THREE.PointLight(new THREE.Color(r, gg, b), 34 * k, 18, 1.5); l.position.set(x, y - 0.4, z + 1.2); this.scene.add(l);
    }
    this.textTex = ledTexture('LOCKDOWN  ·  ALL TRAFFIC DIVERTED  ·  CURFEW ACTIVE  ·  ', { w: 3072, h: 96, color: '#ffa640' });
    this.group = new THREE.Group(); this.scene.add(this.group);
    let id = 1;
    for (const b of d.blocks) {
      const mesh = new THREE.Mesh(blockGeometry(b));
      mesh.userData = { block: b, id: id++ };
      mesh.frustumCulled = false;
      this.meshes.push(mesh); this.group.add(mesh);
    }
    if (this.paintTex) this.applyPaint(); else for (const m of this.meshes) m.material = this.guideMaterial(m, false);
    this.reflectSurfaces = [this.group];
  }

  guideMaterial(mesh, pushbroom, mode = 0) {
    const b = mesh.userData.block;
    const col = b.color ? new THREE.Color(...b.color) : new THREE.Color(ALBEDO[b.tag] ?? 0x808080);
    return new THREE.ShaderMaterial({
      defines: pushbroom ? { PUSHBROOM: 1 } : {},
      uniforms: {
        ...pbUniforms(this.L), albedo: { value: col }, emissive: { value: EMISSIVE[b.tag] ?? (b.color ? 1.6 : 0) },
        kind: { value: KIND[b.tag] ?? 0 }, mode: { value: mode }, objId: { value: mesh.userData.id },
        bounds: { value: new THREE.Vector4(b.x0 ?? 0, b.y0 ?? 0, b.x1 ?? 0, b.y1 ?? 0) }, tText: { value: this.textTex },
      },
      vertexShader: GUIDE_VS, fragmentShader: GUIDE_FS, side: pushbroom ? THREE.DoubleSide : THREE.FrontSide,
    });
  }

  /** Render the whole blockout through the strip projection into a render target (mode 0 clay, 1 id/normal, 2 depth). */
  renderStrip(mode, w, h, type = THREE.HalfFloatType) {
    const r = this.game.renderer;
    const rt = new THREE.WebGLRenderTarget(w, h, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    const sc = new THREE.Scene(); sc.background = mode === 2 ? new THREE.Color(1e4, 0, 0) : new THREE.Color(0, 0, 0);
    for (const m of this.meshes) { const c = new THREE.Mesh(m.geometry, this.guideMaterial(m, true, mode)); c.frustumCulled = false; c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); sc.add(c); }
    const prev = r.getRenderTarget(), tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(rt); r.clear(); r.render(sc, new THREE.Camera()); r.setRenderTarget(prev); r.toneMapping = tm;
    sc.traverse((o) => o.material?.dispose());
    return rt;
  }

  applyPaint() {
    const L = this.L;
    this.group.updateMatrixWorld(true);
    // projector depth: what the painting sees at each texel, for the hidden-surface test
    const dw = Math.round(L.W / 2), dh = Math.round(L.H / 2);
    this.depthRT = this.renderStrip(2, dw, dh, THREE.FloatType);
    const refl = this.game.reflection;
    const common = {
      ...pbUniforms(L), tPaint: { value: this.paintTex }, tDepth: { value: this.depthRT.texture }, depthTexel: { value: new THREE.Vector2(1 / dw, 1 / dh) },
      gain: { value: 1.0 }, satBoost: { value: 1.12 }, reflAmt: { value: 0.7 }, time: this.game.uniforms.time,
      tReflect: { value: refl.rt.texture }, reflMatrix: { value: refl.textureMatrix },
    };
    this.paintUniforms = common;
    const mk = (floor) => new THREE.ShaderMaterial({ defines: floor ? { FLOOR: 1 } : {}, uniforms: common, vertexShader: PAINT_VS, fragmentShader: PAINT_FS });
    const solid = mk(false), floor = mk(true);
    for (const m of this.meshes) m.material = ['road', 'sidewalk'].includes(m.userData.block.tag) ? floor : solid;
  }

  /** Line-art guide strip: clay blockout with outlines. Returns a canvas W x H. */
  renderGuide() {
    const L = this.L, r = this.game.renderer;
    this.group.updateMatrixWorld(true);
    const clay = this.renderStrip(0, L.W, L.H), ids = this.renderStrip(1, L.W, L.H);
    const out = new THREE.WebGLRenderTarget(L.W, L.H, { type: THREE.UnsignedByteType });
    const q = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tClay: { value: clay.texture }, tId: { value: ids.texture }, px: { value: new THREE.Vector2(1 / L.W, 1 / L.H) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tClay, tId; uniform vec2 px; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tClay, vUv).rgb; vec4 me = texture2D(tId, vUv);
          float e = 0.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec4 o = texture2D(tId, vUv + vec2(float(x), float(y)) * px * 1.5);
            if (abs(o.a - me.a) > 0.0004) e = 1.0;
            else if (dot(o.rgb * 2.0 - 1.0, me.rgb * 2.0 - 1.0) < 0.8) e = max(e, 0.8);
          }
          c = mix(c, vec3(0.02), e * 0.85);
          gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
        }`,
    }));
    const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(out); q.render(r); r.setRenderTarget(null); r.toneMapping = tm;
    const buf = new Uint8Array(L.W * L.H * 4); r.readRenderTargetPixels(out, 0, 0, L.W, L.H, buf);
    const cv = document.createElement('canvas'); cv.width = L.W; cv.height = L.H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(L.W, L.H);
    for (let y = 0; y < L.H; y++) img.data.set(buf.subarray((L.H - 1 - y) * L.W * 4, (L.H - y) * L.W * 4), y * L.W * 4);
    ctx.putImageData(img, 0, 0);
    clay.dispose(); ids.dispose(); out.dispose();
    return cv;
  }

  update() {}
  addContactShadows(cs) { for (const [x, z, w, dd, k] of this.def.ao) cs.addStatic(x, z, w, dd, k); }
}

function blockGeometry(b) {
  let geo;
  if (b.type === 'box') {
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
    // the strip projection is non-linear in depth, so faces spanning depth get split finely
    geo = new THREE.BoxGeometry(w, h, d, 1, 1, Math.max(1, Math.ceil(d / 0.3)));
    geo.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  } else if (b.type === 'cyl') {
    geo = new THREE.CylinderGeometry(b.r, b.r, b.y1 - b.y0, 14, 1);
    geo.translate(b.x, (b.y0 + b.y1) / 2, b.z);
  } else {
    geo = new THREE.CylinderGeometry(b.r, b.r, b.z1 - b.z0, 18, 1).rotateX(Math.PI / 2);
    geo.translate(b.x, b.y, (b.z0 + b.z1) / 2);
  }
  return geo;
}

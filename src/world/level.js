import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batcher } from '../engine/assets.js';
import { makeWet } from './wetMaterial.js';
import { buildCity } from './city.js';
import { neonTexture, ledTexture, signMesh, tickerMesh } from './signs.js';

export const LEVEL_MIN = -6, LEVEL_MAX = 168;
const FACADE_Z = -11.2;

export class Level {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.solids = [];        // {x0,x1,y0,y1, oneWay, ledge}
    this.spawns = [];
    this.lamps = [];         // Vector4 for rain lighting
    this.lampColors = [];
    this.dynamic = [];       // objects with update(dt,t)
    this.strobes = [];
    this.aoSpots = [];       // [x, z, w, d, strength] static contact-shadow pools
  }

  solid(x0, x1, y0, y1, opts = {}) { const s = { x0, x1, y0, y1, oneWay: false, ledge: true, ...opts }; this.solids.push(s); return s; }

  build() {
    const g = this.game, A = g.assets, U = g.uniforms, scene = this.scene;
    const refl = g.reflection;

    // -------- ground: road + sidewalk
    const asph = A.textures.asphalt_02, conc = A.textures.concrete_wall_008, rust = A.textures.rusty_metal_02, plate = A.textures.metal_plate;
    const tiled = (set, rx, ry) => {
      const o = {}; for (const k in set) if (set[k]) { o[k] = set[k].clone(); o[k].repeat.set(rx, ry); o[k].needsUpdate = true; } return o;
    };
    const roadLen = LEVEL_MAX - LEVEL_MIN + 160;
    const at = tiled(asph, roadLen / 4, 24 / 4);
    const roadMat2 = null;
    const roadMat = makeWet(new THREE.MeshStandardMaterial({
      map: at.map, normalMap: at.normalMap, roughnessMap: at.arm, metalnessMap: at.arm, aoMap: at.arm, metalness: 0, roughness: 0.9, color: 0x2c2c30,
      normalScale: new THREE.Vector2(0.7, 0.7),
    }), { reflection: refl, wetness: 1, puddles: 0.6, uniforms: U, markings: true, nearFade: true });
    roadMat.metalness = 0.0; roadMat.envMapIntensity = 0.12;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 24), roadMat);
    road.rotation.x = -Math.PI / 2; road.position.set((LEVEL_MIN + LEVEL_MAX) / 2, 0, 5.9);
    road.receiveShadow = true; scene.add(road);
    this.reflectSurfaces = [road];

    const ct = tiled(conc, roadLen / 3, 5.5 / 3);
    const walkMat = makeWet(new THREE.MeshStandardMaterial({ map: ct.map, normalMap: ct.normalMap, roughnessMap: ct.arm, aoMap: ct.arm, color: 0x6c6a70, roughness: 1 }),
      { reflection: refl, wetness: 0.9, puddles: 0.35, uniforms: U }); walkMat.envMapIntensity = 0.2;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.18, 5.4), walkMat);
    walk.position.set((LEVEL_MIN + LEVEL_MAX) / 2, 0.09, -8.8); walk.receiveShadow = true; scene.add(walk); this.reflectSurfaces.push(walk);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.2, 0.3), new THREE.MeshStandardMaterial({ color: 0x4a4a50, roughness: 0.4, map: ct.map }));
    curb.position.set((LEVEL_MIN + LEVEL_MAX) / 2, 0.1, -6.1); curb.receiveShadow = true; scene.add(curb);

    // -------- facade buildings (kit)
    this.buildFacades();

    // -------- distant city
    buildCity(scene, U, LEVEL_MIN, LEVEL_MAX);

    // -------- monorail beam + train
    this.buildMonorail();

    // -------- elevated expressway with LED ticker
    this.buildOverpass(conc);

    // -------- props & lights
    this.buildStreetLights();
    this.buildProps();

    // -------- traversal structures
    this.buildTraversal(rust, plate);

    // -------- signage
    this.buildSigns();

    // -------- storefronts, facade light spill, street traffic
    this.buildStreetLife();

    // -------- foreground silhouettes (blurred by DOF)
    this.buildForeground();

    // -------- steam vents
    this.buildSteam([[12, 1.5], [101, -1.2], [55, -3.2], [72, 2.4], [140, -2.6], [158, 1.0], [30, -9.0], [124, -9.2]]);

    // -------- enemy spawns
    this.spawns.push(
      { x: 22, type: 'rifle' }, { x: 27, type: 'blade' },
      { x: 37, type: 'rifle' },
      { x: 60, y: 5.25, type: 'blade' }, { x: 72, y: 5.25, type: 'rifle' },
      { x: 98, type: 'blade' }, { x: 104, type: 'rifle' }, { x: 108, type: 'blade' },
      { x: 128, type: 'rifle' }, { x: 132, type: 'blade' }, { x: 138, type: 'heavy' }, { x: 145, type: 'rifle' }, { x: 150, type: 'blade' },
      { x: 44, type: 'drone' }, { x: 84, y: 5.25, type: 'drone' }, { x: 114, type: 'drone' }, { x: 147, type: 'drone' }, { x: 156, type: 'drone' },
    );
  }

  buildFacades() {
    const A = this.game.assets, scene = this.scene;
    const apt = A.kit('apt'), fac = A.kit('factory');
    const bat = new Batcher();
    const glassBat = [];
    const m = new THREE.Matrix4();
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const place = (kit, name, x, y, z, color) => {
      const p = kit[name]; if (!p) return null;
      m.makeTranslation(x - p.box.min.x, y - p.box.min.y, z);
      bat.add(p, m, color);
      return p;
    };
    const windows = ['window_centered_large_01', 'window_centered_double_01', 'window_centered_small_01', 'window_offset_small_01', 'window_centered_large_02', 'window_centered_double_02'];
    const blocks = [];
    // apartment blocks alternate with factory blocks
    let x = LEVEL_MIN - 30;
    let bi = 0;
    while (x < LEVEL_MAX + 30) {
      const kind = bi % 3 === 1 ? 'factory' : 'apt';
      const cols = 4 + Math.floor(rnd() * 4);
      const floors = 6 + Math.floor(rnd() * 5);
      const z = FACADE_Z - (bi % 2) * 0.8;
      blocks.push({ x, cols, floors, kind, z });
      for (let c = 0; c < cols; c++) {
        const cx = x + c * 3;
        for (let f = 0; f < floors; f++) {
          const y = 0.18 + f * 3;
          if (kind === 'apt') {
            if (f === 0) {
              place(apt, rnd() < 0.5 ? 'wall_door_centered_large_01' : 'wall_standard_standard_01', cx, y, z);
              continue;
            }
            const wn = windows[Math.floor(rnd() * windows.length)];
            const p = place(apt, 'wall_' + wn, cx, y, z);
            const lit = rnd();
            const col = lit < 0.68 ? new THREE.Color(0.004, 0.004, 0.006) : lit < 0.9 ? new THREE.Color(1.0, 0.5, 0.22).multiplyScalar(0.25 + rnd() ** 2 * 1.4) : lit < 0.96 ? new THREE.Color(0.3, 0.55, 1.0).multiplyScalar(0.2 + rnd() * 0.8) : new THREE.Color(1.0, 0.2, 0.5).multiplyScalar(0.6);
            if (apt[wn] && p) { m.makeTranslation(cx - p.box.min.x, y - p.box.min.y, z); bat.add(apt[wn], m, col); }
          } else {
            if (f === 0) { place(fac, rnd() < 0.5 ? 'wall_garage_door_01' : 'wall_standard_standard_01', cx, y, z) || place(fac, 'wall_standard_standard_01', cx, y, z); continue; }
            const ok = place(fac, 'wall_window_tall_large_03', cx, y, z) || place(fac, 'wall_standard_standard_01', cx, y, z);
            const wp = fac['window_tall_large_03'];
            if (wp && ok) { const lit = rnd(); m.makeTranslation(cx - ok.box.min.x, y - ok.box.min.y, z); bat.add(wp, m, lit < 0.7 ? new THREE.Color(0.003, 0.003, 0.004) : new THREE.Color(0.6, 0.85, 0.7).multiplyScalar(0.05 + rnd() ** 2 * 0.35)); }
          }
        }
        // cornice + crown
        const topY = 0.18 + floors * 3;
        if (kind === 'apt') { place(apt, 'crown_standard_standard_01', cx, topY, z); place(apt, 'cornice_standard_standard_01', cx, 3.18, z); }
        else place(fac, 'cornice02_standard_standard_01', cx, topY - 0.2, z);
      }
      // side wall returns so the block reads as a volume
      x += cols * 3 + (rnd() < 0.4 ? 2.5 : 0);
      bi++;
    }
    const glassify = (mat) => {
      if (!/glass/i.test(mat.name)) {
        const mm = mat.clone();
        mm.color = mm.color.clone().multiplyScalar(0.55); mm.envMapIntensity = 0.8;
        // cheap wall-wash: the 12 street-level lamps (shared with the rain) light the facade texture
        const lamps = this.lamps, cols = this.lampColors;
        mm.onBeforeCompile = (sh) => {
          sh.uniforms.wLamps = { value: lamps }; sh.uniforms.wCols = { value: cols };
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
            .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
              #ifdef USE_INSTANCING
                vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
              #else
                vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
              #endif`);
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
              uniform vec4 wLamps[12]; uniform vec3 wCols[12]; varying vec3 vWP;
              float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
              float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
                return mix(mix(gHash(i), gHash(i+vec2(1,0)), f.x), mix(gHash(i+vec2(0,1)), gHash(i+vec2(1,1)), f.x), f.y); }`)
            .replace('#include <map_fragment>', `#include <map_fragment>
              {
                // rain leaks: long vertical streaks hanging under sills and cornices
                float col = floor(vWP.x * 2.3);
                float leak = gNoise(vec2(col * 3.7, vWP.y * 0.35)) * smoothstep(0.55, 0.95, gHash(vec2(col, 7.0)));
                leak *= smoothstep(0.0, 0.6, fract(vWP.y / 3.0 + 0.1)) * 0.9;
                float blotch = gNoise(vWP.xy * vec2(0.6, 0.9)) * gNoise(vWP.xy * 2.7 + 9.0);
                float ground = 1.0 - smoothstep(0.2, 2.2, vWP.y);
                float grime = clamp(leak * 0.55 + blotch * 0.45 + ground * 0.45, 0.0, 0.85);
                diffuseColor.rgb *= 1.0 - grime * 0.6;
                diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.95, 1.05), gNoise(vWP.xy * 0.15));
              }`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
              for (int i = 0; i < 12; i++) {
                vec3 lv = (viewMatrix * vec4(wLamps[i].xyz, 1.0)).xyz + vViewPosition;
                float d2 = dot(lv, lv);
                float ndl = max(dot(normal, normalize(lv)), 0.0);
                reflectedLight.directDiffuse += material.diffuseColor * wCols[i] * (wLamps[i].w * ndl * 1.1 / (1.0 + d2 * 0.22));
              }`);
        };
        mm.customProgramCacheKey = () => 'wallwash';
        return mm;
      }
      const gm = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.12, metalness: 0.9, emissive: 0xffffff, emissiveIntensity: 1.0, envMapIntensity: 0.12 });
      gm.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldP = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            #if defined(USE_COLOR)
              // interior mapping: ray-trace a 3x3x3 m room box behind each window
              vec3 V = normalize(vWorldP - cameraPosition);
              vec2 cell = floor(vec2(vWorldP.x / 3.0, (vWorldP.y - 0.18) / 3.0));
              vec3 rp = vec3(fract(vWorldP.x / 3.0) * 3.0, fract((vWorldP.y - 0.18) / 3.0) * 3.0, 0.0);
              float tx = V.x > 0.0 ? (3.0 - rp.x) / V.x : -rp.x / min(V.x, -1e-4);
              float ty = V.y > 0.0 ? (3.0 - rp.y) / V.y : -rp.y / min(V.y, -1e-4);
              float tz = 3.0 / max(-V.z, 1e-3);
              float t = min(min(tx, ty), tz);
              vec3 h = rp + V * t;
              float hr = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
              float hr2 = fract(hr * 17.31);
              vec3 room;
              vec3 wallC = mix(vec3(0.85, 0.78, 0.68), vec3(0.6, 0.72, 0.8), step(0.6, hr)) * (0.75 + 0.5 * fract(hr * 7.3));
              if (t == tz) {
                room = wallC;
                float shelf = step(abs(h.x - (0.7 + hr * 1.6)), 0.3 + hr * 0.35) * step(h.y, 0.9 + hr * 1.1);
                float frame = step(abs(h.x - (2.2 - hr)), 0.25) * step(abs(h.y - 1.9), 0.3) * step(0.5, hr2);
                float figure = step(0.82, hr2) * step(length(vec2((h.x - 1.5) * 2.2, max(h.y - 1.1, 0.0) * 0.9)) + step(h.y, 0.0), 0.55) * step(0.2, h.y);
                room *= (1.0 - shelf * 0.7) * (1.0 + frame * 0.5) * (1.0 - figure * 0.85);
              } else if (t == ty) room = V.y > 0.0 ? vec3(0.42, 0.4, 0.38) : vec3(0.2, 0.17, 0.15);
              else room = wallC * 0.45;
              vec2 lc = vec2(0.8 + hr2 * 1.4, -1.2 - hr * 1.2);
              float lamp = exp(-dot(h.xz - lc, h.xz - lc) * 2.5) * smoothstep(2.6, 3.0, h.y) * 3.0;
              float pool = exp(-dot(h.xz - lc, h.xz - lc) * 0.5) * (t == tz ? smoothstep(0.0, 2.8, h.y) : 1.0);
              room = room * (0.25 + 0.75 * pool) * (0.5 + 0.5 * exp(-t * 0.25)) + lamp;
              float blinds = mix(1.0, 0.45 + 0.55 * step(0.4, fract(vWorldP.y * 9.0)), step(0.6, hr2) * step(1.6 + hr * 1.2, rp.y));
              totalEmissiveRadiance = vColor.rgb * room * blinds * 1.5;
            #endif
            diffuseColor.rgb = vec3(0.02);`);
      };
      return gm;
    };
    const grp = new THREE.Group(); scene.add(grp);
    bat.build(grp, { receiveShadow: true, materialOverride: glassify });
    this.blocks = blocks;

    // back fill: dark mass behind facades so sky doesn't show through gaps
    const backMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.7, metalness: 0.3 });
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.03).multiplyScalar(6) });
    for (const b of blocks) {
      const w = b.cols * 3, hgt = 0.18 + b.floors * 3 + (b.kind === 'apt' ? 0.75 : 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, hgt, 9), backMat);
      back.position.set(b.x + w / 2, hgt / 2, b.z - 4.6); scene.add(back);
      // rooftop silhouettes: water tank, vents, antenna, billboard frame
      const r = (b.x * 13.7) % 1;
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 14), roofMat); tank.position.set(b.x + w * (0.2 + r * 0.5), hgt + 2.6, b.z - 3); scene.add(tank);
      for (let k = 0; k < 4; k++) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), roofMat); leg.position.set(tank.position.x + (k % 2 ? 0.8 : -0.8), hgt + 0.75, b.z - 3 + (k < 2 ? 0.8 : -0.8)); scene.add(leg); }
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 6 + r * 6, 5), roofMat); ant.position.set(b.x + w * (0.8 - r * 0.3), hgt + 3 + r * 3, b.z - 2); scene.add(ant);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), red); beacon.position.set(ant.position.x, hgt + 6 + r * 6, b.z - 2); scene.add(beacon);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.6), roofMat); vent.position.set(b.x + w * 0.55, hgt + 0.55, b.z - 1.5); scene.add(vent);
      // drainpipe & cables down the facade
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, hgt, 6), roofMat); pipe.position.set(b.x + 0.15, hgt / 2, b.z + 0.25); scene.add(pipe);
    }

    // fire escapes on a few blocks
    const fe = A.kit('fire_escape');
    const febat = new Batcher();
    for (const b of blocks) {
      if (b.kind !== 'apt' || b.x < LEVEL_MIN - 10) continue;
      const fx = b.x + Math.min(b.cols - 2, 2) * 3 + 3;
      for (let f = 1; f < b.floors; f++) {
        const y = 0.18 + f * 3 + 0.1;
        for (const n of ['modular_fire_escape_platform_middle', 'modular_fire_escape_railing_middle', 'modular_fire_escape_stairs']) {
          const p = fe[n]; if (!p) continue;
          const yy = n.includes('stairs') ? y - 3.0 : n.includes('railing') ? y + 0.05 : y - 0.75;
          m.makeTranslation(fx - (p.box.min.x + p.box.max.x) / 2, yy - p.box.min.y, b.z + 0.25 - p.box.min.z);
          if (n.includes('stairs') && f === 1) continue;
          febat.add(p, m);
        }
      }
    }
    febat.build(grp, { castShadow: true });
    this.buildGreebles(blocks);
  }

  /** Facade kitbash: AC units, conduits, junction boxes, door lamps, dishes and sagging cables, merged per material. */
  buildGreebles(blocks) {
    const scene = this.scene;
    let sd = 4242; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const G = { metal: [], ac: [], grille: [], dark: [], warm: [], led: [], cable: [] };
    const box = (arr, w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); arr.push(g); };
    const cyl = (arr, r, h, x, y, z, axis = 'y', seg = 8) => {
      const g = new THREE.CylinderGeometry(r, r, h, seg);
      if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
      g.translate(x, y, z); arr.push(g);
    };
    for (const b of blocks) {
      if (b.x < LEVEL_MIN - 40) continue;
      const w = b.cols * 3, fz = b.z + 0.2, topY = 0.18 + b.floors * 3;
      // window AC units with grille, bracket and a drip pipe
      if (b.kind === 'apt') for (let c = 0; c < b.cols; c++) for (let f = 1; f < b.floors; f++) {
        if (rnd() > 0.3) continue;
        const cx = b.x + c * 3 + 1.5 + (rnd() - 0.5) * 0.6, y = 0.18 + f * 3 + 0.55;
        const aw = 0.7 + rnd() * 0.2;
        box(G.ac, aw, 0.48, 0.5, cx, y, fz + 0.25);
        box(G.grille, aw * 0.86, 0.38, 0.02, cx, y, fz + 0.51);
        box(G.metal, aw + 0.1, 0.04, 0.55, cx, y - 0.27, fz + 0.25);
        box(G.metal, 0.04, 0.3, 0.04, cx - aw * 0.4, y - 0.42, fz + 0.06);
        box(G.metal, 0.04, 0.3, 0.04, cx + aw * 0.4, y - 0.42, fz + 0.06);
        if (rnd() < 0.5) cyl(G.dark, 0.012, 0.8 + rnd() * 1.5, cx + aw * 0.35, y - 0.9, fz + 0.4, 'y', 4);
        if (rnd() < 0.25) box(G.led, 0.03, 0.03, 0.01, cx + aw * 0.3, y + 0.12, fz + 0.52);
      }
      // vertical conduits with brackets
      const nc = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < nc; k++) {
        const px = b.x + 0.4 + rnd() * (w - 0.8), r = 0.025 + rnd() * 0.05, h = topY * (0.5 + rnd() * 0.5);
        cyl(G.metal, r, h, px, h / 2, fz + r + 0.02, 'y', 8);
        for (let yy = 1.2; yy < h; yy += 1.4 + rnd() * 0.6) box(G.dark, r * 2 + 0.06, 0.05, r * 2 + 0.06, px, yy, fz + r);
        if (rnd() < 0.5) { const yy = 3 * (1 + Math.floor(rnd() * (b.floors - 1))) + 0.4; const len = 1 + rnd() * 3; cyl(G.metal, r * 0.8, len, px + len / 2 * (rnd() < 0.5 ? -1 : 1), yy, fz + r + 0.02, 'x', 8); }
      }
      // ground-floor horizontal service run with junction boxes and meters
      cyl(G.metal, 0.05, w, b.x + w / 2, 2.85, fz + 0.08, 'x', 8);
      cyl(G.dark, 0.03, w, b.x + w / 2, 2.7, fz + 0.06, 'x', 6);
      for (let x = b.x + 1 + rnd() * 2; x < b.x + w - 1; x += 3 + rnd() * 4) {
        const bw = 0.35 + rnd() * 0.35, bh = 0.45 + rnd() * 0.4;
        box(G.ac, bw, bh, 0.18, x, 1.5 + rnd() * 0.5, fz + 0.09);
        if (rnd() < 0.6) box(G.led, 0.025, 0.025, 0.01, x + bw * 0.3, 1.9, fz + 0.19);
        cyl(G.dark, 0.02, 1.0, x, 2.3, fz + 0.05, 'y', 4);
      }
      // warm lamp boxes above doors
      for (let c = 0; c < b.cols; c++) if (rnd() < 0.35) {
        const x = b.x + c * 3 + 1.5;
        box(G.metal, 0.35, 0.12, 0.3, x, 3.05, fz + 0.15);
        box(G.warm, 0.26, 0.02, 0.2, x, 2.985, fz + 0.18);
      }
      // satellite dishes on random sills
      for (let c = 0; c < b.cols; c++) if (rnd() < 0.15) {
        const y = 0.18 + (1 + Math.floor(rnd() * (b.floors - 1))) * 3 + 1.6, x = b.x + c * 3 + (rnd() < 0.5 ? 0.3 : 2.7);
        const d = new THREE.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, 0, 0.7); d.rotateX(Math.PI / 2 - 0.3); d.rotateY((rnd() - 0.5) * 0.8); d.translate(x, y, fz + 0.45); G.ac.push(d);
        box(G.metal, 0.03, 0.03, 0.4, x, y, fz + 0.2);
      }
      // cables sagging across the block face and to the next block
      for (let k = 0; k < 3; k++) {
        const y0 = 3.4 + rnd() * (topY - 5), y1 = y0 + (rnd() - 0.5) * 2, x0 = b.x + rnd() * w * 0.3, x1 = x0 + w * (0.5 + rnd() * 0.8);
        const sag = 0.4 + rnd() * 1.2, pts = [];
        for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag, fz + 0.15 + Math.sin(t * Math.PI) * 0.3)); }
        G.cable.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.013 + rnd() * 0.012, 4));
      }
    }
    const mats = {
      metal: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.45, metalness: 0.85 }),
      ac: new THREE.MeshStandardMaterial({ color: 0x6d6a62, roughness: 0.6, metalness: 0.4 }),
      grille: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.8, metalness: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.6, metalness: 0.6 }),
      warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.22).multiplyScalar(5) }),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1, 0.4).multiplyScalar(6) }),
      cable: new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.5, metalness: 0.3 }),
    };
    for (const k in G) {
      if (!G[k].length) continue;
      const geo = mergeGeometries(G[k].map((g) => g.index ? g.toNonIndexed() : g));
      const mesh = new THREE.Mesh(geo, mats[k]); mesh.castShadow = k !== 'cable' && k !== 'led' && k !== 'warm'; mesh.receiveShadow = true;
      scene.add(mesh);
    }
    // grille slats via a stripe texture
    const c = document.createElement('canvas'); c.width = 8; c.height = 32; const g = c.getContext('2d');
    g.fillStyle = '#222'; g.fillRect(0, 0, 8, 32); g.fillStyle = '#888'; for (let i = 0; i < 32; i += 4) g.fillRect(0, i, 8, 2);
    const st = new THREE.CanvasTexture(c); st.colorSpace = THREE.SRGBColorSpace;
    mats.grille.map = st; mats.grille.color.set(0x555555);
  }

  buildMonorail() {
    const U = this.game.uniforms, scene = this.scene;
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, metalness: 0.4 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(LEVEL_MAX - LEVEL_MIN + 300, 1.2, 2.2), beamMat);
    beam.position.set((LEVEL_MIN + LEVEL_MAX) / 2, 22, -24); scene.add(beam);
    for (let x = LEVEL_MIN - 140; x < LEVEL_MAX + 140; x += 26) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 22, 1.6), beamMat); p.position.set(x, 11, -24); scene.add(p);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 2.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.15, 0.1).multiplyScalar(6) }));
      l.position.set(x, 21.3, -24); scene.add(l);
    }
    // train: line of cars with lit windows
    const train = new THREE.Group();
    const carMat = new THREE.MeshStandardMaterial({ color: 0x22252c, roughness: 0.35, metalness: 0.7 });
    const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.9, 1.0).multiplyScalar(2.5) });
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new RoundedBoxGeometry(13.5, 2.6, 2.8, 3, 0.5), carMat); c.position.x = i * 14; train.add(c);
      const w = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 2.85), winMat); w.position.set(i * 14, 0.3, 0); train.add(w);
    }
    const head = new THREE.PointLight(0xaaccff, 0, 30); train.add(head);
    train.position.set(-200, 24, -24); scene.add(train);
    let tx = -200;
    this.dynamic.push({ update: (dt) => { tx += dt * 32; if (tx > LEVEL_MAX + 260) tx = LEVEL_MIN - 280; train.position.x = tx; } });
  }

  buildOverpass(conc) {
    const U = this.game.uniforms, scene = this.scene;
    const tile = (set, rx, ry) => { const o = {}; for (const k in set) if (set[k]) { o[k] = set[k].clone(); o[k].repeat.set(rx, ry); o[k].needsUpdate = true; } return o; };
    const segs = [[-34, 41], [91, 196]];
    const Z0 = -4.3, Z1 = -11.6, YB = 6.1, YT = 7.7;
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.45, metalness: 0.8 });
    const sodium = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.18).multiplyScalar(4) });
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.08, 0.04).multiplyScalar(10) });
    const coneTex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
      g.translate(32, 0); g.scale(1, 3.2);
      const gr = g.createRadialGradient(0, 0, 1, 0, 0, 40); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(-32, 0, 64, 40); return new THREE.CanvasTexture(c);
    })();
    const text = '  ·  CURFEW IN EFFECT  ·  ALL TRANSIT SUSPENDED  ·  SECTOR 9 SEALED  ·  CHECKPOINT AHEAD  ·  REPORT UNREGISTERED UNITS  ';
    for (const [a, b] of segs) {
      const len = b - a, cx = (a + b) / 2;
      const ct = tile(conc, len / 4, 0.6);
      const concMat = new THREE.MeshStandardMaterial({ map: ct.map, normalMap: ct.normalMap, roughnessMap: ct.arm, aoMap: ct.arm, color: 0x5d5d63, roughness: 1 });
      // deck slab + fascia girder
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len, YT - YB, Z0 - Z1), concMat);
      deck.position.set(cx, (YB + YT) / 2, (Z0 + Z1) / 2); deck.receiveShadow = true; scene.add(deck);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.35, 0.5), concMat); lip.position.set(cx, YB - 0.1, Z0 - 0.1); scene.add(lip);
      // parapet with rail
      const par = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.35), concMat); par.position.set(cx, YT + 0.42, Z0 + 0.05); scene.add(par);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), darkMetal); rail.position.set(cx, YT + 1.25, Z0 + 0.05); scene.add(rail);
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), darkMetal, Math.ceil(len / 1.5));
      for (let i = 0; i < posts.count; i++) { posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(a + 0.75 + i * 1.5, YT + 1.03, Z0 + 0.05)); }
      scene.add(posts);
      // ticker housing on the fascia: riveted panel cladding washed by its own trim lights
      const at = this.armorTex();
      const bmp = at.bump.clone(); bmp.wrapS = bmp.wrapT = THREE.RepeatWrapping; bmp.repeat.set(len / 7, 1); bmp.needsUpdate = true;
      const rgh = at.rough.clone(); rgh.wrapS = rgh.wrapT = THREE.RepeatWrapping; rgh.repeat.set(len / 7, 1); rgh.needsUpdate = true;
      const clad = new THREE.MeshStandardMaterial({ color: 0x3c424a, roughness: 0.7, metalness: 0.6, bumpMap: bmp, bumpScale: 3, roughnessMap: rgh, envMapIntensity: 1.2 });
      clad.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPc;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPc = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPc;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            // grazing wash from the trim strips above and below the ticker, pooled under each downlight
            float yb = abs(vWPc.y - ${(YB + 0.05).toFixed(2)}), yt = abs(vWPc.y - ${(YT - 0.05).toFixed(2)});
            float pool = 0.55 + 0.45 * pow(abs(sin(vWPc.x * 0.448)), 6.0);
            float wash = (exp(-yb * 2.6) + exp(-yt * 3.2) * 0.7) * pool;
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.45) * wash * 2.4 + diffuseColor.rgb * vec3(0.35, 0.45, 0.6) * 0.25;`);
      };
      const housing = new THREE.Mesh(new THREE.BoxGeometry(len, YT - YB + 0.5, 0.5), clad);
      housing.position.set(cx, (YB + YT) / 2, Z0 + 0.05); scene.add(housing);
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(len - 6.2, 1.2, 0.3), darkMetal); bezel.position.set(cx, (YB + YT) / 2, Z0 + 0.32); scene.add(bezel);
      for (const by of [YB - 0.05, YT + 0.12]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.7), clad); band.position.set(cx, by, Z0 + 0.2); scene.add(band);
      }
      const trim = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.5).multiplyScalar(1.1) }));
      trim.position.set(cx, YB + 0.08, Z0 + 0.56); scene.add(trim);
      const bolts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.25), darkMetal, Math.ceil(len / 7));
      for (let i = 0; i < bolts.count; i++) bolts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(a + 1.6 + i * 7, (YB + YT) / 2, Z0 + 0.35));
      scene.add(bolts);
      const tk = tickerMesh(text, len - 6.6, 1.0, U, { color: '#ffa640', intensity: 1.7, scroll: 0.9 });
      tk.position.set(cx, (YB + YT) / 2, Z0 + 0.48); scene.add(tk);
      // underside girders & bays
      for (const gz of [-5.0, -8.0, -10.8]) {
        const gb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.55, 0.4), concMat); gb.position.set(cx, YB - 0.27, gz); scene.add(gb);
      }
      const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.4, Z0 - Z1), concMat, Math.ceil(len / 3));
      for (let i = 0; i < ribs.count; i++) ribs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(a + 1.5 + i * 3, YB - 0.2, (Z0 + Z1) / 2));
      scene.add(ribs);
      // sodium strip lights under the deck; a few real lights
      const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.04, 0.08), sodium, Math.ceil(len / 7));
      for (let i = 0; i < strips.count; i++) strips.setMatrixAt(i, new THREE.Matrix4().makeTranslation(a + 3.5 + i * 7, YB - 0.58, -6.0));
      scene.add(strips);
      for (let x = a + 10; x < b - 4; x += 21) {
        const sl = new THREE.SpotLight(0xff9a48, 60, 13, 1.0, 0.7, 1.6); sl.position.set(x, YB - 0.7, -6.0);
        sl.target.position.set(x, 0, -3.2); scene.add(sl, sl.target);
      }
      // pillars
      for (let x = a + 12; x < b - 3; x += 32) {
        const pc = tile(conc, 0.5, 2.5);
        const pm = new THREE.MeshStandardMaterial({ map: pc.map, normalMap: pc.normalMap, roughnessMap: pc.arm, aoMap: pc.arm, color: 0x6a6a70, roughness: 1 });
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.5, YB, 1.7), pm); pil.position.set(x, YB / 2, -7.6); pil.castShadow = pil.receiveShadow = true; scene.add(pil);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 2.4), concMat); cap.position.set(x, YB - 0.55, -7.6); scene.add(cap);
        const wash = new THREE.Mesh(new THREE.PlaneGeometry(2.6, YB - 0.9), new THREE.MeshBasicMaterial({ map: coneTex, color: new THREE.Color(1, 0.55, 0.22).multiplyScalar(0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        wash.position.set(x, (YB - 0.9) / 2 + 0.1, -6.72); scene.add(wash);
        const hz = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), new THREE.MeshStandardMaterial({ map: this.hazardTex(), roughness: 0.6 }));
        hz.position.set(x, 0.6, -6.74); scene.add(hz);
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), red); bl.position.set(x, YB - 1.0, -6.7); scene.add(bl);
        this.dynamic.push({ update: (dt, t) => { bl.visible = Math.sin(t * 3 + x) > 0.2; } });
      }
    }
  }

  armorTex() {
    if (this._armor) return this._armor;
    const W = 1024, H = 512;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
    let sd = 99; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const [c, g] = mk(), [rc, rg] = mk(), [bc, bg] = mk();
    g.fillStyle = '#58626a'; g.fillRect(0, 0, W, H);
    rg.fillStyle = '#7a7a7a'; rg.fillRect(0, 0, W, H);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, W, H);
    // mottled paint + grime
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * W, y = rnd() * H, r = 4 + rnd() * 40, a = rnd() * 0.07;
      g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(90,100,105,${a})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      rg.fillStyle = `rgba(${rnd() < 0.5 ? 40 : 200},${rnd() < 0.5 ? 40 : 200},${rnd() < 0.5 ? 40 : 200},${a * 2})`; rg.beginPath(); rg.arc(x, y, r, 0, 7); rg.fill();
    }
    // rain streak grime running down
    for (let i = 0; i < 500; i++) { const x = rnd() * W, y = rnd() * H * 0.6, l = 30 + rnd() * 200;
      const gr = g.createLinearGradient(x, y, x, y + l); gr.addColorStop(0, 'rgba(10,8,6,0.25)'); gr.addColorStop(1, 'rgba(10,8,6,0)');
      g.fillStyle = gr; g.fillRect(x, y, 1 + rnd() * 3, l); rg.fillStyle = 'rgba(30,30,30,0.15)'; rg.fillRect(x, y, 2, l); }
    // panel seams + rivets
    const cols = 6, rows = 3;
    for (let i = 0; i <= cols; i++) { const x = i * W / cols + (rnd() - 0.5) * 20; g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(x, 0, 3, H); bg.fillStyle = '#202020'; bg.fillRect(x, 0, 4, H);
      for (let y = 10; y < H; y += 26) { bg.fillStyle = '#e0e0e0'; bg.beginPath(); bg.arc(x + 12, y, 3, 0, 7); bg.fill(); bg.beginPath(); bg.arc(x - 9, y, 3, 0, 7); bg.fill(); } }
    for (let j = 1; j < rows; j++) { const y = j * H / rows; g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(0, y, W, 3); bg.fillStyle = '#202020'; bg.fillRect(0, y, W, 4); }
    // chipped edges: bright metal scratches
    for (let i = 0; i < 260; i++) { const x = rnd() * W, y = rnd() * H, l = 3 + rnd() * 24, a = rnd() * 3;
      g.strokeStyle = 'rgba(150,155,160,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      rg.strokeStyle = 'rgba(20,20,20,0.8)'; rg.beginPath(); rg.moveTo(x, y); rg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); rg.stroke(); }
    // stencils
    g.font = '900 64px "Arial Black", Impact, sans-serif'; g.fillStyle = 'rgba(210,200,170,0.55)';
    g.fillText('K9-SEC', 40, 130); g.font = '900 40px "Arial Black", sans-serif'; g.fillText('UNIT 34', 600, 120);
    g.fillStyle = 'rgba(200,40,30,0.6)'; g.fillRect(40, 300, 300, 26); g.fillRect(620, 300, 300, 26);
    g.font = '700 22px monospace'; g.fillStyle = 'rgba(220,220,210,0.4)'; g.fillText('NO STEP  //  MAX LOAD 4T', 380, 450);
    const t = (cv, srgb) => { const x = new THREE.CanvasTexture(cv); if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
    this._armor = { map: t(c, true), rough: t(rc), bump: t(bc) };
    return this._armor;
  }

  hazardTex() {
    if (this._hz) return this._hz;
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#c98a1c';
    for (let i = -2; i < 8; i++) { g.beginPath(); g.moveTo(i * 24, 64); g.lineTo(i * 24 + 12, 64); g.lineTo(i * 24 + 44, 0); g.lineTo(i * 24 + 32, 0); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this._hz = t; return t;
  }

  buildStreetLights() {
    const A = this.game.assets, scene = this.scene, U = this.game.uniforms;
    const lampKit = A.kit('street_lamp_01');
    const lp = lampKit['street_lamp_01'];
    const coneMat = (color) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(color) }, time: U.time, rain: U.rain },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW;
        void main(){ vH = uv.y; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 color; uniform float time, rain; varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ float edge = pow(abs(dot(vN, vV)), 1.6);
          float fall = pow(vH, 1.5);
          float dust = 0.3 + 0.7*n(vW.xy*1.2 + vec2(time*0.15, time*0.5)) * (0.5 + n(vW.xy*3.7 - vec2(0.0, time*0.9)));
          float streaks = 0.8 + 0.4*n(vec2(vW.x*14.0, vW.y*0.6 + time*9.0)) * rain;
          gl_FragColor = vec4(color * edge * fall * dust * streaks * 0.22, 1.0); }`,
    });
    const glowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.2, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
    })();
    this.glowTex = glowTex;
    const lampXs = [];
    let ls = 7; const lr = () => (ls = (ls * 16807) % 2147483647) / 2147483647;
    for (let x = LEVEL_MIN + 4; x < LEVEL_MAX; x += 13 + lr() * 9) lampXs.push(x);
    const temps = [new THREE.Color(1.0, 0.55, 0.22), new THREE.Color(1.0, 0.72, 0.45), new THREE.Color(0.55, 0.85, 1.0), new THREE.Color(1.0, 0.5, 0.18), new THREE.Color(0.85, 0.9, 1.0)];
    lampXs.forEach((x, i) => {
      const lampScale = 1.4 + lr() * 0.3;
      const z = -6.6;
      const grp = new THREE.Group();
      if (lp) for (const part of lp.parts) {
        const mat = part.material.clone();
        if (/bulb|glass/i.test(mat.name)) { mat.emissive = new THREE.Color(1.0, 0.7, 0.4); mat.emissiveIntensity = 6; }
        const mesh = new THREE.Mesh(part.geometry, mat); mesh.castShadow = true; grp.add(mesh);
      }
      // the kit lamp is ~3.9m; scale up to a proper street light
      grp.scale.setScalar(lampScale);
      grp.position.set(x, 0.18, z); grp.rotation.y = Math.PI / 2 * 0; scene.add(grp);
      const box = new THREE.Box3().setFromObject(grp);
      const headPos = new THREE.Vector3(x + (box.max.x - x) * 0.85, box.max.y - 0.25, z + 0.2);
      const warm = temps[Math.floor(lr() * temps.length)].clone().multiplyScalar(0.9 + lr() * 0.25);
      const spot = new THREE.SpotLight(warm, 120 + lr() * 80, 20, 0.6 + lr() * 0.2, 0.65, 1.7);
      spot.position.copy(headPos); spot.target.position.set(headPos.x, 0, headPos.z + 1.5);
      spot.castShadow = i % 2 === 0; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.radius = 4;
      scene.add(spot, spot.target);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.6, headPos.y, 32, 1, true), coneMat(warm));
      cone.position.set(headPos.x, headPos.y / 2, headPos.z + 0.6); cone.renderOrder = 8; scene.add(cone);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: warm.clone().multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      glow.scale.set(1.0, 1.0, 1); glow.position.copy(headPos).add(new THREE.Vector3(0, -0.1, 0.3)); scene.add(glow);
      this.lamps.push(new THREE.Vector4(headPos.x, headPos.y, headPos.z, 3.0));
      this.lampColors.push(warm);
      if (i % 5 === 3) { // a failing lamp that stutters
        const base = spot.intensity, li = this.lamps.length - 1;
        this.dynamic.push({ update: (dt, t) => {
          const f = Math.sin(t * 23.0) * Math.sin(t * 7.3 + 1.0) > 0.35 ? 0.08 : 1;
          spot.intensity = base * f; cone.visible = glow.visible = f > 0.5; this.lamps[li].w = 3.0 * f;
        } });
      }
    });
  }

  buildProps() {
    const A = this.game.assets, scene = this.scene;
    const put = (key, name, x, y, z, ry = 0, s = 1, solid = null) => {
      const kit = A.kit(key); const names = name ? [name] : Object.keys(kit);
      const grp = new THREE.Group();
      for (const n of names) { const p = kit[n]; if (!p) continue; for (const part of p.parts) { const mesh = new THREE.Mesh(part.geometry, part.material); mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); } }
      grp.position.set(x, y, z); grp.rotation.y = ry; grp.scale.setScalar(s); scene.add(grp);
      return grp;
    };
    // sidewalk clutter
    const clutter = [
      ['metal_trash_can', 'metal_trash_can', 6, -9.1], ['trashbag', null, 7.2, -9.5], ['utility_box_01', null, 13, -10.7],
      ['exterior_aircon_unit', 'exterior_aircon_unit_rusted', 18, -10.9], ['fire_hydrant', null, 31, -6.7], ['barrel_stove', null, 44, -8.3],
      ['metal_trash_can', 'metal_trash_can_rust', 53, -9.8], ['trashbag', null, 54, -10.2], ['utility_box_02', null, 66, -10.7],
      ['old_tyre', null, 75, -8.8], ['cardboard_box_01', null, 92, -10.1], ['Barrel_01', null, 112, -9.3], ['security_light', null, 118, -11.2],
      ['trashbag', null, 125, -9.9], ['fire_hydrant', null, 141, -6.7], ['utility_box_01', null, 156, -10.7],
    ];
    for (const [k, n, x, z] of clutter) put(k, n, x, 0.18, z, (x * 0.37) % 1);
    // aircons on facades
    for (const b of this.blocks) for (let f = 1; f < b.floors; f += 2) {
      if ((b.x * 7 + f) % 3 < 1) continue;
      put('exterior_aircon_unit', 'exterior_aircon_unit', b.x + 1.5 + ((f * 5) % b.cols) * 3, 0.5 + f * 3, b.z + 0.25, 0, 1);
    }
    // parked covered cars on the far lane (z behind play plane)
    put('covered_car', null, 16, 0, -5.0, Math.PI / 2);
    this.aoSpots.push([16, -5, 5.2, 2.6, 0.85], [117, -5, 5.2, 2.6, 0.85]);
    put('covered_car', null, 117, 0, -5.0, Math.PI / 2 + 0.05);
    // concrete barriers in the play lane (cover / vault)
    for (const x of [33, 96, 125]) {
      const grp = put('concrete_road_barrier', null, x, 0, 0, 0, 1.15);
      this.aoSpots.push([x, 0, 2.6, 1.1, 0.8]);
      this.solid(x - 0.9, x + 0.9, 0, 0.95);
    }
    put('concrete_road_barrier_02', null, 30, 0, 1.4, 0.2);
    put('concrete_road_barrier_02', null, 120, 0, 1.6, -0.1);
    put('water_manhole_cover', null, 12, 0.005, 1.5);
    put('water_manhole_cover', null, 101, 0.005, -1.2);
    this.buildMidground(put);
    // armored checkpoint trucks
    this.buildTruck(103, -4.9, 0);
    this.buildTruck(134, -4.9, 0.06);
  }

  buildMidground(put) {
    const scene = this.scene;
    let sd = 31; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const hz = this.hazardTex();
    const woodMat = new THREE.MeshStandardMaterial({ map: hz, roughness: 0.55, metalness: 0.1 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.5, metalness: 0.7 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xd2531a, roughness: 0.45 });
    const coneBand = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.3, emissive: 0x222222 });
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.08).multiplyScalar(8) });
    const amberOff = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.12, 0.02) });
    const blinkers = [];
    const sawhorse = (x, z, ry) => {
      const g = new THREE.Group();
      for (const y of [0.95, 0.62]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 0.04), woodMat); b.position.y = y; b.castShadow = true; g.add(b); }
      for (const lx of [-0.75, 0.75]) for (const lz of [-0.22, 0.22]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), legMat); l.position.set(lx, 0.5, lz * 0.5); l.rotation.x = lz > 0 ? -0.25 : 0.25; g.add(l);
      }
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10), amber); lamp.position.set(0.7, 1.12, 0); g.add(lamp);
      blinkers.push({ m: lamp, ph: rnd() * 6 });
      g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    this.aoSpots.push([x, z, 8.8, 3.8, 1.0], [x, z, 7.4, 2.8, 1.0]);
    for (const wx of [-2.4, -0.6, 2.4]) for (const wz of [-1.2, 1.2]) this.aoSpots.push([x + wx, z + wz, 1.6, 0.8, 0.95]);
    };
    const cone = (x, z, tip = 0) => {
      const g = new THREE.Group();
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.7, 14), coneMat); c.position.y = 0.38; c.castShadow = true; g.add(c);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.12, 0.1, 14, 1, true), coneBand); band.position.y = 0.45; g.add(band);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 })); base.position.y = 0.02; g.add(base);
      g.position.set(x, 0, z); if (tip) { g.rotation.z = Math.PI / 2 * tip; g.position.y = 0.17; }
      scene.add(g);
    };
    // checkpoint lines along the far lane, clustered so the midground reads as staged
    const clusters = [8, 26, 47, 63, 79, 108, 128, 148, 162];
    for (const cx of clusters) {
      const z = -3.9 - rnd() * 1.2;
      const k = rnd();
      if (k < 0.45) { sawhorse(cx, z, (rnd() - 0.5) * 0.3); sawhorse(cx + 2.1 + rnd(), z - 0.2, (rnd() - 0.5) * 0.3); }
      else if (k < 0.8) { put('concrete_road_barrier_02', null, cx, 0, z - 0.4, (rnd() - 0.5) * 0.3); put('concrete_road_barrier_02', null, cx + 2.2, 0, z - 0.5, (rnd() - 0.5) * 0.3); sawhorse(cx + 4.6, z, 0.1); }
      else { put('concrete_road_barrier', null, cx, 0, z - 0.6, Math.PI / 2 + (rnd() - 0.5) * 0.2); }
      for (let i = 0, n = 2 + Math.floor(rnd() * 3); i < n; i++) cone(cx - 1.5 + rnd() * 6, z + 0.4 + rnd() * 0.6, rnd() < 0.15 ? 1 : 0);
      if (rnd() < 0.5) put('cardboard_box_01', null, cx + 5.5, 0, z - 0.8, rnd() * 3);
      if (rnd() < 0.4) put('trashbag', null, cx - 1.8, 0, z - 0.6, rnd() * 3);
    }
    // low foreground bollards and debris in front of the play lane (kept low, out of focus)
    const bollMat = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.35, metalness: 0.8 });
    const reflMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.6, 0.15).multiplyScalar(1.2) });
    for (let x = LEVEL_MIN + 10; x < LEVEL_MAX; x += 6 + rnd() * 10) {
      if (rnd() < 0.45) continue;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.85, 12), bollMat); b.position.set(x, 0.42, 4.6 + rnd() * 1.2); scene.add(b);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12), reflMat); r.position.set(b.position.x, 0.72, b.position.z); scene.add(r);
    }
    this.dynamic.push({ update: (dt, t) => { for (const b of blinkers) b.m.material = Math.sin(t * 5 + b.ph) > 0.3 ? amber : amberOff; } });
  }

  buildTruck(x, z, ry) {
    const scene = this.scene, U = this.game.uniforms;
    const g = new THREE.Group();
    const at = this.armorTex();
    const body = new THREE.MeshStandardMaterial({ map: at.map, roughnessMap: at.rough, bumpMap: at.bump, bumpScale: 2.5, color: 0xc4ccd2, roughness: 0.75, metalness: 0.45, envMapIntensity: 2.0 });
    const lamps = this.lamps, lcols = this.lampColors;
    body.onBeforeCompile = (sh) => {
      sh.uniforms.wLamps = { value: lamps }; sh.uniforms.wCols = { value: lcols };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 wLamps[12]; uniform vec3 wCols[12];')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        for (int i = 0; i < 12; i++) {
          vec3 lv = (viewMatrix * vec4(wLamps[i].xyz, 1.0)).xyz + vViewPosition;
          float d2 = dot(lv, lv);
          float wrap = max(dot(normal, normalize(lv)) * 0.5 + 0.5, 0.0);
          reflectedLight.directDiffuse += material.diffuseColor * wCols[i] * (wLamps[i].w * wrap * wrap * 0.9 / (1.0 + d2 * 0.12));
        }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimT = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
        totalEmissiveRadiance += vec3(0.55, 0.62, 0.75) * rimT * 0.3 + diffuseColor.rgb * vec3(0.07, 0.08, 0.1);`);
    };
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.8 });
    // armoured hull: extruded side profile with a sloped glacis, raked windscreen and bevelled edges
    const prof = new THREE.Shape();
    [[-3.6, 0.72], [-3.7, 1.0], [-3.65, 2.45], [-3.3, 2.62], [1.0, 2.62], [1.35, 3.45], [2.45, 3.45], [3.05, 2.35], [3.45, 2.1], [3.8, 1.35], [3.7, 0.95], [3.3, 0.72]]
      .forEach(([x, y], i) => (i ? prof.lineTo(x, y) : prof.moveTo(x, y)));
    const hg = new THREE.ExtrudeGeometry(prof, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09, bevelSegments: 3, steps: 1 });
    hg.translate(0, 0, -1.2);
    { const P = hg.attributes.position, UV = hg.attributes.uv; for (let i = 0; i < P.count; i++) UV.setXY(i, (P.getX(i) + 3.8) / 7.6 + P.getZ(i) * 0.05, (P.getY(i) - 0.6) / 2.9 + P.getZ(i) * 0.12); }
    hg.computeVertexNormals();
    const hull = new THREE.Mesh(hg, body); g.add(hull);
    const cab = hull;
    // fender skirts over the wheels
    for (const fx of [-1.5, 2.4]) for (const fz of [-1.3, 1.3]) {
      const fs = new THREE.Mesh(new RoundedBoxGeometry(fx < 0 ? 3.0 : 1.6, 0.16, 0.36, 2, 0.05), body); fs.position.set(fx, 1.32, fz); g.add(fs);
    }
    const glassM = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.04, metalness: 1, envMapIntensity: 2 });
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 2.3), glassM); win.position.set(2.78, 2.92, 0); win.rotation.z = -1.06; g.add(win);
    for (const wz of [-1.27, 1.27]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 0.03), glassM); sw.position.set(1.9, 3.0, wz); g.add(sw); }
    for (const wx of [-2.4, -0.6, 2.4]) for (const wz of [-1.2, 1.2]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 24), dark); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.62, wz); g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.52, 12), body); hub.rotation.x = Math.PI / 2; hub.position.copy(w.position); g.add(hub);
    }
    // armor ribs
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 2.66), body); r.position.set(-3.1 + i * 1.1, 1.75, 0); g.add(r); }
    // headlights + light bar
    const hl = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(4) });
    for (const hz of [-0.9, 0.9]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.42), hl); h.position.set(3.86, 1.45, hz); h.rotation.z = -0.5; g.add(h); }
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.05).multiplyScalar(10) });
    const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.3, 1).multiplyScalar(10) });
    const lr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.7), red); lr.position.set(1.9, 3.62, -0.5); g.add(lr);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.7), blue); lb.position.set(1.9, 3.62, 0.5); g.add(lb);
    const pl = new THREE.PointLight(0xff1020, 0, 14, 1.6); pl.position.set(2.2, 3.9, 0.5); g.add(pl);
    const hlL = new THREE.SpotLight(0xfff0d8, 120, 30, 0.45, 0.5, 1.5); hlL.position.set(3.9, 1.45, 0); hlL.target.position.set(12, 0, 1); g.add(hlL, hlL.target);
    // bumper with hazard chevrons, vision slits, roof rails, mirrors, grille
    const bump = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.42, 2.7), new THREE.MeshStandardMaterial({ map: this.hazardTex(), roughness: 0.55, metalness: 0.3 }));
    bump.position.set(3.72, 0.95, 0); g.add(bump);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 1.3), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.4, metalness: 0.9, map: this.grateTex || (this.grateTex = makeGrateTexture()) }));
    grille.position.set(3.72, 1.4, 0); grille.rotation.z = -0.25; g.add(grille);
    const slitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.7, 0.8).multiplyScalar(0.9) });
    for (const sx of [-2.6, -1.2, 0.2]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 2.64), slitMat); sl.position.set(sx, 2.25, 0); g.add(sl); }
    for (const rz of [-1.05, 1.05]) { const rr = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 0.06), dark); rr.position.set(-1.3, 2.95, rz); g.add(rr);
      for (let i = 0; i < 4; i++) { const pp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.05), dark); pp.position.set(-3.3 + i * 1.35, 2.82, rz); g.add(pp); } }
    for (const mz of [-1.45, 1.45]) { const mi = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.2), body); mi.position.set(2.5, 2.6, mz); g.add(mi); }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 4), dark); ant.position.set(1.4, 4.2, -0.9); ant.rotation.z = 0.25; g.add(ant);
    for (const o of [hull, cab]) { o.castShadow = true; o.receiveShadow = true; }
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(1, 0.9, 0.75).multiplyScalar(5), blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.material.color.multiplyScalar(0.4); glow.scale.set(2.2, 1.1, 1); glow.position.set(3.95, 1.45, 0); g.add(glow);
    this.lamps.push(new THREE.Vector4(x + 3.8, 1.7, z, 2.5)); this.lampColors.push(new THREE.Color(1, 0.9, 0.8));
    const ph = x * 0.13;
    this.dynamic.push({ update: (dt, t) => {
      const s = Math.sin((t + ph) * 9.0) > 0;
      lr.visible = s; lb.visible = !s;
      pl.color.set(s ? 0xff1525 : 0x2040ff); pl.intensity = 60; pl.position.z = s ? -0.5 : 0.5;
    } });
    // trucks are solid obstacles at their z? they sit behind the play lane; no collision
  }

  buildTraversal(rust, plate) {
    const scene = this.scene, U = this.game.uniforms;
    const corr = makeCorrugationNormal();
    const contColors = [0xa05038, 0x3d7078, 0x70727a, 0xb07a2a];
    const container = (x, y, len, color) => {
      const tex = rust.map.clone(); tex.repeat.set(len / 3, 1); tex.needsUpdate = true;
      const n = corr.clone(); n.repeat.set(len * 3, 1); n.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ color, map: tex, normalMap: n, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.5, metalness: 0.35, envMapIntensity: 1.4 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 2.6, 2.45), mat);
      mesh.position.set(x + len / 2, y + 1.3, 0); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
      // door bars on the end
      const frame = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.12, 2.5), new THREE.MeshStandardMaterial({ color: 0x15100e, roughness: 0.5, metalness: 0.8 }));
      frame.position.set(x + len / 2, y + 2.56, 0); scene.add(frame);
      const f2 = frame.clone(); f2.position.y = y + 0.06; scene.add(f2);
      this.solid(x, x + len, y, y + 2.6);
      if (y < 0.1) this.aoSpots.push([x + len / 2, 0, len + 0.9, 3.4, 0.85]);
    };
    // container steps to the catwalk
    container(40, 0, 6.1, contColors[0]);
    container(45.5, 2.6, 6.1, contColors[1]);
    container(84 + 30, 0, 6.1, contColors[2]);
    container(146, 0, 6.1, contColors[3]);
    container(151.5, 2.6, 6.1, contColors[0]);

    for (const [x, y, c] of [[38.5, 4.2, 0xffb060], [47, 7.6, 0xff7a50], [113, 3.6, 0x80d8ff], [150, 6.5, 0xffb060]]) {
      const l = new THREE.SpotLight(c, 90, 16, 0.9, 0.7, 1.6); l.position.set(x, y, 3.2); l.target.position.set(x + 3, Math.max(0, y - 4.5), 0); scene.add(l, l.target);
      const fix = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.25), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(5) })); fix.position.set(x, y, 3.2); scene.add(fix);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, y, 6), new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8, roughness: 0.4 })); pole.position.set(x, y / 2, 3.35); scene.add(pole);
    }
    // catwalk / scaffold: one-way grated platform y=5.2 from 51.6 to 82
    const gx0 = 51.6, gx1 = 82, gy = 5.2;
    const grate = makeGrateTexture(); grate.repeat.set((gx1 - gx0) / 1.2, 2);
    const pm = plate.map.clone(); pm.repeat.set((gx1 - gx0) / 2, 1); pm.needsUpdate = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(gx1 - gx0, 0.12, 2.4), new THREE.MeshStandardMaterial({ color: 0x6a6e74, map: pm, alphaMap: grate, alphaTest: 0.5, metalness: 0.85, roughness: 0.4, side: THREE.DoubleSide }));
    deck.position.set((gx0 + gx1) / 2, gy - 0.06, 0); deck.castShadow = deck.receiveShadow = true; scene.add(deck);
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.45, metalness: 0.9 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0x8a6a10, roughness: 0.5, metalness: 0.5 });
    for (let x = gx0 + 0.3; x <= gx1; x += 4) {
      for (const z of [-1.15, 1.15]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, gy, 0.18), steel); post.position.set(x, gy / 2, z); post.castShadow = true; scene.add(post);
      }
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.4, 0.08), steel); br.position.set(x + 2, gy / 2, -1.15); br.rotation.z = 0.68; scene.add(br);
    }
    for (const z of [-1.15]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, gx1 - gx0, 8), yellow); rail.rotation.z = Math.PI / 2; rail.position.set((gx0 + gx1) / 2, gy + 1.05, z); scene.add(rail);
      const rail2 = rail.clone(); rail2.position.y = gy + 0.55; scene.add(rail2);
      for (let x = gx0; x <= gx1; x += 1.5) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 6), yellow); p.position.set(x, gy + 0.52, z); scene.add(p); }
    }
    this.solid(gx0, gx1, gy - 0.12, gy, { oneWay: true });
    // work lights on catwalk
    for (const x of [58, 74]) {
      const l = new THREE.PointLight(0x7fd6ff, 40, 10, 1.8); l.position.set(x, gy + 2.6, -0.8); scene.add(l);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.85, 1).multiplyScalar(8) })); b.position.copy(l.position); scene.add(b);
      this.lamps.push(new THREE.Vector4(x, gy + 2.6, -0.8, 1.6)); this.lampColors.push(new THREE.Color(0.5, 0.85, 1));
    }

    // half-closed shutter gate: slide under
    const gateX = 88;
    const cw = this.game.assets.textures.concrete_wall_008;
    const gmap = cw.map.clone(); gmap.repeat.set(0.5, 4); gmap.needsUpdate = true;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x6a6a70, roughness: 0.75, map: gmap, normalMap: cw.normalMap });
    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 3.2), wallMat); gate.position.set(gateX, 1.1 + 6, 0); gate.castShadow = true; scene.add(gate);
    const sh = this.game.assets.kit('rollershutter_door');
    const shGrp = new THREE.Group();
    for (const n in sh) for (const part of sh[n].parts) shGrp.add(new THREE.Mesh(part.geometry, part.material));
    const sb = new THREE.Box3().setFromObject(shGrp); const ss = sb.getSize(new THREE.Vector3());
    shGrp.scale.set(3.0 / Math.max(ss.x, 0.1), 3.0 / Math.max(ss.y, 0.1), 1);
    shGrp.rotation.y = Math.PI / 2; shGrp.position.set(gateX - 0.75, 1.1, 0); scene.add(shGrp);
    const warn = signMesh(neonTexture('SLIDE', { w: 512, h: 128, color: '#ffcc00', font: '900 90px Arial Black, sans-serif', glow: 20 }), 1.3, 0.32, U, { intensity: 2.5, flicker: 0.02 });
    warn.position.set(gateX - 0.72, 1.6, 0.4); warn.rotation.y = -Math.PI / 2; scene.add(warn);
    this.solid(gateX - 0.7, gateX + 0.7, 1.1, 14, { ledge: false });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 3.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.6, 0).multiplyScalar(6) }));
    strip.position.set(gateX - 0.73, 1.12, 0); scene.add(strip);
    // camera-facing dressing: hazard band, warning beacon, stencil
    const hz = document.createElement('canvas'); hz.width = 256; hz.height = 64; const hg = hz.getContext('2d');
    hg.fillStyle = '#d8a400'; hg.fillRect(0, 0, 256, 64); hg.fillStyle = '#111';
    for (let i = -2; i < 10; i++) { hg.beginPath(); hg.moveTo(i * 32, 64); hg.lineTo(i * 32 + 16, 64); hg.lineTo(i * 32 + 48, 0); hg.lineTo(i * 32 + 32, 0); hg.fill(); }
    const hzt = new THREE.CanvasTexture(hz); hzt.colorSpace = THREE.SRGBColorSpace;
    const band = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshStandardMaterial({ map: hzt, roughness: 0.6 }));
    band.position.set(gateX, 1.3, 1.61); scene.add(band);
    const band2 = band.clone(); band2.position.y = 4.6; scene.add(band2);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.25, 0.05).multiplyScalar(10) }));
    beacon.position.set(gateX, 1.75, 1.7); scene.add(beacon);
    const bl = new THREE.PointLight(0xff5010, 14, 7, 1.8); bl.position.set(gateX, 1.8, 2.1); scene.add(bl);
    this.dynamic.push({ update: (dt, t) => { const k = Math.max(0, Math.sin(t * 6)); bl.intensity = 4 + 16 * k; beacon.material.color.setRGB(1, 0.25, 0.05).multiplyScalar(2 + 10 * k); } });
    const stencil = signMesh(neonTexture('CLEARANCE 1.1M', { w: 512, h: 96, color: '#ffd000', font: '900 60px Arial Black, sans-serif', glow: 6 }), 1.3, 0.24, U, { intensity: 1.6, flicker: 0.0 });
    stencil.position.set(gateX, 2.2, 1.62); scene.add(stencil);
    this.lamps.push(new THREE.Vector4(gateX - 1, 1.2, 0, 0.8)); this.lampColors.push(new THREE.Color(1, 0.6, 0.1));
    while (this.lamps.length < 12) { this.lamps.push(new THREE.Vector4(0, -100, 0, 0)); this.lampColors.push(new THREE.Color()); }
    this.lamps.length = 12; this.lampColors.length = 12;
  }

  buildSigns() {
    const U = this.game.uniforms, scene = this.scene;
    const add = (mesh, x, y, z, ry = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; scene.add(mesh); return mesh; };
    // vertical blade signs on the facades
    const vs = [
      ['NOODLE', '#ff2a6d', 9], ['HOTEL', '#21e6ff', 35], ['夜市', '#ff6a00', 58], ['CLINIC', '#2affd0', 82], ['BAR', '#ff2a6d', 110], ['電脳', '#b26bff', 137], ['ARCADE', '#21e6ff', 160],
    ];
    for (const [t, c, x] of vs) {
      const tex = neonTexture(t, { w: 160, h: 640, color: c, vertical: true, font: '900 104px "Arial Black", sans-serif', glow: 26 });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4.4, 1.3), new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.4, metalness: 0.6 }));
      add(frame, x, 7.5, FACADE_Z + 0.9);
      const s1 = signMesh(tex, 1.0, 4.0, U, { intensity: 3.5, flicker: 0.05 }); add(s1, x + 0.08, 7.5, FACADE_Z + 0.9, Math.PI / 2);
      const s2 = signMesh(tex, 1.0, 4.0, U, { intensity: 3.5, flicker: 0.05 }); add(s2, x - 0.08, 7.5, FACADE_Z + 0.9, -Math.PI / 2);
      const col = new THREE.Color(c);
      const pl = new THREE.PointLight(col, 18, 7, 1.8); pl.position.set(x, 7.5, FACADE_Z + 1.6); scene.add(pl);
    }
    // big holo billboards
    const holos = [
      [['OBEY THE', 'CURFEW'], '#ff2a6d', 66, 11.6, 6.4, 2.9],
    ];
    for (const [t, c, x, y, w, h] of holos) {
      const tex = neonTexture(t, { w: 1024, h: 512, color: c, font: '900 190px "Arial Black", sans-serif', glow: 40 });
      add(signMesh(tex, w, h, U, { mode: 'holo', intensity: 2.2, seed: x }), x, y, FACADE_Z + 2.2);
      const pl = new THREE.PointLight(new THREE.Color(c), 30, 14, 1.6); pl.position.set(x, y - 1, FACADE_Z + 4); scene.add(pl);
    }
    // small shop fronts glow at street level
    const shop = [['RAMEN', '#ff6a00', 4], ['24H', '#21e6ff', 47], ['PAWN', '#ff2a6d', 93], ['リペア', '#ffb020', 142]];
    for (const [t, c, x] of shop) {
      const tex = neonTexture(t, { w: 512, h: 160, color: c, font: '900 110px "Arial Black", sans-serif', glow: 22 });
      add(signMesh(tex, 2.6, 0.8, U, { intensity: 3.0 }), x, 3.6, FACADE_Z + 0.4);
      const pl = new THREE.PointLight(new THREE.Color(c), 12, 6, 1.8); pl.position.set(x, 2.6, FACADE_Z + 1.5); scene.add(pl);
    }
  }

  buildStreetLife() {
    const scene = this.scene, U = this.game.uniforms;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // ---- glowing storefronts at street level
    const shopCols = ['#ffb070', '#7fd8ff', '#ff6f9c', '#ffe0b0', '#ffd36a', '#9f8cff'];
    const shopTex = (col) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, col); gr.addColorStop(1, '#1a1410');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      for (let i = 0; i < 3; i++) g.fillRect(0, 40 + i * 28, 256, 5); // shelves
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${rnd() * 255 | 0},${rnd() * 255 | 0},${rnd() * 255 | 0},0.5)`; g.fillRect(rnd() * 250, 28 + Math.floor(rnd() * 3) * 28, 4 + rnd() * 10, 10); }
      g.fillStyle = 'rgba(0,0,0,0.85)'; // silhouettes of a counter and a shopkeeper
      g.fillRect(150, 92, 100, 36); g.beginPath(); g.arc(190, 66, 9, 0, 7); g.fill(); g.fillRect(180, 74, 20, 20);
      g.fillStyle = 'rgba(0,0,0,0.9)'; for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 5, 128); // mullions
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const washTex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
      g.translate(64, 128); g.scale(1, 2);
      const gr = g.createRadialGradient(0, 0, 1, 0, 0, 62); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(-64, -64, 128, 64); const t = new THREE.CanvasTexture(c); return t;
    })();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.4, metalness: 0.8 });
    const awnMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.6, metalness: 0.4 });
    for (let x = LEVEL_MIN + 2; x < LEVEL_MAX; x += 9 + rnd() * 7) {
      if (Math.abs(x - 88) < 4) continue;
      const col = shopCols[Math.floor(rnd() * shopCols.length)];
      const w = 3.2 + rnd() * 1.6, h = 1.9;
      const shutter = rnd();
      const mat = new THREE.MeshBasicMaterial({ map: shopTex(col), color: new THREE.Color(1, 1, 1).multiplyScalar(shutter < 0.25 ? 0.25 : 1.6), fog: true, toneMapped: true });
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); win.position.set(x, 0.2 + 0.18 + h / 2, FACADE_Z + 0.32); scene.add(win);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.2), frameMat); fr.position.set(x, win.position.y, FACADE_Z + 0.2); fr.scale.z = 1; scene.add(fr);
      win.position.z += 0.02;
      if (shutter < 0.45) { // half-closed rollershutter
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, h * (0.3 + rnd() * 0.5)), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, metalness: 0.7, normalMap: this.corrN || (this.corrN = makeCorrugationNormal()) }));
        sh.geometry.translate(0, -sh.geometry.parameters.height / 2, 0); sh.position.set(x, 0.38 + h, FACADE_Z + 0.4); scene.add(sh);
      }
      const awn = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.08, 1.3), awnMat); awn.position.set(x, 0.38 + h + 0.35, FACADE_Z + 0.9); awn.rotation.x = 0.18; awn.castShadow = true; scene.add(awn);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(5) })); strip.position.set(x, 0.38 + h + 0.24, FACADE_Z + 1.55); scene.add(strip);
      // light spill on the facade above and the sidewalk
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.2, 6), new THREE.MeshBasicMaterial({ map: washTex, color: new THREE.Color(col).multiplyScalar(0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      wash.position.set(x, 0.38 + h + 2.4, FACADE_Z + 0.36); scene.add(wash);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, 3.2), new THREE.MeshBasicMaterial({ map: washTex, color: new THREE.Color(col).multiplyScalar(0.22), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.205, FACADE_Z + 1.6); scene.add(pool);
    }
    // ---- street traffic: sleek cars passing behind the play plane, light streaks in the wet road
    const paint = [0x0d0f12, 0x1a1012, 0x0b1418, 0x202226];
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x020305, roughness: 0.05, metalness: 0.9, clearcoat: 1 });
    const tyre = new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.9 });
    const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.9).multiplyScalar(16) });
    const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.04, 0.06).multiplyScalar(9) });
    const neonU = [new THREE.Color(0.2, 0.8, 1), new THREE.Color(1, 0.2, 0.6), new THREE.Color(0.6, 0.3, 1)];
    const makeCar = (i) => {
      const g = new THREE.Group();
      const body = new THREE.MeshPhysicalMaterial({ color: paint[i % paint.length], roughness: 0.25, metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.4 });
      const b = new THREE.Mesh(new RoundedBoxGeometry(4.7, 0.62, 1.95, 4, 0.22), body); b.position.y = 0.6; g.add(b);
      const nose = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.3, 1.9, 3, 0.14), body); nose.position.set(2.2, 0.5, 0); nose.rotation.z = -0.12; g.add(nose);
      const cab = new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.55, 1.65, 4, 0.24), glass); cab.position.set(-0.25, 1.1, 0); cab.scale.x = 1; g.add(cab);
      for (const wx of [-1.55, 1.5]) for (const wz of [-0.9, 0.9]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18), tyre); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.36, wz); g.add(w); }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 1.7), head); hl.position.set(2.86, 0.62, 0); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 1.85), tail); tl.position.set(-2.36, 0.72, 0); g.add(tl);
      const ug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6), new THREE.MeshBasicMaterial({ color: neonU[i % 3].clone().multiplyScalar(0.8), map: washTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      ug.rotation.x = -Math.PI / 2; ug.position.y = 0.03; g.add(ug);
      const beam = new THREE.SpotLight(0xfff2e0, 35, 22, 0.38, 0.6, 1.6); beam.position.set(2.9, 0.65, 0); beam.target.position.set(10, 0, 0); g.add(beam, beam.target);
      b.castShadow = true;
      scene.add(g); return g;
    };
    const lanes = [{ z: -2.45, dir: 1, speed: 15 }, { z: -2.45, dir: 1, speed: 15 }];
    const cars = [];
    for (let i = 0; i < 3; i++) {
      const L = lanes[i % 2]; const car = makeCar(i);
      car.rotation.y = L.dir > 0 ? 0 : Math.PI; car.position.z = L.z;
      cars.push({ car, L, x: LEVEL_MIN + i * 77 });
    }
    const span = LEVEL_MAX - LEVEL_MIN + 120;
    this.dynamic.push({ update: (dt) => {
      for (const c of cars) {
        c.x += c.L.dir * c.L.speed * dt;
        if (c.x > LEVEL_MAX + 60) c.x -= span; if (c.x < LEVEL_MIN - 60) c.x += span;
        c.car.position.x = c.x;
      }
    } });
    this.traffic = cars;
  }

  buildForeground() {
    const scene = this.scene;
    // near-camera occluders: utility poles and a chain-link fence run, thrown out of focus by the DOF
    {
      let sd = 77; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.8, metalness: 0.1 });
      const metal = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.45, metalness: 0.8 });
      const amberL = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.35, 0.05).multiplyScalar(5) });
      for (let x = LEVEL_MIN + 14; x < LEVEL_MAX + 10; x += 28 + rnd() * 18) {
        const z = 7.2 + rnd() * 1.5;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.6, 10), poleMat); pole.position.set(x, 2.8, z); scene.add(pole);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.06), metal); bar.position.set(x, 4.9, z + 0.12); scene.add(bar);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 0.35), metal); box.position.set(x, 3.2, z + 0.25); scene.add(box);
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), amberL); l.position.set(x + 0.1, 3.5, z + 0.43); scene.add(l);
      }
      // fence panels: alpha-tested diamond mesh on dark posts
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
      const ft = new THREE.CanvasTexture(c); ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
      for (const [fx0, fx1] of []) {
        const len = fx1 - fx0; const tex = ft.clone(); tex.repeat.set(len * 3, 1.0 * 3); tex.needsUpdate = true;
        const fm = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.7, roughness: 0.4, alphaMap: tex, alphaTest: 0.5, side: THREE.DoubleSide });
        const f = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.0), fm); f.position.set((fx0 + fx1) / 2, 0.5, 6.2); scene.add(f);
        for (let x = fx0; x <= fx1; x += 3) { const ps = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), metal); ps.position.set(x, 0.55, 6.2); scene.add(ps); }
      }
    }
    const m = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.5, metalness: 0.8 });
    // overhead cables
    const cm = new THREE.MeshBasicMaterial({ color: 0x020203 });
    for (let x = LEVEL_MIN; x < LEVEL_MAX; x += 17) {
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(x + t * 17, 10.5 - Math.sin(t * Math.PI) * 1.4, -3 + t * 0.5)); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.025, 4), cm); scene.add(tube);
    }
  }

  update(dt, t) { for (const d of this.dynamic) d.update(dt, t); }

  buildSteam(spots) {
    const U = this.game.uniforms, scene = this.scene;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { time: U.time, lamps: { value: this.lamps }, cols: { value: this.lampColors } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; uniform vec4 lamps[12]; uniform vec3 cols[12]; varying vec3 vL;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          vec3 l = vec3(0.05, 0.06, 0.08);
          for (int i = 0; i < 12; i++) { vec3 d = lamps[i].xyz - w.xyz; l += cols[i] * lamps[i].w / (1.0 + dot(d, d) * 0.12); }
          vL = l; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vL; uniform float time;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += n(p) * w; p *= 2.03; w *= 0.5; } return a; }
        void main(){
          vec2 uv = vUv; float y = uv.y;
          float spread = mix(0.12, 0.5, y);
          float cx = abs(uv.x - 0.5 - (fbm(vec2(y * 2.0, time * 0.3 + vW.x)) - 0.5) * 0.35 * y);
          float body = smoothstep(spread, 0.0, cx);
          float f = fbm(vec2(uv.x * 3.0 + vW.x, y * 2.5 - time * 0.9));
          f = smoothstep(0.35, 0.85, f + 0.25 * (1.0 - y));
          float a = body * f * smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.45, y);
          gl_FragColor = vec4(vL * a * 0.12, 1.0);
        }`,
    });
    for (const [x, z] of spots) {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.2).translate(0, 2.1, 0), mat);
        m.position.set(x + k * 0.3, z < -6 ? 0.18 : 0, z); m.rotation.y = k * 1.2 - 0.6; m.renderOrder = 7; scene.add(m);
      }
    }
  }

  addContactShadows(cs) { for (const [x, z, w, d, k] of this.aoSpots) cs.addStatic(x, z, w, d, k); }
}

function makeCorrugationNormal() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 4; const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) { const s = Math.sin(x / 64 * Math.PI * 2); const nx = 128 + s * 110; g.fillStyle = `rgb(${nx|0},128,255)`; g.fillRect(x, 0, 1, 4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function makeGrateTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#000';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 8 + 2, y * 16 + 3, 5, 11);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

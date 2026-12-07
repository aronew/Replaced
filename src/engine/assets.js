import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const BASE = import.meta.env.BASE_URL + 'assets/';
// The artifact build serves only web types, so binary assets are repacked as JSON (see tools/pack-artifact.py).
const PACKED = import.meta.env.MODE === 'artifact';
const packed = (path) => (PACKED ? path + '.json' : path);
// GLTFLoader decodes images with fetch()+createImageBitmap when available; fetching blob: URLs
// can be blocked by the host's CSP, so force its <img>-based TextureLoader path instead.
if (PACKED && typeof window !== 'undefined') window.createImageBitmap = undefined;

function b64ToBytes(s) {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Assemble a binary glTF (GLB) from a JSON document and its single BIN buffer. */
function makeGLB(json, bin) {
  const pad4 = (n) => (n + 3) & ~3;
  let jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jl = pad4(jsonBytes.length), bl = pad4(bin.length);
  const out = new Uint8Array(12 + 8 + jl + 8 + bl);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20); out.fill(0x20, 20 + jsonBytes.length, 20 + jl);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004e4942, true);
  out.set(bin, 28 + jl);
  return out.buffer;
}

export class Assets {
  constructor(renderer) {
    this.renderer = renderer;
    this.manager = new THREE.LoadingManager();
    this.gltf = new GLTFLoader(this.manager);
    this.tex = new THREE.TextureLoader(this.manager);
    this.models = {};
    this.textures = {};
    this.kits = {};
    this.onProgress = () => {};
    this.manager.onProgress = (url, loaded, total) => this.onProgress(loaded / total);
  }

  loadGLTF(key, path) {
    const done = (g) => { this.models[key] = g; return g; };
    if (!PACKED) return new Promise((res, rej) => this.gltf.load(BASE + path, (g) => res(done(g)), undefined, rej));
    // packed: JSON with the binary buffer as base64 -> in-memory GLB (no data: URI fetches)
    const url = BASE + packed(path);
    this.manager.itemStart(url);
    return fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }).then((j) => new Promise((res, rej) => {
      const bin = b64ToBytes(j._bin); delete j._bin;
      this.gltf.parse(makeGLB(j, bin), url.slice(0, url.lastIndexOf('/') + 1), (g) => res(done(g)), rej);
    })).finally(() => this.manager.itemEnd(url));
  }

  loadTex(path, srgb = false, repeat = 1) {
    return new Promise((res) => this.tex.load(BASE + path, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.repeat.set(repeat, repeat);
      res(t);
    }, undefined, () => res(null)));
  }

  async loadPBR(name) {
    const [map, normalMap, arm] = await Promise.all([
      this.loadTex(`textures/${name}/diff.jpg`, true),
      this.loadTex(`textures/${name}/nor.jpg`),
      this.loadTex(`textures/${name}/arm.jpg`),
    ]);
    this.textures[name] = { map, normalMap, arm };
    return this.textures[name];
  }

  loadHDR(path) {
    const done = (t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; };
    if (!PACKED) return new Promise((res) => new RGBELoader(this.manager).load(BASE + path, (t) => res(done(t)), undefined, () => res(null)));
    return fetch(BASE + packed(path)).then((r) => r.json()).then((j) => {
      const bin = atob(j.b64), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const d = new RGBELoader().parse(buf.buffer);
      const t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
      t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false; t.flipY = true; t.needsUpdate = true;
      return done(t);
    }).catch(() => null);
  }

  /** Model kits: every mesh node becomes a reusable piece with its node translation removed. */
  kit(key) {
    if (this.kits[key]) return this.kits[key];
    const g = this.models[key];
    const pieces = {};
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const node = o.parent && o.parent !== g.scene && !o.name ? o.parent : o;
      const name = (o.parent && o.parent.type === 'Group' && o.parent !== g.scene) ? o.parent.name : o.name;
      const base = name.replace(/_\d+$/, (m) => m); // keep suffix
      if (!pieces[base]) pieces[base] = { parts: [], origin: null };
      const p = pieces[base];
      const root = (o.parent && o.parent !== g.scene && o.parent.type !== 'Scene') ? o.parent : o;
      if (!p.origin) p.origin = new THREE.Vector3().setFromMatrixPosition(root.matrixWorld);
      const m = new THREE.Matrix4().copy(o.matrixWorld);
      m.premultiply(new THREE.Matrix4().makeTranslation(-p.origin.x, -p.origin.y, -p.origin.z));
      const geo = o.geometry.clone().applyMatrix4(m);
      geo.computeBoundingBox();
      p.parts.push({ geometry: geo, material: o.material });
    });
    for (const k in pieces) {
      const box = new THREE.Box3();
      for (const part of pieces[k].parts) box.union(part.geometry.boundingBox);
      pieces[k].box = box;
    }
    this.kits[key] = pieces;
    return pieces;
  }
}

/**
 * Collects placements of kit pieces and emits InstancedMeshes (one per geometry/material pair).
 */
export class Batcher {
  constructor() { this.map = new Map(); }
  add(piece, matrix, color) {
    for (const part of piece.parts) {
      let e = this.map.get(part.geometry);
      if (!e) { e = { part, mats: [], colors: [] }; this.map.set(part.geometry, e); }
      e.mats.push(matrix.clone());
      e.colors.push(color || null);
    }
  }
  build(parent, { castShadow = false, receiveShadow = true, materialOverride } = {}) {
    for (const e of this.map.values()) {
      const mat = materialOverride ? materialOverride(e.part.material) : e.part.material;
      const im = new THREE.InstancedMesh(e.part.geometry, mat, e.mats.length);
      e.mats.forEach((m, i) => im.setMatrixAt(i, m));
      if (e.colors.some((c) => c)) {
        e.colors.forEach((c, i) => im.setColorAt(i, c || new THREE.Color(0.004, 0.004, 0.006)));
      }
      im.castShadow = castShadow; im.receiveShadow = receiveShadow;
      im.computeBoundingSphere();
      im.frustumCulled = false;
      parent.add(im);
    }
  }
}

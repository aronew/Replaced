import * as THREE from 'three';

/**
 * CPU-simulated, GPU-rendered velocity-stretched billboards.
 * mode 'add' for sparks/embers/muzzle, 'blood' for lit liquid droplets & mist.
 */
export class Particles {
  constructor(scene, max, mode, uniforms, level) {
    this.max = max; this.mode = mode; this.level = level;
    this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.size = new Float32Array(max); this.grow = new Float32Array(max);
    this.col = new Float32Array(max * 3); this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    this.kind = new Uint8Array(max); // 0 droplet, 1 mist, 2 spark, 3 smoke, 4 glow
    this.stretch = new Float32Array(max);
    this.onGround = null;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', this.aPos); geo.setAttribute('aVel', this.aVel); geo.setAttribute('aCol', this.aCol);
    geo.instanceCount = 0;
    this.geo = geo;
    const blood = mode === 'blood';
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: blood ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { lights: { value: level.lamps }, lightCol: { value: level.lampColors }, flashPos: uniforms.flashPos, flashCol: uniforms.flashCol },
      vertexShader: /* glsl */`
        attribute vec4 aPos; attribute vec4 aVel; attribute vec4 aCol;
        uniform vec4 lights[12]; uniform vec3 lightCol[12]; uniform vec4 flashPos; uniform vec3 flashCol;
        varying vec2 vP; varying vec4 vC; varying float vKind; varying vec3 vLit;
        void main(){
          vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
          vec3 vv = (viewMatrix * vec4(aVel.xyz, 0.0)).xyz;
          vec2 sv = vv.xy; float sl = length(sv);
          vec2 dir = sl > 1e-4 ? sv / sl : vec2(0.0, 1.0);
          vec2 perp = vec2(-dir.y, dir.x);
          float s = aPos.w;
          float st = 1.0 + sl * aVel.w;
          vec2 off = perp * position.x * s + dir * position.y * s * st;
          mv.xy += off;
          vP = position.xy; vC = aCol; vKind = aCol.a < 0.0 ? 1.0 : 0.0;
          vec3 lit = vec3(0.07, 0.075, 0.1);
          for (int i = 0; i < 12; i++) { vec3 d = lights[i].xyz - aPos.xyz; lit += lightCol[i] * lights[i].w * 0.6 / (1.0 + dot(d,d)*0.25); }
          vec3 fd = flashPos.xyz - aPos.xyz; lit += flashCol * flashPos.w / (1.0 + dot(fd,fd)*0.5);
          vLit = lit;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: blood ? /* glsl */`
        varying vec2 vP; varying vec4 vC; varying float vKind; varying vec3 vLit;
        void main(){
          float r = length(vP);
          float a = abs(vC.a);
          if (vKind > 0.5) { // mist
            float m = smoothstep(1.0, 0.0, r); m *= m;
            gl_FragColor = vec4(vC.rgb * (vLit*1.4 + 0.05), m * a * 0.55);
          } else {
            float m = smoothstep(1.0, 0.75, r);
            // fake sphere shading + specular glint
            vec3 n = normalize(vec3(vP, sqrt(max(0.0, 1.0 - r*r))));
            float spec = pow(max(0.0, dot(n, normalize(vec3(0.4, 0.6, 0.7)))), 24.0);
            vec3 c = vC.rgb * (vLit * 1.3 + 0.08) * (0.6 + 0.4*n.z) + spec * vLit * 1.2;
            gl_FragColor = vec4(c, m * a);
          }
        }` : /* glsl */`
        varying vec2 vP; varying vec4 vC; varying float vKind; varying vec3 vLit;
        void main(){ float r = length(vP); float m = exp(-r*r*3.0) ; gl_FragColor = vec4(vC.rgb * m * abs(vC.a), 1.0); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = blood ? 6 : 9;
    scene.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz, { life = 1, size = 0.05, grow = 0, color = [1, 1, 1], drag = 0.5, grav = 9.8, kind = 0, stretch = 0.05, alpha = 1 } = {}) {
    let i = this.n;
    if (i >= this.max) { i = Math.floor(Math.random() * this.max); } else this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.grow[i] = grow;
    this.col[i * 3] = color[0]; this.col[i * 3 + 1] = color[1]; this.col[i * 3 + 2] = color[2];
    this.drag[i] = drag; this.grav[i] = grav; this.kind[i] = kind; this.stretch[i] = stretch;
    this.alpha = this.alpha || new Float32Array(this.max); this.alpha[i] = alpha;
    return i;
  }

  update(dt) {
    const p = this.p, v = this.v;
    let w = 0;
    const P = this.aPos.array, V = this.aVel.array, C = this.aCol.array;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) continue;
      const d = Math.exp(-this.drag[i] * dt);
      v[i * 3] *= d; v[i * 3 + 1] = v[i * 3 + 1] * d - this.grav[i] * dt; v[i * 3 + 2] *= d;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const gy = this.level.groundAt ? this.level.groundAt(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) : 0;
      if (p[i * 3 + 1] < gy) {
        if (this.kind[i] === 0 && this.onGround) { this.onGround(p[i * 3], gy, p[i * 3 + 2], this.size[i], v[i * 3 + 1]); this.life[i] = 0; continue; }
        if (this.kind[i] === 2) { p[i * 3 + 1] = gy; v[i * 3 + 1] *= -0.35; v[i * 3] *= 0.6; v[i * 3 + 2] *= 0.6; }
        else p[i * 3 + 1] = gy;
      }
      const t = this.life[i] / this.maxLife[i];
      // compact
      if (w !== i) {
        p[w * 3] = p[i * 3]; p[w * 3 + 1] = p[i * 3 + 1]; p[w * 3 + 2] = p[i * 3 + 2];
        v[w * 3] = v[i * 3]; v[w * 3 + 1] = v[i * 3 + 1]; v[w * 3 + 2] = v[i * 3 + 2];
        this.life[w] = this.life[i]; this.maxLife[w] = this.maxLife[i]; this.size[w] = this.size[i]; this.grow[w] = this.grow[i];
        this.col[w * 3] = this.col[i * 3]; this.col[w * 3 + 1] = this.col[i * 3 + 1]; this.col[w * 3 + 2] = this.col[i * 3 + 2];
        this.drag[w] = this.drag[i]; this.grav[w] = this.grav[i]; this.kind[w] = this.kind[i]; this.stretch[w] = this.stretch[i]; this.alpha[w] = this.alpha[i];
      }
      P[w * 4] = p[w * 3]; P[w * 4 + 1] = p[w * 3 + 1]; P[w * 4 + 2] = p[w * 3 + 2]; P[w * 4 + 3] = this.size[w];
      V[w * 4] = v[w * 3]; V[w * 4 + 1] = v[w * 3 + 1]; V[w * 4 + 2] = v[w * 3 + 2]; V[w * 4 + 3] = this.stretch[w];
      const k = this.kind[w];
      let a = this.alpha[w];
      if (k === 2 || k === 4) a *= t * t; else if (k === 1 || k === 3) a *= t; else a *= Math.min(1, t * 4);
      C[w * 4] = this.col[w * 3]; C[w * 4 + 1] = this.col[w * 3 + 1]; C[w * 4 + 2] = this.col[w * 3 + 2];
      C[w * 4 + 3] = (k === 1 || k === 3) ? -Math.max(a, 1e-4) : a;
      w++;
    }
    this.n = w;
    this.geo.instanceCount = w;
    this.aPos.needsUpdate = this.aVel.needsUpdate = this.aCol.needsUpdate = true;
    this.aPos.addUpdateRange(0, w * 4); this.aVel.addUpdateRange(0, w * 4); this.aCol.addUpdateRange(0, w * 4);
  }
}

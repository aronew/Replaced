import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * HDR post pipeline:
 *   scene (MSAA, half-float, depth) -> DOF gather (half res) -> composite -> bloom -> grade/tonemap/lens -> screen
 */
export class Post {
  constructor(renderer, w, h) {
    this.renderer = renderer;
    const opts = { type: THREE.HalfFloatType, samples: 4 };
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, opts);
    this.sceneRT.depthTexture = new THREE.DepthTexture(w, h);
    this.sceneRT.depthTexture.type = THREE.FloatType;
    this.cocRT = new THREE.WebGLRenderTarget(w / 2, h / 2, { type: THREE.HalfFloatType });
    this.dofRT = new THREE.WebGLRenderTarget(w / 2, h / 2, { type: THREE.HalfFloatType });
    this.compRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.2, 1.6);
    this.bloom.renderToScreen = false;
    // anamorphic streaks: threshold -> two wide horizontal blurs at quarter res
    this.stA = new THREE.WebGLRenderTarget(w / 4, h / 4, { type: THREE.HalfFloatType });
    this.stB = new THREE.WebGLRenderTarget(w / 4, h / 4, { type: THREE.HalfFloatType });
    this.stThresh = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D tColor; varying vec2 vUv;
        void main(){ vec3 c = textureLod(tColor, vUv, 0.0).rgb; float l = dot(c, vec3(0.2126,0.7152,0.0722));
          gl_FragColor = vec4(c * smoothstep(2.2, 6.0, l) / max(l, 1e-3) * min(l, 12.0), 1.0); }`,
    }));
    this.stBlur = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, stepX: { value: 0 } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D tColor; uniform float stepX; varying vec2 vUv;
        void main(){ vec3 c = vec3(0.0); float ws = 0.0;
          for (int i = -12; i <= 12; i++){ float f = float(i); float w = exp(-abs(f) * 0.16); c += texture2D(tColor, vUv + vec2(f * stepX, 0.0)).rgb * w; ws += w; }
          gl_FragColor = vec4(c / ws, 1.0); }`,
    }));

    this.params = {
      focus: 14, focusRange: 5, maxBlur: 1.0, nearBlur: 1.0,
      exposure: 0.86, vignette: 0.6, grain: 0.006, ca: 0.0018,
      saturation: 0.86, contrast: 1.12, lift: new THREE.Vector3(0.0, 0.004, 0.012),
      gain: new THREE.Vector3(1.04, 1.0, 0.96), blood: 0, flash: 0, radial: 0, radialCenter: new THREE.Vector2(0.5, 0.5),
      letterbox: 0, desat: 0, hurt: 0, pixH: 270,
    };

    this.cocQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null },
        near: { value: 0.1 }, far: { value: 500 }, focus: { value: 10 }, range: { value: 5 }, maxBlur: { value: 1 }, nearBlur: { value: 1 },
      },
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tColor, tDepth; uniform float near, far, focus, range, maxBlur, nearBlur; varying vec2 vUv;
        float linDepth(float d){ float z = d*2.0-1.0; return 2.0*near*far/(far+near - z*(far-near)); }
        void main(){
          vec3 c = vec3(0.0); float coc = 0.0;
          // 2x2 downsample
          vec2 px = 1.0/vec2(textureSize(tColor,0));
          for(int i=0;i<4;i++){ vec2 o = vec2(float(i&1), float(i>>1)) - 0.5; c += texture2D(tColor, vUv + o*px).rgb; }
          c *= 0.25;
          float z = linDepth(texture2D(tDepth, vUv).x);
          float d = z - focus;
          coc = d > 0.0 ? clamp((d - range) / (range*4.0), 0.0, 1.0) * maxBlur : -clamp((-d - range*0.4) / (range*0.8), 0.0, 1.0) * nearBlur;
          c = min(c, vec3(40.0));
          gl_FragColor = vec4(c, coc);
        }`,
    }));

    this.dofQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tCoc: { value: null }, radius: { value: 9 }, aspect: { value: w / h } },
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tCoc; uniform float radius, aspect; varying vec2 vUv;
        const float GA = 2.39996323;
        void main(){
          vec4 center = texture2D(tCoc, vUv);
          vec2 px = 1.0/vec2(textureSize(tCoc,0));
          float cc = abs(center.a);
          vec3 acc = center.rgb; float wsum = 1.0;
          float maxR = radius;
          for (int i = 1; i < 48; i++) {
            float fi = float(i);
            float r = sqrt(fi / 48.0) * maxR;
            float th = fi * GA;
            vec2 off = vec2(cos(th), sin(th)) * r * px;
            vec4 s = texture2D(tCoc, vUv + off);
            float sc = abs(s.a) * maxR;
            // sample contributes if its CoC reaches us; near-field (negative) bleeds over sharp areas
            float w = smoothstep(r - 1.5, r, max(sc, cc*maxR * step(0.0, s.a) ));
            float lum = dot(s.rgb, vec3(0.3,0.59,0.11));
            w *= 1.0 + smoothstep(1.5, 6.0, lum) * 2.5; // bokeh highlights
            acc += s.rgb * w; wsum += w;
          }
          gl_FragColor = vec4(acc / wsum, center.a);
        }`,
    }));

    this.compQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tDof: { value: null } },
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tColor, tDof; varying vec2 vUv;
        void main(){
          vec3 sharp = texture2D(tColor, vUv).rgb;
          vec4 d = texture2D(tDof, vUv);
          // widen near-field mask a little by sampling neighbours
          vec2 px = 1.0/vec2(textureSize(tDof,0));
          float nearC = max(max(-texture2D(tDof, vUv+vec2(px.x*3.0,0.)).a, -texture2D(tDof, vUv-vec2(px.x*3.0,0.)).a), max(-texture2D(tDof, vUv+vec2(0.,px.y*3.0)).a, -d.a));
          float t = clamp(max(d.a, nearC) * 1.6, 0.0, 1.0);
          gl_FragColor = vec4(mix(min(sharp, vec3(60.0)), d.rgb, t), 1.0);
        }`,
    }));

    this.dirt = makeLensDirt();
    this.finalQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tBloom: { value: null }, tStreak: { value: null }, streak: { value: 0.32 }, pixH: { value: 300 }, ires: { value: new THREE.Vector2(1, 1) }, tDirt: { value: this.dirt }, time: { value: 0 }, rainAmt: { value: 1 },
        exposure: { value: 1 }, vignette: { value: 0.5 }, grain: { value: 0.05 }, ca: { value: 0.002 },
        saturation: { value: 1 }, contrast: { value: 1 }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) },
        blood: { value: 0 }, flash: { value: 0 }, radial: { value: 0 }, radialCenter: { value: new THREE.Vector2(0.5, 0.5) },
        letterbox: { value: 0 }, desat: { value: 0 }, hurt: { value: 0 }, aspect: { value: w / h }, tBloodMask: { value: makeBloodMask() },
      },
      vertexShader: VS,
      fragmentShader: /* glsl */`
        #include <common>
        vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
        vec3 ACESFilm(vec3 color){
          const mat3 ACESInputMat = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
          const mat3 ACESOutputMat = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));
          color = ACESInputMat * (color / 0.6); color = RRTAndODTFit(color); color = ACESOutputMat * color; return clamp(color, 0.0, 1.0); }
        uniform sampler2D tColor, tDirt, tBloodMask, tStreak; uniform float rainAmt, streak, pixH; uniform vec2 ires; uniform float time, exposure, vignette, grain, ca, saturation, contrast, blood, flash, radial, letterbox, desat, hurt, aspect;
        uniform vec3 lift, gain; uniform vec2 radialCenter; varying vec2 vUv;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        vec3 boxTap(vec2 uv){
          // pixel-art downsample: average the cell's footprint instead of point-sampling it
          return texture2D(tColor, uv).rgb; // the scene is already rendered at the pixel grid
        }
        vec3 sampleCA(vec2 uv){
          vec2 d = uv - 0.5; float k = ca * (pixH > 0.0 ? 0.0 : 1.0) * (1.0 + radial*6.0) + (pixH > 0.0 ? radial * 0.012 : 0.0);
          return vec3(boxTap(uv + d*k).r, boxTap(uv).g, boxTap(uv - d*k).b);
        }
        float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
        float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
        void main(){
          vec2 vres = ires;
          vec2 uv = pixH > 0.0 ? (floor(vUv * vres) + 0.5) / vres : vUv;
          vec3 col;
          if (radial > 0.001) {
            col = vec3(0.0); vec2 dir = (uv - radialCenter);
            for (int i = 0; i < 12; i++) { float t = float(i)/11.0; col += sampleCA(uv - dir * t * radial * 0.12); }
            col /= 12.0;
          } else col = sampleCA(uv);
          col += texture2D(tStreak, uv).rgb * vec3(0.45, 0.65, 1.0) * streak;
          // lens dirt modulated by bright areas
          vec3 bl = textureLod(tColor, uv, 0.0).rgb;
          float lum0 = dot(col, vec3(0.2126,0.7152,0.0722));
          col += texture2D(tDirt, uv).rgb * clamp(lum0 - 0.6, 0.0, 6.0) * 0.06;
          // screen-space rain: thin streak layers that only show where light is nearby (lit rain against dark)
          {
            vec3 halo = (texture2D(tColor, uv + vec2(0.04, 0.0)).rgb + texture2D(tColor, uv - vec2(0.04, 0.0)).rgb
                       + texture2D(tColor, uv + vec2(0.0, 0.06)).rgb + texture2D(tColor, uv - vec2(0.0, 0.06)).rgb + col) * 0.2;
            float hl = dot(halo, vec3(0.2126,0.7152,0.0722));
            float rs = 0.0;
            for (int k = 0; k < 2; k++) {
              float fk = float(k);
              float cols = mix(260.0, 120.0, fk);
              vec2 q = vec2(uv.x * aspect * cols / aspect + uv.y * 7.0 * (0.8 + fk * 0.4), uv.y);
              float cid = floor(q.x);
              float r1 = hash12(vec2(cid, 3.1 + fk)), r2 = hash12(vec2(cid, 9.7 + fk));
              float fx = fract(q.x) - 0.5;
              float y = fract(uv.y * (0.9 + r1 * 0.6) + time * (1.6 + r2 * 0.9 + fk * 0.6) + r2 * 17.0);
              float len = mix(0.045, 0.11, fk) * (0.6 + r1 * 0.8);
              float seg = smoothstep(0.0, len * 0.3, y) * smoothstep(len, len * 0.5, y);
              float w = smoothstep(mix(0.16, 0.22, fk), 0.0, abs(fx));
              rs += seg * w * step(0.55 - fk * 0.15, r1) * mix(0.6, 1.0, fk);
            }
            col += halo * rs * smoothstep(0.03, 0.6, hl) * 0.9 * rainAmt;
          }
          col *= exposure;
          col += flash * vec3(1.0, 0.95, 0.9);
          // grade in linear
          float l = dot(col, vec3(0.2126,0.7152,0.0722));
          col = mix(vec3(l), col, saturation * (1.0 - desat));
          col = col * gain + lift * (1.0 - clamp(l, 0.0, 1.0));
          // tonemap
          col = ACESFilm(col);
          col = pow(max(col, 0.0), vec3(contrast));
          // split-tone: teal shadows, amber highlights, gentle S-curve
          float tl = dot(col, vec3(0.2126,0.7152,0.0722));
          col += vec3(-0.012, 0.010, 0.022) * (1.0 - smoothstep(0.0, 0.35, tl));
          col *= mix(vec3(1.0), vec3(1.06, 1.0, 0.9), smoothstep(0.35, 0.9, tl));
          col = mix(col, col*col*(3.0-2.0*col), 0.25);
          // vignette
          vec2 vd = (uv - 0.5) * vec2(aspect, 1.0);
          float v = smoothstep(1.15, 0.25, length(vd) * (1.0 + vignette*0.4));
          col *= mix(1.0, v, vignette);
          // hurt / blood edge
          float edge = smoothstep(0.6, 1.15, length((uv-0.5)*vec2(1.3,1.0)) * 1.25);
          col = mix(col, col*vec3(0.45,0.04,0.03) + vec3(0.03,0.0,0.0), clamp(hurt*edge*0.8, 0.0, 1.0));
          // blood on lens: refractive, absorbing droplets with specular rims
          if (blood > 0.001) {
            vec2 px = 1.0/vec2(512.0, 288.0);
            float h0 = texture2D(tBloodMask, uv).a;
            float hx = texture2D(tBloodMask, uv + vec2(px.x*2.0, 0.0)).a - h0;
            float hy = texture2D(tBloodMask, uv + vec2(0.0, px.y*2.0)).a - h0;
            float thr = 1.0 - blood;
            float m = smoothstep(thr, thr + 0.05, h0);
            if (m > 0.0) {
              vec2 grad = vec2(hx, hy);
              vec3 refr = texture2D(tColor, uv - grad * 0.9).rgb * exposure;
              refr = ACESFilm(refr * 1.4);
              float thick = clamp((h0 - thr) * 3.0, 0.0, 1.0);
              vec3 absorb = mix(vec3(0.6, 0.08, 0.07), vec3(0.18, 0.005, 0.01), thick);
              vec3 bc = refr * absorb + vec3(0.05, 0.0, 0.0);
              vec3 n = normalize(vec3(-grad * 60.0, 1.0));
              float spec = pow(max(0.0, dot(n, normalize(vec3(-0.4, 0.6, 0.7)))), 60.0);
              float rim = smoothstep(0.06, 0.0, h0 - thr) * 0.6;
              bc = bc * (1.0 - rim * 0.5) + spec * 0.12;
              col = mix(col, bc, m * 0.62);
            }
          }
          // grain
          float n = (hash12(floor(uv * vec2(960.0, 540.0)) + fract(time*13.7)*500.0) + hash12(floor(uv * vec2(480.0, 270.0)) + fract(time*7.1)*300.0)) * 0.5 - 0.5;
          col += n * grain * (1.0 - smoothstep(0.0, 0.45, dot(col, vec3(0.3,0.59,0.11))));
          // ordered dither at the virtual pixel grid, as a low-bit-depth pixel-art render would show
          if (pixH > 0.0) { float bd = bayer4(floor(vUv * vres)) - 0.5; col = max(col * (1.0 + bd * 0.09) + bd * 0.004, 0.0); }
          // letterbox
          float lb = letterbox * 0.12;
          if (uv.y < lb || uv.y > 1.0 - lb) col = vec3(0.0);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.finalQuad.material.toneMapped = false;
    this.setSize(w, h);
  }

  /**
   * Output size of the canvas. The 3D scene and every HDR pass run at the pixel-art grid
   * (params.pixH rows) and the final pass upscales with hard pixel edges; pixH 0 renders at full size.
   */
  setSize(w, h) {
    this.outW = w; this.outH = h;
    const ih = this.params.pixH > 0 ? Math.min(h, Math.round(this.params.pixH)) : h;
    const iw = Math.round(ih * w / h);
    this.w = iw; this.h = ih;
    this.sceneRT.setSize(iw, ih);
    const full = ih < 480; // at pixel-art resolution the DOF can run at full internal size
    const cw = full ? iw : Math.ceil(iw / 2), ch = full ? ih : Math.ceil(ih / 2);
    this.cocRT.setSize(cw, ch); this.dofRT.setSize(cw, ch); this.cocH = ch;
    this.compRT.setSize(iw, ih);
    this.bloom.setSize(iw, ih);
    const sw = Math.ceil(iw / (full ? 2 : 4)), sh = Math.ceil(ih / (full ? 2 : 4));
    this.stA.setSize(sw, sh); this.stB.setSize(sw, sh);
    const fu = this.finalQuad.material.uniforms;
    fu.aspect.value = w / h; fu.ires.value.set(iw, ih); fu.pixH.value = this.params.pixH > 0 ? ih : 0;
    this.compRT.texture.minFilter = this.compRT.texture.magFilter = this.params.pixH > 0 ? THREE.NearestFilter : THREE.LinearFilter;
  }

  render(scene, camera, time) {
    const r = this.renderer, p = this.params;
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);

    const cu = this.cocQuad.material.uniforms;
    cu.tColor.value = this.sceneRT.texture; cu.tDepth.value = this.sceneRT.depthTexture;
    cu.near.value = camera.near; cu.far.value = camera.far; cu.focus.value = p.focus; cu.range.value = p.focusRange;
    cu.maxBlur.value = p.maxBlur; cu.nearBlur.value = p.nearBlur;
    r.setRenderTarget(this.cocRT); this.cocQuad.render(r);

    const du = this.dofQuad.material.uniforms;
    du.tCoc.value = this.cocRT.texture; du.radius.value = 7.0 * (this.cocH / 360);
    r.setRenderTarget(this.dofRT); this.dofQuad.render(r);

    const mu = this.compQuad.material.uniforms;
    mu.tColor.value = this.sceneRT.texture; mu.tDof.value = this.dofRT.texture;
    r.setRenderTarget(this.compRT); this.compQuad.render(r);

    this.stThresh.material.uniforms.tColor.value = this.sceneRT.texture;
    r.setRenderTarget(this.stA); this.stThresh.render(r);
    const bu = this.stBlur.material.uniforms, sw = 1 / this.stA.width;
    bu.tColor.value = this.stA.texture; bu.stepX.value = sw * 1.5; r.setRenderTarget(this.stB); this.stBlur.render(r);
    bu.tColor.value = this.stB.texture; bu.stepX.value = sw * 6.0; r.setRenderTarget(this.stA); this.stBlur.render(r);
    // bloom blends onto compRT in place
    this.bloom.render(r, null, this.compRT, 0, false);

    const fu = this.finalQuad.material.uniforms;
    fu.tColor.value = this.compRT.texture; fu.time.value = time; fu.tStreak.value = this.stA.texture;
    for (const k of ['exposure', 'vignette', 'grain', 'ca', 'saturation', 'contrast', 'blood', 'flash', 'radial', 'letterbox', 'desat', 'hurt']) fu[k].value = p[k];
    fu.lift.value.copy(p.lift); fu.gain.value.copy(p.gain); fu.radialCenter.value.copy(p.radialCenter);
    r.setRenderTarget(null);
    this.finalQuad.render(r);
  }
}

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function makeLensDirt() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) {
    const x = rnd() * c.width, y = rnd() * c.height, r = 2 + rnd() ** 3 * 34;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.05 + rnd() * 0.25;
    grd.addColorStop(0, `rgba(255,240,220,${a})`); grd.addColorStop(0.7, `rgba(255,240,220,${a * 0.6})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // streaks
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 30; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.02 + rnd() * 0.05})`; g.lineWidth = 1 + rnd() * 3;
    g.beginPath(); const x = rnd() * c.width, y = rnd() * c.height; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 60); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeBloodMask() {
  // alpha holds a threshold field: higher alpha = appears first as `blood` increases
  const c = document.createElement('canvas'); c.width = 512; c.height = 288;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, c.width, c.height);
  let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const splat = (x, y, r, a) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(255,0,0,${a})`); grd.addColorStop(0.55, `rgba(160,0,0,${a * 0.85})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  for (let i = 0; i < 9; i++) {
    const edge = rnd() < 0.75;
    const x = edge ? (rnd() < 0.5 ? rnd() * 90 : c.width - rnd() * 90) : rnd() * c.width;
    const y = edge ? rnd() * c.height : (rnd() < 0.5 ? rnd() * 50 : c.height - rnd() * 50);
    const r = 10 + rnd() * 34;
    splat(x, y, r, 0.9);
    for (let k = 0; k < 18; k++) {
      const a = rnd() * Math.PI * 2, d = r * (0.8 + rnd() * 2.2);
      splat(x + Math.cos(a) * d, y + Math.sin(a) * d, 2 + rnd() * r * 0.25, 0.6 + rnd() * 0.4);
    }
    // drips
    for (let k = 0; k < 3; k++) {
      const dx = x + (rnd() - 0.5) * r; let yy = y;
      for (let s = 0; s < 30; s++) { yy += 2.5; splat(dx + Math.sin(s * 0.3) * 1.5, yy, 3.5 - s * 0.08, 0.7 - s * 0.018); }
    }
  }
  const c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height;
  const g2 = c2.getContext('2d'); g2.filter = 'blur(3px)'; g2.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c2); t.flipY = true; return t;
}

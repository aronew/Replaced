import * as THREE from 'three';

let noiseTex = null;
export function getNoiseTex() {
  if (noiseTex) return noiseTex;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); const img = g.createImageData(N, N);
  const rand = new Float32Array(N * N); let s = 1234567;
  for (let i = 0; i < rand.length; i++) { s = (s * 16807) % 2147483647; rand[i] = s / 2147483647; }
  const val = (x, y, p) => { // tileable value noise with period p
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const r = (a, b) => rand[(((a % p) + p) % p) * 61 % N + ((((b % p) + p) % p) * 97 % N) * N];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return (r(xi, yi) * (1 - u) + r(xi + 1, yi) * u) * (1 - v) + (r(xi, yi + 1) * (1 - u) + r(xi + 1, yi + 1) * u) * v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, amp = 0.5, f = 4, b = 0;
    for (let o = 0; o < 5; o++) { a += val(x / N * f, y / N * f, f) * amp; amp *= 0.5; f *= 2; }
    amp = 0.5; f = 16;
    for (let o = 0; o < 3; o++) { b += val(x / N * f + 7, y / N * f + 3, f) * amp; amp *= 0.5; f *= 2; }
    const i = (y * N + x) * 4;
    img.data[i] = a * 255; img.data[i + 1] = b * 255; img.data[i + 2] = val(x / N * 64, y / N * 64, 64) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  noiseTex = new THREE.CanvasTexture(c); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  return noiseTex;
}

/**
 * Upgrades a MeshStandardMaterial into a rain-soaked surface: puddles, rain ripples, streaky planar reflections.
 * opts.reflection: PlanarReflection or null (falls back to env-only wetness)
 */
export function makeWet(mat, { reflection = null, wetness = 1, puddles = 0.5, uniforms, markings = false, worldScale = 1, nearFade = false } = {}) {
  mat.userData.wet = true;
  const u = {
    tReflect: { value: reflection ? reflection.rt.texture : null },
    reflMatrix: { value: reflection ? reflection.textureMatrix : new THREE.Matrix4() },
    tNoise: { value: getNoiseTex() },
    wetness: { value: wetness }, puddleAmt: { value: puddles },
    rainTime: uniforms.time, rainAmt: uniforms.rain,
    reflStrength: { value: reflection ? 1 : 0 },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 reflMatrix; varying vec4 vReflUv; varying vec3 vWPos2;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wp2 = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp2 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        vWPos2 = wp2.xyz; vReflUv = reflMatrix * wp2;`);
    sh.fragmentShader = sh.fragmentShader
      // sample the albedo one-and-a-half mips softer: at the 480x270 pixel grid fine gravel otherwise breaks into speckle
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= texture2D( map, vMapUv, 1.5 );\n#endif')
      .replace('#include <common>', `#include <common>
        uniform sampler2D tReflect, tNoise; uniform float wetness, puddleAmt, rainTime, rainAmt, reflStrength;
        varying vec4 vReflUv; varying vec3 vWPos2;
        float wHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        vec2 rippleN(vec2 p, float t){
          vec2 n = vec2(0.0);
          for (int k = 0; k < 3; k++){
            float sc = 2.2 + float(k)*1.37;
            vec2 q = p*sc + float(k)*17.3;
            vec2 id = floor(q); vec2 f = fract(q);
            for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){
              vec2 cid = id + vec2(i,j);
              float h = wHash(cid);
              vec2 c = vec2(i,j) + vec2(wHash(cid+3.1), wHash(cid+7.7));
              float ph = fract(t*(0.9+h*0.6) + h*13.0);
              vec2 d = f - c; float r = length(d);
              float R = ph*0.55;
              float w = (1.0-ph); w*=w;
              float ring = sin((r - R)*70.0) * smoothstep(0.09, 0.0, abs(r-R)) * w;
              n += d/(r+1e-4) * ring;
            }
          }
          return n * 0.12;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec4 nz = texture2D(tNoise, vWPos2.xz * vec2(0.075, 0.11));
        vec4 nz2 = texture2D(tNoise, vWPos2.xz * vec2(0.23, 0.31) + 0.3);
        float puddle = smoothstep(0.52 - puddleAmt*0.25, 0.7 - puddleAmt*0.25, nz.r*0.8 + nz2.g*0.35) * wetness;
        float damp = clamp(wetness * (0.65 + nz2.r*0.5), 0.0, 1.0);
        roughnessFactor = max(mix(roughnessFactor, roughnessFactor*0.55, damp), 0.42);
        roughnessFactor = mix(roughnessFactor, 0.03, puddle);
        ${markings ? `
          float dash = step(0.5, fract(vWPos2.x/6.0)) * smoothstep(0.08,0.06, abs(vWPos2.z-3.2));
          float edgeL = smoothstep(0.07,0.05, abs(vWPos2.z+5.6));
          float zebra = step(0.5, fract(vWPos2.z/0.9)) * step(abs(mod(vWPos2.x, 70.0) - 35.0), 3.5) * step(-2.4, vWPos2.z) * step(vWPos2.z, 7.0);
          float mk = max(max(dash, edgeL), zebra) * smoothstep(0.25, 0.6, nz2.b + 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.53, 0.48), mk*0.8);
          roughnessFactor = mix(roughnessFactor, 0.45, mk*(1.0-puddle));
        ` : ''}
        diffuseColor.rgb *= mix(1.0, 0.2, damp);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.25, puddle);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 rn = rippleN(vWPos2.xz, rainTime) * rainAmt * puddle;
        normal = normalize(normal + (viewMatrix * vec4(rn.x, 0.0, rn.y, 0.0)).xyz * 1.0);
        normal = normalize(mix(normal, normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), puddle*0.85));
        normal = normalize(normal + (viewMatrix * vec4(rn.x, 0.0, rn.y, 0.0)).xyz * puddle);`)
      .replace('#include <opaque_fragment>', `
        if (reflStrength > 0.0) {
          vec3 vdir = normalize(vViewPosition);
          float ndv = clamp(dot(normal, -vdir), 0.0, 1.0);
          float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
          vec3 wn = (vec4(normal, 0.0) * viewMatrix).xyz;
          vec2 ruv = vReflUv.xy / vReflUv.w + wn.xz * mix(vec2(0.008, 0.016), vec2(0.03, 0.05), puddle);
          float rough = clamp(roughnessFactor, 0.0, 1.0);
          float lod = mix(rough * 5.0, rough * 2.0, puddle);
          vec3 rc = vec3(0.0); float ws = 0.0;
          float streak = 0.035 + rough * 0.16;
          for (int i = -4; i <= 4; i++) {
            float fi = float(i)/4.0; float w = 1.0 - abs(fi)*0.7;
            rc += textureLod(tReflect, ruv + vec2(0.0, fi*streak), lod).rgb * w; ws += w;
          }
          rc /= ws;
          // keep the reflection to the bright sources: dim haze and walls drop away, lamps and signs stay hot
          float rl = dot(rc, vec3(0.2126, 0.7152, 0.0722));
          rc *= smoothstep(0.04, 0.6, rl) * (0.4 + 0.6 * puddle) + puddle * 0.25;
          float k = mix(0.1, 0.3, damp) * mix(0.3 * (1.0 - rough*0.5), 3.0, puddle);
          outgoingLight += rc * (fres*0.9 + 0.1) * k * reflStrength;
        }
        ${nearFade ? 'outgoingLight *= mix(1.0, 0.3, smoothstep(4.0, 10.0, vWPos2.z)); // keep the defocused near road dark' : ''}
        #include <opaque_fragment>`);
    // the 480x270 pixel grid aliases fine pores in the surface maps into speckle: sample them a couple of mips softer
    for (const ch of ['roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps', 'aomap_fragment']) {
      const soft = THREE.ShaderChunk[ch].replace(/texture2D\(\s*(\w+),\s*(\w+)\s*\)/g, 'texture2D( $1, $2, 2.0 )');
      sh.fragmentShader = sh.fragmentShader.replace(`#include <${ch}>`, soft);
    }
  };
  mat.customProgramCacheKey = () => 'wet' + (markings ? 'm' : '') + (reflection ? 'r' : '') + (nearFade ? 'n' : '');
  return mat;
}

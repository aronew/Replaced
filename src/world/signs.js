import * as THREE from 'three';

/** Neon / LED / holographic signage built from canvas textures with animated shaders. */
export function neonTexture(lines, { w = 1024, h = 256, color = '#ff2a6d', font = '900 150px "Arial Black", Impact, sans-serif', glow = 30, bg = null, vertical = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
  const arr = Array.isArray(lines) ? lines : [lines];
  const lh = h / arr.length;
  if (vertical) {
    const chars = arr[0].split('');
    const step = h / chars.length;
    chars.forEach((ch, i) => {
      g.shadowColor = color; g.shadowBlur = glow; g.fillStyle = color; g.fillText(ch, w / 2, step * (i + 0.5));
      g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.9; g.fillText(ch, w / 2, step * (i + 0.5)); g.globalAlpha = 1;
    });
  } else arr.forEach((t, i) => {
    g.shadowColor = color; g.shadowBlur = glow; g.fillStyle = color; g.fillText(t, w / 2, lh * (i + 0.5));
    g.shadowBlur = glow * 0.3; g.fillText(t, w / 2, lh * (i + 0.5));
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(t, w / 2, lh * (i + 0.5));
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function ledTexture(text, { w = 4096, h = 160, color = '#ffb347' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.font = `900 ${h * 0.78}px "Arial Black", Impact, sans-serif`; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(text, 20, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Emissive sign plane. mode: 'neon' (flicker), 'led' (dot matrix scroll), 'holo' (scanlines, jitter, transparent) */
export function signMesh(tex, width, height, uniforms, { mode = 'neon', intensity = 3, tint = new THREE.Color(1, 1, 1), scroll = 0, flicker = 0.08, seed = Math.random() } = {}) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: mode !== 'holo', blending: mode === 'holo' ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide, fog: false,
    uniforms: { map: { value: tex }, time: uniforms.time, intensity: { value: intensity }, tint: { value: tint }, scroll: { value: scroll }, flick: { value: flicker }, seed: { value: seed }, aspect: { value: width / height } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float time, intensity, scroll, flick, seed, aspect; uniform vec3 tint; varying vec2 vUv; varying vec3 vW;
      float h(float x){ return fract(sin(x*91.3)*43758.5); }
      void main(){
        vec2 uv = vUv;
        ${mode === 'led' ? `
          uv.x = fract(uv.x * 0.3 + time * scroll);
          vec2 grid = vec2(aspect * 22.0, 22.0);
          vec2 cell = floor(uv * grid) + 0.5; vec2 f = fract(uv*grid) - 0.5;
          vec3 c = texture2D(map, cell/grid).rgb;
          float dotm = smoothstep(0.5, 0.25, length(f));
          vec3 col = c * dotm * intensity + c * 0.15;
          float a = 1.0;
        ` : mode === 'holo' ? `
          float jit = step(0.97, h(floor(time*12.0)+seed)) * (h(floor(vUv.y*30.0)+floor(time*20.0)) - 0.5) * 0.06;
          uv.x += jit;
          vec4 t = texture2D(map, uv);
          float scan = 0.65 + 0.35 * sin(vUv.y * 220.0 - time * 8.0);
          float band = smoothstep(0.0, 0.05, fract(vUv.y*0.7 - time*0.25)) ;
          vec3 col = t.rgb * tint * intensity * scan * (0.75 + 0.25*band);
          col *= 0.85 + 0.15*sin(time*31.0 + seed*10.0);
          float a = t.a;
          col *= a;
        ` : `
          vec4 t = texture2D(map, uv);
          float f = 1.0;
          float r = h(floor(time*15.0) + seed*100.0);
          if (r < flick) f = 0.15 + 0.5*h(time);
          vec3 col = t.rgb * tint * intensity * f;
          float a = t.a;
        `}
        gl_FragColor = vec4(col, a);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  m.userData.emissiveSign = true;
  return m;
}

/**
 * Long dot-matrix LED ticker. The text is rasterised once at `rows` px tall and repeats every
 * texture width along the panel, so a 100 m panel stays crisp and the scroll is seamless.
 */
export function tickerMesh(text, len, height, uniforms, { color = '#ffb347', rows = 18, intensity = 2.4, scroll = 1.2, dim = 0.08 } = {}) {
  const c = document.createElement('canvas');
  const g0 = c.getContext('2d');
  const font = `900 ${Math.round(rows * 0.82)}px "Arial Black", Impact, sans-serif`;
  g0.font = font;
  const tw = Math.ceil(g0.measureText(text).width) + rows * 2;
  c.width = tw; c.height = rows;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, tw, rows);
  g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.fillText(text, rows, rows / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const cols = Math.round(len / height * rows);
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { map: { value: tex }, time: uniforms.time, cols: { value: cols }, rows: { value: rows }, texW: { value: tw }, col: { value: new THREE.Color(color) }, intensity: { value: intensity }, scroll: { value: scroll }, dim: { value: dim } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float time, cols, rows, texW, intensity, scroll, dim; uniform vec3 col; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 g = vUv * vec2(cols, rows);
        vec2 cell = floor(g); vec2 f = fract(g) - 0.5;
        float sx = cell.x + floor(time * scroll * rows);
        float on = texture2D(map, vec2((mod(sx, texW) + 0.5) / texW, (cell.y + 0.5) / rows)).r;
        float d = length(f);
        float led = smoothstep(0.5, 0.12, d);
        float halo = smoothstep(0.5, 0.0, d) * 0.35;
        float var = (0.7 + 0.3 * h(cell)) * step(0.025, h(cell + 31.7)) * (0.75 + 0.25 * smoothstep(0.0, 0.3, fract(vUv.x * 3.7 + h(vec2(floor(vUv.x * 9.0), 1.0)))));
        float flick = 0.94 + 0.06 * sin(time * 47.0 + cell.y);
        vec3 c = col * (on * (led + halo) * intensity * var * flick + led * dim * 0.35);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, height), mat);
  m.userData.emissiveSign = true;
  return m;
}

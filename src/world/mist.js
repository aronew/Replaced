import * as THREE from 'three';

/** Low ground mist & drifting haze slabs, lit analytically by the lamp array (cheap volumetric look). */
export function buildMist(scene, uniforms, lamps, lampColors, x0, x1) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { time: uniforms.time, lights: { value: lamps }, lightCol: { value: lampColors }, flashPos: uniforms.flashPos, flashCol: uniforms.flashCol },
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
      uniform float time; uniform vec4 lights[12]; uniform vec3 lightCol[12]; uniform vec4 flashPos; uniform vec3 flashCol;
      varying vec3 vW; varying vec2 vUv;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        vec3 p = vW * vec3(0.18, 0.35, 0.18) + vec3(time*0.08, 0.0, time*0.03);
        float d = n(p)*0.55 + n(p*2.1 + 3.0)*0.3 + n(p*4.3)*0.15;
        d = smoothstep(0.35, 0.85, d);
        float hfall = exp(-max(vW.y, 0.0) * 0.55);
        vec3 lit = vec3(0.010, 0.012, 0.02);
        for (int i = 0; i < 12; i++) { vec3 L = lights[i].xyz - vW; lit += lightCol[i] * lights[i].w * 0.5 / (1.0 + dot(L,L) * 0.14); }
        vec3 F = flashPos.xyz - vW; lit += flashCol * flashPos.w * 0.5 / (1.0 + dot(F,F) * 0.3);
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(1.0, 0.6, vUv.y);
        gl_FragColor = vec4(min(lit, vec3(1.2)) * d * hfall * edge * 0.32, 1.0);
      }`,
  });
  const span = x1 - x0 + 80;
  for (const z of [-9.5, -6.8, -4.2, -1.8, 1.8, 4.5]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(span, 5), mat);
    m.position.set((x0 + x1) / 2, 2.5, z); m.renderOrder = 7; scene.add(m);
  }
  return mat;
}

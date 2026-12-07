import * as THREE from 'three';

/** Distant procedural megacity: instanced towers with emissive window grids, sky dome, haze cards, flying traffic. */
export function buildCity(scene, uniforms, xMin, xMax) {
  const group = new THREE.Group(); scene.add(group);

  // --- sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: uniforms.time },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w*0.9999; }`,
    fragmentShader: `varying vec3 vD; uniform float time;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){
        float y = vD.y;
        vec3 top = vec3(0.004,0.006,0.014);
        vec3 hor = vec3(0.09,0.045,0.06);
        vec3 c = mix(hor, top, smoothstep(-0.02, 0.35, y));
        // clouds lit from below by the city
        vec2 uv = vD.xz/(y+0.15)*2.0 + vec2(time*0.01, 0.0);
        float cl = n(uv)*0.6 + n(uv*2.3)*0.3 + n(uv*5.1)*0.1;
        cl = smoothstep(0.45, 0.9, cl) * smoothstep(0.0, 0.25, y) * smoothstep(0.7, 0.2, y);
        c += vec3(0.16,0.06,0.08) * cl * 0.55;
        gl_FragColor = vec4(c*1.2, 1.0);
      }`,
  }));
  group.add(sky);

  // --- towers
  const towerMat = new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, fogColor: { value: new THREE.Color(0x0b0a12) } },
    vertexShader: /* glsl */`
      attribute vec4 aData; varying vec3 vW; varying vec3 vN; varying vec4 vData; varying vec3 vLocal; varying vec3 vSize;
      void main(){
        vec4 wp = modelMatrix * instanceMatrix * vec4(position,1.0);
        vW = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vData = aData;
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLocal = (position + 0.5) * vSize;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float time; uniform vec3 fogColor; varying vec3 vW; varying vec3 vN; varying vec4 vData; varying vec3 vLocal; varying vec3 vSize;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec3 base = vec3(0.012,0.013,0.02);
        float face = abs(vN.z) > 0.5 ? vLocal.x : vLocal.z;
        vec2 g = vec2(face / (1.6 + vData.y*1.4), vLocal.y / 3.2);
        vec2 id = floor(g), f = fract(g);
        float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.75);
        float r = h(id + vData.x*31.0);
        float lit = step(0.62 - vData.z*0.25, r);
        float flick = 0.85 + 0.15*sin(time*(1.0+r*3.0) + r*40.0);
        vec3 wc = mix(vec3(1.0,0.62,0.32), vec3(0.45,0.7,1.0), step(0.75, h(id*1.7+3.0)));
        wc = mix(wc, vec3(1.0,0.25,0.55), step(0.94, h(id*2.3)));
        vec3 col = base + win * lit * wc * (0.55 + r*0.9) * flick;
        if (vN.y > 0.5) col = base*0.6;
        // roof beacons
        float topD = vSize.y - vLocal.y;
        col += vec3(1.0,0.05,0.05) * step(topD, 0.6) * step(0.5, fract(time*0.5 + vData.x)) * step(abs(face - 1.0), 0.6) * 4.0;
        // vertical neon strips on some towers
        col += mix(vec3(0.0,0.9,1.0), vec3(1.0,0.1,0.6), step(0.5, vData.y)) * step(0.82, vData.w) * smoothstep(0.25, 0.0, abs(face - 0.6)) * 3.0;
        float d = length(vW - cameraPosition);
        float fogF = 1.0 - exp(-d * 0.0075);
        vec3 haze = mix(vec3(0.05,0.03,0.05), vec3(0.02,0.022,0.035), clamp(vW.y/120.0, 0.0, 1.0));
        col = mix(col, haze, clamp(fogF, 0.0, 0.94));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const N = 420;
  const towers = new THREE.InstancedMesh(box, towerMat, N);
  const data = new Float32Array(N * 4);
  const m = new THREE.Matrix4();
  let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const layer = i % 3;
    const z = -38 - layer * 35 - rnd() * 30;
    const x = xMin - 120 + rnd() * (xMax - xMin + 240);
    const w = 8 + rnd() * 18, d = 8 + rnd() * 14;
    const hgt = 25 + rnd() ** 1.6 * (60 + layer * 70);
    m.compose(new THREE.Vector3(x, hgt / 2 - 2, z), new THREE.Quaternion(), new THREE.Vector3(w, hgt, d));
    towers.setMatrixAt(i, m);
    data.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  towers.geometry = box.clone();
  towers.geometry.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4));
  towers.frustumCulled = false;
  group.add(towers);

  // --- haze cards (layered atmospheric depth)
  const hazeMat = (color, opacity) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { time: uniforms.time, color: { value: new THREE.Color(color) }, opacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform vec3 color; uniform float opacity, time;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ float g = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.3, vUv.y);
        float nn = n(vW.xy*0.04 + vec2(time*0.03,0.)) * 0.6 + n(vW.xy*0.11 - vec2(time*0.05,0.))*0.4;
        gl_FragColor = vec4(color * g * (0.5+nn) * opacity, 1.0); }`,
  });
  const span = xMax - xMin + 400;
  [[-30, 0x2a1830, 0.55, 40], [-60, 0x301a22, 0.5, 70], [-100, 0x1a1830, 0.7, 120], [-16, 0x1b1a26, 0.35, 18]].forEach(([z, c, o, hgt]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(span, hgt), hazeMat(c, o));
    p.position.set((xMin + xMax) / 2, hgt / 2 - 3, z); p.renderOrder = 5; group.add(p);
  });

  // --- flying traffic: small blinking light pairs drifting across the sky
  const tN = 60;
  const tg = new THREE.InstancedBufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  tg.setIndex([0, 1, 2, 0, 2, 3]);
  const td = new Float32Array(tN * 4);
  for (let i = 0; i < tN; i++) td.set([rnd(), 20 + rnd() * 60, -50 - rnd() * 120, rnd()], i * 4);
  tg.setAttribute('aD', new THREE.InstancedBufferAttribute(td, 4)); tg.instanceCount = tN;
  const traffic = new THREE.Mesh(tg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: uniforms.time, x0: { value: xMin - 150 }, span: { value: xMax - xMin + 300 } },
    vertexShader: `attribute vec4 aD; uniform float time, x0, span; varying vec2 vP; varying vec3 vC;
      void main(){ float dir = aD.w > 0.5 ? 1.0 : -1.0; float x = x0 + fract(aD.x + time*0.004*(1.0+aD.w)*dir) * span;
        vec3 p = vec3(x, aD.y + sin(time*0.3+aD.x*20.0)*1.5, aD.z);
        vC = aD.w > 0.7 ? vec3(1.0,0.2,0.15) : vec3(1.0,0.85,0.6);
        vC *= 6.0 * (0.6 + 0.4*step(0.5, fract(time*1.5 + aD.x*10.0)));
        vec4 mv = viewMatrix * vec4(p,1.0); mv.xy += position.xy * 0.25; vP = position.xy;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vC; void main(){ float a = exp(-dot(vP,vP)*4.0); gl_FragColor = vec4(vC*a, 1.0); }`,
  }));
  traffic.frustumCulled = false; group.add(traffic);
  return group;
}

import * as THREE from 'three';

/** GPU rain: streaks that wrap around the camera, lit by nearby lamps; plus ground splashes. */
export class Rain {
  constructor(scene, uniforms, lights) {
    const N = 9000;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const off = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { off[i * 4] = Math.random(); off[i * 4 + 1] = Math.random(); off[i * 4 + 2] = Math.random(); off[i * 4 + 3] = Math.random(); }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    geo.instanceCount = N;
    this.lightPos = lights; // array of Vector4 (xyz, intensity)
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        time: uniforms.time, camPos: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(60, 22, 34) },
        lights: { value: lights }, lightCol: { value: lights.map(() => new THREE.Color(1, 0.8, 0.6)) }, amt: uniforms.rain,
        wind: { value: 0.18 },
      },
      vertexShader: /* glsl */`
        attribute vec4 aOff; uniform float time, amt, wind; uniform vec3 camPos, box; uniform vec4 lights[12]; uniform vec3 lightCol[12];
        varying float vA; varying vec3 vC; varying float vU;
        void main(){
          float speed = 16.0 + aOff.w * 6.0;
          vec3 p;
          p.x = camPos.x + (fract(aOff.x - camPos.x/box.x) - 0.5) * box.x;
          p.z = (aOff.z - 0.5) * box.z - 6.0;
          p.y = mod(aOff.y * box.y - time * speed, box.y) - 1.0;
          p.x += p.y * wind;
          float len = 0.35 + aOff.w*0.25;
          vec3 dir = normalize(vec3(-wind, -1.0, 0.0));
          vec3 toCam = normalize(cameraPosition - p);
          vec3 side = normalize(cross(dir, toCam));
          float width = 0.012 + aOff.w * 0.008;
          vec3 wp = p + side * position.x * width - dir * position.y * len;
          vU = position.x;
          // lighting from lamps
          vec3 lit = vec3(0.05, 0.06, 0.085);
          for (int i = 0; i < 12; i++) {
            vec3 d = lights[i].xyz - p; float dd = dot(d, d);
            lit += lightCol[i] * lights[i].w / (1.0 + dd * 0.35);
          }
          vC = lit;
          float dist = length(cameraPosition - p);
          vA = (0.12 + 0.25*aOff.z) * smoothstep(1.0, 4.0, dist) * smoothstep(70.0, 30.0, dist) * step(aOff.x, amt);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying float vA; varying vec3 vC; varying float vU;
        void main(){ float e = 1.0 - abs(vU)*2.0; gl_FragColor = vec4(vC * 2.2, vA * e); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);

    // splashes: tiny expanding crowns on the ground
    const SN = 1400;
    const sg = new THREE.InstancedBufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    sg.setIndex([0, 1, 2, 0, 2, 3]);
    const so = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) { so[i * 3] = Math.random(); so[i * 3 + 1] = Math.random(); so[i * 3 + 2] = Math.random(); }
    sg.setAttribute('aOff', new THREE.InstancedBufferAttribute(so, 3));
    sg.instanceCount = SN;
    this.splash = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      uniforms: { time: uniforms.time, camPos: this.mat.uniforms.camPos, lights: { value: lights }, lightCol: this.mat.uniforms.lightCol, amt: uniforms.rain },
      vertexShader: /* glsl */`
        attribute vec3 aOff; uniform float time, amt; uniform vec3 camPos; uniform vec4 lights[12]; uniform vec3 lightCol[12];
        varying vec2 vP; varying float vA; varying vec3 vC;
        void main(){
          float t = fract(time * (1.6 + aOff.z) + aOff.y * 7.0);
          float cyc = floor(time * (1.6 + aOff.z) + aOff.y * 7.0);
          float rx = fract(sin(cyc*12.9898 + aOff.x*78.233)*43758.5453);
          float rz = fract(sin(cyc*39.346 + aOff.y*11.135)*24634.6345);
          vec3 p = vec3(camPos.x + (rx - 0.5) * 50.0, 0.01, -3.0 + rz * 12.0);
          float s = 0.02 + t * 0.045;
          vec3 toCam = normalize(vec3(cameraPosition.x - p.x, 0.0, cameraPosition.z - p.z));
          vec3 side = normalize(cross(vec3(0,1,0), toCam));
          vec3 wp = p + side * position.x * s + vec3(0,1,0) * position.y * s * 1.2 * (1.0 - t);
          vP = position.xy;
          vec3 lit = vec3(0.06, 0.07, 0.09);
          for (int i = 0; i < 12; i++) { vec3 d = lights[i].xyz - p; lit += lightCol[i] * lights[i].w / (1.0 + dot(d,d)*0.3); }
          vC = lit * 0.25; vA = (1.0 - t) * 0.3 * step(aOff.x, amt * 0.6) * smoothstep(0.15, 0.6, length(lit));
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vP; varying float vA; varying vec3 vC;
        void main(){ float r = length(vec2(vP.x, vP.y*0.8)); float a = smoothstep(1.0, 0.6, r) * smoothstep(0.2, 0.8, r);
          gl_FragColor = vec4(vC*2.0, a * vA); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.splash.frustumCulled = false;
    scene.add(this.splash);
  }
  update(camera) { this.mat.uniforms.camPos.value.copy(camera.position); }
}

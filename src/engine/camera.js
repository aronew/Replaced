import * as THREE from 'three';

/** Side-scrolling cinematic camera with lookahead, trauma shake, kicks and blended cinematic shots. */
export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3(0, 3, 15);
    this.look = new THREE.Vector3(0, 1.6, 0);
    this.trauma = 0; this.kickX = 0; this.punchAmt = 0;
    this.lookahead = 0;
    this.baseFov = 30; this.fov = 30;
    this.cine = null; this.cineW = 0;
    this.t = 0;
    this.dist = 16.5; this.height = 1.45;
    this.pixH = 270;   // internal render rows: the follow camera moves in whole pixels of the play plane
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  kick(dx) { this.kickX += dx; }
  punch(a) { this.punchAmt = Math.max(this.punchAmt, a); }
  cinematic(c) { this.cine = { ...c, focus: c.focus.clone(), offset: c.offset.clone(), blendRate: 1 / (c.blend || 0.4) }; }
  release() { this.cine = null; }

  update(dt, target) {
    this.t += dt;
    // follow
    const vx = target.vx || 0;
    this.lookahead += ((target.facing || 1) * 1.6 + vx * 0.25 - this.lookahead) * Math.min(1, dt * 2.0);
    const tx = target.x + this.lookahead;
    const ty = Math.max(0, target.y) * 0.75;
    const gp = new THREE.Vector3(tx, ty + this.height, this.dist);
    const gl = new THREE.Vector3(tx, ty + 3.0, 0);
    this.pos.lerp(gp, Math.min(1, dt * 4));
    // the follow view keeps a fixed orientation (look rides with the position), so pixel snapping below
    // translates the image by whole pixels instead of resampling it every frame
    this.look.set(this.pos.x, this.pos.y + (gl.y - gp.y), this.pos.z - this.dist);
    let p = this.pos.clone(), l = this.look.clone(), fov = this.baseFov;
    // cinematic blend
    const wTarget = this.cine ? 1 : 0;
    this.cineW += (wTarget - this.cineW) * Math.min(1, dt * (this.cine ? 3.2 : 2.4));
    if (this.cine) {
      const c = this.cine;
      if (!this.cineP) { this.cineP = c.focus.clone().add(c.offset); this.cineL = c.focus.clone(); this.cineF = c.fov; }
      const k = Math.min(1, dt * c.blendRate * 2.2);
      this.cineP.lerp(c.focus.clone().add(c.offset), k); this.cineL.lerp(c.focus, k); this.cineF += (c.fov - this.cineF) * k;
    }
    if (this.cineP && this.cineW > 0.001) {
      const w = THREE.MathUtils.smoothstep(this.cineW, 0, 1);
      p.lerp(this.cineP, w); l.lerp(this.cineL, w); fov = THREE.MathUtils.lerp(fov, this.cineF, w);
      if (!this.cine && this.cineW < 0.01) this.cineP = null;
    }
    // punch zoom
    this.punchAmt *= Math.exp(-dt * 6);
    fov *= 1 - this.punchAmt * 0.25;
    // shake
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma;
    const n = (o) => Math.sin(this.t * 37 + o) * 0.5 + Math.sin(this.t * 61 + o * 2.3) * 0.5;
    this.kickX *= Math.exp(-dt * 12);
    p.x += n(1) * s * 0.35 + this.kickX; p.y += n(2) * s * 0.3;
    l.x += n(3) * s * 0.2 + this.kickX * 0.5; l.y += n(4) * s * 0.2;
    // handheld idle drift
    const dx = Math.sin(this.t * 0.37) * 0.05, dy = Math.sin(this.t * 0.51) * 0.04;
    p.x += dx; p.y += dy; l.x += dx; l.y += dy;
    // pixel snap: outside cinematics, quantize the camera to the world size of one render pixel on the play plane
    if (this.pixH > 0 && this.cineW < 0.002 && this.punchAmt < 0.002) {
      const ws = 2 * this.dist * Math.tan(THREE.MathUtils.degToRad(fov) / 2) / this.pixH;
      const sx = Math.round(p.x / ws) * ws - p.x, sy = Math.round(p.y / ws) * ws - p.y;
      p.x += sx; p.y += sy; l.x += sx; l.y += sy;
    }
    this.cam.position.copy(p);
    this.cam.lookAt(l);
    this.cam.rotateZ(n(5) * s * 0.03);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this.focusDist = p.distanceTo(this.cine ? (this.cineL || l) : new THREE.Vector3(target.x, target.y + 1, 0));
  }
}

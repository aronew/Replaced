import * as THREE from 'three';

/** Soft contact shadows: dynamic blobs under actors (shrinking and fading with height) plus static AO pools. */
export class ContactShadows {
  constructor(game) {
    this.game = game;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.92)'); gr.addColorStop(0.35, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.tex = new THREE.CanvasTexture(c);
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -3, fog: false });
    this.geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.pool = [];
  }
  /** static pool: x, z, width (x), depth (z), strength, y */
  addStatic(x, z, w, d, strength = 0.8, y = 0) {
    const m = new THREE.Mesh(this.geo, this.mat.clone()); m.material.opacity = strength;
    m.position.set(x, y + 0.015, z); m.scale.set(w, 1, d); m.renderOrder = 1; this.game.scene.add(m);
    return m;
  }
  blob() { const m = new THREE.Mesh(this.geo, this.mat.clone()); m.renderOrder = 1; this.game.scene.add(m); return m; }
  update() {
    const g = this.game, actors = [g.player, ...g.enemies];
    let i = 0;
    for (const a of actors) {
      if (!a || !a.visual?.visible) continue;
      const m = this.pool[i] || (this.pool[i] = this.blob()); i++;
      const ragdoll = !!a.ragdoll;
      const hx = ragdoll ? a.rig.b.hips.getWorldPosition(new THREE.Vector3()) : null;
      const x = ragdoll ? hx.x : a.x, z = ragdoll ? hx.z : (a.z || 0);
      const gy = g.level.groundAt(x, (ragdoll ? hx.y : a.y) + 0.3, z);
      const hgt = Math.max(0, (ragdoll ? hx.y - 0.2 : a.y) - gy);
      const k = Math.max(0, 1 - hgt / 2.5);
      const lying = ragdoll || a.state === 'down' || a.state === 'slide';
      m.visible = k > 0.02;
      m.position.set(x, gy + 0.016, z);
      m.scale.set((lying ? 2.0 : 1.0) * (0.6 + 0.4 * k) * (a.heavy ? 1.25 : 1), 1, (lying ? 0.9 : 0.65) * (0.6 + 0.4 * k));
      m.material.opacity = 0.8 * k;
    }
    for (; i < this.pool.length; i++) this.pool[i].visible = false;
  }
}

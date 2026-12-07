const MAP = {
  jump: ['Space', 'KeyW', 'ArrowUp'], slide: ['KeyS', 'ArrowDown', 'KeyC'], roll: ['ShiftLeft', 'ShiftRight'],
  sword: ['KeyJ', 'Mouse0'], melee: ['KeyK', 'Mouse2'], shoot: ['KeyL', 'KeyI'], finish: ['KeyF', 'KeyE'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], down: ['KeyS', 'ArrowDown'], up: ['KeyW', 'ArrowUp'],
  pause: ['Escape', 'KeyP'],
};
const PAD = { jump: [0], roll: [1], sword: [2], melee: [3], shoot: [7, 5], finish: [4], slide: [6], pause: [9] };

export class Input {
  constructor() {
    this.down = new Set(); this.prev = new Set(); this.cur = new Set();
    this.virtual = new Set();
    addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); this.down.add(e.code); });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('mousedown', (e) => this.down.add('Mouse' + e.button));
    addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.down.clear());
    this.axisX = 0; this.axisY = 0;
  }
  poll() {
    this.prev = this.cur; this.cur = new Set();
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const pad = pads[0];
    for (const k in MAP) {
      let on = MAP[k].some((c) => this.down.has(c)) || this.virtual.has(k);
      if (pad && PAD[k]) on ||= PAD[k].some((i) => pad.buttons[i]?.pressed);
      if (on) this.cur.add(k);
    }
    let ax = (this.cur.has('right') ? 1 : 0) - (this.cur.has('left') ? 1 : 0);
    let ay = (this.cur.has('up') ? 1 : 0) - (this.cur.has('down') ? 1 : 0);
    if (pad) { if (Math.abs(pad.axes[0]) > 0.25) ax = pad.axes[0]; if (Math.abs(pad.axes[1]) > 0.5) ay = -pad.axes[1]; if (pad.buttons[14]?.pressed) ax = -1; if (pad.buttons[15]?.pressed) ax = 1; if (pad.buttons[13]?.pressed) { ay = -1; this.cur.add('slide'); } }
    if (this.virtualAxis !== undefined) ax = this.virtualAxis;
    this.axisX = ax; this.axisY = ay;
  }
  held(k) { return this.cur.has(k); }
  pressed(k) { return this.cur.has(k) && !this.prev.has(k); }
}

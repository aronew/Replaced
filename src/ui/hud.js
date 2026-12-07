export class HUD {
  constructor(game) {
    this.game = game;
    const el = this.el = document.getElementById('hud');
    el.innerHTML = `
      <div class="vitals">
        <div class="name">UNIT<b>-07</b></div>
        <div class="bar hp"><i></i><s></s></div>
        <div class="ammo"><span class="n">12</span><span class="lbl">RNDS</span></div>
      </div>
      <div class="combo"><div class="cnt">0</div><div class="lbl">CHAIN</div></div>
      <div class="popups"></div>
      <div class="prompt"><kbd>F</kbd><span>EXECUTE</span></div>
      <div class="obj">SECTOR 9 // REACH THE EXTRACTION GATE</div>
      <div class="kills"><span>0</span> NEUTRALISED</div>
      <div class="title">
        <h1>HOLLOW<em>SIGNAL</em></h1>
        <p class="sub">A RAIN-SOAKED CYBERNOIR ACTION PLATFORMER</p>
        <p class="start">PRESS ANY KEY</p>
        <div class="keys">
          <span><kbd>A</kbd><kbd>D</kbd> MOVE</span><span><kbd>W</kbd>/<kbd>SPACE</kbd> JUMP · DOUBLE-JUMP · CLIMB</span><span><kbd>S</kbd> SLIDE</span><span><kbd>SHIFT</kbd> ROLL</span>
          <span><kbd>J</kbd>/<kbd>LMB</kbd> KATANA</span><span><kbd>K</kbd>/<kbd>RMB</kbd> FISTS</span><span><kbd>L</kbd> PISTOL</span><span><kbd>F</kbd> FINISHER</span>
        </div>
      </div>
      <div class="dead"><h2>SIGNAL LOST</h2><p>PRESS R TO REBOOT</p></div>
      <div class="win"><h2>EXTRACTION COMPLETE</h2><p class="stats"></p><p>PRESS R TO REPLAY</p></div>`;
    this.hp = el.querySelector('.hp i'); this.hpLag = el.querySelector('.hp s');
    this.ammo = el.querySelector('.ammo .n'); this.combo = el.querySelector('.combo'); this.comboN = el.querySelector('.combo .cnt');
    this.prompt = el.querySelector('.prompt'); this.pops = el.querySelector('.popups'); this.killsEl = el.querySelector('.kills span');
    this.lag = 1;
  }
  showTitle(v) { this.el.classList.toggle('titlemode', v); }
  update(dt) {
    const g = this.game, p = g.player;
    const f = Math.max(0, p.hp / p.maxHp);
    this.hp.style.width = (f * 100) + '%';
    this.lag += (f - this.lag) * Math.min(1, dt * 2.5); if (this.lag < f) this.lag = f;
    this.hpLag.style.width = (this.lag * 100) + '%';
    this.ammo.textContent = p.ammo;
    this.combo.classList.toggle('on', p.comboCount > 1);
    this.comboN.textContent = p.comboCount;
    const cand = g.finishers.candidate();
    this.prompt.classList.toggle('on', !!cand && !g.finishers.active);
    if (cand) {
      const v = cand.center.clone(); v.y += 1.2; v.project(g.camera3);
      this.prompt.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; this.prompt.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
    }
    this.killsEl.textContent = p.kills;
    this.el.classList.toggle('cine', !!g.finishers.active);
  }
  flashFinisher() { this.prompt.classList.remove('pulse'); void this.prompt.offsetWidth; this.prompt.classList.add('pulse'); }
  hideFinisher() { this.prompt.classList.remove('on'); }
  popup(text, color = '#fff') {
    const d = document.createElement('div'); d.className = 'pop'; d.textContent = text; d.style.color = color;
    this.pops.appendChild(d); setTimeout(() => d.remove(), 1400);
  }
  dead(v) { this.el.classList.toggle('isdead', v); }
  win(stats) { this.el.querySelector('.win .stats').textContent = stats; this.el.classList.add('iswin'); }
}

export class HUD {
  constructor(game) {
    this.game = game;
    const el = this.el = document.getElementById('hud');
    el.innerHTML = `
      <div class="vitals">
        <div class="name">UNIT<b>-07</b></div>
        <div class="bar hp"><i></i><s></s></div>
        <div class="ammo"><span class="n">12</span><span class="cap">/24</span><span class="lbl">RNDS</span></div>
      </div>
      <div class="rank"><div class="score">0</div><div class="row"><div class="letter">D</div><div class="meta"><div class="word">DULL</div><div class="meter"><i></i></div><div class="mult">×1.0</div></div></div></div>
      <div class="combo"><div class="cnt">0</div><div class="lbl">CHAIN</div></div>
      <div class="banner"><span></span></div>
      <div class="feed"></div>
      <div class="popups"></div>
      <div class="prompt"><kbd>F</kbd><span>EXECUTE</span></div>
      <div class="obj">SECTOR 9 // REACH THE EXTRACTION GATE</div>
      <div class="kills"><span>0</span> NEUTRALISED</div>
      <div class="title">
        <h1>HOLLOW<em>SIGNAL</em></h1>
        <p class="sub">A RAIN-SOAKED CYBERNOIR ACTION PLATFORMER</p>
        <p class="start">PRESS ANY KEY</p>
        <div class="keys">
          <span><kbd>A</kbd><kbd>D</kbd> MOVE</span><span><kbd>W</kbd>/<kbd>SPACE</kbd> JUMP · DOUBLE-JUMP · CLIMB</span><span><kbd>S</kbd> DUCK · RUN+<kbd>S</kbd> SLIDE</span><span><kbd>SHIFT</kbd> ROLL</span>
          <span><kbd>J</kbd>/<kbd>LMB</kbd> KATANA</span><span><kbd>K</kbd>/<kbd>RMB</kbd> FISTS</span><span><kbd>L</kbd> PISTOL</span><span><kbd>F</kbd> FINISHER</span><span class="wide">SLIDE + <kbd>J</kbd>/<kbd>L</kbd> SLIDE-SLASH · SLIDE-SHOOT &nbsp;·&nbsp; MIX MOVES TO RAISE YOUR STYLE RANK</span>
        </div>
      </div>
      <div class="dead"><h2>SIGNAL LOST</h2><p class="opt"></p></div>
      <div class="win"><h2>EXTRACTION COMPLETE</h2><div class="grade"></div><table class="stats"></table><p>PRESS R TO REPLAY</p></div>`;
    this.hp = el.querySelector('.hp i'); this.hpLag = el.querySelector('.hp s');
    this.ammo = el.querySelector('.ammo .n'); this.combo = el.querySelector('.combo'); this.comboN = el.querySelector('.combo .cnt');
    this.prompt = el.querySelector('.prompt'); this.pops = el.querySelector('.popups'); this.killsEl = el.querySelector('.kills span');
    this.lag = 1;
    this.rankEl = el.querySelector('.rank'); this.letter = el.querySelector('.rank .letter'); this.word = el.querySelector('.rank .word');
    this.meter = el.querySelector('.rank .meter i'); this.mult = el.querySelector('.rank .mult'); this.scoreEl = el.querySelector('.rank .score');
    this.bannerEl = el.querySelector('.banner'); this.feed = el.querySelector('.feed'); this.objEl = el.querySelector('.obj'); this.ammoBox = el.querySelector('.ammo');
    this.shownScore = 0; this.lastRank = 'D';
  }
  objective(t) { if (this.objText !== t) { this.objText = t; this.objEl.textContent = t; } }
  banner(text, kind = 'warn') {
    const b = this.bannerEl; b.className = 'banner ' + kind; b.firstElementChild.textContent = text;
    void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), 2200);
  }
  scorePop(pts, kind) {
    const names = { finisher: 'EXECUTION', headshot: 'HEADSHOT', deflect: 'RETURN TO SENDER', slide: 'SLIDE CUT', fists: 'BEATDOWN', gun: 'GUNNED', blade: 'CUT DOWN' };
    const air = kind.startsWith('air:'); const k = kind.replace('air:', '');
    const d = document.createElement('div'); d.className = 'fe' + (k === 'finisher' || k === 'headshot' ? ' hi' : '');
    d.innerHTML = `<b>+${pts}</b> ${air ? 'AERIAL ' : ''}${names[k] || k.toUpperCase()}`;
    this.feed.prepend(d); while (this.feed.children.length > 5) this.feed.lastChild.remove();
    setTimeout(() => d.classList.add('out'), 1800); setTimeout(() => d.remove(), 2300);
  }
  rankUp(r) { if (r.n === this.lastRank) return; this.lastRank = r.n; this.rankEl.classList.remove('up'); void this.rankEl.offsetWidth; this.rankEl.classList.add('up'); }
  showTitle(v) { this.el.classList.toggle('titlemode', v); }
  update(dt) {
    const g = this.game, p = g.player;
    const f = Math.max(0, p.hp / p.maxHp);
    this.hp.style.width = (f * 100) + '%';
    this.lag += (f - this.lag) * Math.min(1, dt * 2.5); if (this.lag < f) this.lag = f;
    this.hpLag.style.width = (this.lag * 100) + '%';
    this.ammo.textContent = p.ammo;
    this.ammoBox.classList.toggle('low', p.ammo <= 4); this.ammoBox.classList.toggle('empty', p.ammo === 0);
    const st = g.style; if (st) {
      const r = st.rank; this.letter.textContent = r.n; this.word.textContent = r.word; this.mult.textContent = '×' + st.mult().toFixed(1);
      this.meter.style.width = Math.max(0, Math.min(1, st.frac)) * 100 + '%';
      this.rankEl.dataset.r = r.n; this.rankEl.classList.toggle('on', st.v > 2 || g.score > 0);
      this.shownScore += (g.score - this.shownScore) * Math.min(1, dt * 8); if (Math.abs(g.score - this.shownScore) < 1) this.shownScore = g.score;
      this.scoreEl.textContent = Math.round(this.shownScore).toLocaleString('en-US');
    }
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
  dead(v, hasCp) {
    this.el.classList.toggle('isdead', v);
    if (v) this.el.querySelector('.dead .opt').innerHTML = hasCp ? '<kbd>R</kbd> RESTORE CHECKPOINT &nbsp;·&nbsp; <kbd>T</kbd> RESTART RUN' : '<kbd>R</kbd> REBOOT';
  }
  win(s) {
    const row = (a, b, c = '') => `<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`;
    this.el.querySelector('.win .grade').textContent = s.grade;
    this.el.querySelector('.win .stats').innerHTML = row('TIME', s.time) + row('NEUTRALISED', s.kills) + row('MAX CHAIN', s.chain) + row('SCORE', s.score.toLocaleString('en-US'))
      + row('TIME BONUS', '+' + s.timeBonus.toLocaleString('en-US')) + row(`DEATHS ×${s.deaths}`, '−' + s.deathPen.toLocaleString('en-US')) + row('TOTAL', s.total.toLocaleString('en-US'), 'tot');
    this.el.classList.add('iswin');
  }
}

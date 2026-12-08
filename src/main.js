import { Game } from './game.js';

const q = new URLSearchParams(location.search);
if (q.has('nohud')) document.documentElement.classList.add('nohud');
const opts = {
  capture: q.has('capture'), autoplay: q.has('autoplay'), skipTitle: q.has('play') || q.has('capture') || q.has('autoplay'),
  startX: q.has('x') ? parseFloat(q.get('x')) : undefined,
  // ?room=<id> picks a painted room; a build can set a default with VITE_ROOM (the artifact host passes no query string)
  room: q.get('room') || import.meta.env.VITE_ROOM || undefined,
};
const loader = document.createElement('div');
loader.id = 'loader'; loader.innerHTML = '<div class="l"><b>HOLLOW SIGNAL</b><i><s></s></i></div>';
Object.assign(loader.style, { position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000', zIndex: 10, color: '#6fe7ff', letterSpacing: '.4em', fontSize: '12px' });
document.body.appendChild(loader);
const bar = document.createElement('div'); Object.assign(bar.style, { position: 'absolute', bottom: '40%', left: '35%', height: '2px', width: '0', background: '#6fe7ff', boxShadow: '0 0 10px #6fe7ff' }); loader.appendChild(bar);

const game = new Game(document.getElementById('app'), opts);
window.__game = game;
game.init((f) => { bar.style.width = (f * 30) + '%'; }).then(() => {
  loader.remove();
  if (opts.capture) { game.started = true; window.__ready = true; return; }
  game.start();
}).catch((e) => { console.error(e); loader.textContent = 'LOAD ERROR: ' + e.message; });

// deterministic stepping for automated captures
window.__advance = (sec, step = 1 / 30) => { for (let t = 0; t < sec; t += step) game.step(step); };
window.__render = () => game.render();
import * as POSES from './anim/poses.js';
window.__poses = POSES;
import * as THREE from 'three';
window.__THREE = THREE;
import { Bot } from './bot.js';
window.__Bot = Bot;

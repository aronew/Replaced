// Render a painted room's line-art guide strip and cut it into the overlapping square screens the paintings are made from.
// Needs the dev server (npm run dev) on :5173.
// Usage: node tools/room-guide.mjs [roomId=test] [outDir=art/rooms/<id>/guides]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');

const [id = 'test', outArg] = process.argv.slice(2);
const out = outArg || `art/rooms/${id}/guides`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.goto(`http://localhost:5173/?capture&clay&room=${id}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready || document.querySelector('#loader')?.textContent.includes('ERROR'), null, { timeout: 240000 });
const res = await page.evaluate(() => {
  const lv = window.__game.level, cv = lv.renderGuide(), s = lv.def.strip;
  const chunks = [];
  for (let x = 0; x + s.chunk <= lv.L.W; x += s.stride) {
    const c = document.createElement('canvas'); c.width = s.chunk; c.height = lv.L.H;
    c.getContext('2d').drawImage(cv, -x, 0);
    chunks.push({ x, png: c.toDataURL('image/png') });
  }
  return { strip: cv.toDataURL('image/png'), chunks, L: lv.L, def: s };
});
const save = (f, url) => fs.writeFileSync(path.join(out, f), Buffer.from(url.split(',')[1], 'base64'));
save('strip.png', res.strip);
res.chunks.forEach((c, i) => save(`screen_${i}.png`, c.png));
fs.writeFileSync(path.join(out, 'layout.json'), JSON.stringify({ layout: res.L, strip: res.def, screens: res.chunks.map((c) => c.x) }, null, 2));
console.log(`wrote ${out}: strip ${res.L.W}x${res.L.H}, ${res.chunks.length} screens at x = ${res.chunks.map((c) => c.x).join(', ')}`);
await browser.close();

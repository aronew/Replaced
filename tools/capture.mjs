// Usage: node tools/capture.mjs out.png "x=20" advanceSeconds [w h] [script.js]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || 'playwright');
import fs from 'fs';
const [out = 'shot.png', query = '', adv = '2', w = '1280', h = '720', scriptFile] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
await page.goto(`http://localhost:5173/?capture&${query}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready || document.querySelector('#loader')?.textContent.includes('ERROR'), null, { timeout: 240000 });
const t0 = Date.now();
if (scriptFile) { const code = fs.readFileSync(scriptFile, 'utf8'); await page.evaluate(code); }
else await page.evaluate((a) => window.__advance(a), +adv);
await page.evaluate(() => window.__render());
await page.screenshot({ path: out });
console.log('captured', out, (Date.now() - t0) + 'ms');
console.log(logs.slice(0, 400).join('\n'));
await browser.close();

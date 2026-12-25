// Играет за человека настоящей мышью и снимает кадры: node tools/play.mjs <папка> [секунд] [chromium|webkit]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(process.env.PLAYWRIGHT ?? import.meta.url);
const { chromium, webkit } = require('playwright');
const [, , dir = 'shots', seconds = '40', engine = 'chromium'] = process.argv;
mkdirSync(dir, { recursive: true });
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => m.type() === 'error' && console.log('ошибка', m.text())); page.on('pageerror', (e) => console.log('сбой', e.message));
await page.goto('http://127.0.0.1:8643/index.html');
const from = Date.now(), at = () => (Date.now() - from) / 1000;
const look = () => page.evaluate(() => { const w = window.matnakash.world; return { scene: w.scene, hint: w.hint, x: w.hand.x, y: w.hand.y, on: w.guide.on, can: w.canDraw, wet: w.hand.wet, n: w.strokes.length, t: w.t, down: w.input.down, tears: w.tears }; });
let shot = 0, next = 0, down = false;
await page.mouse.move(820, 640);
while (at() < +seconds) {
  const s = await look();
  if (at() > next) { await page.screenshot({ path: `${dir}/p${String(shot).padStart(2, '0')}.png` }); console.log(shot, at().toFixed(1), JSON.stringify(s)); shot += 1; next = at() + 2; }
  if (s.on > 0.5) { if (!down) { await page.waitForTimeout(300); await page.mouse.down(); down = true; } await page.waitForTimeout(60); continue; }
  if (down) { await page.mouse.up(); down = false; }
  if (!s.can) { await page.waitForTimeout(80); continue; }
  // Сам: окунуть пальцы и провести борозды
  await page.mouse.move(178, 470, { steps: 12 }); await page.mouse.down(); await page.waitForTimeout(260); await page.mouse.up();
  for (const y of [484, 522, 560]) { if (!(await look()).can) break; await page.mouse.move(520, y, { steps: 10 }); await page.mouse.down(); await page.mouse.move(762, y + 6 * Math.sin(y), { steps: 42 }); await page.mouse.up(); if (at() > next) { await page.screenshot({ path: `${dir}/p${String(shot).padStart(2, '0')}.png` }); console.log(shot, at().toFixed(1), 'борозда', y); shot += 1; next = at() + 2; } }
}
console.log('кадров в секунду', await page.evaluate(() => new Promise((ok) => { let n = 0; const t = performance.now(); const f = () => { n += 1; if (performance.now() - t > 1000) ok(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); })));
await browser.close();

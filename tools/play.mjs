// Проходит игру настоящей мышью в настоящем браузере: node tools/play.mjs [chromium|webkit] [секунд] [адрес] [папка для кадров]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(process.env.PLAYWRIGHT ?? import.meta.url);
const playwright = require('playwright');
const [, , engine = 'chromium', seconds = '60', url = 'http://127.0.0.1:8643/index.html', dir = ''] = process.argv;
const { good } = await import('./bot.js');
if (dir) mkdirSync(dir, { recursive: true });
const browser = await playwright[engine].launch();
// Сборка WebKit в Playwright сдвигает мышь даже на пустой странице: меряем сдвиг и вычитаем
const blank = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await blank.evaluate(() => window.addEventListener('pointerdown', (e) => { window.__at = [e.clientX, e.clientY]; }, true));
const at = async (x, y) => { await blank.mouse.move(x, y); await blank.mouse.down(); await blank.mouse.up(); await blank.waitForTimeout(60); return blank.evaluate(() => window.__at); };
const a = await at(100, 100), b = await at(300, 300), kx = (b[0] - a[0]) / 200, ky = (b[1] - a[1]) / 200;
const real = (x, y) => [100 + (x - a[0]) / kx, 100 + (y - a[1]) / ky];
if (Math.abs(a[0] - 100) > 1) console.log(engine, 'мышь сдвинута инструментом, поправка включена');
await blank.close();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const bad = [];
page.on('console', (m) => m.type() === 'error' && bad.push(m.text())); page.on('pageerror', (e) => bad.push(`${e.message} ${e.stack?.split('\n')[1] ?? ''}`));
await page.goto(url);
await page.waitForFunction(() => window.matnakash?.world);
const bot = good(), from = Date.now();
let down = false, shot = 0, seen = '';
const read = () => page.evaluate(() => { const { world: w, story } = window.matnakash; return { t: w.t, scene: w.scene, task: w.task, hint: w.hint, need: w.need, made: w.made, hand: { wet: w.hand.wet }, breads: w.breads.map((b) => ({ place: b.place, bake: b.bake })), over: story.over }; });
while ((Date.now() - from) / 1000 < +seconds) {
  const w = await read();
  if (w.over) break;
  const m = bot(w);
  await page.mouse.move(...real(m.x, m.y));
  if (m.down !== down) { down = m.down; await (down ? page.mouse.down() : page.mouse.up()); }
  if (w.scene !== seen) { seen = w.scene; console.log(engine, ((Date.now() - from) / 1000).toFixed(1), seen); if (dir) { await page.screenshot({ path: `${dir}/${engine}${String(shot).padStart(2, '0')}.png` }); shot += 1; } }
}
const w = await read();
const fps = await page.evaluate(() => new Promise((ok) => { let n = 0; const t = performance.now(); const f = () => { n += 1; if (performance.now() - t > 1000) ok(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
if (dir) await page.screenshot({ path: `${dir}/${engine}_end.png` });
console.log(engine, 'итог', w.scene, w.task, w.t.toFixed(1), 'дошли', w.over, 'кадров', fps, 'ошибок', bad.length, bad.slice(0, 4).join(' | '));
await browser.close();

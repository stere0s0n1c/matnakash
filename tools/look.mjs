// Кадры из игры без ожидания: node tools/look.mjs <папка> <сек,сек,…> [бот] [chromium|webkit] [ширина] [высота]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(process.env.PLAYWRIGHT ?? import.meta.url);
const { chromium, webkit } = require('playwright');
const [, , dir = 'shots', times = '5,10', bot = 'good', engine = 'chromium', width = '1280', height = '800'] = process.argv;
mkdirSync(dir, { recursive: true });
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const page = await browser.newPage({ viewport: { width: +width, height: +height } });
page.on('console', (m) => m.type() === 'error' && console.log('ошибка', m.text())); page.on('pageerror', (e) => console.log('сбой', e.message));
await page.goto(`http://127.0.0.1:8643/index.html${process.env.QUERY ?? ''}`);
await page.waitForFunction(() => window.matnakash?.skip);
let at = 0;
for (const t of times.split(',').map(Number)) {
  const s = await page.evaluate(async ([seconds, name]) => { const bots = await import('/tools/bot.js'); window.bot ??= bots[name](); return window.matnakash.skip(seconds, window.bot); }, [t - at, bot]);
  at = t;
  await page.screenshot({ path: `${dir}/t${String(Math.round(t * 10)).padStart(4, '0')}.png` });
  console.log(t, JSON.stringify(s));
}
await browser.close();

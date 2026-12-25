// Снимок страницы: node tools/shot.mjs <путь> <файл.png> [ширина] [высота]. Playwright берётся из PLAYWRIGHT.
import { createRequire } from 'node:module';
const require = createRequire(process.env.PLAYWRIGHT ?? import.meta.url);
const { chromium, webkit } = require('playwright');
const [, , path, file, width = '1500', height = '980', engine = 'chromium'] = process.argv;
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const page = await browser.newPage({ viewport: { width: +width, height: +height } });
page.on('console', (m) => console.log(m.type(), m.text())); page.on('pageerror', (e) => console.log('ошибка', e.message));
await page.goto(`http://127.0.0.1:8643/${path}`);
await page.waitForTimeout(700);
console.log(await page.title());
await page.screenshot({ path: file });
await browser.close();

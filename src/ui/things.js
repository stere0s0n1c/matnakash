// Мелочи: хлеб после печи, кисть, монета, конфета, ключ, след от пальцев, надпись мукой.
import { WIDTH, HEIGHT, NX, NY } from '../core/dough.js';
import { OVEN } from '../core/world.js';

const STAGES = [0, 0.66, 1.2]; // сырой, румяный, горелый: между ними картинка плавно перетекает

// Картинки хлеба считаются по одной за кадр, чтобы игра не дёргалась
export function breadSprites(bread, painter, light) {
  bread.sprites ??= [];
  const n = bread.sprites.length;
  if (n >= STAGES.length || (n === 2 && bread.bake < 1)) return;
  const canvas = document.createElement('canvas');
  canvas.width = NX; canvas.height = NY;
  painter.paint(bread.snap, { ...light, bake: STAGES[n] });
  canvas.getContext('2d').drawImage(painter.canvas, 0, 0);
  bread.sprites.push(canvas);
}

function face(ctx, bread) {
  const [raw, gold, dark] = bread.sprites;
  if (!raw) return;
  const place = [-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT], full = ctx.globalAlpha;
  const toGold = Math.min(1, bread.bake), toDark = Math.max(0, Math.min(1, (bread.bake - 1.04) / 0.3));
  if (toGold < 1 || !gold) ctx.drawImage(raw, ...place);
  if (gold && toGold > 0) { ctx.globalAlpha = full * toGold; ctx.drawImage(gold, ...place); }
  if (dark && toDark > 0) { ctx.globalAlpha = full * toDark; ctx.drawImage(dark, ...place); }
  ctx.globalAlpha = full;
}

// Рваный край, по которому хлеб разломили
const TORN = Array.from({ length: 15 }, (_, i) => [Math.sin(i * 2.7) * 13 + Math.sin(i * 5.1) * 7, -HEIGHT / 2 + (i * HEIGHT) / 14]);
function half(ctx, bread, side) {
  ctx.save();
  ctx.beginPath(); ctx.moveTo(side * WIDTH, -HEIGHT / 2);
  for (const [x, y] of TORN) ctx.lineTo(x, y);
  ctx.lineTo(side * WIDTH, HEIGHT / 2); ctx.closePath(); ctx.clip();
  face(ctx, bread);
  ctx.restore();
  // Мякиш на изломе
  ctx.save(); ctx.strokeStyle = '#fff1d2'; ctx.lineWidth = 15; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.ellipse(0, 0, WIDTH, HEIGHT * 0.365, 0, 0, 7); ctx.clip();
  ctx.beginPath(); TORN.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x + side * 6, y)); ctx.stroke();
  ctx.strokeStyle = 'rgba(206,150,84,.7)'; ctx.lineWidth = 2.5; ctx.beginPath(); TORN.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x + side * 13, y)); ctx.stroke();
  ctx.restore();
}

export function drawBread(ctx, bread, w) {
  const { x, y, scale } = bread;
  ctx.save();
  ctx.globalAlpha = bread.alpha; ctx.imageSmoothingQuality = 'high';
  if (bread.split) {
    const given = bread.given ?? 0, away = bread.away ?? 0;
    // Левая половина тебе, правая ему
    ctx.save(); ctx.translate(x - 22 * bread.split - 130 * given, y + 40 * given); ctx.rotate(-0.12 * bread.split - 0.1 * given); ctx.scale(scale * (1 + 0.25 * given), scale * (1 + 0.25 * given)); half(ctx, bread, -1); ctx.restore();
    if (away < 1) { ctx.save(); ctx.translate(x + 22 * bread.split, y - 330 * away); ctx.rotate(0.12 * bread.split); ctx.scale(scale, scale); half(ctx, bread, 1); ctx.restore(); }
  } else {
    const ring = bread.ring ? Math.max(0, 1 - (w.t - bread.ring) / 0.4) : 0;
    ctx.translate(x, y); ctx.rotate(bread.place === 'shelf' ? -0.03 + 0.02 * ring * Math.sin(w.t * 40) : bread.turn);
    ctx.scale(scale * (1 + 0.03 * ring), scale * (1 + 0.03 * ring));
    face(ctx, bread);
  }
  ctx.restore();
  if (bread.place === 'oven') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(OVEN.x, OVEN.y + 120, 5, OVEN.x, OVEN.y + 70, 120); g.addColorStop(0, 'rgba(255,130,40,.34)'); g.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = g; ctx.fillRect(OVEN.x - 130, OVEN.y - 60, 260, 230); ctx.restore(); }
}

// Кончик щетины в нуле, ручка вверх
export function drawBrush(ctx) {
  ctx.fillStyle = '#3f2412'; ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(12, -22); ctx.quadraticCurveTo(13, 2, 5, 9); ctx.quadraticCurveTo(0, 13, -5, 9); ctx.quadraticCurveTo(-13, 2, -12, -22); ctx.fill();
  ctx.fillStyle = '#d6b27c'; ctx.beginPath(); ctx.roundRect(-12, -36, 24, 16, 3); ctx.fill();
  ctx.fillStyle = '#8b5a30'; ctx.beginPath(); ctx.roundRect(-7, -128, 14, 96, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,230,190,.28)'; ctx.fillRect(-4, -122, 3, 84);
}

export function drawGood(ctx, { kind, x, y, t }, now) {
  const a = Math.min(1, (now - t) / 0.16), drop = (1 - a) * 16;
  ctx.save(); ctx.translate(x, y - drop); ctx.globalAlpha = a;
  if (kind !== 'print') { ctx.fillStyle = 'rgba(20,8,2,.4)'; ctx.beginPath(); ctx.ellipse(2, 6 + drop, 14, 5, 0, 0, 7); ctx.fill(); }
  if (kind === 'coin') {
    ctx.fillStyle = '#8a6a1e'; ctx.beginPath(); ctx.ellipse(0, 3, 13, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e6c25a'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 8, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b08a2c'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, 9, 5.2, 0, 0, 7); ctx.stroke();
  } else if (kind === 'candy') {
    ctx.fillStyle = '#c22a45';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 9, 0); ctx.lineTo(s * 21, -8); ctx.lineTo(s * 18, 0); ctx.lineTo(s * 21, 8); ctx.closePath(); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(0, 0, 12, 8.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffe9c8'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-5, -7); ctx.lineTo(1, 7); ctx.moveTo(2, -8); ctx.lineTo(8, 5); ctx.stroke();
  } else if (kind === 'key') {
    ctx.rotate(-0.25); ctx.strokeStyle = '#4b4236'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(-20, 0, 10, 0, 7); ctx.moveTo(-10, 0); ctx.lineTo(30, 0); ctx.moveTo(20, 0); ctx.lineTo(20, 11); ctx.moveTo(29, 0); ctx.lineTo(29, 9); ctx.stroke();
    ctx.strokeStyle = '#a8977c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-20, -1, 10, 0, 7); ctx.moveTo(-10, -1); ctx.lineTo(30, -1); ctx.stroke();
  } else if (kind === 'print') {
    ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#1b1412';
    for (const [dx, dy, r] of [[-16, 2, 7], [0, -2, 7.5], [16, 1, 6.5]]) { ctx.beginPath(); ctx.ellipse(dx, dy, r, r * 1.25, 0.1, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(214,160,104,.8)'; ctx.lineWidth = 1.1;
    for (const [dx, dy] of [[-16, 2], [0, -2], [16, 1]]) for (const r of [2, 4.4]) { ctx.beginPath(); ctx.ellipse(dx, dy, r, r * 1.3, 0.1, 0, 7); ctx.stroke(); }
  }
  ctx.restore();
}

// Слово, насыпанное мукой: крупинки гуще внутри букв и редеют по краям
export function flourWord(word, below) {
  const W = 1160, H = 520, ink = document.createElement('canvas'), out = document.createElement('canvas');
  ink.width = out.width = W; ink.height = out.height = H;
  const c = ink.getContext('2d', { willReadFrequently: true });
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
  c.font = '600 190px "Noto Serif Armenian", Mshtakan, Sylfaen, "Segoe UI", "Noto Sans Armenian", serif'; c.fillText(word, W / 2, H * 0.4, W * 0.94);
  if (below) { c.font = '500 62px Georgia, "Times New Roman", serif'; c.fillText(below, W / 2, H * 0.76, W * 0.8); }
  const { data } = c.getImageData(0, 0, W, H), o = out.getContext('2d');
  let s = 17; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let n = 0; n < 90000; n += 1) {
    const x = rnd() * W, y = rnd() * H;
    if (data[((y | 0) * W + (x | 0)) * 4 + 3] < 120) continue;
    const r = 0.7 + rnd() * 2.6; o.fillStyle = `rgba(255,250,236,${0.25 + rnd() * 0.6})`;
    o.beginPath(); o.arc(x + (rnd() - 0.5) * 7, y + (rnd() - 0.5) * 7, r, 0, 7); o.fill();
  }
  return out;
}

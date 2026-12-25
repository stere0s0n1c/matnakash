// Пекарня: стена из чёрного туфа с окном на улицу, стол, доска, миски и печь. Неподвижное рисуется один раз.
import { STAGE, BOARD, WATER, TEA, OVEN } from '../core/world.js';
import { rgb } from './light.js';

export const SIDE = 480; // запас по краям для широких экранов
export const WINDOW = { x: 420, y: 22, w: 440, h: 196 };
export const SHELF = { x: 930, y: 118, w: 310 };
const WALL = 262;

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + (b - a) * rnd();

function layer(width, height, scale, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  draw(ctx);
  return canvas;
}

// Кладка: чёрный туф вперемешку с рыжим, как в старом Гюмри
function wall(ctx, width, rise) {
  ctx.translate(0, rise);
  ctx.fillStyle = '#2a2325'; ctx.fillRect(0, -rise, width, WALL + rise);
  const row = 38;
  for (let r = -1 - Math.ceil(rise / row); r * row < WALL; r += 1) {
    for (let x = -between(0, 80); x < width;) {
      const w = between(58, 118), warm = rnd() < 0.2;
      const base = warm ? [138, 74, 48] : [70, 60, 62];
      const k = between(0.82, 1.18);
      ctx.fillStyle = rgb(base.map((v) => v * k));
      ctx.beginPath(); ctx.roundRect(x + 1.5, r * row + 1.5 + 12, w - 3, row - 3, 4); ctx.fill();
      for (let n = 0; n < 9; n += 1) { ctx.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,235,215'},${between(0.03, 0.09)})`; ctx.beginPath(); ctx.ellipse(x + between(6, w - 6), r * row + 12 + between(5, row - 5), between(1, 5), between(1, 3), 0, 0, 7); ctx.fill(); }
      x += w;
    }
  }
  const g = ctx.createLinearGradient(0, WALL - 60, 0, WALL); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = g; ctx.fillRect(0, WALL - 60, width, 60);
}

function wood(ctx, x, y, w, h, base, plank, dark = 0.16) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let py = y; py < y + h; py += plank) {
    const k = between(0.9, 1.08);
    ctx.fillStyle = rgb(base.map((v) => v * k)); ctx.fillRect(x, py, w, plank);
    for (let n = 0; n < w / 26; n += 1) {
      const gx = between(x - 60, x + w), gy = between(py + 3, py + plank - 3), len = between(60, 260);
      ctx.strokeStyle = `rgba(50,22,8,${between(0.04, dark)})`; ctx.lineWidth = between(0.6, 2);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.bezierCurveTo(gx + len * 0.3, gy + between(-3, 3), gx + len * 0.7, gy + between(-3, 3), gx + len, gy); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,12,4,.4)'; ctx.fillRect(x, py + plank - 2, w, 2);
    ctx.fillStyle = 'rgba(255,220,180,.07)'; ctx.fillRect(x, py, w, 1.5);
  }
  ctx.restore();
}

function flourOn(ctx, x, y, rx, ry, amount) {
  for (let n = 0; n < amount; n += 1) {
    const a = between(0, 7), r = Math.sqrt(rnd()), fade = 1 - r;
    ctx.fillStyle = `rgba(255,248,232,${between(0.05, 0.4) * (0.35 + fade)})`;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, between(0.5, 2.1), 0, 7); ctx.fill();
  }
  for (let n = 0; n < 26; n += 1) {
    const a = between(0, 7), r = Math.sqrt(rnd()) * 0.8, size = between(20, 70);
    const px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r;
    const g = ctx.createRadialGradient(px, py, 0, px, py, size); g.addColorStop(0, 'rgba(255,248,232,.13)'); g.addColorStop(1, 'rgba(255,248,232,0)');
    ctx.fillStyle = g; ctx.fillRect(px - size, py - size, size * 2, size * 2);
  }
}

function table(ctx, width, drop) {
  wood(ctx, 0, WALL, width, STAGE.height - WALL + drop, [134, 82, 48], 74);
  ctx.save(); ctx.translate(SIDE, 0);
  // Доска
  ctx.fillStyle = 'rgba(20,8,2,.38)'; ctx.beginPath(); ctx.roundRect(BOARD.x - 292, BOARD.y - 178, 600, 380, 34); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.roundRect(BOARD.x - 300, BOARD.y - 192, 600, 384, 32); ctx.clip();
  wood(ctx, BOARD.x - 300, BOARD.y - 192, 600, 384, [196, 140, 88], 64, 0.12);
  const g = ctx.createLinearGradient(0, BOARD.y - 192, 0, BOARD.y + 192); g.addColorStop(0, 'rgba(255,235,205,.18)'); g.addColorStop(1, 'rgba(60,25,8,.2)');
  ctx.fillStyle = g; ctx.fillRect(BOARD.x - 300, BOARD.y - 192, 600, 384);
  ctx.restore();
  ctx.strokeStyle = 'rgba(70,32,12,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(BOARD.x - 300, BOARD.y - 192, 600, 384, 32); ctx.stroke();
  flourOn(ctx, BOARD.x, BOARD.y, 285, 178, 900);
  bowl(ctx, WATER, '#e9e4da', '#3f6f9c', [86, 136, 166]);
  bowl(ctx, TEA, '#b8683a', '#7c3f1e', [92, 44, 18]);
  oven(ctx);
  ctx.restore();
}

function bowl(ctx, { x, y, r }, body, rim, liquid) {
  ctx.fillStyle = 'rgba(15,6,2,.4)'; ctx.beginPath(); ctx.ellipse(x + 9, y + 14, r * 1.24, r * 1.06, 0, 0, 7); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(x, y, r * 1.22, r * 1.04, 0, 0, 7); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = rim; ctx.beginPath(); ctx.ellipse(x, y, r * 1.13, r * 0.96, 0, 0, 7); ctx.stroke();
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, 4, x, y, r * 1.06);
  g.addColorStop(0, rgb(liquid.map((v) => Math.min(255, v * 1.5)))); g.addColorStop(1, rgb(liquid.map((v) => v * 0.62)));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.88, 0, 0, 7); ctx.fill();
}

function oven(ctx) {
  const { x, y } = OVEN;
  ctx.fillStyle = 'rgba(15,6,2,.45)'; ctx.beginPath(); ctx.roundRect(x - 134, y - 184, 460, 420, 26); ctx.fill();
  ctx.fillStyle = '#6a3a28'; ctx.beginPath(); ctx.roundRect(x - 142, y - 196, 460, 420, 24); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.roundRect(x - 142, y - 196, 460, 420, 24); ctx.clip();
  for (let r = 0; r < 14; r += 1) {
    for (let c = -1; c < 9; c += 1) {
      const k = between(0.78, 1.16), bx = x - 142 + c * 62 + (r % 2) * 31, by = y - 196 + r * 31;
      ctx.fillStyle = rgb([156 * k, 82 * k, 54 * k]); ctx.beginPath(); ctx.roundRect(bx + 2, by + 2, 58, 27, 3); ctx.fill();
    }
  }
  ctx.restore();
  // Устье
  ctx.fillStyle = '#2b1712'; mouth(ctx, 10); ctx.fill();
  ctx.fillStyle = '#0d0605'; mouth(ctx, 0); ctx.fill();
}

export function mouth(ctx, grow = 0) {
  const { x, y } = OVEN, w = 104 + grow, h = 150 + grow;
  ctx.beginPath();
  ctx.moveTo(x - w, y + 128 + grow); ctx.lineTo(x - w, y - h + 100);
  ctx.bezierCurveTo(x - w, y - h - 24, x + w, y - h - 24, x + w, y - h + 100);
  ctx.lineTo(x + w, y + 128 + grow); ctx.closePath();
}

export class Room {
  // rise: сколько комнаты видно выше и ниже сцены, когда окно вытянуто вверх
  constructor(scale, rise = 0) {
    this.width = STAGE.width + SIDE * 2; this.rise = rise; this.drop = Math.max(200, rise);
    this.wall = layer(this.width, WALL + rise, scale, (c) => wall(c, this.width, rise));
    this.table = layer(this.width, STAGE.height + this.drop, scale, (c) => table(c, this.width, this.drop));
    this.stars = Array.from({ length: 60 }, () => [between(0, WINDOW.w), between(0, WINDOW.h * 0.6), between(0.5, 1.5), between(0, 7)]);
    this.snow = Array.from({ length: 70 }, () => ({ x: between(0, WINDOW.w), y: between(0, WINDOW.h), v: between(16, 40), r: between(0.8, 2.3), s: between(0, 7) }));
    this.roofs = Array.from({ length: 13 }, (_, i) => [i * 38 - 20 + between(-6, 6), between(20, 46), between(34, 52), rnd() < 0.6]);
  }

  // Улица за окном: небо, Арагац с четырьмя вершинами, крыши и купол
  street(ctx, w, light) {
    const { x, y, w: ww, h } = WINDOW;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, ww, h); ctx.clip(); ctx.translate(x, y);
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, rgb(light.top)); sky.addColorStop(1, rgb(light.low));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, ww, h);
    for (const [sx, sy, r, p] of this.stars) { ctx.fillStyle = `rgba(255,250,230,${light.stars * (0.55 + 0.45 * Math.sin(w.t * 1.7 + p))})`; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); }
    const dawn = Math.max(0, 1 - Math.abs(w.day - 0.72) / 0.32);
    if (dawn > 0) { const g = ctx.createRadialGradient(300, h - 62, 4, 300, h - 62, 170); g.addColorStop(0, `rgba(255,236,190,${dawn})`); g.addColorStop(0.2, `rgba(255,190,110,${dawn * 0.6})`); g.addColorStop(1, 'rgba(255,170,90,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, ww, h); }
    const tone = (k, a = 1) => rgb(light.low.map((v, i) => (v * 0.55 + light.top[i] * 0.45) * k), a);
    ctx.fillStyle = tone(0.72);
    ctx.beginPath(); ctx.moveTo(-10, h); ctx.lineTo(-10, h - 58);
    for (const [px, py] of [[60, 78], [112, 112], [140, 100], [176, 126], [206, 108], [238, 118], [268, 98], [350, 62], [ww + 10, 48]]) ctx.lineTo(px, h - py);
    ctx.lineTo(ww + 10, h); ctx.fill();
    ctx.fillStyle = tone(1.35, 0.85);
    ctx.beginPath(); ctx.moveTo(92, h - 98);
    for (const [px, py] of [[112, 112], [126, 104], [140, 100], [176, 126], [206, 108], [238, 118], [262, 101], [238, 104], [216, 96], [190, 106], [168, 100], [146, 88], [120, 98], [104, 92]]) ctx.lineTo(px, h - py);
    ctx.closePath(); ctx.fill();
    const lit = Math.max(0, 1 - w.day / 0.6) + Math.max(0, (w.day - 1.6) / 0.4);
    for (const [rx, rh, rw, window] of this.roofs) {
      ctx.fillStyle = tone(0.4); ctx.beginPath(); ctx.moveTo(rx, h); ctx.lineTo(rx, h - rh); ctx.lineTo(rx + rw / 2, h - rh - 13); ctx.lineTo(rx + rw, h - rh); ctx.lineTo(rx + rw, h); ctx.fill();
      ctx.fillStyle = tone(1.5, 0.8); ctx.beginPath(); ctx.moveTo(rx - 2, h - rh + 1); ctx.lineTo(rx + rw / 2, h - rh - 15); ctx.lineTo(rx + rw + 2, h - rh + 1); ctx.lineTo(rx + rw / 2, h - rh - 9); ctx.fill();
      if (window) { ctx.fillStyle = `rgba(255,206,120,${0.85 * Math.min(1, lit)})`; ctx.fillRect(rx + rw * 0.4, h - rh * 0.62, 7, 9); }
    }
    ctx.fillStyle = tone(0.34); ctx.fillRect(352, h - 74, 26, 74); ctx.beginPath(); ctx.moveTo(348, h - 72); ctx.lineTo(365, h - 116); ctx.lineTo(382, h - 72); ctx.fill(); ctx.fillRect(364, h - 128, 2.4, 14); ctx.fillRect(360.5, h - 124, 9, 2.4);
    const flakes = Math.max(0, 1 - w.day / 0.55) + Math.max(0, (w.day - 1.75) / 0.25);
    if (flakes > 0) {
      ctx.fillStyle = `rgba(255,255,255,${0.85 * Math.min(1, flakes)})`;
      for (const f of this.snow) { const fy = (f.y + w.t * f.v) % h, fx = (f.x + Math.sin(w.t * 0.7 + f.s) * 9 + ww) % ww; ctx.beginPath(); ctx.arc(fx, fy, f.r, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  frame(ctx) {
    const { x, y, w, h } = WINDOW;
    ctx.strokeStyle = '#3a2116'; ctx.lineWidth = 16; ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);
    ctx.strokeStyle = '#8a5633'; ctx.lineWidth = 9; ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);
    ctx.fillStyle = '#2e180d'; ctx.fillRect(x - 34, y + h + 26, w + 68, 12);
    const g = ctx.createLinearGradient(0, y + h - 2, 0, y + h + 28); g.addColorStop(0, '#c48c57'); g.addColorStop(1, '#8c5833');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - 34, y + h - 2, w + 68, 30, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,208,.35)'; ctx.fillRect(x - 32, y + h - 1, w + 64, 3);
  }

  shelf(ctx) {
    const { x, y, w } = SHELF;
    for (const dy of [0, 92]) {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x + 4, y + dy + 12, w, 12);
      ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.roundRect(x, y + dy, w, 13, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,224,186,.3)'; ctx.fillRect(x + 2, y + dy, w - 4, 2.5);
      for (const px of [x + 24, x + w - 34]) { ctx.fillStyle = '#4c2b17'; ctx.beginPath(); ctx.moveTo(px, y + dy + 13); ctx.lineTo(px + 10, y + dy + 13); ctx.lineTo(px + 10, y + dy + 34); ctx.closePath(); ctx.fill(); }
    }
  }

  fire(ctx, w, heat = 1) {
    const { x, y } = OVEN;
    ctx.save(); mouth(ctx); ctx.clip();
    const beat = 0.86 + 0.08 * Math.sin(w.t * 7.3) + 0.06 * Math.sin(w.t * 12.1 + 2);
    const g = ctx.createRadialGradient(x + 20, y + 70, 8, x + 10, y + 60, 190);
    g.addColorStop(0, `rgba(255,214,120,${0.95 * beat * heat})`); g.addColorStop(0.35, `rgba(242,120,40,${0.75 * beat * heat})`); g.addColorStop(1, 'rgba(70,14,6,.1)');
    ctx.fillStyle = g; ctx.fillRect(x - 130, y - 180, 260, 340);
    for (let n = 0; n < 9; n += 1) {
      const p = (w.t * (0.5 + n * 0.05) + n * 0.37) % 1, fx = x - 74 + n * 19 + Math.sin(w.t * 3 + n) * 5, top = 30 + 44 * Math.abs(Math.sin(w.t * 2.3 + n * 1.9));
      ctx.fillStyle = `rgba(255,${150 + n * 8},60,${0.5 * heat})`;
      ctx.beginPath(); ctx.moveTo(fx - 13, y + 118); ctx.quadraticCurveTo(fx - 12, y + 96 - top * 0.4, fx + Math.sin(w.t * 5 + n) * 6, y + 108 - top); ctx.quadraticCurveTo(fx + 12, y + 96 - top * 0.4, fx + 13, y + 118); ctx.fill();
      ctx.fillStyle = `rgba(255,220,150,${(1 - p) * 0.9 * heat})`; ctx.beginPath(); ctx.arc(fx + Math.sin(p * 9 + n) * 10, y + 100 - p * 150, 1.6, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(40,18,12,.85)'; ctx.fillRect(x - 120, y + 112, 240, 30);
    ctx.restore();
  }
}

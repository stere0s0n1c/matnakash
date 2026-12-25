// Красит карту высот светом: сырое тесто, чайную корку и испечённый хлеб.
import { NX, NY, CELL } from '../core/dough.js';

const THICK = 21; // толщина целого теста в точках сцены, нужна для наклона поверхности
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Шум муки: заранее посчитанная плитка, читается по координатам, которые уехали вместе с тестом.
const TILE = 256;
const speck = new Float32Array(TILE * TILE);
const cloud = new Float32Array(TILE * TILE);
{
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const lattice = (step) => {
    const n = TILE / step, grid = Float32Array.from({ length: n * n }, rnd);
    return (x, y) => {
      const gx = x / step, gy = y / step, xi = gx | 0, yi = gy | 0;
      const fx = smooth(0, 1, gx - xi), fy = smooth(0, 1, gy - yi);
      const at = (a, b) => grid[((b + n) % n) * n + ((a + n) % n)];
      return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
    };
  };
  const big = lattice(64), mid = lattice(16), small = lattice(4);
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      cloud[y * TILE + x] = big(x, y) * 0.6 + mid(x, y) * 0.4;
      speck[y * TILE + x] = small(x, y) * 0.55 + rnd() * 0.45;
    }
  }
}

// Цвет корки от бледной до горелой.
const CRUST = [
  [0, 247, 234, 208], [0.3, 243, 214, 160], [0.55, 229, 172, 96], [0.8, 196, 122, 54], [1.05, 140, 76, 32], [1.4, 60, 36, 24],
];
function crust(e, out) {
  let n = 1;
  while (n < CRUST.length - 1 && e > CRUST[n][0]) n += 1;
  const a = CRUST[n - 1], b = CRUST[n];
  const t = clamp((e - a[0]) / (b[0] - a[0]), 0, 1);
  out[0] = a[1] + (b[1] - a[1]) * t; out[1] = a[2] + (b[2] - a[2]) * t; out[2] = a[3] + (b[3] - a[3]) * t;
}

export class Painter {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = NX; this.canvas.height = NY;
    this.ctx = this.canvas.getContext('2d');
    this.image = this.ctx.createImageData(NX, NY);
  }

  // light: направление на источник (x, y, z), sun и sky: цвет прямого и рассеянного света, bake: 0 сырое, 1 румяное.
  paint(dough, { light, sun, sky, bake = 0 }, box = [0, 0, NX, NY]) {
    const { h, u, v, wet, tea } = dough;
    const data = this.image.data;
    const [lx, ly, lz] = light;
    const flat = Math.hypot(lx, ly) || 1;
    const stepX = lx / flat, stepY = ly / flat, climb = (lz / flat) * (CELL / THICK);
    const hx = lx, hy = ly, hz = lz + 1, hl = Math.hypot(hx, hy, hz);
    const slope = THICK / (2 * CELL);
    const seed = dough.seed * 37;
    const x0 = Math.max(0, box[0] - 9), y0 = Math.max(0, box[1] - 9), x1 = Math.min(NX, box[2] + 9), y1 = Math.min(NY, box[3] + 9);
    const at = (x, y) => (x < 0 || y < 0 || x >= NX || y >= NY ? 0 : h[(y | 0) * NX + (x | 0)]);
    const c = [0, 0, 0];
    const done = Math.min(1, bake * 1.5); // у готового хлеба борозды золотые, а не чёрные
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const i = y * NX + x, o = i * 4;
        const t = h[i];
        const body = smooth(0.05, 0.2, t);
        // Тень лепёшки на столе
        let shade = 0;
        if (body < 1) shade = 0.5 * smooth(0.1, 0.9, (at(x + stepX * 6, y + stepY * 6) + at(x + stepX * 11, y + stepY * 11) + at(x + stepX * 3, y + stepY * 3)) / 3);
        if (body <= 0) {
          data[o] = 20; data[o + 1] = 11; data[o + 2] = 8; data[o + 3] = shade * 255;
          continue;
        }
        const nx = (at(x - 1, y) - at(x + 1, y)) * slope, ny = (at(x, y - 1) - at(x, y + 1)) * slope;
        const nl = 1 / Math.hypot(nx, ny, 1);
        const around = (at(x - 7, y) + at(x + 7, y) + at(x, y - 7) + at(x, y + 7) + at(x - 5, y - 5) + at(x + 5, y - 5) + at(x - 5, y + 5) + at(x + 5, y + 5)) / 8;
        const hollow = around - t;
        let lit = Math.max(0, (nx * lx + ny * ly + lz) * nl);
        // Валик закрывает канавку от низкого света
        const rise = Math.max(at(x + stepX * 4, y + stepY * 4) - t - climb * 4, at(x + stepX * 8, y + stepY * 8) - t - climb * 8, at(x + stepX * 13, y + stepY * 13) - t - climb * 13);
        lit *= 1 - (0.66 - 0.3 * done) * smooth(0, 0.3, rise);
        const tx = ((x + seed - u[i] / CELL) | 0) & (TILE - 1), ty = ((y + seed - v[i] / CELL) | 0) & (TILE - 1);
        const grain = speck[ty * TILE + tx], dust = cloud[ty * TILE + tx];
        const w = wet[i], g = tea[i];
        if (bake > 0.02) crust(bake * (0.78 + 0.42 * (t - 0.8) - 1.05 * Math.max(0, hollow) + 0.16 * g + 0.62 * (dust - 0.5) + 0.26 * (grain - 0.5) + 0.3 * smooth(0.8, 0.96, grain) * dust) + 0.1 * g, c);
        else { c[0] = 247; c[1] = 234; c[2] = 208; }
        const flour = (1 - Math.min(1, bake * 1.6)) * (1 - w) * (1 - g);
        const tint = 1 + (grain - 0.5) * (0.05 + 0.09 * flour + 0.1 * done) + (dust - 0.5) * 0.08;
        c[0] = c[0] * tint * (1 - 0.1 * w - 0.05 * g); c[1] = c[1] * tint * (1 - 0.13 * w - 0.17 * g); c[2] = c[2] * tint * (1 - 0.18 * w - 0.38 * g);
        const open = 1 - clamp(hollow * (0.6 - 0.25 * done), 0, 0.42 - 0.17 * done);
        const spec = Math.max(0, (nx * hx + ny * hy + hz) * nl) / hl;
        const s2 = spec * spec, s8 = s2 * s2 * s2 * s2, s32 = s8 * s8 * s8 * s8;
        const gloss = s32 * s8 * (0.95 * w + 0.55 * g) + s8 * (0.03 + 0.05 * w + 0.07 * g * (1 + bake));
        const r = c[0] * (sky[0] * open + sun[0] * lit) + 255 * gloss * sun[0];
        const gr = c[1] * (sky[1] * open + sun[1] * lit) + 255 * gloss * sun[1];
        const b = c[2] * (sky[2] * open + sun[2] * lit) + 255 * gloss * sun[2];
        const alpha = body + shade * (1 - body);
        const k = body / alpha, q = (1 - k);
        data[o] = r * k + 20 * q; data[o + 1] = gr * k + 11 * q; data[o + 2] = b * k + 8 * q; data[o + 3] = alpha * 255;
      }
    }
    this.ctx.putImageData(this.image, 0, 0, x0, y0, x1 - x0, y1 - y0);
    return this.canvas;
  }
}

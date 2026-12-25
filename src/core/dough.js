// Тесто как карта высот. Палец продавливает канавку, вытесненное тесто поднимается валиком по краям,
// соседнее тянется следом, а через полсекунды часть вмятины возвращается. Про экран здесь ничего нет.

export const CELL = 1.25; // точек сцены в одной клетке
export const NX = 384;
export const NY = 244;
export const WIDTH = NX * CELL;
export const HEIGHT = NY * CELL;

const SIZE = NX * NY;
const EDGE = 0.04; // тоньше этого теста уже нет
const TALLEST = 1.55;
const SPRING = 0.3; // доля вмятины, которая вернётся
const SPRING_TIME = 0.45;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Dough {
  constructor(shape) {
    this.h = new Float32Array(SIZE); // толщина, 1 = нетронутое тесто
    this.back = new Float32Array(SIZE); // сколько ещё поднимется само
    this.u = new Float32Array(SIZE); // куда уехала мука на поверхности
    this.v = new Float32Array(SIZE);
    this.wet = new Float32Array(SIZE);
    this.tea = new Float32Array(SIZE);
    this.copy = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(SIZE));
    this.dirty = null;
    this.shape(shape);
  }

  // Овальная лепёшка с округлым краем. a и b: полуоси в точках сцены.
  shape({ a = 205, b = 118, lump = 0.05, seed = 1 } = {}) {
    this.a = a; this.b = b; this.seed = seed;
    for (const field of [this.back, this.u, this.v, this.wet, this.tea]) field.fill(0);
    for (let j = 0, i = 0; j < NY; j += 1) {
      const y = (j + 0.5) * CELL - HEIGHT / 2;
      for (let k = 0; k < NX; k += 1, i += 1) {
        const x = (k + 0.5) * CELL - WIDTH / 2;
        const angle = Math.atan2(y / b, x / a);
        const wobble = 1 + 0.018 * Math.sin(angle * 3 + seed) + 0.012 * Math.sin(angle * 5 + seed * 2.3);
        const r = Math.hypot(x / a, y / b) / wobble;
        const swell = lump * Math.sin(x / 31 + seed) * Math.cos(y / 27 - seed * 1.7);
        this.h[i] = r < 1 ? Math.sqrt(1 - r ** 5) * (1 + swell) : 0;
      }
    }
    this.touch(0, 0, WIDTH, HEIGHT);
  }

  // Координаты внутри лепёшки: (0, 0) в левом верхнем углу сетки, единицы сцены.
  thickness(x, y) {
    const k = Math.floor(x / CELL), j = Math.floor(y / CELL);
    return k < 0 || j < 0 || k >= NX || j >= NY ? 0 : this.h[j * NX + k];
  }

  volume() {
    let sum = 0;
    for (let i = 0; i < SIZE; i += 1) sum += this.h[i] + this.back[i];
    return sum;
  }

  touch(x0, y0, x1, y1) {
    const box = [
      clamp(Math.floor(x0 / CELL), 0, NX), clamp(Math.floor(y0 / CELL), 0, NY),
      clamp(Math.ceil(x1 / CELL), 0, NX), clamp(Math.ceil(y1 / CELL), 0, NY),
    ];
    const d = this.dirty;
    this.dirty = d ? [Math.min(d[0], box[0]), Math.min(d[1], box[1]), Math.max(d[2], box[2]), Math.max(d[3], box[3])] : box;
  }

  takeDirty() {
    const box = this.dirty;
    this.dirty = null;
    return box;
  }

  // Палец давит в точке. dirX, dirY: куда он едет, туда и ползёт валик. Возвращает, сколько теста сдвинул.
  press(x, y, { radius = 15, floor = 0.2, rate = 0.55, dirX = 0, dirY = 0 } = {}) {
    const reach = radius * 2.1;
    const k0 = clamp(Math.floor((x - reach) / CELL), 0, NX), k1 = clamp(Math.ceil((x + reach) / CELL), 0, NX);
    const j0 = clamp(Math.floor((y - reach) / CELL), 0, NY), j1 = clamp(Math.ceil((y + reach) / CELL), 0, NY);
    const { h, back } = this;
    let moved = 0, weights = 0;
    for (let j = j0; j < j1; j += 1) {
      for (let k = k0; k < k1; k += 1) {
        const i = j * NX + k;
        if (h[i] < EDGE) continue;
        const dx = (k + 0.5) * CELL - x, dy = (j + 0.5) * CELL - y;
        const d = Math.hypot(dx, dy) / radius;
        if (d < 1) {
          const target = floor + (1.25 - floor) * smooth(0.18, 1, d);
          if (h[i] > target) {
            const cut = (h[i] - target) * rate;
            h[i] -= cut;
            back[i] += cut * SPRING;
            moved += cut;
          }
        } else if (d < 2.1) weights += this.ringWeight(d, dx, dy, dirX, dirY) * smooth(EDGE, 0.5, h[i]);
      }
    }
    if (moved > 0 && weights > 0) {
      const share = (moved * 0.5) / weights;
      for (let j = j0; j < j1; j += 1) {
        for (let k = k0; k < k1; k += 1) {
          const i = j * NX + k;
          if (h[i] < EDGE) continue;
          const dx = (k + 0.5) * CELL - x, dy = (j + 0.5) * CELL - y;
          const d = Math.hypot(dx, dy) / radius;
          if (d >= 1 && d < 2.1) h[i] = Math.min(TALLEST, h[i] + share * this.ringWeight(d, dx, dy, dirX, dirY) * smooth(EDGE, 0.5, h[i]));
        }
      }
    }
    this.touch(x - reach, y - reach, x + reach, y + reach);
    return moved;
  }

  ringWeight(d, dx, dy, dirX, dirY) {
    const ahead = (dx * dirX + dy * dirY) / (Math.hypot(dx, dy) || 1);
    return (1 - smooth(1.15, 2.1, d)) * smooth(0.95, 1.2, d) * (1 + 0.7 * ahead);
  }

  // Липкое тесто едет за пальцем: сдвигаем всё вокруг точки на (dx, dy), ослабевая к краям.
  drag(x, y, dx, dy, reach = 30) {
    if (Math.abs(dx) + Math.abs(dy) < 1e-4) return;
    const far = reach * 2.4;
    const k0 = clamp(Math.floor((x - far) / CELL), 1, NX - 1), k1 = clamp(Math.ceil((x + far) / CELL), 1, NX - 1);
    const j0 = clamp(Math.floor((y - far) / CELL), 1, NY - 1), j1 = clamp(Math.ceil((y + far) / CELL), 1, NY - 1);
    if (k1 <= k0 || j1 <= j0) return;
    const fields = [this.h, this.back, this.u, this.v, this.wet, this.tea];
    const pad = Math.ceil((Math.abs(dx) + Math.abs(dy)) / CELL) + 2;
    const cj0 = Math.max(0, j0 - pad), cj1 = Math.min(NY, j1 + pad);
    fields.forEach((field, n) => this.copy[n].set(field.subarray(cj0 * NX, cj1 * NX), cj0 * NX));
    const [ch, cb, cu, cv, cw, ct] = this.copy;
    const { h, back, u, v, wet, tea } = this;
    const inv = 1 / (2 * reach * reach);
    for (let j = j0; j < j1; j += 1) {
      const py = (j + 0.5) * CELL - y;
      for (let k = k0; k < k1; k += 1) {
        const px = (k + 0.5) * CELL - x;
        const g = Math.exp(-(px * px + py * py) * inv);
        if (g < 0.02) continue;
        const sx = clamp(k - (dx * g) / CELL, 0, NX - 1.001), sy = clamp(j - (dy * g) / CELL, 0, NY - 1.001);
        const xi = sx | 0, yi = sy | 0;
        const fx = sx - xi, fy = sy - yi;
        const a = yi * NX + xi, b = a + 1, c = a + NX, d = c + 1;
        const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
        const i = j * NX + k;
        h[i] = ch[a] * wa + ch[b] * wb + ch[c] * wc + ch[d] * wd;
        back[i] = cb[a] * wa + cb[b] * wb + cb[c] * wc + cb[d] * wd;
        u[i] = cu[a] * wa + cu[b] * wb + cu[c] * wc + cu[d] * wd + dx * g;
        v[i] = cv[a] * wa + cv[b] * wb + cv[c] * wc + cv[d] * wd + dy * g;
        wet[i] = cw[a] * wa + cw[b] * wb + cw[c] * wc + cw[d] * wd;
        tea[i] = ct[a] * wa + ct[b] * wb + ct[c] * wc + ct[d] * wd;
      }
    }
    this.touch(x - far, y - far, x + far, y + far);
  }

  // Рваная дыра: слишком быстро тянули сухими пальцами.
  tear(x, y, radius = 12, turn = 0) {
    this.around(x, y, radius * 1.7, (i, d, dx, dy) => {
      const ragged = 1 + 0.28 * Math.sin(Math.atan2(dy, dx) * 5 + turn) + 0.16 * Math.sin(Math.atan2(dy, dx) * 9 - turn * 2);
      const r = (d * 1.7) / ragged;
      if (r < 1) { this.h[i] *= smooth(0.55, 1, r); this.back[i] = 0; } else if (r < 1.6 && this.h[i] > EDGE) this.h[i] = Math.min(TALLEST, this.h[i] + 0.16 * (1.6 - r));
    });
  }

  wetten(x, y, radius, amount) {
    this.around(x, y, radius, (i, d) => { this.wet[i] = Math.min(1, this.wet[i] + amount * (1 - d)); });
  }

  brush(x, y, radius, amount) {
    this.around(x, y, radius, (i, d) => { if (this.h[i] > EDGE) this.tea[i] = Math.min(1, this.tea[i] + amount * (1 - d * d)); });
  }

  // Какая часть лепёшки уже смазана чаем, от 0 до 1.
  covered() {
    let all = 0, done = 0;
    for (let i = 0; i < SIZE; i += 7) if (this.h[i] > EDGE) { all += 1; if (this.tea[i] > 0.25) done += 1; }
    return all ? done / all : 0;
  }

  around(x, y, radius, visit) {
    const k0 = clamp(Math.floor((x - radius) / CELL), 0, NX), k1 = clamp(Math.ceil((x + radius) / CELL), 0, NX);
    const j0 = clamp(Math.floor((y - radius) / CELL), 0, NY), j1 = clamp(Math.ceil((y + radius) / CELL), 0, NY);
    for (let j = j0; j < j1; j += 1) {
      for (let k = k0; k < k1; k += 1) {
        const dx = (k + 0.5) * CELL - x, dy = (j + 0.5) * CELL - y;
        const d = Math.hypot(dx, dy) / radius;
        if (d < 1) visit(j * NX + k, d, dx, dy);
      }
    }
    this.touch(x - radius, y - radius, x + radius, y + radius);
  }

  // Вмятина понемногу возвращается, вода впитывается.
  relax(dt) {
    const rise = 1 - Math.exp(-dt / SPRING_TIME);
    const dry = Math.exp(-dt / 6);
    const { h, back, wet } = this;
    let k0 = NX, j0 = NY, k1 = -1, j1 = -1;
    for (let j = 0, i = 0; j < NY; j += 1) {
      for (let k = 0; k < NX; k += 1, i += 1) {
        const b = back[i];
        if (wet[i] > 0.01) wet[i] *= dry;
        if (b < 0.002) continue;
        const r = b * rise;
        h[i] += r;
        back[i] = b - r;
        if (k < k0) k0 = k;
        if (k > k1) k1 = k;
        if (j < j0) j0 = j;
        j1 = j;
      }
    }
    if (k1 >= 0) this.touch(k0 * CELL, j0 * CELL, (k1 + 1) * CELL, (j1 + 1) * CELL);
  }

  // Снимок для полки и для ученика: форма остаётся, упругости больше нет.
  snapshot() {
    return { h: this.h.slice(), u: this.u.slice(), v: this.v.slice(), wet: new Float32Array(SIZE), tea: this.tea.slice(), seed: this.seed };
  }
}

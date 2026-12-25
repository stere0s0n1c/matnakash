// Движения пальцев: что считать бороздой, насколько она ровная, и какая из неё выйдет мелодия.
import { WIDTH } from './dough.js';

const LONG = WIDTH * 0.3; // короче этого: ещё не борозда

export const lengthOf = (points) => {
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) sum += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return sum;
};

// Одним движением туда и обратно тоже рисуют: режем по разворотам.
export function runs(points) {
  if (points.length < 2) return [];
  const span = (key) => { const all = points.map((p) => p[key]); return Math.max(...all) - Math.min(...all); };
  const axis = span('x') >= span('y') ? 'x' : 'y';
  const result = [];
  let start = 0, far = 0, way = 0;
  for (let i = 1; i < points.length; i += 1) {
    const step = points[i][axis] - points[far][axis];
    if (way === 0) { if (Math.abs(step) > 12) { way = Math.sign(step); far = i; } continue; }
    if (step * way >= 0) far = i;
    else if (Math.abs(step) > 34) { result.push(points.slice(start, far + 1)); start = far; way = -way; far = i; }
  }
  result.push(points.slice(start));
  return result;
}

// Обводка по краю: длинная линия, которая вернулась к началу.
export function isRim(points) {
  const long = lengthOf(points), a = points[0], b = points[points.length - 1];
  return long > WIDTH * 0.9 && Math.hypot(a.x - b.x, a.y - b.y) < long * 0.16;
}

export const grooves = (strokes) => strokes.filter((s) => s.length > 1 && !isRim(s)).flatMap(runs).filter((r) => lengthOf(r) >= LONG);

// Точки через равные доли пути, время переносится вместе с ними.
export function resample(points, n) {
  const total = lengthOf(points);
  if (!total) return Array.from({ length: n }, () => ({ ...points[0] }));
  const out = [];
  let i = 1, passed = 0, seg = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  for (let k = 0; k < n; k += 1) {
    const want = (total * k) / (n - 1);
    while (i < points.length - 1 && passed + seg < want) { passed += seg; i += 1; seg = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y); }
    const t = seg ? Math.min(1, (want - passed) / seg) : 0, a = points[i - 1], b = points[i];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, t: a.t + (b.t - a.t) * t });
  }
  return out;
}

// Отклонение от прямой в каждой точке, в точках сцены со знаком.
export function wobble(run, n = 24) {
  const p = resample(run, n), a = p[0], b = p[n - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
  return p.map((q) => (q.x - a.x) * nx + (q.y - a.y) * ny);
}

// Борозды сверху вниз становятся струнами: место даёт ноту, дрожь руки даёт вибрато.
const MODE = [0, 1, 4, 5, 7, 8, 10, 12];
export function melody(strokes, root = 146.83) {
  const all = grooves(strokes).map((run) => ({ run, y: run.reduce((s, p) => s + p.y, 0) / run.length, long: lengthOf(run) }));
  all.sort((a, b) => a.y - b.y);
  return all.map(({ run, long }, i) => ({
    line: resample(run, 28), // по ней видно, как дрожит струна
    freq: root * 2 ** (MODE[(all.length - 1 - i) % MODE.length] / 12) * (all.length - 1 - i >= MODE.length ? 2 : 1),
    bend: wobble(run, 16).map((w) => Math.max(-1, Math.min(1, w / 26))),
    long: long / WIDTH,
  }));
}

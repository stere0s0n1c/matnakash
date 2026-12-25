// Сценарий ночи и утра. Каждая сцена: генератор, один yield = один кадр, поэтому игру можно прогнать без экрана.
import { WIDTH, HEIGHT } from './dough.js';
import { BOARD, WATER, near } from './world.js';
import { grooves, isRim, lengthOf } from './strokes.js';

const ease = (t) => t * t * (3 - 2 * t);

export function* wait(w, seconds) { const end = w.t + seconds; while (w.t < end) yield; }
export function* until(w, ready, limit = Infinity) { const end = w.t + limit; while (!ready() && w.t < end) yield; return w.t < end; }

export function* tween(w, seconds, step) {
  const from = w.t;
  while (w.t < from + seconds) { step(ease((w.t - from) / seconds)); yield; }
  step(1);
}

export function* move(w, hand, x, y, seconds, more = {}) {
  const from = { x: hand.x, y: hand.y, angle: hand.angle, lift: hand.lift };
  if (more.pose) hand.pose = more.pose;
  yield* tween(w, seconds, (t) => {
    hand.x = from.x + (x - from.x) * t; hand.y = from.y + (y - from.y) * t - Math.sin(t * Math.PI) * (more.arc ?? 0);
    if (more.angle !== undefined) hand.angle = from.angle + (more.angle - from.angle) * t;
    if (more.lift !== undefined) hand.lift = from.lift + (more.lift - from.lift) * t;
  });
}

// Дорожки по тесту в координатах сцены
export function rimPath({ a = 163, b = 84 } = {}) {
  const points = [];
  for (let i = 0; i <= 96; i += 1) { const t = -1.9 + (i / 96) * (Math.PI * 2 + 0.16); points.push({ x: BOARD.x + Math.cos(t) * a, y: BOARD.y + Math.sin(t) * b }); }
  return points;
}

export function groovePath(i, n) {
  const gap = n > 4 ? 26 : n > 3 ? 31 : 37, y = (i - (n - 1) / 2) * gap;
  const half = 128 * Math.sqrt(Math.max(0.2, 1 - (y / 98) ** 2)), points = [];
  for (let k = 0; k <= 40; k += 1) { const t = k / 40; points.push({ x: BOARD.x - half + 2 * half * t, y: BOARD.y + y + Math.sin(t * Math.PI) * (i - (n - 1) / 2) * 5 }); }
  return points;
}

const pointAt = (points, s) => {
  let left = s;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len || i === points.length - 1) { const t = len ? Math.min(1, left / len) : 1; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    left -= len;
  }
  return points[points.length - 1];
};

// Рука мастера лежит поверх твоей
const OVER = { x: 13, y: 15 };
function* follow(w) {
  const { master, hand } = w;
  while (w.covering) {
    const k = near(w.dt || 0.016, 0.03);
    master.x += (hand.x + OVER.x - master.x) * k; master.y += (hand.y + OVER.y - master.y) * k;
    master.lift = hand.lift; master.angle = hand.angle + 0.1;
    yield;
  }
}

export function* cover(w) {
  const { master, hand, guide } = w;
  if (!master.shown) { master.shown = true; master.x = 1180; master.y = 930; master.lift = 1; }
  master.pose = 'draw';
  const from = { x: master.x, y: master.y };
  yield* tween(w, 0.85, (t) => { master.x = from.x + (hand.x + OVER.x - from.x) * t; master.y = from.y + (hand.y + OVER.y - from.y) * t - Math.sin(t * Math.PI) * 60; master.angle += (hand.angle + 0.1 - master.angle) * 0.1; });
  w.say('pat', { x: hand.x, y: hand.y });
  guide.x = hand.x; guide.y = hand.y;
  w.covering = true; w.also(follow(w));
  yield* tween(w, 0.35, (t) => { guide.on = 0.9 * t; });
}

export function* uncover(w, seconds = 0.4) {
  const { master } = w;
  w.covering = false;
  yield* move(w, master, 1004, 742, seconds, { arc: 34, lift: 0.4, angle: -0.12, pose: 'rest' });
}

// Ведёт по воздуху, кнопка не важна
export function* carry(w, x, y, seconds) {
  w.locked = true;
  const { guide } = w, from = { x: guide.x, y: guide.y };
  yield* tween(w, seconds, (t) => { guide.x = from.x + (x - from.x) * t; guide.y = from.y + (y - from.y) * t - Math.sin(t * Math.PI) * 34; });
  w.locked = false;
}

// Ведёт по тесту, пока кнопка зажата. stop: на какой доле пути мастер отпустит.
export function* lead(w, points, { speed = 300, stop = 1 } = {}) {
  const total = lengthOf(points), { guide } = w;
  let s = 0;
  yield* ask(w);
  while (s < total * stop) {
    if (w.input.down) {
      const slow = 0.45 + 0.55 * Math.min(1, s / 40, (total - s) / 34 + 0.25);
      s += speed * slow * w.dt;
      const p = pointAt(points, s); guide.x = p.x; guide.y = p.y;
    } else if (!w.input.down) w.hint = 'press';
    if (w.input.down) w.hint = null;
    yield;
  }
}

// Ждёт, пока игрок опустит руку, и показывает мышь с кнопкой
export function* ask(w, after = 0.5) {
  const from = w.t;
  while (!w.input.down) { if (w.t - from > after) w.hint = 'press'; yield; }
  w.hint = null;
}

export function* bringDough(w, shape) {
  w.newDough(shape);
  const { loaf } = w;
  loaf.alpha = 1;
  yield* tween(w, 0.34, (t) => { loaf.scale = 1.32 - 0.32 * t; loaf.y = BOARD.y - 60 * (1 - t); loaf.alpha = Math.min(1, t * 2); });
  loaf.squash = 1.6; w.say('thump'); w.say('flour', { x: BOARD.x, y: BOARD.y, many: 26 });
}

export const done = (w) => grooves(w.strokes).length;

// Свободная рука: рисуй, пока не наберётся борозд и не отпустишь кнопку
export function* draw(w, need, { calm = 0.7 } = {}) {
  w.canDraw = true;
  let quiet = 0, best = 0;
  while (true) {
    const now = done(w);
    if (now > best) { best = now; w.say('groove', { n: now }); }
    quiet = w.input.down && w.stroke ? 0 : quiet + w.dt;
    if (now >= need && quiet > calm) break;
    if (w.hand.wet < 0.12 && !w.input.down) w.thirst = Math.min(1, (w.thirst ?? 0) + w.dt * 2); else w.thirst = Math.max(0, (w.thirst ?? 0) - w.dt * 3);
    yield;
  }
  w.canDraw = false; w.thirst = 0;
}

// Первый хлеб: всё делают руки мастера, твои лежат под ними
export function* firstBread(w) {
  yield* wait(w, 0.5);
  yield* bringDough(w, { seed: 3 });
  yield* wait(w, 0.35);
  yield* cover(w);
  yield* carry(w, WATER.x, WATER.y, 0.95);
  yield* ask(w, 0.15);
  yield* until(w, () => w.hand.wet > 0.95, 1.2);
  yield* wait(w, 0.25);
  const rim = rimPath();
  yield* carry(w, rim[0].x, rim[0].y, 0.8);
  w.canDraw = true;
  yield* lead(w, rim, { speed: 330 });
  for (let i = 0; i < 3; i += 1) {
    const path = groovePath(i, 3);
    yield* carry(w, path[0].x, path[0].y, 0.42);
    yield* lead(w, path, { speed: 300 });
    w.say('groove', { n: i + 1 });
  }
  w.canDraw = false; w.locked = true;
  yield* wait(w, 0.25);
}

// Второй хлеб: на середине борозды мастер убирает руки
export function* secondBread(w) {
  yield* bringDough(w, { seed: 6 });
  yield* carry(w, WATER.x, WATER.y, 0.8);
  yield* ask(w, 0.4);
  yield* until(w, () => w.hand.wet > 0.95, 1.2);
  const rim = rimPath();
  yield* carry(w, rim[0].x, rim[0].y, 0.7);
  w.canDraw = true;
  yield* lead(w, rim, { speed: 350 });
  const first = groovePath(0, 3), second = groovePath(1, 3);
  yield* carry(w, first[0].x, first[0].y, 0.4);
  yield* lead(w, first, { speed: 310 });
  w.say('groove', { n: 1 });
  yield* carry(w, second[0].x, second[0].y, 0.4);
  w.also(tremble(w, 0.9));
  yield* lead(w, second, { speed: 240, stop: 0.42 });
  w.letGo(); w.say('letgo');
  w.also(uncover(w, 0.8));
  yield* draw(w, 3);
}

function* tremble(w, seconds) { yield* tween(w, seconds, (t) => { w.master.shake = t; }); yield* wait(w, 0.4); yield* tween(w, 0.5, (t) => { w.master.shake = 1 - t; }); }

export function* free(w) { while (true) { yield* bringDough(w); yield* draw(w, 3, { calm: 1.3 }); yield* wait(w, 0.4); yield* tween(w, 0.45, (t) => { w.loaf.x = BOARD.x + 760 * t; }); w.loaf.alpha = 0; yield* wait(w, 0.2); } }

export class Story {
  constructor(w, scenes) {
    this.w = w; this.side = [];
    w.also = (scene) => this.side.push(scene);
    this.main = (function* () { for (const scene of scenes) { w.scene = scene.name; yield* scene(w); } w.scene = 'end'; })();
  }

  update(dt, input) {
    this.w.update(dt, input);
    this.over = this.main.next().done;
    this.side = this.side.filter((s) => !s.next().done);
  }
}

export { isRim, WIDTH, HEIGHT };

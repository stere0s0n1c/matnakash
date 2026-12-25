// Сценарий одного дня. Каждая сцена это генератор, один yield это один кадр: игру можно прогнать без экрана.
import { WIDTH, HEIGHT } from './dough.js';
import { BOARD, WATER, TEA, OVEN, makeHand, near } from './world.js';
import { grooves, lengthOf, melody } from './strokes.js';

const ease = (t) => t * t * (3 - 2 * t);
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const SHELF_SPOTS = [{ x: 984, y: 91 }, { x: 1086, y: 91 }, { x: 1188, y: 91 }];
const SHELF_SCALE = 0.235;
const SILL_Y = 262, SILL_SCALE = 0.42;
const REST = { x: 1000, y: 726 }; // где отдыхает рука мастера

/* ---------- время и движение ---------- */

export function* wait(w, seconds) { const end = w.t + seconds; while (w.t < end) yield; }
export function* until(w, ready, limit = Infinity) { const end = w.t + limit; while (!ready() && w.t < end) yield; }

export function* tween(w, seconds, step) {
  const from = w.t;
  while (w.t < from + seconds) { step(ease((w.t - from) / seconds)); yield; }
  step(1);
}

export function* move(w, hand, x, y, seconds, more = {}) {
  const from = { x: hand.x, y: hand.y, angle: hand.angle, lift: hand.lift };
  if (more.pose !== undefined) hand.pose = more.pose;
  yield* tween(w, seconds, (t) => {
    hand.x = from.x + (x - from.x) * t;
    hand.y = from.y + (y - from.y) * t - Math.sin(t * Math.PI) * (more.arc ?? 0);
    if (more.angle !== undefined) hand.angle = from.angle + (more.angle - from.angle) * t;
    if (more.lift !== undefined) hand.lift = from.lift + (more.lift - from.lift) * t;
  });
}

function* daylight(w, to, seconds) { const from = w.day; yield* tween(w, seconds, (t) => { w.day = from + (to - from) * t; }); }

/* ---------- дорожки по тесту, в координатах сцены ---------- */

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

export function teaPath() {
  const points = [];
  for (let k = 0; k <= 60; k += 1) { const t = k / 60; points.push({ x: BOARD.x + Math.cos(t * Math.PI * 4) * -150, y: BOARD.y - 78 + 156 * t }); }
  return points;
}

const pointAt = (points, s) => {
  let left = s;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i], len = far(a, b);
    if (left <= len || i === points.length - 1) { const t = len ? Math.min(1, left / len) : 1; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    left -= len;
  }
  return points[points.length - 1];
};

/* ---------- рука мастера поверх твоей ---------- */

const OVER = { x: 13, y: 15 };

// upper лежит на lower и повторяет каждое движение
function* follow(w, upper, lower) {
  while (w.covering) {
    const k = near(w.dt || 0.016, 0.03);
    upper.x += (lower.x + OVER.x - upper.x) * k; upper.y += (lower.y + OVER.y - upper.y) * k;
    upper.lift = lower.lift;
    yield;
  }
}

export function* cover(w) {
  const { master, hand, guide } = w;
  if (!master.shown) Object.assign(master, { shown: true, x: 1180, y: 960, lift: 1, pose: 'rest' });
  const from = { x: master.x, y: master.y };
  yield* tween(w, 0.85, (t) => { master.x = from.x + (hand.x + OVER.x - from.x) * t; master.y = from.y + (hand.y + OVER.y - from.y) * t - Math.sin(t * Math.PI) * 60; });
  master.pose = 'draw';
  w.say('pat', { x: hand.x, y: hand.y });
  guide.x = hand.x; guide.y = hand.y;
  w.covering = true; w.also(follow(w, master, hand));
  yield* tween(w, 0.35, (t) => { guide.on = 0.92 * t; });
}

function* rest(w, seconds = 0.6) { yield* move(w, w.master, REST.x, REST.y, seconds, { arc: 34, lift: 0.4, pose: w.brush === w.master ? 'grip' : 'rest' }); }

// Ведёт по воздуху, кнопка не важна
export function* carry(w, x, y, seconds, arc = 34) {
  w.locked = true;
  const { guide } = w, from = { x: guide.x, y: guide.y };
  yield* tween(w, seconds, (t) => { guide.x = from.x + (x - from.x) * t; guide.y = from.y + (y - from.y) * t - Math.sin(t * Math.PI) * arc; });
  w.locked = false;
}

// Ведёт, пока кнопка зажата. stop: на какой доле пути остановиться, free: с какой доли можно отпустить раньше.
// Возвращает, сколько прошли.
export function* lead(w, points, { speed = 300, stop = 1, free = 2 } = {}) {
  const total = lengthOf(points), { guide } = w;
  let s = 0;
  yield* ask(w);
  while (s < total * stop) {
    if (w.input.down) {
      const slow = 0.45 + 0.55 * Math.min(1, s / 40, (total - s) / 34 + 0.25);
      s += speed * slow * w.dt;
      const p = pointAt(points, s); guide.x = p.x; guide.y = p.y;
    } else if (s > total * free) break;
    w.solo = s > total * free;
    w.hint = w.input.down ? null : 'press';
    yield;
  }
  w.hint = null;
  return s;
}

// Ждёт кнопку. Если её долго нет, рядом с рукой появляется мышь.
export function* ask(w, after = 0.5) {
  const from = w.t;
  while (!w.input.down) { if (w.t - from > after) w.hint = 'press'; yield; }
  w.hint = null;
}

/* ---------- тесто ---------- */

export function* bringDough(w, { rim = false, ...shape } = {}) {
  w.newDough(shape);
  if (rim) {
    const path = rimPath({ a: 170, b: 90 });
    for (let i = 1; i < path.length; i += 1) for (let k = 0; k < 3; k += 1) { const a = path[i - 1], b = path[i]; const p = w.toDough(a.x + ((b.x - a.x) * k) / 3, a.y + ((b.y - a.y) * k) / 3); w.dough.press(p.x, p.y, { radius: 11, floor: 0.42 }); }
    w.dough.back.fill(0);
  }
  const { loaf } = w;
  loaf.alpha = 1;
  yield* tween(w, 0.3, (t) => { loaf.scale = 1.32 - 0.32 * t; loaf.y = BOARD.y - 60 * (1 - t); loaf.alpha = Math.min(1, t * 2); });
  loaf.squash = 1.6; w.say('thump'); w.say('flour', { x: BOARD.x, y: BOARD.y, many: 26 });
  if (w.flour > 0) w.also(tween(w, 0.35, (t) => { w.flour = Math.min(w.flour, 1 - t); }));
}

export const done = (w) => grooves(w.strokes).length;

// Рисуй, пока не наберётся борозд и не отпустишь кнопку. counter: чьи пальцы считают оставшиеся.
export function* draw(w, need, { calm = 0.16, counter = null, change = null, open = false, fresh = true } = {}) {
  // Кнопка, зажатая с прошлой сцены, не должна сразу портить новое тесто
  let stale = fresh && w.input.down;
  Object.assign(w, { canDraw: !stale, task: open ? 'free' : 'draw', need, made: done(w) });
  let quiet = 0, idle = 0;
  if (counter) counter.pose = need - w.made;
  while (true) {
    if (stale && !w.input.down) { stale = false; w.canDraw = true; }
    const now = done(w);
    if (now > w.made) {
      w.made = now; idle = 0; w.say('groove', { n: now });
      if (counter) counter.pose = Math.max(0, w.need - now);
      if (change && now >= change.at) { w.also(change.scene(counter)); w.need = change.to; change = null; }
    }
    quiet = w.input.down && w.stroke ? 0 : quiet + w.dt;
    idle = w.stroke ? 0 : idle + w.dt;
    if (!open && now >= w.need && quiet > calm) break;
    if (open && now >= 1 && w.input.down && !w.stroke && far(w.hand, TEA) < TEA.r * 1.4) break;
    thirst(w);
    w.waiting = idle;
    w.call = open && now >= 1 && quiet > 2.5 ? 'tea' : null;
    if (idle > 9 && !w.input.down && now < w.need) { w.hint = 'press'; w.hintAt = { x: BOARD.x + 40, y: BOARD.y - 40 }; } else if (w.hint) { w.hint = null; w.hintAt = null; }
    yield;
  }
  Object.assign(w, { canDraw: false, task: null, thirst: 0, waiting: 0, hint: null, hintAt: null, call: null });
}

// Сухая рука липнет: миска с водой начинает поблёскивать
function thirst(w) { const dry = w.hand.wet < 0.14 && !w.stroke; w.thirst = Math.max(0, Math.min(1, (w.thirst ?? 0) + (dry ? 2 : -3) * w.dt)); }

/* ---------- чай, печь, подоконник: руки мастера ---------- */

// Мазнуть чаем и унести в печь. Возвращает хлеб, доска свободна.
function* masterTakes(w) {
  const { master } = w;
  yield* until(w, () => !w.busy);
  w.busy = true;
  const path = teaPath(), total = lengthOf(path);
  yield* move(w, master, path[0].x, path[0].y, 0.36, { arc: 30, lift: 0.1, pose: 'grip' });
  w.brush = master;
  yield* tween(w, 0.85, (t) => { const p = pointAt(path, t * total); master.x = p.x; master.y = p.y; master.lift = 0; w.tea(p.x, p.y, w.dt); });
  const bread = w.takeOff();
  bread.snap.tea.fill(1);
  w.held = { bread, hand: master };
  w.also(toOven(w, bread, master));
  yield* wait(w, 0.3);
  return bread;
}

function* toOven(w, bread, hand) {
  yield* move(w, hand, OVEN.x, OVEN.y + 40, 0.55, { arc: 40, lift: 0.5, pose: 'grip' });
  w.held = null; yield* slide(w, bread, 'oven');
  w.say('whoosh');
  if (hand === w.master) { yield* rest(w, 0.5); w.busy = false; }
}

// Хлеб сам доезжает до места
export function* slide(w, bread, place, spot = {}) {
  const to = place === 'oven' ? { x: OVEN.x + 2, y: OVEN.y + 74, scale: 0.36 } : place === 'shelf' ? { ...SHELF_SPOTS[spot.n], scale: SHELF_SCALE } : { x: spot.x, y: SILL_Y, scale: SILL_SCALE };
  const from = { x: bread.x, y: bread.y, scale: bread.scale };
  bread.place = 'air';
  yield* tween(w, 0.26, (t) => { for (const key of ['x', 'y', 'scale']) bread[key] = from[key] + (to[key] - from[key]) * t; });
  bread.place = place;
  if (place !== 'oven') w.say(place === 'shelf' ? 'shelf' : 'serve', { x: to.x, y: to.y });
}

// Вынуть из печи и отнести
function* fromOven(w, bread, hand, place, spot, ready = 0.92) {
  yield* until(w, () => bread.bake >= ready);
  if (hand === w.master) { yield* until(w, () => !w.busy); w.busy = true; }
  yield* move(w, hand, OVEN.x, OVEN.y + 60, 0.4, { arc: 20, lift: 0.4, pose: 'grip' });
  w.held = { bread, hand }; bread.place = 'air'; bread.steam = 1; w.say('crust');
  const to = place === 'shelf' ? SHELF_SPOTS[spot.n] : { x: spot.x, y: SILL_Y };
  yield* move(w, hand, to.x, to.y + 34, 0.62, { arc: 30 });
  w.held = null; yield* slide(w, bread, place, spot);
  if (hand === w.master) { yield* rest(w, 0.55); w.busy = false; }
}

/* ---------- гости ---------- */

function* arrive(w, look, x, { fingers = 0, size = 0.94, tilt = 0, quiet = false } = {}) {
  const g = makeHand(look, { x, y: -60, size, angle: Math.PI + tilt, lift: 0.3, pose: 'rest' });
  w.guests.push(g);
  yield* move(w, g, x, 268, 0.5, { lift: 0.05 });
  if (!quiet) { for (let i = 0; i < 2; i += 1) { yield* move(w, g, x, 258, 0.07, { lift: 0.4 }); yield* move(w, g, x, 270, 0.07, { lift: 0 }); w.say('knock'); yield* wait(w, 0.08); } }
  g.pose = fingers; g.home = { x, y: 268 };
  yield* move(w, g, x, 288, 0.22, { lift: 0.6 });
  return g;
}

function* leave(w, g, bread = null) {
  if (bread) { bread.place = 'gone'; w.also(tween(w, 0.62, (t) => { bread.y = SILL_Y - 330 * t; })); }
  yield* move(w, g, g.x, bread ? -62 : -90, bread ? 0.62 : 0.55, { lift: 0.4 });
  w.guests = w.guests.filter((x) => x !== g);
  if (bread) w.breads = w.breads.filter((x) => x !== bread);
}

function* grab(w, g, bread) { yield* move(w, g, bread.x + 4, bread.y + 6, 0.3, { lift: 0, pose: 'grip' }); w.say('crust'); }

// Порвал тесто: гость суёт палец в дырку
function* poke(w, g, bread) {
  const hole = bread.holes[0];
  if (!hole) return;
  const x = bread.x + (hole.x - WIDTH / 2) * bread.scale, y = bread.y + (hole.y - HEIGHT / 2) * bread.scale;
  yield* move(w, g, x + 8, y, 0.35, { lift: 0.2, pose: 1 });
  for (const dy of [9, -2, 9, 0]) yield* move(w, g, x + 8, y + dy, 0.11, { lift: 0 });
  w.say('tap');
  yield* wait(w, 0.25);
}

function* gift(w, g, kind, dx = 86) {
  yield* move(w, g, g.home.x + dx, 262, 0.28, { lift: 0, pose: 'grip' });
  w.goods.push({ kind, x: g.home.x + dx, y: 246, t: w.t });
  w.say(kind);
  yield* wait(w, 0.12);
}

// Барабанит пальцами, пока ждёт
function* drum(w, g, busy) {
  while (w.guests.includes(g)) {
    if (busy()) { for (let i = 0; i < 4 && w.guests.includes(g); i += 1) { g.tap = 3 - i; w.say('tap', { soft: i > 0 }); yield* wait(w, 0.075); } g.tap = null; yield* wait(w, 0.36); } else yield;
  }
}

/* ---------- сцены ---------- */

export function* opening(w) {
  w.task = 'lamp';
  yield* ask(w, 1.6);
  w.task = null;
  w.say('lamp');
  yield* tween(w, 0.45, (t) => { w.lamp = t; });
  yield* wait(w, 0.7);
}

// Первый хлеб: всё делают руки мастера, твои лежат под ними
export function* firstBread(w) {
  yield* bringDough(w, { seed: 3 });
  yield* wait(w, 0.3);
  yield* cover(w);
  w.task = 'led';
  yield* carry(w, WATER.x, WATER.y, 0.95);
  yield* ask(w, 0.4);
  yield* until(w, () => w.hand.wet > 0.95, 1.2);
  yield* wait(w, 0.2);
  const rim = rimPath();
  yield* carry(w, rim[0].x, rim[0].y, 0.75);
  w.canDraw = true;
  yield* lead(w, rim, { speed: 340 });
  for (let i = 0; i < 3; i += 1) {
    const path = groovePath(i, 3);
    yield* carry(w, path[0].x, path[0].y, 0.4);
    yield* lead(w, path, { speed: 310 });
    w.say('groove', { n: i + 1 });
  }
  w.canDraw = false;
  yield* wait(w, 0.15);
  // Чай
  yield* carry(w, TEA.x + 6, TEA.y, 0.8, 60);
  yield* ask(w, 0.4);
  w.brush = w.hand; w.say('dip');
  yield* wait(w, 0.15);
  const tea = teaPath();
  yield* carry(w, tea[0].x, tea[0].y, 0.6);
  w.brushing = true;
  yield* lead(w, tea, { speed: 560 });
  w.brushing = false;
  yield* carry(w, TEA.x + 6, TEA.y, 0.6, 60);
  w.brush = null;
  // Печь
  yield* carry(w, BOARD.x + 40, BOARD.y + 20, 0.55, 40);
  yield* ask(w, 0.4);
  const bread = w.takeOff(); bread.snap.tea.fill(1); bread.quick = 1.25;
  w.held = { bread, hand: w.hand };
  yield* lead(w, [{ x: BOARD.x + 40, y: BOARD.y + 20 }, { x: 900, y: 480 }, { x: OVEN.x - 40, y: OVEN.y + 50 }], { speed: 620 });
  w.held = null; yield* slide(w, bread, 'oven'); w.say('whoosh');
  yield* carry(w, OVEN.x - 150, OVEN.y + 120, 0.5, 10);
  yield* until(w, () => bread.bake > 0.96);
  yield* carry(w, OVEN.x - 8, OVEN.y + 66, 0.4, 10);
  yield* ask(w, 0.4);
  w.held = { bread, hand: w.hand }; bread.place = 'air'; bread.steam = 1; w.say('crust');
  yield* lead(w, [{ x: OVEN.x - 8, y: OVEN.y + 66 }, { x: 1020, y: 330 }, { x: SHELF_SPOTS[0].x, y: SHELF_SPOTS[0].y + 34 }], { speed: 620 });
  w.held = null; yield* slide(w, bread, 'shelf', { n: 0 });
  yield* wait(w, 0.25);
  w.task = null;
}

// Второй хлеб: на середине борозды рука мастера дрожит и уходит
export function* secondBread(w) {
  const { master } = w;
  w.task = 'led';
  yield* bringDough(w, { seed: 6 });
  yield* carry(w, WATER.x, WATER.y, 0.9);
  yield* ask(w, 0.4);
  yield* until(w, () => w.hand.wet > 0.95, 1.2);
  const rim = rimPath();
  yield* carry(w, rim[0].x, rim[0].y, 0.7);
  w.canDraw = true;
  yield* lead(w, rim, { speed: 380 });
  const first = groovePath(0, 3), second = groovePath(1, 3);
  yield* carry(w, first[0].x, first[0].y, 0.4);
  yield* lead(w, first, { speed: 330 });
  w.say('groove', { n: 1 });
  yield* carry(w, second[0].x, second[0].y, 0.4);
  w.also(tremble(w, master, 0.8));
  yield* lead(w, second, { speed: 230, stop: 0.42 });
  w.letGo(); w.covering = false; w.say('letgo');
  w.also((function* () {
    yield* move(w, master, REST.x, REST.y, 0.8, { arc: 34, lift: 0.5, pose: 'rest' });
    yield* move(w, master, REST.x - 6, REST.y - 34, 0.25, { lift: 0.6 });
    master.pose = Math.max(0, 3 - w.made);
    w.counting = 1;
  })());
  yield* draw(w, 3, { counter: master, calm: 0.25, fresh: false });
  yield* wait(w, 0.45);
  // Молча смотрит, берёт и ставит на полку
  yield* until(w, () => w.counting);
  master.pose = 'rest';
  yield* wait(w, 0.4);
  const bread = yield* masterTakes(w);
  bread.quick = 1.3;
  yield* until(w, () => bread.place === 'oven');
  w.also(daylight(w, 0.42, 5));
  yield* fromOven(w, bread, master, 'shelf', { n: 1 });
  w.own = bread;
  yield* wait(w, 0.5);
}

function* tremble(w, hand, seconds) {
  yield* tween(w, seconds, (t) => { hand.shake = t; });
  yield* wait(w, 0.5);
  yield* tween(w, 0.6, (t) => { hand.shake = 1 - t; });
}

// Берёт хлеб, оставляет монету или что-то ещё
function* serve(w, bread, g, { leaves = 'coin', print = false } = {}) {
  yield* fromOven(w, bread, w.master, 'sill', { x: g.home.x });
  g.served = true;
  yield* poke(w, g, bread);
  yield* gift(w, g, leaves);
  if (print) { w.goods.push({ kind: 'print', x: g.home.x - 78, y: 246, t: w.t }); }
  yield* grab(w, g, bread);
  yield* wait(w, 0.15);
  yield* leave(w, g, bread);
}

export function* mechanic(w) {
  w.also(daylight(w, 0.72, 16));
  w.say('street', { level: 0.4 });
  const g = yield* arrive(w, 'mechanic', 560, { fingers: 3 });
  yield* wait(w, 0.25);
  yield* bringDough(w, { rim: true });
  w.also(drum(w, g, () => !g.served && (w.waiting > 5 || !w.canDraw)));
  yield* draw(w, 3, { counter: g });
  g.pose = 'beg';
  const bread = yield* masterTakes(w);
  w.also(serve(w, bread, g, { print: true }));
  yield* wait(w, 1.4);
  w.age = 0.15;
}

// Проводит пальцами по бороздам, и они звучат
export function* violinist(w) {
  const g = yield* arrive(w, 'violinist', 742, { fingers: 4, quiet: true });
  yield* until(w, () => w.guests.length === 1, 6);
  yield* bringDough(w, { rim: true });
  yield* draw(w, 4, { counter: g });
  g.pose = 'rest';
  const bread = yield* masterTakes(w);
  yield* fromOven(w, bread, w.master, 'sill', { x: g.home.x - 40 });
  yield* wait(w, 0.35);
  const notes = melody(bread.strokes).slice(0, 5);
  g.pose = 1;
  for (const [i, note] of notes.entries()) {
    // Палец идёт по той самой линии, со всеми её изгибами
    const line = note.line.map((p) => ({ x: bread.x + (p.x - WIDTH / 2) * bread.scale + 9, y: bread.y + (p.y - HEIGHT / 2) * bread.scale + 3 }));
    if (line[0].x > line[line.length - 1].x) line.reverse();
    yield* move(w, g, line[0].x, line[0].y, i ? 0.17 : 0.45, { lift: 0.3 });
    w.say('string', { ...note, bread });
    const total = lengthOf(line);
    yield* tween(w, 0.42, (t) => { const p = pointAt(line, t * total); g.x = p.x; g.y = p.y; g.lift = 0; });
    yield* wait(w, 0.08);
  }
  yield* wait(w, 0.45);
  w.theme = notes; w.say('theme', { notes });
  g.pose = 'open';
  yield* move(w, g, g.home.x + 20, 276, 0.4, { lift: 0.5 });
  yield* wait(w, 0.7);
  yield* gift(w, g, 'coin', 74);
  yield* grab(w, g, bread);
  yield* leave(w, g, bread);
  w.age = 0.3;
}

// Три борозды. Нет, пять!
export function* grandma(w) {
  w.also(daylight(w, 0.95, 14));
  const g = yield* arrive(w, 'grandma', 586, { fingers: 3 });
  yield* bringDough(w, { rim: true });
  yield* draw(w, 3, {
    counter: g,
    change: {
      at: 2, to: 5,
      *scene(hand) {
        yield* wait(w, 0.15);
        hand.pose = 1;
        for (const dx of [22, -22, 18, 0]) yield* move(w, hand, hand.home.x + dx, 288, 0.12);
        w.say('knock');
        hand.pose = Math.max(0, w.need - w.made);
      },
    },
  });
  g.pose = 'beg';
  const bread = yield* masterTakes(w);
  w.also(serve(w, bread, g, { leaves: 'candy' }));
  yield* wait(w, 2.2);
  w.age = 0.42;
}

// Двое сразу и оба торопятся
export function* rush(w) {
  w.say('beat', { tempo: 1.32 });
  let second = null;
  w.also((function* () { yield* wait(w, 0.5); second = yield* arrive(w, 'student', 760, { fingers: 3, tilt: -0.08 }); w.also(drum(w, second, () => !second.served)); })());
  const first = yield* arrive(w, 'driver', 520, { fingers: 2, tilt: 0.08 });
  w.also(drum(w, first, () => !first.served));
  yield* bringDough(w, { rim: true });
  yield* draw(w, 2, { counter: first });
  first.pose = 'beg';
  const one = yield* masterTakes(w); one.quick = 1.4;
  w.also(serve(w, one, first));
  yield* bringDough(w, { rim: true });
  yield* until(w, () => second);
  yield* draw(w, 3, { counter: second });
  second.pose = 'beg';
  const two = yield* masterTakes(w); two.quick = 1.4;
  w.also(tremble(w, w.master, 1.2));
  yield* serve(w, two, second);
  yield* until(w, () => !w.guests.length && !w.busy, 8);
  w.age = 0.55;
}

// Мастер кладёт кисть в чай, хлопает по столу и уходит
export function* farewell(w) {
  const { master } = w;
  w.say('beat', { tempo: 0.8 });
  w.also(daylight(w, 1.12, 12));
  w.busy = true;
  yield* wait(w, 0.3);
  yield* move(w, master, TEA.x + 10, TEA.y, 0.85, { arc: 60, lift: 0.3, pose: 'grip' });
  w.brush = null; w.say('dip');
  yield* move(w, master, 880, 740, 0.8, { arc: 40, lift: 0.1, pose: 'rest' });
  for (let i = 0; i < 2; i += 1) { yield* move(w, master, 880, 726, 0.1, { lift: 0.4 }); yield* move(w, master, 880, 740, 0.09, { lift: 0 }); w.say('pat'); yield* wait(w, 0.14); }
  yield* wait(w, 0.35);
  yield* move(w, master, 1130, 1000, 0.9, { lift: 0.6 });
  master.shown = false; w.busy = false;
}

/* ---------- чай и печь теперь твои ---------- */

function* myTea(w) {
  w.task = 'tea';
  const from = w.t;
  while (w.brush !== w.hand) {
    w.call = 'tea';
    if (w.t - from > 4) { w.hint = 'press'; w.hintAt = { x: TEA.x + 96, y: TEA.y - 74 }; }
    if (w.input.down && far(w.hand, TEA) < TEA.r * 1.4) { w.brush = w.hand; w.say('dip'); }
    yield;
  }
  Object.assign(w, { call: null, hint: null, hintAt: null, brushing: true, task: 'brush' });
  let quiet = 0;
  while (true) {
    const covered = w.dough.covered();
    quiet = w.input.down ? 0 : quiet + w.dt;
    if (covered > 0.97 || (covered > 0.8 && quiet > 0.25)) break;
    if (quiet > 4) { w.hint = 'press'; w.hintAt = { x: BOARD.x + 40, y: BOARD.y - 40 }; } else { w.hint = null; w.hintAt = null; }
    yield;
  }
  w.dough.tea.fill(1); w.dough.touch(0, 0, WIDTH, HEIGHT);
  Object.assign(w, { brushing: false, brush: null, hint: null, hintAt: null, task: null });
  w.say('dip');
}

// Взять рукой и донести: from и to решают, где берут и где отпускает само
function* myCarry(w, bread, { near: from, there, call }) {
  const since = w.t;
  let home = { x: bread.x, y: bread.y, scale: bread.scale };
  while (true) {
    w.call = call;
    if (!w.held && w.t - since > 3.5) { w.hint = 'press'; w.hintAt = { x: from.x + 90, y: from.y - 90 }; }
    if (!w.held && w.input.down && far(w.hand, from) < from.r) {
      w.held = { bread, hand: w.hand }; bread.place = 'air'; w.hint = null; w.hintAt = null; w.say('press');
      if (bread.bake > 0.2) { bread.steam = 1; w.say('crust'); }
    }
    if (w.held && there(bread)) break;
    if (w.held && !w.input.down) {
      w.held = null;
      const back = { x: bread.x, y: bread.y, scale: bread.scale };
      yield* tween(w, 0.25, (t) => { for (const key of ['x', 'y', 'scale']) bread[key] = back[key] + (home[key] - back[key]) * t; });
      bread.place = call === 'oven' ? 'oven' : 'board';
    }
    yield;
  }
  Object.assign(w, { held: null, call: null, hint: null, hintAt: null });
}

function* myOven(w, spot, quick = 0.82) {
  w.task = 'carry';
  const bread = w.takeOff(); bread.quick = quick;
  yield* myCarry(w, bread, { near: { ...BOARD, r: 190 }, there: (b) => b.x > OVEN.x - 175, call: 'loaf' });
  yield* slide(w, bread, 'oven'); w.say('whoosh');
  w.task = 'oven';
  yield* until(w, () => bread.bake > 0.3);
  yield* myCarry(w, bread, { near: { x: OVEN.x, y: OVEN.y + 40, r: 170 }, there: (b) => b.y < 345 && b.x < 960, call: 'oven' });
  yield* slide(w, bread, 'sill', spot);
  w.task = null;
  return bread;
}

// Маленькая ладошка. Одна борозда. Нет, две.
export function* child(w) {
  w.also(daylight(w, 1.25, 18));
  const g = makeHand('child', { x: 700, y: 150, size: 0.62, angle: Math.PI, lift: 0.2, pose: 'rest' });
  g.home = { x: 700, y: 262 }; w.guests.push(g);
  yield* wait(w, 0.5);
  yield* move(w, g, 700, 236, 0.7, { lift: 0 });
  yield* wait(w, 0.35);
  yield* move(w, g, 700, 214, 0.2); yield* move(w, g, 700, 252, 0.28);
  g.pose = 1; w.say('tap');
  yield* move(w, g, 700, 276, 0.25, { lift: 0.5 });
  yield* bringDough(w, { rim: true });
  yield* draw(w, 1, {
    counter: g, calm: 0.3,
    change: { at: 1, to: 2, *scene(hand) { yield* wait(w, 0.55); hand.pose = 1; for (const dy of [262, 278, 264, 276]) yield* move(w, hand, 700, dy, 0.09); } },
  });
  g.pose = 'beg';
  yield* myTea(w);
  const bread = yield* myOven(w, { x: 640 });
  yield* wait(w, 0.3);
  yield* poke(w, g, bread);
  if (bread.bake > 1.12) { g.pose = 'open'; for (const dx of [16, -14, 12, 0]) yield* move(w, g, 700 + dx, 262, 0.1); } // горячо и горело
  // Денег нет: пустая ладошка
  g.pose = 'beg'; yield* move(w, g, 740, 270, 0.3, { lift: 0.4 });
  for (const dx of [8, -8, 0]) yield* move(w, g, 740 + dx, 270, 0.1);
  yield* wait(w, 0.25);
  const candy = w.goods.find((x) => x.kind === 'candy');
  if (candy) { yield* move(w, g, candy.x, 256, 0.4, { lift: 0, pose: 'grip' }); w.goods = w.goods.filter((x) => x !== candy); w.say('candy'); yield* wait(w, 0.2); }
  yield* grab(w, g, bread);
  yield* leave(w, g, bread);
  w.age = 0.72;
  yield* wait(w, 0.5);
}

// Рука мастера теперь за окном. Чисел нет, когда хватит, решаешь ты.
export function* forMaster(w) {
  w.also(daylight(w, 1.58, 26));
  w.say('beat', { tempo: 0 });
  const g = yield* arrive(w, 'master', 640, { size: 1.02, fingers: 'beg' });
  w.also(tremble(w, g, 1));
  yield* bringDough(w, { seed: 2 });
  yield* draw(w, 3, { open: true });
  w.legacy = w.strokes.map((s) => s.map((p) => ({ ...p })));
  g.pose = 'rest';
  yield* myTea(w);
  const bread = yield* myOven(w, { x: 640 }, 0.75);
  yield* wait(w, 0.5);
  // Ломает, половину отдаёт обратно
  yield* move(w, g, 640, 268, 0.6, { lift: 0, pose: 'grip' });
  yield* wait(w, 0.45);
  bread.split = 0.001; bread.steam = 2; w.say('break');
  yield* tween(w, 0.35, (t) => { bread.split = t; });
  yield* wait(w, 0.7);
  yield* move(w, g, 596, 270, 0.35, { lift: 0 });
  yield* tween(w, 0.9, (t) => { g.x = 596 - 120 * t; g.y = 270 + 34 * t; bread.given = t; });
  yield* wait(w, 0.35);
  yield* move(w, g, 700, 262, 0.6, { arc: 20, lift: 0.2 });
  w.goods.push({ kind: 'key', x: 742, y: 246, t: w.t }); w.say('key');
  yield* wait(w, 0.5);
  g.pose = 'rest';
  yield* move(w, g, 596, 262, 0.5, { arc: 16 });
  for (let i = 0; i < 2; i += 1) { yield* move(w, g, 596, 250, 0.12, { lift: 0.4 }); yield* move(w, g, 596, 264, 0.1, { lift: 0 }); w.say('pat'); yield* wait(w, 0.18); }
  yield* wait(w, 0.5);
  yield* move(w, g, 676, 262, 0.4, { lift: 0, pose: 'grip' });
  bread.taken = true;
  yield* tween(w, 1.5, (t) => { g.y = 262 - 330 * t; bread.away = t; });
  w.guests = []; bread.place = 'half'; bread.away = 2;
  yield* wait(w, 0.4);
}

/* ---------- ученик ---------- */

// Линии хлеба для мастера в координатах сцены. Каракули на сто штрихов сокращаем, последний штрих остаётся.
export function lesson(w) {
  let strokes = (w.legacy ?? []).filter((s) => s.length > 2 && lengthOf(s) > 20);
  if (!strokes.length) strokes = [0, 1, 2].map((i) => groovePath(i, 3).map((p, k) => ({ x: p.x - BOARD.x + WIDTH / 2, y: p.y - BOARD.y + HEIGHT / 2, t: k * 0.02 })));
  if (strokes.length > 10) strokes = [...strokes.slice(0, 9), strokes[strokes.length - 1]];
  return strokes.map((s) => s.map((p) => ({ x: p.x + BOARD.x - WIDTH / 2, y: p.y + BOARD.y - HEIGHT / 2 })));
}

export function* apprentice(w) {
  w.also(daylight(w, 2, 9));
  yield* tween(w, 1.6, (t) => { w.age = 0.72 + 0.28 * t; });
  w.sleeve = 1;
  w.say('beat', { tempo: 0 });
  yield* wait(w, 0.8);
  yield* bringDough(w, { seed: 9 });
  const kid = makeHand('kid', { x: 420, y: 980, size: 0.74, pose: 'open', angle: 0.2 });
  w.kid = kid;
  yield* move(w, kid, 470, 640, 0.9, { lift: 0.4 });
  yield* wait(w, 0.35);
  // Не выдерживает и тычет в тесто
  kid.pose = 1;
  for (const [x, y] of [[528, 548], [552, 560]]) {
    yield* move(w, kid, x, y, 0.22, { lift: 0 });
    const p = w.toDough(x, y);
    for (let i = 0; i < 4; i += 1) { w.dough.press(p.x, p.y, { radius: 9, floor: 0.45 }); yield; }
    w.say('press');
    yield* move(w, kid, x - 34, y + 46, 0.18, { lift: 0.5 });
  }
  kid.pose = 'open';
  yield* move(w, kid, 470, 650, 0.35, { lift: 0.6 });
  yield* wait(w, 0.3);
  const plan = lesson(w);
  const total = plan.reduce((sum, s) => sum + lengthOf(s), 0), speed = Math.max(250, Math.min(900, total / 9));
  yield* move(w, kid, plan[0][0].x, plan[0][0].y, 0.7, { arc: 30, lift: 0.7, pose: 'draw', angle: 0.12 });
  // Теперь твоя рука ложится сверху
  w.task = 'teach';
  yield* until(w, () => !w.input.down);
  yield* ask(w, 0.9);
  const { guide, hand } = w;
  guide.x = hand.x; guide.y = hand.y; guide.on = 1; hand.wet = 1;
  yield* carry(w, kid.x, kid.y, 0.6, 50);
  w.say('pat');
  w.covering = true;
  w.also((function* () { while (w.covering) { kid.x = hand.x - 4; kid.y = hand.y - 3; kid.lift = hand.lift; yield; } })());
  w.newStrokes = w.strokes.length;
  w.canDraw = true;
  let gone = 0;
  for (const [i, path] of plan.entries()) {
    const last = i === plan.length - 1;
    yield* carry(w, path[0].x, path[0].y, 0.4, 26);
    hand.wet = 1;
    gone = yield* lead(w, path, last ? { speed, stop: 0.45, free: 0.14 } : { speed });
    if (!last) w.lift();
  }
  // Отпусти: дальше он сам
  const from = w.t;
  while (w.input.down) { if (w.t - from > 0.35) w.hint = 'release'; hand.wet = 1; yield; }
  w.hint = null; w.task = null; w.covering = false; w.canDraw = false;
  const path = plan[plan.length - 1], here = { x: hand.x, y: hand.y };
  w.letGo(); w.say('letgo');
  kid.lift = 0;
  yield* tween(w, 0.45, () => { kid.shake = 0.5; });
  yield* alone(w, kid, path, gone, here);
  kid.shake = 0; w.solo = false;
  yield* move(w, kid, kid.x - 10, kid.y + 60, 0.3, { lift: 1, pose: 'open' });
  w.say('groove', { n: 5 });
  for (let i = 0; i < 3; i += 1) { yield* move(w, kid, kid.x, kid.y - 16, 0.1); yield* move(w, kid, kid.x, kid.y + 16, 0.1); }
  yield* wait(w, 0.3);
  yield* ending(w);
}

// Ребёнок доводит борозду сам: медленнее, с остановками и криво
function* alone(w, kid, path, start, here) {
  const total = lengthOf(path);
  let s = start, x = here.x, y = here.y, t = 0;
  kid.wet = 1;
  while (s < total) {
    t += w.dt;
    s += (150 + 70 * Math.sin(t * 5)) * w.dt;
    const p = pointAt(path, s), ramp = Math.min(1, (s - start) / 60);
    const nx = p.x + Math.sin(t * 7) * 3 * ramp, ny = p.y + (Math.sin(t * 4.1) * 11 + Math.sin(t * 9.7) * 4) * ramp;
    w.touch(x, y, nx, ny, kid);
    x = nx; y = ny; kid.x = x; kid.y = y;
    yield;
  }
  w.lift();
}

// Кривой хлеб встаёт рядом с твоим. Рассвет.
function* ending(w) {
  const { kid, hand, guide } = w;
  const tea = teaPath(), total = lengthOf(tea);
  yield* move(w, kid, TEA.x + 6, TEA.y, 0.5, { arc: 40, pose: 'grip' });
  w.brush = kid; w.say('dip');
  yield* move(w, kid, tea[0].x, tea[0].y, 0.45, { arc: 30, lift: 0 });
  yield* tween(w, 1.2, (t) => { const p = pointAt(tea, t * total); kid.x = p.x; kid.y = p.y; w.tea(p.x, p.y, w.dt); });
  w.dough.tea.fill(1); w.dough.touch(0, 0, WIDTH, HEIGHT);
  w.brush = null;
  w.also(move(w, kid, 430, 700, 0.6, { lift: 0.5, pose: 'open' }));
  // Дальше руки знают сами
  guide.x = hand.x; guide.y = hand.y;
  yield* tween(w, 0.3, (t) => { guide.on = t; });
  yield* carry(w, BOARD.x + 40, BOARD.y + 20, 0.5);
  const bread = w.takeOff(); bread.quick = 1.3;
  w.held = { bread, hand };
  yield* carry(w, OVEN.x - 20, OVEN.y + 50, 0.7);
  w.held = null; yield* slide(w, bread, 'oven'); w.say('whoosh');
  yield* carry(w, OVEN.x - 150, OVEN.y + 120, 0.5, 10);
  yield* until(w, () => bread.bake > 0.96);
  yield* carry(w, OVEN.x - 8, OVEN.y + 66, 0.4, 10);
  w.held = { bread, hand }; bread.place = 'air'; bread.steam = 1; w.say('crust');
  yield* carry(w, SHELF_SPOTS[2].x, SHELF_SPOTS[2].y + 34, 0.95, 20);
  w.held = null; yield* slide(w, bread, 'shelf', { n: 2 });
  w.theirs = bread;
  yield* carry(w, 960, 560, 0.8, 0);
  w.say('sunrise');
  w.also(daylight(w, 2.68, 7));
  w.also(tween(w, 5, (t) => { w.camera.x = 640 + (996 - 640) * t; w.camera.y = 400 + (184 - 400) * t; w.camera.zoom = 1 + 1.2 * t; }));
  w.also((function* () { yield* wait(w, 3); yield* tween(w, 0.6, (t) => { w.lamp = 1 - t; }); w.say('lamp'); })());
  yield* wait(w, 2.4);
  // Сначала звучит его хлеб, потом твой
  for (const from of [bread, w.own]) {
    for (const note of melody(from.strokes).slice(0, 6)) { w.say('string', { ...note, bread: from }); yield* wait(w, 0.42); }
    yield* wait(w, 0.5);
  }
  w.task = 'end';
  w.say('title');
}

export const DAY = [opening, firstBread, secondBread, mechanic, violinist, grandma, rush, farewell, child, forMaster, apprentice];

export class Story {
  constructor(w, scenes = DAY) {
    this.w = w; this.side = []; this.over = false; this.log = [];
    w.also = (scene) => this.side.push(scene);
    const { log } = this;
    this.main = (function* () { for (const scene of scenes) { w.scene = scene.name; log.push([scene.name, w.t]); yield* scene(w); } })();
  }

  update(dt, input) {
    this.w.update(dt, input);
    if (!this.over) this.over = this.main.next().done;
    const running = this.side; this.side = [];
    const left = running.filter((s) => !s.next().done);
    this.side = [...left, ...this.side];
  }
}

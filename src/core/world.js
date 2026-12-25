// Мир игры: руки, тесто на доске, вода, готовый хлеб. Сценарий двигает его по кадрам, экран только рисует.
import { Dough, WIDTH, HEIGHT } from './dough.js';
import { lengthOf } from './strokes.js';

export const STAGE = { width: 1280, height: 800 };
export const BOARD = { x: 640, y: 520 }; // центр доски, туда кладут тесто
export const WATER = { x: 178, y: 470, r: 62 };
export const TEA = { x: 176, y: 664, r: 54 };
export const OVEN = { x: 1160, y: 500 };
export const SILL = { x: 640, y: 236 };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const near = (dt, time) => 1 - Math.exp(-dt / time);

export function makeHand(look, more = {}) {
  return { look, x: 0, y: 0, angle: 0, size: 1, lift: 1, pose: 'rest', shown: true, wet: 0, flour: 0, shake: 0, left: false, ...more };
}

export class World {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.t = 0;
    this.dt = 0;
    this.input = { x: 800, y: 620, down: false, used: false };
    this.hand = makeHand('you', { x: 800, y: 700, flour: 0.25 });
    this.master = makeHand('master', { x: 1500, y: 900, size: 1.1, shown: false });
    this.guests = [];
    this.guide = { on: 0, x: 0, y: 0 };
    this.offset = { x: 0, y: 0 };
    this.dough = new Dough();
    this.loaf = { x: BOARD.x, y: BOARD.y, scale: 1, turn: 0, alpha: 0, squash: 0, bake: 0, place: 'none' };
    this.pull = { x: 0, y: 0, atX: 0, atY: 0 };
    this.strokes = [];
    this.stroke = null;
    this.canDraw = false;
    this.brushing = false;
    this.shelf = [];
    this.day = 0; // 0 ночь … 1 полдень … 2 снова ночь
    this.events = [];
    this.hint = null;
    this.tears = 0;
    this.holes = [];
    this.speed = 0;
    this.lamp = 0;
    this.age = 0; // рука игрока стареет за день: 0 в начале, 1 вечером
    this.sleeve = 0; // 0 свой рукав, 1 белый, как у мастера
    this.task = null; // чего игра ждёт от игрока
    this.need = 0;
    this.made = 0;
    this.brush = null; // чья рука держит кисть
    this.held = null; // хлеб в руке
    this.breads = [];
    this.goods = []; // что оставили на подоконнике
    this.kid = null;
    this.solo = false;
    this.counting = 0;
    this.camera = { x: STAGE.width / 2, y: STAGE.height / 2, zoom: 1 };
    this.flour = 1; // название, написанное мукой на доске
    this.theme = null;
    this.legacy = null; // линии хлеба для мастера, их повторит ученик
  }

  say(type, more = {}) { this.events.push({ type, ...more }); }

  takeEvents() { const all = this.events; this.events = []; return all; }

  // Точка сцены в координатах теста
  toDough(x, y) {
    const { loaf } = this;
    return { x: (x - loaf.x) / loaf.scale + WIDTH / 2, y: (y - loaf.y) / loaf.scale + HEIGHT / 2 };
  }

  overDough(x, y) {
    const p = this.toDough(x, y);
    return this.dough.thickness(p.x, p.y) > 0.08;
  }

  newDough(shape) {
    this.dough.shape({ seed: 1 + this.random() * 9, ...shape });
    this.strokes = []; this.stroke = null; this.tears = 0; this.holes = [];
    this.loaf = { x: BOARD.x, y: BOARD.y, scale: 1, turn: 0, alpha: 0, squash: 0, bake: 0, place: 'board' };
  }

  update(dt, input) {
    this.dt = dt; this.t += dt;
    Object.assign(this.input, input);
    if (input?.down) this.input.used = true;
    this.moveHand(dt);
    this.dough.relax(dt);
    this.settle(dt);
    this.loaf.squash *= Math.exp(-dt / 0.09);
    for (const b of this.breads) if (b.place === 'oven') { b.bake = Math.min(1.4, b.bake + dt * (b.bake < 1 ? 0.36 : 0.12) * (b.quick ?? 1)); }
    if (this.held) this.carryHeld(dt);
  }

  // Рука идёт за мышью, а если её ведут, то за проводником. Сухие пальцы вязнут.
  moveHand(dt) {
    const { hand, guide, input, offset } = this;
    const wantX = input.x + offset.x, wantY = input.y + offset.y;
    // Под рукой мастера можно только чуть-чуть потянуть в свою сторону
    const own = 1 - guide.on, pullX = wantX - guide.x, pullY = wantY - guide.y;
    const slack = Math.min(1, (guide.on > 0.6 ? 12 : 9999) / (Math.hypot(pullX, pullY) * own || 1));
    const x = guide.on > 0 ? guide.x + pullX * own * slack : wantX, y = guide.on > 0 ? guide.y + pullY * own * slack : wantY;
    const press = input.down && !this.locked;
    const inDough = press && this.canDraw && this.overDough(hand.x, hand.y);
    const lag = inDough ? 0.028 + 0.05 * (1 - hand.wet) : 0.022;
    const k = near(dt, lag);
    const fromX = hand.x, fromY = hand.y;
    hand.x += (x - hand.x) * k; hand.y += (y - hand.y) * k;
    hand.lift += ((press ? 0 : 1) - hand.lift) * near(dt, 0.045);
    hand.pose = this.brush === hand || this.held?.hand === hand ? 'grip' : press || this.canDraw || guide.on > 0.5 ? 'draw' : 'rest';
    this.speed += (Math.hypot(hand.x - fromX, hand.y - fromY) / Math.max(dt, 1e-3) - this.speed) * near(dt, 0.05);
    this.dip(press, dt);
    if (press && this.canDraw && hand.lift < 0.45) this.touch(fromX, fromY, hand.x, hand.y);
    else if (!this.solo) this.lift(); // ученик продолжает ту же линию, когда ты отпустил
    if (press && this.brushing) this.tea(hand.x, hand.y, dt);
    // После рук мастера твоя стоит не там, где мышь. В воздухе она сама возвращается под неё,
    // а на тесте догоняет только попутным движением и никогда не едет против мыши.
    for (const key of ['x', 'y']) {
      const step = Math.abs(input[key] - (this.before?.[key] ?? input[key])) * 0.55;
      offset[key] = press ? Math.sign(offset[key]) * Math.max(0, Math.abs(offset[key]) - step) : offset[key] * Math.exp(-dt / 0.22);
    }
    this.before = { x: input.x, y: input.y };
  }

  dip(press, dt) {
    const { hand } = this;
    const inside = Math.hypot(hand.x - WATER.x, (hand.y - WATER.y) * 1.25) < WATER.r;
    if (inside && press) {
      if (!this.dipping) { this.dipping = true; this.say('splash', { x: hand.x, y: hand.y }); }
      hand.wet = Math.min(1, hand.wet + dt * 6); hand.flour *= Math.exp(-dt * 5);
    } else if (this.dipping) { this.dipping = false; if (hand.wet > 0.3) this.say('drip', { x: hand.x, y: hand.y }); }
  }

  touch(x0, y0, x1, y1, hand = this.hand) {
    const { dough } = this;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / 4));
    let moved = 0;
    for (let n = 1; n <= steps; n += 1) {
      const p = this.toDough(x0 + ((x1 - x0) * n) / steps, y0 + ((y1 - y0) * n) / steps);
      if (dough.thickness(p.x, p.y) < 0.05) { if (this.stroke?.length > 3) this.lift(); continue; }
      if (!this.stroke) { this.stroke = []; this.strokes.push(this.stroke); this.loaf.squash = 1; this.say('press'); }
      const dx = (x1 - x0) / steps, dy = (y1 - y0) / steps, len = Math.hypot(dx, dy) || 1;
      const stick = 0.11 + 0.26 * (1 - hand.wet) ** 1.5;
      dough.drag(p.x, p.y, dx * stick, dy * stick, 26);
      moved += dough.press(p.x, p.y, { radius: 14.5, floor: 0.2 - 0.06 * hand.wet, dirX: dx / len, dirY: dy / len });
      if (hand.wet > 0.05) dough.wetten(p.x, p.y, 17, 0.16 * hand.wet);
      this.pull.x += dx * stick; this.pull.y += dy * stick; this.pull.atX = p.x; this.pull.atY = p.y;
      const last = this.stroke[this.stroke.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 3) this.stroke.push({ x: p.x, y: p.y, t: this.t });
    }
    if (!this.stroke) return;
    hand.wet = Math.max(0, hand.wet - dist / 1700);
    this.pull.x *= 0.9; this.pull.y *= 0.9;
    this.say('drag', { speed: this.speed, wet: hand.wet, moved, x: x1, y: y1 });
    const limit = 620 + 1900 * hand.wet;
    if (this.guide.on < 0.4 && hand === this.hand && this.speed > limit && this.t - (this.lastTear ?? -9) > 0.35 && dist > 5) {
      this.lastTear = this.t; this.tears += 1;
      const p = this.toDough(x1, y1);
      dough.tear(p.x, p.y, 9 + 7 * this.random(), this.random() * 6);
      this.holes.push({ x: p.x, y: p.y });
      this.say('tear', { x: x1, y: y1 });
    }
  }

  lift() {
    if (!this.stroke) return;
    if (lengthOf(this.stroke) < 14) this.strokes.pop();
    this.stroke = null;
    this.spring = { x: this.pull.x * 0.35, y: this.pull.y * 0.35, atX: this.pull.atX, atY: this.pull.atY, t: 0 };
    this.pull.x = 0; this.pull.y = 0;
    this.say('release');
  }

  // Отпустил: растянутое тесто чуть отъезжает назад и вздрагивает
  settle(dt) {
    const s = this.spring;
    if (!s) return;
    const wave = (t) => 1 - Math.exp(-t / 0.13) * Math.cos(t * 19);
    const before = wave(s.t); s.t += dt; const step = wave(s.t) - before;
    this.dough.drag(s.atX, s.atY, -s.x * step, -s.y * step, 34);
    if (s.t > 0.8) this.spring = null;
  }

  tea(x, y, dt) {
    const p = this.toDough(x, y);
    if (this.dough.thickness(p.x, p.y) < 0.05) return;
    this.dough.brush(p.x, p.y, 54, Math.min(1, dt * 9));
    this.say('brush', { speed: this.speed });
  }

  // Лепёшка уходит с доски и дальше живёт сама: форма уже не меняется, меняется корка
  takeOff() {
    const { loaf } = this;
    this.lift();
    const bread = { snap: this.dough.snapshot(), strokes: this.strokes, x: loaf.x, y: loaf.y, scale: loaf.scale, turn: 0, alpha: 1, bake: 0, place: 'board', holes: this.holes, steam: 0 };
    this.breads.push(bread);
    loaf.alpha = 0; loaf.place = 'none';
    return bread;
  }

  // Хлеб едет за рукой, которая его держит, у печи и у полки он дальше от нас и потому меньше
  carryHeld(dt) {
    const { bread, hand } = this.held, k = near(dt, 0.05);
    bread.x += (hand.x + 4 - bread.x) * k; bread.y += (hand.y - 18 - bread.y) * k;
    const far = Math.min(1, Math.max(Math.abs(bread.x - BOARD.x) / 420, (BOARD.y - bread.y) / 250, 0));
    bread.scale += (1 - 0.56 * far - bread.scale) * near(dt, 0.08);
  }

  // Проводник отпускает: рука остаётся на месте и дальше слушается только мыши
  letGo() {
    const { hand, input, guide, offset } = this;
    offset.x = hand.x - input.x; offset.y = hand.y - input.y;
    guide.on = 0;
  }
}

export { clamp, near };

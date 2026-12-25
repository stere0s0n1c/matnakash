// Играет за человека: водит мышью с обычной скоростью и нажимает кнопку. Нужен для тестов и для кадров.
import { BOARD, WATER, TEA, OVEN } from '../src/core/world.js';

const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;

export function good({ pace = 1, stay = 0.3, ripe = 0.95, shake = 3 } = {}) {
  const mouse = { x: 800, y: 640, down: false };
  let plan = [], pause = 0, last = 0, line = 0, scene = '';
  const go = (x, y, down, speed = 700) => plan.push({ x, y, down, speed: speed * pace });
  const rest = (s) => plan.push({ wait: s / pace });
  const say = (w) => {
    const { task } = w;
    if (w.scene !== scene) { scene = w.scene; line = 0; }
    if (task === 'lamp') { rest(1); go(mouse.x, mouse.y, true); rest(0.12); go(mouse.x, mouse.y, false); return; }
    if (task === 'led') { if (!mouse.down) { rest(stay); go(BOARD.x + 90, BOARD.y + 60, true); } return; }
    if (task === 'teach') { if (w.hint === 'release') { rest(0.4); go(mouse.x, mouse.y, false); } else if (!mouse.down && !w.released) { rest(0.5); go(mouse.x, mouse.y, true); } return; }
    if (task === 'draw' || task === 'free') {
      if (task === 'free' && w.made >= 4) { rest(0.6); go(TEA.x, TEA.y, false); go(TEA.x, TEA.y, true); rest(0.2); return; }
      if (w.hand.wet < 0.2) { go(WATER.x, WATER.y, false, 1100); go(WATER.x, WATER.y, true); rest(0.28); go(WATER.x, WATER.y, false); return; }
      const total = task === 'free' ? 4 : Math.max(w.need, 3), i = line % total; line += 1;
      const y = BOARD.y + (i - (total - 1) / 2) * (total > 4 ? 26 : 34), half = 124;
      go(BOARD.x - half, y, false, 1000);
      for (let k = 0; k <= 12; k += 1) go(BOARD.x - half + (2 * half * k) / 12, y + shake * Math.sin(k * 1.3 + line), true, 380);
      go(BOARD.x + half, y, false); rest(stay * 0.6);
      return;
    }
    if (task === 'tea') { go(TEA.x, TEA.y, false, 1000); go(TEA.x, TEA.y, true); rest(0.15); return; }
    if (task === 'brush') { for (const [x, y] of [[-150, -70], [160, -60], [165, 0], [-170, 0], [-150, 64], [150, 70], [150, 90], [-120, 90]]) go(BOARD.x + x, BOARD.y + y, true, 720); go(BOARD.x, BOARD.y, false); rest(0.3); return; }
    if (task === 'carry') { go(BOARD.x, BOARD.y, false, 900); rest(0.25); go(BOARD.x, BOARD.y, true); go(OVEN.x - 40, OVEN.y + 40, true, 700); rest(0.2); go(OVEN.x - 60, OVEN.y + 60, false); return; }
    if (task === 'oven') {
      const bread = w.breads.find((b) => b.place === 'oven');
      if (!bread || bread.bake < ripe) return;
      go(OVEN.x, OVEN.y + 40, false, 900); go(OVEN.x, OVEN.y + 40, true); go(700, 270, true, 700); rest(0.2); go(700, 330, false);
    }
  };
  let task = null;
  return (w) => {
    const dt = w.t - last; last = w.t;
    if (w.task !== task) { task = w.task; plan = []; pause = 0.25 / pace; if (task !== 'led' && task !== 'teach' && task !== 'brush') mouse.down = false; }
    if (w.hint === 'release' && mouse.down && !plan.length) say(w);
    if (pause > 0) { pause -= dt; return { ...mouse }; }
    if (!plan.length) say(w);
    let left = dt;
    while (plan.length && left > 0) {
      const step = plan[0];
      if (step.wait !== undefined) { step.wait -= left; if (step.wait > 0) break; plan.shift(); continue; }
      mouse.down = step.down;
      const d = Math.hypot(step.x - mouse.x, step.y - mouse.y), reach = step.speed * left;
      if (d <= reach) { mouse.x = step.x; mouse.y = step.y; left -= d / step.speed; plan.shift(); if (d === 0) break; } else { mouse.x += ((step.x - mouse.x) / d) * reach; mouse.y += ((step.y - mouse.y) / d) * reach; left = 0; }
    }
    return { ...mouse };
  };
}

export const fast = () => good({ pace: 2.2, stay: 0.05, shake: 1 });
export const slow = () => good({ pace: 0.6, stay: 0.8, shake: 7 });
export const idle = () => () => ({ x: 640, y: 500, down: false });
// Водит и жмёт наугад
export function chaos(seed = 5) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const mouse = { x: 640, y: 500, down: false }; let to = { x: 640, y: 500 }, last = 0;
  return (w) => {
    const dt = w.t - last; last = w.t;
    if (near(mouse, to, 20)) { to = { x: 60 + 1160 * rnd(), y: 120 + 640 * rnd() }; if (rnd() < 0.5) mouse.down = !mouse.down; }
    const d = Math.hypot(to.x - mouse.x, to.y - mouse.y) || 1, step = Math.min(d, 1300 * dt);
    mouse.x += ((to.x - mouse.x) / d) * step; mouse.y += ((to.y - mouse.y) / d) * step;
    return { ...mouse };
  };
}

export function play(story, w, bot, { limit = 900, step = 1 / 60, each = null } = {}) {
  while (!story.over && w.t < limit) { story.update(step, bot(w)); each?.(w); w.takeEvents(); }
  return w.t;
}

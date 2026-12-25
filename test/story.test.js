import test from 'node:test';
import assert from 'node:assert/strict';
import { good } from '../tools/bot.js';
import { playThrough } from './play.js';
import { lesson } from '../src/core/story.js';
import { resample, lengthOf, grooves } from '../src/core/strokes.js';
import { BOARD } from '../src/core/world.js';
import { WIDTH, HEIGHT } from '../src/core/dough.js';

const fingers = {}, needs = {};
const { w, story, events } = playThrough(good(), {
  each: (x) => {
    for (const g of x.guests) if (typeof g.pose === 'number') { const seen = (fingers[g.look] ??= []); if (seen.at(-1) !== g.pose) seen.push(g.pose); }
    if (x.scene === 'secondBread' && typeof x.master.pose === 'number') { const seen = (fingers.master ??= []); if (seen.at(-1) !== x.master.pose) seen.push(x.master.pose); }
    if (x.task === 'draw') needs[x.scene] = Math.max(needs[x.scene] ?? 0, x.need);
  },
});

test('игра проходится до конца, все сцены по порядку', () => {
  assert.ok(story.over);
  assert.equal(w.task, 'end');
  assert.deepEqual(story.log.map(([name]) => name), ['opening', 'firstBread', 'secondBread', 'mechanic', 'violinist', 'grandma', 'rush', 'farewell', 'child', 'forMaster', 'apprentice']);
});

test('даже проворному боту хватает на три минуты', () => assert.ok(w.t > 150 && w.t < 330, String(w.t)));

test('пальцы гостей загибаются с каждой бороздой до кулака', () => {
  assert.deepEqual(fingers.mechanic, [3, 2, 1, 0]);
  assert.deepEqual(fingers.violinist.slice(0, 5), [4, 3, 2, 1, 0]);
  assert.deepEqual(fingers.driver, [2, 1, 0]);
  assert.deepEqual(fingers.student, [3, 2, 1, 0]);
  assert.equal(fingers.master.at(-1), 0);
});

test('старушка передумывает: пять вместо трёх, ребёнок просит две', () => {
  assert.equal(needs.grandma, 5);
  assert.equal(needs.child, 2);
});

test('на полке три хлеба, на подоконнике след, монеты и ключ, конфету забрал ребёнок', () => {
  assert.equal(w.breads.filter((b) => b.place === 'shelf').length, 3);
  const kinds = w.goods.map((g) => g.kind);
  assert.ok(kinds.includes('key') && kinds.includes('print') && kinds.includes('coin'));
  assert.ok(!kinds.includes('candy'));
  assert.equal(w.guests.length, 0);
});

test('скрипач играет по бороздам этого самого хлеба', () => {
  const played = events.filter((e) => e.type === 'string' && e.scene === 'violinist');
  assert.ok(played.length >= 4);
  assert.ok(played.every((n, i) => !i || n.freq < played[i - 1].freq));
  assert.equal(w.theme.length, played.length);
});

test('хлеб ученика повторяет линии игрока, а последнюю он доводит сам и криво', () => {
  const mine = lesson(w), his = w.theirs.strokes.map((s) => s.map((p) => ({ x: p.x + BOARD.x - WIDTH / 2, y: p.y + BOARD.y - HEIGHT / 2, t: p.t })));
  assert.equal(his.length, mine.length);
  const gap = (a, b, from, to) => { const p = resample(a.map((q) => ({ ...q, t: 0 })), 60), q = resample(b, 60); let sum = 0; for (let i = from; i < to; i += 1) sum += Math.hypot(p[i].x - q[i].x, p[i].y - q[i].y); return sum / (to - from); };
  for (let i = 0; i < mine.length - 1; i += 1) assert.ok(gap(mine[i], his[i], 0, 60) < 5, `штрих ${i}: ${gap(mine[i], his[i], 0, 60)}`);
  const last = mine.length - 1;
  const alone = his[last].slice(Math.floor(his[last].length * 0.55));
  const off = alone.map((p) => Math.min(...mine[last].map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
  assert.ok(Math.max(...off) > 7, `последний штрих слишком ровный: ${Math.max(...off)}`);
  assert.ok(lengthOf(his[last]) > lengthOf(mine[last]) * 0.85);
  assert.equal(grooves(w.theirs.strokes).length, grooves(w.legacy).length);
});

test('рука игрока за день состарилась', () => { assert.equal(w.age, 1); assert.equal(w.sleeve, 1); });

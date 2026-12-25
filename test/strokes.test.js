import test from 'node:test';
import assert from 'node:assert/strict';
import { runs, grooves, isRim, resample, wobble, melody, lengthOf } from '../src/core/strokes.js';

const line = (x0, y0, x1, y1, n = 40, shake = 0) => Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n + shake * Math.sin(i), t: i * 0.02 }));

test('три отдельные линии: три борозды, короткий тычок не считается', () => {
  assert.equal(grooves([line(100, 100, 380, 100), line(100, 140, 380, 140), line(100, 180, 380, 180), line(10, 10, 40, 10)]).length, 3);
});

test('зигзаг одним движением тоже три борозды', () => {
  const zigzag = [...line(100, 100, 380, 110), ...line(380, 140, 100, 150), ...line(100, 180, 380, 190)];
  assert.equal(runs(zigzag).filter((r) => lengthOf(r) > 150).length, 3);
});

test('обводка по краю бороздой не считается', () => {
  const rim = Array.from({ length: 80 }, (_, i) => ({ x: 240 + 160 * Math.cos(i / 12.6), y: 150 + 84 * Math.sin(i / 12.6), t: i }));
  assert.ok(isRim(rim));
  assert.equal(grooves([rim]).length, 0);
});

test('точки ложатся через равный шаг, концы и время на месте', () => {
  const r = resample(line(0, 0, 100, 0, 7), 11);
  assert.equal(r.length, 11);
  r.forEach((p, i) => assert.ok(Math.abs(p.x - i * 10) < 1e-9));
  assert.ok(Math.abs(r[10].t - 0.14) < 1e-9);
});

test('ровная линия не дрожит, кривая отклоняется на столько, на сколько нарисована', () => {
  assert.ok(Math.max(...wobble(line(0, 50, 300, 50)).map(Math.abs)) < 1e-9);
  const arc = Array.from({ length: 61 }, (_, i) => ({ x: i * 5, y: 50 + 20 * Math.sin((i / 60) * Math.PI), t: i }));
  assert.ok(Math.abs(Math.max(...wobble(arc, 61).map(Math.abs)) - 20) < 0.01);
});

test('мелодия: борозды сверху вниз идут от высокой ноты к низкой', () => {
  const m = melody([line(100, 180, 380, 180), line(100, 100, 380, 100), line(100, 140, 380, 140)]);
  assert.equal(m.length, 3);
  assert.ok(m[0].freq > m[1].freq && m[1].freq > m[2].freq);
  assert.ok(Math.abs(m[2].freq - 146.83) < 1e-9);
});

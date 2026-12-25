import test from 'node:test';
import assert from 'node:assert/strict';
import { Dough, WIDTH, HEIGHT } from '../src/core/dough.js';

const mid = HEIGHT / 2;
const groove = (d, wetness = 1) => { for (let x = 110; x <= 370; x += 3) { d.drag(x, mid, 3 * (0.11 + 0.26 * (1 - wetness)), 0); d.press(x, mid, { dirX: 1 }); } };

test('палец оставляет канавку, а по краям поднимается валик', () => {
  const d = new Dough({ lump: 0 });
  groove(d);
  assert.ok(d.thickness(240, mid) < 0.4, `дно ${d.thickness(240, mid)}`);
  assert.ok(Math.max(d.thickness(240, mid - 21), d.thickness(240, mid + 21)) > 1.03);
});

test('через секунду часть вмятины возвращается, но канавка остаётся', () => {
  const d = new Dough({ lump: 0 });
  groove(d);
  const deep = d.thickness(240, mid);
  for (let i = 0; i < 90; i += 1) d.relax(1 / 60);
  const rest = d.thickness(240, mid);
  assert.ok(rest > deep + 0.08 && rest < 0.72, `${deep} → ${rest}`);
});

test('теста становится не больше прежнего и почти ничего не пропадает', () => {
  const d = new Dough();
  const before = d.volume();
  groove(d);
  assert.ok(d.volume() <= before * 1.005 && d.volume() > before * 0.94, String(d.volume() / before));
});

test('сухие пальцы тянут тесто сильнее мокрых', () => {
  const shift = (wetness) => { const d = new Dough({ lump: 0 }); groove(d, wetness); return d.u.reduce((s, v) => s + v, 0); };
  assert.ok(shift(0) > shift(1) * 2);
});

test('за краем лепёшки теста нет, и палец там ничего не меняет', () => {
  const d = new Dough();
  const before = d.volume();
  d.press(4, 4); d.press(-50, 900);
  assert.equal(d.volume(), before);
  assert.equal(d.thickness(2, 2), 0);
  assert.equal(d.thickness(WIDTH + 5, 10), 0);
});

test('дыра рвётся насквозь', () => {
  const d = new Dough();
  d.tear(WIDTH / 2, mid, 12, 1);
  assert.ok(d.thickness(WIDTH / 2, mid) < 0.02);
});

test('чай покрывает лепёшку за несколько мазков', () => {
  const d = new Dough();
  assert.equal(d.covered(), 0);
  for (const y of [40, 100, 160, 220, 270]) for (let x = 20; x < WIDTH; x += 8) d.brush(x, y, 46, 0.15);
  assert.ok(d.covered() > 0.95, String(d.covered()));
});

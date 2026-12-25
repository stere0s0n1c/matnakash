import test from 'node:test';
import assert from 'node:assert/strict';
import { fast, slow, idle, chaos } from '../tools/bot.js';
import { playThrough } from './play.js';

test('торопливый проходит', () => { const { story, w } = playThrough(fast()); assert.ok(story.over); assert.ok(w.t > 120, String(w.t)); });
test('неторопливый проходит', () => { const { story, w } = playThrough(slow()); assert.ok(story.over); assert.ok(w.t < 360, String(w.t)); });
test('кто ничего не жмёт, остаётся в тёмной пекарне и видит подсказку', () => { const { w } = playThrough(idle(), { limit: 30 }); assert.equal(w.scene, 'opening'); assert.equal(w.hint, 'press'); });

import test from 'node:test';
import assert from 'node:assert/strict';
import { chaos } from '../tools/bot.js';
import { playThrough } from './play.js';

// Кто водит и жмёт наугад, всё равно доходит до конца
test('каракули: зерно 77', () => { const { story, w } = playThrough(chaos(77), { limit: 1500 }); assert.ok(story.over, `${w.scene} ${w.task} ${w.t}`); });

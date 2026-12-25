// Общее для тестов сценария: прогнать игру ботом и запомнить, что было.
import { World } from '../src/core/world.js';
import { Story } from '../src/core/story.js';

export function playThrough(bot, { seed = 3, limit = 1200, each = null } = {}) {
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const w = new World({ random }), story = new Story(w), events = [];
  while (!story.over && w.t < limit) {
    story.update(1 / 60, bot(w));
    for (const e of w.takeEvents()) if (e.type !== 'drag' && e.type !== 'brush') events.push({ ...e, at: w.t, scene: w.scene });
    each?.(w);
  }
  return { w, story, events };
}

import { World } from '../core/world.js';
import { Story, firstBread, secondBread, free } from '../core/story.js';
import { View } from './view.js';
import { wake, sleep, play, rubSound, pluck, degree } from './audio.js';

const canvas = document.getElementById('view');
const view = new View(canvas);
const world = new World();
const story = new Story(world, [firstBread, secondBread, free]);
const input = { x: 800, y: 620, down: false };
window.matnakash = { world, story, view };

const aim = (e) => { const p = view.toStage(e.clientX, e.clientY); input.x = p.x; input.y = p.y; };
canvas.addEventListener('pointerdown', (e) => { aim(e); if (e.button) return; input.down = true; canvas.setPointerCapture(e.pointerId); wake(); });
canvas.addEventListener('pointermove', aim);
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { input.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => { input.down = false; });
window.addEventListener('resize', () => view.resize());
document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()));

let last = performance.now(), ember = 0, held = false;
// Для проверок: прокрутить игру вперёд без показа, руками бота
window.matnakash.skip = (seconds, bot) => {
  held = true;
  for (let t = 0; t < seconds; t += 1 / 60) { story.update(1 / 60, bot(world)); for (const e of world.takeEvents()) view.feel(e, world); }
  view.draw(world);
  return { scene: world.scene, t: world.t, strokes: world.strokes.length, tears: world.tears };
};
window.matnakash.go = () => { held = false; };

function frame(at) {
  const dt = Math.min(0.034, Math.max(0.001, (at - last) / 1000));
  last = at;
  if (held) { requestAnimationFrame(frame); return; }
  story.update(dt, input);
  let rub = null;
  for (const event of world.takeEvents()) {
    if (event.type === 'drag') rub = event;
    else if (event.type === 'groove') pluck(degree(event.n * 2 - 2 + 7), { gain: 0.34 });
    else play[event.type]?.();
    view.feel(event, world);
  }
  rubSound(!!rub, rub?.speed ?? 0, rub?.wet ?? 1);
  ember -= dt; if (ember < 0) { play.crackle(); ember = 0.05 + Math.random() * 0.5; }
  view.draw(world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

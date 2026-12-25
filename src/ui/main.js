import { World } from '../core/world.js';
import { Story } from '../core/story.js';
import { View } from './view.js';
import { wake, sleep, now, play, pluck, degree, voices, rubSound, brushSound, setDrone, setStreet, sound, volume } from './audio.js';
import { music } from './music.js';
import { lang, text } from './i18n.js';

const $ = (id) => document.getElementById(id);
document.documentElement.lang = lang;
document.title = text.title;
document.querySelector('meta[name=description]').content = text.page;
$('name').textContent = text.title; $('meaning').textContent = text.meaning; $('last').textContent = text.last; $('again').textContent = text.again;
$('sound').setAttribute('aria-label', text.sound); $('sound').title = text.sound;

const canvas = $('view');
const view = new View(canvas, text.title);
let world, story, input;
function begin() {
  world = new World(); story = new Story(world);
  input = { x: 800, y: 640, down: false };
  view.fresh(); music.stop(); setDrone(0); setStreet(0);
  document.body.classList.remove('done');
  Object.assign(window.matnakash ??= {}, { world, story, view });
}
begin();

/* ---------- мышь ---------- */

const aim = (e) => { const p = view.toStage(e.clientX, e.clientY); input.x = p.x; input.y = p.y; };
canvas.addEventListener('pointerdown', (e) => { aim(e); if (e.button) return; input.down = true; canvas.setPointerCapture(e.pointerId); wake(); });
canvas.addEventListener('pointermove', aim);
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { input.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => { input.down = false; });
window.addEventListener('resize', () => view.resize());
document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()));
$('again').addEventListener('click', () => { wake(); begin(); });
const mute = () => { sound.on = !sound.on; volume(); $('sound').classList.toggle('off', !sound.on); };
$('sound').addEventListener('click', mute);
window.addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) mute(); });

/* ---------- что слышно ---------- */

// Дам звучит, пока тебя держат за руку. Мастер отпустил: тишина.
const scenes = {
  led: () => setDrone(0.05, 2.5),
  letgo: () => setDrone(world.scene === 'apprentice' ? 0.07 : 0, 0.5),
  theme: ({ notes }) => { music.theme(notes); setDrone(0.035); },
  beat: ({ tempo }) => { if (!tempo) { music.slow(); setDrone(0.06); } else music.tempo(tempo, tempo > 1 ? 1 : 0); },
  street: ({ level }) => setStreet(0.03 * level),
  sunrise: () => { music.stop(); setDrone(0.05, 3); setStreet(0.006); },
  title: () => { document.body.classList.add('done'); if (world.theme) { music.theme(world.theme); music.tempo(0.86, 0.3); } },
  groove: ({ n }) => pluck(degree(n * 2 + 5), { gain: 0.3 }),
  string: (note) => pluck(note.freq * 2, { gain: 0.5, bend: note.bend }),
};
let ember = 0, bird = 2, task = null;
function hear(events, dt) {
  let rub = null, brush = null;
  for (const e of events) {
    if (e.type === 'drag') rub = e;
    else if (e.type === 'brush') brush = e;
    else { scenes[e.type]?.(e); play[e.type]?.(e); }
  }
  if (world.task !== task) { task = world.task; if (task === 'led' || task === 'teach') scenes.led(); }
  rubSound(!!rub, rub?.speed ?? 0, rub?.wet ?? 1);
  brushSound(!!brush, brush?.speed ?? 0);
  ember -= dt; if (ember < 0) { play.crackle(); ember = 0.05 + Math.random() * 0.6; }
  const light = world.day > 0.45 && world.day < 1.4 || world.day > 2.3;
  bird -= dt; if (light && bird < 0) { voices.bird(); bird = 0.8 + Math.random() * 3.4; }
  music.tick(now());
}

/* ---------- кадры ---------- */

let last = performance.now(), held = false;
// Для проверок и записи: skip прокручивает игру вперёд руками бота, auto отдаёт боту мышь
window.matnakash.skip = (seconds, bot) => {
  held = true;
  for (let t = 0; t < seconds; t += 1 / 60) { story.update(1 / 60, bot(world)); for (const e of world.takeEvents()) view.feel(e, world); view.age(1 / 60); }
  view.draw(world); view.draw(world); view.draw(world);
  return { scene: world.scene, t: world.t, strokes: world.strokes.length, tears: world.tears };
};
window.matnakash.go = () => { held = false; };

function frame(at) {
  const dt = Math.min(0.034, Math.max(0.001, (at - last) / 1000));
  last = at;
  if (!held) {
    story.update(dt, window.matnakash.auto?.(world) ?? input);
    const events = world.takeEvents();
    hear(events, dt);
    for (const e of events) view.feel(e, world);
    view.age(dt);
    view.draw(world);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

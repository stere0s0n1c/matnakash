// Звуки синтезирует браузер: вода, тесто, печь, струны. Ни одного файла.
let ctx = null, out = null, bus = null, noise = null, rub = null, room = null, drone = null, street = null;
export const sound = { on: true };
export const ROOT = 146.83; // ре
const strings = new Map();

export function wake() {
  if (!ctx) {
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    const squeeze = ctx.createDynamicsCompressor();
    out = ctx.createGain(); bus = ctx.createGain();
    out.connect(squeeze); bus.connect(squeeze); squeeze.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    echo();
    rubbing(); ambience();
    volume();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function volume() { if (ctx) { out.gain.value = sound.on ? 0.9 : 0; bus.gain.value = sound.on ? 0.55 : 0; } }
export const sleep = () => ctx?.state === 'running' && ctx.suspend();
export const now = () => ctx?.currentTime ?? 0;

// Гулкая комната: короткий хвост из шума
function echo() {
  const len = ctx.sampleRate * 1.5, buffer = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) { const d = buffer.getChannelData(c); for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  room = ctx.createConvolver(); room.buffer = buffer;
  const wet = ctx.createGain(); wet.gain.value = 0.32; room.connect(wet); wet.connect(bus);
}

function loop(type, freq, q, gain, to = out) {
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), level = ctx.createGain();
  src.buffer = noise; src.loop = true; filter.type = type; filter.frequency.value = freq; filter.Q.value = q; level.gain.value = gain;
  src.connect(filter).connect(level).connect(to); src.start(0, Math.random());
  return { filter, level };
}
// Шорох пальцев по тесту звучит всё время, меняется только громкость и тембр
function rubbing() { rub = { low: loop('lowpass', 420, 0.8, 0), high: loop('bandpass', 1500, 1.6, 0), bristle: loop('bandpass', 3100, 1.2, 0) }; }
// Печь гудит, за окном ветер, днём ещё и улица. Дам: ре и ля, на которых держится мелодия.
function ambience() {
  loop('lowpass', 170, 0.4, 0.05); loop('bandpass', 520, 0.6, 0.006);
  street = loop('bandpass', 430, 0.7, 0);
  const level = ctx.createGain(), tone = ctx.createBiquadFilter(); level.gain.value = 0; tone.type = 'lowpass'; tone.frequency.value = 430; tone.Q.value = 0.9;
  for (const [f, g] of [[ROOT / 2, 0.5], [ROOT / 2 * 1.004, 0.4], [ROOT * 0.7492, 0.34], [ROOT, 0.2]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(tone); o.start(); }
  const sway = ctx.createOscillator(), depth = ctx.createGain(); sway.frequency.value = 0.19; depth.gain.value = 90; sway.connect(depth).connect(tone.frequency); sway.start();
  tone.connect(level); level.connect(bus); level.connect(room);
  drone = level;
}
export function setDrone(level, seconds = 1.2) { if (ctx) drone.gain.setTargetAtTime(level, ctx.currentTime, seconds / 3); }
export function setStreet(level) { if (ctx) street.level.gain.setTargetAtTime(level, ctx.currentTime, 1.4); }
export function brushSound(on, speed) { if (ctx) rub.bristle.level.gain.setTargetAtTime(on ? 0.025 + 0.07 * Math.min(1, speed / 700) : 0, ctx.currentTime, 0.05); }

export function rubSound(on, speed, wet) {
  if (!ctx) return;
  const t = ctx.currentTime, s = Math.min(1, speed / 620);
  rub.low.level.gain.setTargetAtTime(on ? 0.05 + 0.2 * s : 0, t, on ? 0.03 : 0.06);
  rub.low.filter.frequency.setTargetAtTime(240 + 520 * s, t, 0.05);
  rub.high.level.gain.setTargetAtTime(on ? (0.012 + 0.06 * s) * (1.25 - wet) : 0, t, on ? 0.03 : 0.05);
  rub.high.filter.frequency.setTargetAtTime(900 + 1500 * (1 - wet) + 700 * s, t, 0.05);
}

function hiss({ at = 0, len = 0.09, gain = 0.25, freq = 1800, to = 0, q = 0.8, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), env = ctx.createGain();
  src.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); f.Q.value = q;
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(gain, t + 0.008); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(env).connect(out); src.start(t, Math.random() * 1.5); src.stop(t + len + 0.03);
}
function tone(freq, { at = 0, len = 0.15, gain = 0.2, to = 0, type = 'sine' } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), env = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(gain, t + 0.008); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(env); env.connect(out); o.start(t); o.stop(t + len + 0.03);
}

// Щипок струны по Карплусу и Стронгу. bend: отклонения борозды, рука дрогнула и нота поплыла.
function string(freq) {
  const key = Math.round(freq * 10);
  if (strings.has(key)) return strings.get(key);
  const rate = ctx.sampleRate, n = Math.round(rate / freq), len = Math.floor(rate * 2.6), buffer = ctx.createBuffer(1, len, rate), d = buffer.getChannelData(0);
  const ring = Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
  for (let p = 0; p < 2; p += 1) for (let i = 1; i < n; i += 1) ring[i] = (ring[i] + ring[i - 1]) / 2;
  for (let i = 0, k = 0; i < len; i += 1) { const next = (k + 1) % n, v = ring[k]; d[i] = v; ring[k] = (v * 0.5 + ring[next] * 0.5) * 0.9965; k = next; }
  strings.set(key, buffer);
  return buffer;
}
export function pluck(freq, { at = 0, gain = 0.5, bend = null, len = 2.4 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at, src = ctx.createBufferSource(), env = ctx.createGain(), body = ctx.createBiquadFilter();
  src.buffer = string(freq); body.type = 'lowpass'; body.frequency.value = Math.min(5200, freq * 9);
  if (bend) bend.forEach((b, i) => src.playbackRate.linearRampToValueAtTime(1 + b * 0.055, t + 0.06 + (i / bend.length) * Math.min(1.6, len)));
  env.gain.setValueAtTime(gain, t); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(body).connect(env); env.connect(bus); env.connect(room); src.start(t); src.stop(t + len + 0.05);
}

const MODE = [0, 1, 4, 5, 7, 8, 10];
export const degree = (n, root = ROOT) => root * 2 ** ((MODE[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7)) / 12);

export const voices = {
  dum: (at, g) => { tone(118, { at, to: 58, len: 0.24, gain: 0.34 * g }); hiss({ at, len: 0.03, gain: 0.06 * g, freq: 700 }); },
  tek: (at, g) => { hiss({ at, len: 0.05, gain: 0.13 * g, freq: 2300, q: 1.4 }); tone(420, { at, to: 330, len: 0.05, gain: 0.06 * g, type: 'triangle' }); },
  ka: (at, g) => hiss({ at, len: 0.028, gain: 0.05 * g, freq: 3400, q: 1.6 }),
  bass: (freq, at, g) => tone(freq, { at, len: 1.1, gain: g, type: 'triangle' }),
  // Дудук: мягкая пила через два горба, дыхание и вибрато, которое приходит не сразу
  duduk(freq, { at = 0, len = 1.6, gain = 0.16, bend = null, from = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, env = ctx.createGain(), low = ctx.createBiquadFilter(), hum = ctx.createBiquadFilter(), src = [1, 1.003].map(() => ctx.createOscillator());
    low.type = 'lowpass'; low.frequency.value = Math.min(1900, freq * 4.2); hum.type = 'peaking'; hum.frequency.value = 520; hum.gain.value = 9; hum.Q.value = 1.1;
    const shake = ctx.createOscillator(), deep = ctx.createGain(); shake.frequency.value = 5.1; deep.gain.setValueAtTime(0, t); deep.gain.linearRampToValueAtTime(freq * 0.009, t + Math.min(1, len * 0.6)); shake.connect(deep);
    src.forEach((o, i) => {
      o.type = i ? 'triangle' : 'sawtooth'; o.frequency.setValueAtTime(from || freq * 0.97, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.13);
      if (bend) bend.forEach((b, k) => o.frequency.linearRampToValueAtTime(freq * (1 + b * 0.02), t + 0.2 + (k / bend.length) * (len - 0.3)));
      deep.connect(o.frequency); o.connect(hum); o.start(t); o.stop(t + len + 0.3);
    });
    hum.connect(low).connect(env); env.connect(bus); env.connect(room); shake.start(t); shake.stop(t + len + 0.3);
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(gain, t + 0.16); env.gain.setValueAtTime(gain * 0.9, t + len * 0.7); env.gain.linearRampToValueAtTime(0.0001, t + len + 0.12);
    hiss({ at, len: 0.22, gain: 0.02, freq: 1500, q: 0.7 });
  },
  bird() { let at = 0; const base = 2600 + Math.random() * 1700; for (let i = 0; i < 2 + Math.random() * 4; i += 1) { tone(base * (0.9 + Math.random() * 0.3), { at, to: base * (1.05 + Math.random() * 0.35), len: 0.05 + Math.random() * 0.06, gain: 0.012 + Math.random() * 0.014 }); at += 0.09 + Math.random() * 0.09; } },
};

export const play = {
  press: () => { tone(120, { to: 58, len: 0.14, gain: 0.3 }); hiss({ len: 0.08, gain: 0.12, freq: 500 }); },
  release: () => { tone(90, { to: 210, len: 0.09, gain: 0.07 }); hiss({ len: 0.06, gain: 0.05, freq: 900 }); },
  tear: () => { hiss({ len: 0.16, gain: 0.34, freq: 2600, to: 700, q: 0.7 }); hiss({ at: 0.05, len: 0.1, gain: 0.2, freq: 1700 }); },
  splash: () => { hiss({ len: 0.2, gain: 0.22, freq: 1500, to: 480 }); tone(520, { to: 900, len: 0.09, gain: 0.1 }); tone(700, { at: 0.09, to: 1250, len: 0.08, gain: 0.08 }); },
  drip: () => { for (const [at, f] of [[0.02, 900], [0.13, 1180], [0.27, 760]]) tone(f, { at, to: f * 1.7, len: 0.06, gain: 0.07 }); },
  thump: () => { tone(92, { to: 40, len: 0.24, gain: 0.55 }); hiss({ len: 0.16, gain: 0.2, freq: 320, type: 'lowpass' }); },
  pat: () => { tone(150, { to: 80, len: 0.08, gain: 0.14 }); hiss({ len: 0.05, gain: 0.08, freq: 800 }); },
  letgo: () => { hiss({ len: 0.4, gain: 0.05, freq: 600, to: 220 }); },
  lamp: () => { hiss({ len: 0.02, gain: 0.4, freq: 2600, q: 2 }); tone(1500, { len: 0.02, gain: 0.12, type: 'square' }); tone(100, { at: 0.02, len: 0.5, gain: 0.03, type: 'triangle' }); },
  dip: () => { tone(300, { to: 170, len: 0.1, gain: 0.1 }); hiss({ len: 0.12, gain: 0.08, freq: 900, to: 400 }); },
  whoosh: () => { hiss({ len: 0.5, gain: 0.16, freq: 260, to: 900, type: 'lowpass' }); hiss({ at: 0.1, len: 0.5, gain: 0.05, freq: 1400 }); },
  crust: () => { for (let i = 0; i < 16; i += 1) hiss({ at: 0.02 + i * 0.035 + Math.random() * 0.05, len: 0.014 + Math.random() * 0.016, gain: 0.05 + Math.random() * 0.12, freq: 1900 + Math.random() * 3200, q: 3 }); },
  shelf: () => { tone(210, { to: 120, len: 0.1, gain: 0.22 }); hiss({ len: 0.05, gain: 0.1, freq: 700 }); play.crust(); },
  serve: () => { tone(170, { to: 96, len: 0.1, gain: 0.2 }); hiss({ len: 0.05, gain: 0.08, freq: 600 }); },
  knock: () => { tone(320, { to: 190, len: 0.06, gain: 0.3, type: 'triangle' }); hiss({ len: 0.03, gain: 0.14, freq: 1200 }); },
  tap: ({ soft } = {}) => { hiss({ len: 0.022, gain: soft ? 0.05 : 0.09, freq: 1500, q: 1.6 }); tone(420, { to: 300, len: 0.03, gain: soft ? 0.03 : 0.05 }); },
  coin: () => { for (const [at, f, g] of [[0, 3100, 0.1], [0.02, 4700, 0.07], [0.11, 3350, 0.06], [0.19, 3500, 0.03]]) tone(f, { at, len: 0.24, gain: g }); },
  candy: () => { for (let i = 0; i < 6; i += 1) hiss({ at: i * 0.03, len: 0.02, gain: 0.07, freq: 4200 + Math.random() * 1800, q: 1.5 }); },
  key: () => { for (const [at, f] of [[0, 1900], [0.03, 2900], [0.14, 2200], [0.2, 3300]]) tone(f, { at, len: 0.34, gain: 0.05 }); tone(240, { to: 150, len: 0.05, gain: 0.12 }); },
  break: () => { hiss({ len: 0.05, gain: 0.5, freq: 1300, q: 0.7 }); play.crust(); hiss({ at: 0.06, len: 0.24, gain: 0.2, freq: 2400, to: 900 }); tone(140, { to: 70, len: 0.09, gain: 0.2 }); },
  crackle: () => hiss({ len: 0.018 + Math.random() * 0.02, gain: 0.03 + Math.random() * 0.07, freq: 1400 + Math.random() * 2600, q: 2.4 }),
};

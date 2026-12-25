// Свет по времени суток. 0 ночь, 0.4 предрассветное, 0.65 восход, 1 день, 1.55 закат, 2 снова ночь.
// light: откуда светит на тесто, sun и sky: прямой и рассеянный цвет, veil: цвет комнаты в центре и по углам.
const KEYS = [
  { at: 0, top: [10, 16, 44], low: [44, 48, 92], lamp: 1, stars: 1, light: [-0.6, -0.52, 0.6], sun: [1.02, 0.78, 0.5], sky: [0.33, 0.26, 0.26], veil: [255, 222, 172], edge: [66, 54, 88] },
  { at: 0.4, top: [36, 52, 108], low: [150, 116, 146], lamp: 0.75, stars: 0.3, light: [-0.42, -0.68, 0.6], sun: [0.94, 0.74, 0.56], sky: [0.36, 0.32, 0.36], veil: [250, 222, 190], edge: [96, 84, 120] },
  { at: 0.65, top: [94, 128, 190], low: [255, 178, 120], lamp: 0.25, stars: 0, light: [0.1, -0.84, 0.5], sun: [1.04, 0.8, 0.54], sky: [0.43, 0.37, 0.38], veil: [255, 226, 186], edge: [156, 122, 128] },
  { at: 1, top: [116, 178, 232], low: [222, 240, 250], lamp: 0, stars: 0, light: [0.06, -0.62, 0.74], sun: [0.82, 0.73, 0.6], sky: [0.49, 0.44, 0.39], veil: [255, 248, 234], edge: [206, 196, 190] },
  { at: 1.55, top: [104, 78, 140], low: [255, 142, 92], lamp: 0.4, stars: 0.1, light: [-0.3, -0.76, 0.52], sun: [1.06, 0.72, 0.44], sky: [0.36, 0.32, 0.38], veil: [255, 214, 170], edge: [132, 92, 116] },
  { at: 2, top: [10, 16, 44], low: [44, 48, 92], lamp: 1, stars: 1, light: [-0.6, -0.52, 0.6], sun: [1.02, 0.78, 0.5], sky: [0.33, 0.26, 0.26], veil: [255, 222, 172], edge: [66, 54, 88] },
];

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);

KEYS.push({ ...KEYS[2], at: 2.66, lamp: 0.1 }); // следующий рассвет

export function lightAt(day) {
  let n = 1;
  while (n < KEYS.length - 1 && day > KEYS[n].at) n += 1;
  const a = KEYS[n - 1], b = KEYS[n];
  const raw = Math.max(0, Math.min(1, (day - a.at) / (b.at - a.at)));
  const t = raw * raw * (3 - 2 * raw);
  const out = {};
  for (const key of Object.keys(a)) out[key] = mix(a[key], b[key], t);
  return out;
}

export const rgb = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

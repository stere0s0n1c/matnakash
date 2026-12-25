// Лиц в игре нет, все люди узнаются по рукам. Рука собирается из ладони и пяти пальцев,
// поза задаёт, насколько выпрямлен и повёрнут каждый палец.

// Палец: где растёт из ладони, куда смотрит, длина и толщина. Порядок: большой, указательный … мизинец.
const FINGERS = [
  { x: -31, y: 14, turn: -0.92, long: 63, wide: 25 },
  { x: -26, y: -34, turn: -0.1, long: 70, wide: 21.5 },
  { x: -8, y: -39, turn: -0.02, long: 78, wide: 22.5 },
  { x: 11, y: -37, turn: 0.06, long: 72, wide: 21.5 },
  { x: 28, y: -28, turn: 0.17, long: 55, wide: 18.5 },
];

// [выпрямлен 0…1, доворот] для каждого пальца
export const POSES = {
  open: [[1, -0.12], [1, -0.08], [1, -0.02], [1, 0.05], [1, 0.12]],
  rest: [[0.86, 0.12], [0.84, 0], [0.87, 0], [0.82, 0], [0.76, 0.02]],
  draw: [[0.7, 0.42], [1, 0.085], [0.94, -0.045], [0.52, 0], [0.46, -0.03]],
  grip: [[0.72, 0.55], [0.6, 0.06], [0.58, 0.02], [0.56, -0.02], [0.55, -0.08]],
  fist: [[0.5, 0.95], [0.26, 0.05], [0.26, 0], [0.26, -0.03], [0.26, -0.1]],
  beg: [[0.95, -0.25], [0.92, -0.02], [0.95, 0], [0.92, 0.02], [0.88, 0.05]],
};

// Рука показывает число: указательный, средний, безымянный, мизинец, большой.
export function count(n) {
  return [4, 0, 1, 2, 3].map((order, finger) => (order < n ? POSES.open[finger] : POSES.fist[finger]));
}

export const blend = (a, b, t) => a.map(([o, r], i) => [o + (b[i][0] - o) * t, r + (b[i][1] - r) * t]);

const ANCHOR = { x: -15, y: -110 }; // кончики указательного и среднего: этой точкой рука касается теста

function joints(finger, [out, turn]) {
  const { x, y, long } = finger;
  const angle = finger.turn + turn;
  const len = long * (0.24 + 0.76 * out);
  const dx = Math.sin(angle), dy = -Math.cos(angle);
  const sway = (finger.turn < 0 ? -1 : 1) * long * 0.035;
  return {
    base: [x, y],
    mid: [x + dx * len * 0.55 - dy * sway, y + dy * len * 0.55 + dx * sway],
    tip: [x + dx * len, y + dy * len],
    angle,
  };
}

function palmPath(ctx, grow = 0) {
  const g = grow;
  ctx.beginPath();
  ctx.moveTo(-26 - g, 56);
  ctx.bezierCurveTo(-41 - g, 34, -45 - g, 4, -39 - g, -26);
  ctx.quadraticCurveTo(-36 - g, -46 - g, -18, -48 - g);
  ctx.lineTo(9, -51 - g);
  ctx.quadraticCurveTo(33 + g, -48 - g, 38 + g, -28);
  ctx.bezierCurveTo(43 + g, 4, 38 + g, 34, 26 + g, 56);
  ctx.closePath();
}

function line(ctx, points, width, style) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  if (points.length === 3) ctx.quadraticCurveTo(...points[1], ...points[2]);
  else ctx.lineTo(...points[1]);
  ctx.lineWidth = width; ctx.strokeStyle = style; ctx.lineCap = 'round';
  ctx.stroke();
}

function enter(ctx, hand) {
  ctx.translate(hand.x, hand.y);
  ctx.rotate(hand.angle ?? 0);
  const size = hand.size ?? 1;
  ctx.scale(size * (hand.left ? -1 : 1), size);
  ctx.translate(-ANCHOR.x, -ANCHOR.y);
}

function arm(ctx, look, grow, skin, cloth) {
  const reach = look.reach ?? 1100;
  const cuff = look.cuffAt ?? 118;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(-26 - grow, 48); ctx.lineTo(-33 - grow, cuff + 30); ctx.lineTo(33 + grow, cuff + 30); ctx.lineTo(26 + grow, 48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-43 - grow, cuff); ctx.lineTo(-56 - grow, cuff + reach); ctx.lineTo(56 + grow, cuff + reach); ctx.lineTo(43 + grow, cuff);
  ctx.quadraticCurveTo(0, cuff - 9 - grow, -43 - grow, cuff);
  ctx.closePath(); ctx.fill();
}

// Чёрный силуэт для слоя теней
export function handShadow(ctx, hand) {
  if (!hand.shown) return;
  ctx.save();
  const lift = hand.lift ?? 0;
  ctx.translate(7 + lift * 20, 9 + lift * 30);
  enter(ctx, hand);
  arm(ctx, hand.look, 0, '#000', '#000');
  ctx.fillStyle = '#000';
  palmPath(ctx); ctx.fill();
  FINGERS.forEach((f, i) => { const j = joints(f, hand.pose[i]); line(ctx, [j.base, j.mid, j.tip], f.wide, '#000'); });
  ctx.restore();
}

export function drawHand(ctx, hand) {
  if (!hand.shown) return;
  const { look, pose } = hand;
  const { skin, line: edge, light, dark, nail } = look;
  ctx.save();
  if (hand.alpha !== undefined) ctx.globalAlpha = hand.alpha;
  enter(ctx, hand);
  const E = 2.6;

  arm(ctx, look, E, edge, look.clothLine);
  arm(ctx, look, 0, skin, look.cloth);
  sleeve(ctx, look);

  palmPath(ctx, E); ctx.fillStyle = edge; ctx.fill();
  const order = [4, 3, 2, 1, 0];
  const J = FINGERS.map((f, i) => joints(f, pose[i]));
  for (const i of order) {
    const f = FINGERS[i], j = J[i], pts = [j.base, j.mid, j.tip];
    line(ctx, pts, f.wide + E * 2, edge);
    line(ctx, pts, f.wide, skin);
  }
  palmPath(ctx); ctx.fillStyle = skin; ctx.fill();

  // Объём: светлая сторона, тёмная сторона, костяшки
  ctx.save();
  palmPath(ctx); ctx.clip();
  const g = ctx.createRadialGradient(-10, -14, 6, -4, 4, 62);
  g.addColorStop(0, light); g.addColorStop(1, `${light}00`);
  ctx.globalAlpha *= 0.55; ctx.fillStyle = g; ctx.fillRect(-60, -70, 130, 150);
  ctx.restore();
  for (const i of order) {
    const f = FINGERS[i], j = J[i];
    const nx = Math.cos(j.angle), ny = Math.sin(j.angle);
    const off = f.wide * 0.24;
    const shift = (p, k) => [p[0] + nx * k, p[1] + ny * k];
    ctx.save(); ctx.globalAlpha *= 0.42;
    line(ctx, [shift(j.base, -off), shift(j.mid, -off), shift(j.tip, -off)], f.wide * 0.3, light);
    ctx.globalAlpha *= 0.62;
    line(ctx, [shift(j.base, off * 1.25), shift(j.mid, off * 1.25), shift(j.tip, off * 1.25)], f.wide * 0.22, dark);
    ctx.restore();
    crease(ctx, j.mid, j.angle, f.wide * 0.56, dark, look.age ?? 0);
    if (i > 0) knuckle(ctx, j.base, f.wide, dark, look.age ?? 0);
    if (pose[i][0] > 0.4) drawNail(ctx, j, f, nail, edge, look);
  }
  marks(ctx, look, J, hand);
  ctx.restore();
}

function sleeve(ctx, look) {
  const cuff = look.cuffAt ?? 118;
  const reach = look.reach ?? 1100;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-60, cuff - 14); ctx.lineTo(60, cuff - 14); ctx.lineTo(60, cuff + reach); ctx.lineTo(-60, cuff + reach); ctx.clip();
  ctx.globalAlpha *= 0.9;
  if (look.cuff) {
    ctx.fillStyle = look.cuff;
    ctx.beginPath();
    ctx.moveTo(-46, cuff - 2); ctx.quadraticCurveTo(0, cuff - 12, 46, cuff - 2); ctx.lineTo(48, cuff + 24); ctx.quadraticCurveTo(0, cuff + 14, -48, cuff + 24);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = look.clothLine; ctx.lineWidth = 2; ctx.globalAlpha *= 0.45;
  if (look.knit) {
    for (let y = cuff + 8; y < cuff + 420; y += 11) { ctx.beginPath(); ctx.moveTo(-50 - (y - cuff) * 0.02, y); ctx.quadraticCurveTo(0, y - 9, 50 + (y - cuff) * 0.02, y); ctx.stroke(); }
  } else {
    for (const [x, y] of [[-22, 44], [16, 74], [-8, 128], [24, 170]]) { ctx.beginPath(); ctx.moveTo(x - 18, cuff + y); ctx.quadraticCurveTo(x, cuff + y - 9, x + 20, cuff + y + 5); ctx.stroke(); }
  }
  ctx.restore();
}

function crease(ctx, [x, y], angle, half, dark, age) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.strokeStyle = dark; ctx.lineCap = 'round'; ctx.globalAlpha *= 0.4 + 0.3 * age; ctx.lineWidth = 1.5;
  for (const dy of age > 0.4 ? [-3.5, 0, 3.5] : [0]) { ctx.beginPath(); ctx.moveTo(-half * 0.7, dy); ctx.quadraticCurveTo(0, dy - 2.5, half * 0.7, dy); ctx.stroke(); }
  ctx.restore();
}

function knuckle(ctx, [x, y], wide, dark, age) {
  ctx.save();
  ctx.strokeStyle = dark; ctx.globalAlpha *= 0.28 + 0.3 * age; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y + 4, wide * 0.36, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  if (age > 0.4) { ctx.globalAlpha *= 0.7; ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x * 0.55, 34); ctx.stroke(); }
  ctx.restore();
}

function drawNail(ctx, j, f, nail, edge, look) {
  ctx.save();
  ctx.translate(...j.tip); ctx.rotate(j.angle);
  const w = f.wide * 0.52, h = f.wide * 0.56;
  ctx.beginPath(); ctx.roundRect(-w / 2, -f.wide * 0.38, w, h, w * 0.46);
  ctx.fillStyle = nail; ctx.globalAlpha *= 0.85; ctx.fill();
  if (look.grime) { ctx.strokeStyle = look.grime; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.restore();
}

// Приметы: кольца, пятна, мука, масло, пластырь
function marks(ctx, look, J, hand) {
  const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const [finger, color] of look.rings ?? []) {
    const j = J[finger], f = FINGERS[finger], [x, y] = between(j.base, j.mid, 0.55);
    ctx.save(); ctx.translate(x, y); ctx.rotate(j.angle);
    ctx.fillStyle = '#6b4a12'; ctx.beginPath(); ctx.roundRect(-f.wide / 2 - 2, -5, f.wide + 4, 10, 4); ctx.fill();
    ctx.fillStyle = '#e8bd4a'; ctx.beginPath(); ctx.roundRect(-f.wide / 2 - 1, -4, f.wide + 2, 7, 3); ctx.fill();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, -1, 5.4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(-1.6, -2.8, 1.6, 0, 7); ctx.fill();
    ctx.restore();
  }
  for (const [x, y, r] of look.spots ?? []) { ctx.fillStyle = look.dark; ctx.save(); ctx.globalAlpha *= 0.32; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0.4, 0, 7); ctx.fill(); ctx.restore(); }
  for (const [x, y, r] of look.oil ?? []) { ctx.fillStyle = look.grime; ctx.save(); ctx.globalAlpha *= 0.4; ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.7, -0.6, 0, 7); ctx.fill(); ctx.restore(); }
  if (look.plaster !== undefined) {
    const j = J[look.plaster], f = FINGERS[look.plaster], [x, y] = between(j.mid, j.tip, 0.25);
    ctx.save(); ctx.translate(x, y); ctx.rotate(j.angle + 0.12);
    ctx.fillStyle = '#f0d9b8'; ctx.strokeStyle = 'rgba(90,50,30,.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(-f.wide / 2 - 1.5, -6, f.wide + 3, 12, 3); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  const flour = hand.flour ?? look.flour ?? 0;
  if (flour > 0.02) {
    ctx.fillStyle = '#fffaf0';
    for (let i = 1; i < 5; i += 1) {
      const j = J[i], f = FINGERS[i];
      for (let k = 0; k < 9; k += 1) {
        const t = 0.35 + 0.65 * ((k * 0.618) % 1), [x, y] = between(j.base, j.tip, t), s = ((k * 7 + i * 13) % 10) / 10 - 0.5;
        ctx.save(); ctx.globalAlpha *= flour * (0.25 + 0.5 * ((k * 3 + i) % 4) / 4); ctx.beginPath(); ctx.arc(x + s * f.wide * 0.7, y + s * 5, 1.4 + ((k + i) % 3), 0, 7); ctx.fill(); ctx.restore();
      }
    }
  }
  const water = hand.wet ?? 0;
  if (water > 0.05) {
    ctx.fillStyle = 'rgba(235,248,255,.9)';
    for (const i of [1, 2]) {
      const j = J[i], f = FINGERS[i];
      for (const [t, s, r] of [[0.96, -0.2, 3.2], [0.8, 0.22, 2.4], [0.62, -0.12, 1.9]]) {
        const [x, y] = between(j.base, j.tip, t);
        ctx.save(); ctx.globalAlpha *= Math.min(1, water * 1.2); ctx.beginPath(); ctx.ellipse(x + s * f.wide, y, r * 0.8, r, 0, 0, 7); ctx.fill(); ctx.restore();
      }
    }
  }
}

const SKIN = {
  warm: { skin: '#e2ab80', line: '#6d3b24', light: '#fbd9b4', dark: '#a7623d', nail: '#f6cfb4' },
  old: { skin: '#d3a07a', line: '#5c3523', light: '#f0cda6', dark: '#8f5a3c', nail: '#e6c4a4' },
  tan: { skin: '#c98e62', line: '#532e1c', light: '#eec092', dark: '#8a5232', nail: '#e4b590' },
  fair: { skin: '#f0c3a0', line: '#7a4530', light: '#fff0dc', dark: '#bd7c5a', nail: '#fbdcca' },
};

export const LOOKS = {
  // Утром рукав ещё закрывал запястье, к вечеру ребёнок из него вырос
  kid: { ...SKIN.fair, cloth: '#e7b52c', clothLine: '#8b6309', knit: true, cuffAt: 122 },
  you: { ...SKIN.warm, cloth: '#3f5a78', clothLine: '#1f3046', cuff: '#4e6d90' },
  master: {
    ...SKIN.old, cloth: '#ece4d4', clothLine: '#8d8370', cuff: '#f8f2e6', cuffAt: 104, age: 1, flour: 0.8,
    spots: [[14, 6, 5], [-12, 22, 4], [22, 28, 3.4], [2, -14, 3], [-22, -4, 3.6]],
  },
  mechanic: { ...SKIN.tan, cloth: '#55606b', clothLine: '#262d34', cuff: '#6d7985', age: 0.35, grime: '#2b2320', oil: [[-16, 6, 9], [14, 26, 7], [20, -16, 6], [-6, -28, 5]], plaster: 2 },
  violinist: { ...SKIN.fair, cloth: '#1d1d26', clothLine: '#08080c', cuff: '#fbfbf7', cuffAt: 108 },
  grandma: { ...SKIN.old, cloth: '#8d2f3e', clothLine: '#4b1420', knit: true, age: 1, rings: [[3, '#c2203a'], [4, '#2e8b78']], spots: [[8, 10, 4], [-14, 16, 3.5], [24, 4, 3]] },
  driver: { ...SKIN.tan, cloth: '#d9822b', clothLine: '#7a4210', cuff: '#f1e7d2', age: 0.3 },
  student: { ...SKIN.warm, cloth: '#4d8a6a', clothLine: '#234434', cuff: '#e9efe6', plaster: 1 },
  child: { ...SKIN.fair, cloth: '#e7b52c', clothLine: '#8b6309', knit: true, cuffAt: 96 },
};

// Рука игрока стареет за день: age 0 утром, 1 вечером. sleeve 1: белый рукав, как у мастера.
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixHex = (a, b, t) => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const aged = new Map();
export function agedYou(age, sleeve) {
  const step = Math.round(age * 20) / 20, key = `${step}|${sleeve}`;
  if (aged.has(key)) return aged.get(key);
  const look = { ...LOOKS.you, ...(sleeve ? { cloth: LOOKS.master.cloth, clothLine: LOOKS.master.clothLine, cuff: LOOKS.master.cuff, cuffAt: LOOKS.master.cuffAt } : {}) };
  for (const part of ['skin', 'line', 'light', 'dark', 'nail']) look[part] = mixHex(SKIN.warm[part], SKIN.old[part], step);
  look.age = step;
  look.spots = LOOKS.master.spots.slice(0, Math.floor(step * 5.01));
  if (step >= 0.3 && step < 0.7) look.plaster = 1;
  aged.set(key, look);
  return look;
}

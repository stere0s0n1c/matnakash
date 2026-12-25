// Собирает кадр: улица, стол, тесто, руки, свет.
import { WIDTH, HEIGHT } from '../core/dough.js';
import { STAGE, BOARD, WATER, TEA, OVEN } from '../core/world.js';
import { Painter } from './bread.js';
import { drawHand, handShadow, LOOKS, POSES, blend, count, agedYou } from './hands.js';
import { drawGood, drawBrush, breadSprites, drawBread } from './things.js';
import { Room, WINDOW, SIDE, mouth } from './room.js';
import { flourWord } from './things.js';
import { lightAt, rgb } from './light.js';

const SHADOW = 0.2; // тени рисуются мелко и растягиваются, отсюда мягкий край

export class View {
  constructor(canvas, word) {
    this.word = word;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.painter = new Painter();
    this.painter2 = new Painter();
    this.shadows = document.createElement('canvas');
    this.fresh();
    this.resize();
  }

  // Новая игра: ни пыли, ни старых поз
  fresh() { this.dust = []; this.rings = []; this.strings = []; this.poses = new WeakMap(); this.stale = true; this.hintOn = 0; this.hintAt = null; }

  // Пыль, капли и крошки живут по времени игры, а рисуются сколько получится
  age(dt) {
    this.dust = this.dust.filter((p) => p.t < p.life);
    for (const p of this.dust) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'flour') { const k = Math.exp(-dt * 3.7); p.vx *= k; p.vy *= k; } else p.vy += 620 * dt;
    }
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.fit = Math.min(w / STAGE.width, h / STAGE.height);
    this.left = (w - STAGE.width * this.fit) / 2; this.top = (h - STAGE.height * this.fit) / 2;
    this.scale = this.fit * dpr; this.dpr = dpr;
    const sharp = Math.min(2, Math.max(0.75, Math.ceil(this.scale * 4) / 4));
    const rise = Math.min(640, Math.ceil(this.top / this.fit / 40) * 40);
    if (this.room?.sharp !== sharp || this.room.rise !== rise) { this.room = new Room(sharp, rise); this.room.sharp = sharp; }
    this.shadows.width = Math.ceil((STAGE.width + SIDE * 2) * SHADOW); this.shadows.height = Math.ceil((STAGE.height + 200) * SHADOW);
    this.stale = true;
  }

  toStage(clientX, clientY) { return { x: (clientX - this.left) / this.fit, y: (clientY - this.top) / this.fit }; }

  // Поза меняется плавно, дрожь и рукав зависят от того, где у человека плечо
  prepare(hand, w, shoulder) {
    let target = typeof hand.pose === 'number' ? count(hand.pose) : POSES[hand.pose];
    if (hand.tap != null) target = target.map((p, i) => (i === hand.tap + 1 ? [p[0] * 0.72, p[1]] : p));
    const now = blend(this.poses.get(hand) ?? target, target, 1 - Math.exp(-w.dt / 0.07));
    this.poses.set(hand, now);
    const shake = hand.shake ?? 0;
    return {
      ...hand, source: hand, pose: now, look: hand.look === 'you' ? agedYou(w.age, w.sleeve) : LOOKS[hand.look],
      x: hand.x + Math.sin(w.t * 41) * 2.6 * shake + Math.sin(w.t * 27 + 1) * 1.6 * shake, y: hand.y + Math.cos(w.t * 37) * 2.4 * shake,
      angle: hand.angle || Math.atan2(hand.x - shoulder.x, shoulder.y - hand.y) * 0.8,
      size: hand.size * (1 + 0.05 * hand.lift),
    };
  }

  draw(w) {
    const { ctx, room } = this;
    const light = lightAt(w.day);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1b100c'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const { x: cx, y: cy, zoom } = w.camera, z = this.scale * zoom;
    ctx.setTransform(z, 0, 0, z, this.left * this.dpr + this.scale * (STAGE.width / 2 - cx * zoom), this.top * this.dpr + this.scale * (STAGE.height / 2 - cy * zoom));

    ctx.drawImage(room.wall, -SIDE, -room.rise, room.width, 262 + room.rise);
    room.street(ctx, w, light);
    room.frame(ctx);
    this.lamp(w, light);
    ctx.drawImage(room.table, -SIDE, 0, room.width, STAGE.height + room.drop);
    room.frame(ctx);
    room.shelf(ctx);
    room.fire(ctx, w, w.heat ?? 1);
    this.flourTitle(w);
    this.water(w);
    this.loaf(w, light);
    for (const good of w.goods) drawGood(ctx, good, w.t);
    for (const b of w.breads) breadSprites(b, this.painter2, light);
    const breads = (...places) => { for (const b of w.breads) if (places.includes(b.place)) drawBread(ctx, b); };
    ctx.save(); mouth(ctx); ctx.clip(); breads('oven'); ctx.restore();
    breads('shelf', 'sill', 'board', 'half');
    this.hum(w);

    const mine = this.prepare(w.hand, w, { x: 800, y: 1120 });
    const master = this.prepare(w.master, w, { x: 1010, y: 1160 });
    const kid = w.kid && this.prepare(w.kid, w, { x: 420, y: 1080 });
    const guests = w.guests.map((g) => this.prepare(g, w, { x: g.x, y: -900 }));
    this.shade([...guests, mine, master, ...(kid ? [kid] : [])]);
    // Гость виден только в окне и над подоконником, за стеной его нет
    ctx.save(); ctx.beginPath(); ctx.rect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h); ctx.rect(-SIDE, WINDOW.y + WINDOW.h - 2, room.width, 900); ctx.clip();
    breads('gone');
    for (const h of guests) this.hand(w, h);
    ctx.restore();
    breads('air');
    if (kid) this.hand(w, kid);
    this.hand(w, mine);
    if (w.master.shown) this.hand(w, master);
    this.steam(w);
    this.particles();
    this.veil(w, light);
    this.hint(w);
  }

  shade(hands) {
    const s = this.shadows.getContext('2d');
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, this.shadows.width, this.shadows.height);
    s.setTransform(SHADOW, 0, 0, SHADOW, SIDE * SHADOW, 0);
    for (const h of hands) handShadow(s, h);
    this.ctx.save(); this.ctx.globalAlpha = 0.34; this.ctx.beginPath(); this.ctx.rect(-SIDE, 214, this.room.width, 1000); this.ctx.clip();
    this.ctx.drawImage(this.shadows, -SIDE, 0, this.shadows.width / SHADOW, this.shadows.height / SHADOW);
    this.ctx.restore();
  }

  loaf(w, light) {
    const { ctx } = this, { loaf } = w;
    const key = `${Math.round(w.day * 60)}|${Math.round(loaf.bake * 80)}`;
    const box = w.dough.takeDirty();
    if (this.stale || key !== this.lookKey) { this.painter.paint(w.dough, { ...light, bake: loaf.bake }); this.lookKey = key; this.stale = false; } else if (box) this.painter.paint(w.dough, { ...light, bake: loaf.bake }, box);
    if (loaf.alpha <= 0) return;
    ctx.save();
    ctx.translate(loaf.x, loaf.y); ctx.rotate(loaf.turn);
    ctx.scale(loaf.scale * (1 + 0.035 * loaf.squash), loaf.scale * (1 - 0.03 * loaf.squash));
    ctx.globalAlpha = loaf.alpha; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.painter.canvas, -WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT);
    ctx.restore();
  }

  // Кисть лежит в пальцах, поэтому рисуется раньше руки
  hand(w, h) {
    if (w.brush === h.source) { this.ctx.save(); this.ctx.translate(h.x, h.y); this.ctx.rotate(h.angle); this.ctx.scale(h.size, h.size); this.ctx.translate(2, -26); this.ctx.rotate(Math.PI - 0.12); drawBrush(this.ctx); this.ctx.restore(); }
    drawHand(this.ctx, h);
  }

  // Название написано мукой на доске, пока на него не упало тесто
  flourTitle(w) {
    if (w.flour <= 0) return;
    if (!this.title) this.title = flourWord('Մատնաքաշ', this.word);
    this.ctx.save(); this.ctx.globalAlpha = w.flour * (0.55 + 0.45 * w.lamp);
    this.ctx.drawImage(this.title, BOARD.x - 290, BOARD.y - 130, 580, 260);
    this.ctx.restore();
  }

  // Борозда звучит и дрожит, как струна
  hum(w) {
    const { ctx } = this;
    this.strings = this.strings.filter((s) => w.t - s.t < 1.1 && s.bread.place !== 'gone');
    for (const { line, bread, t } of this.strings) {
      const a = 1 - (w.t - t) / 1.1, long = line.length - 1;
      ctx.save(); ctx.translate(bread.x, bread.y); ctx.scale(bread.scale, bread.scale); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [width, alpha] of [[17, 0.22], [6, 0.9]]) {
        ctx.strokeStyle = `rgba(255,240,196,${alpha * a})`; ctx.lineWidth = width; ctx.beginPath();
        line.forEach((p, i) => { const sway = Math.sin((i / long) * Math.PI) * Math.sin(w.t * 74) * 9 * a * a; ctx[i ? 'lineTo' : 'moveTo'](p.x - WIDTH / 2, p.y - HEIGHT / 2 + sway); });
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  steam(w) {
    const { ctx } = this;
    for (const b of w.breads) {
      if (!b.steam || b.place === 'gone') continue;
      b.steam = Math.max(0, b.steam - w.dt / 7);
      const s = b.scale;
      for (let i = 0; i < 5; i += 1) {
        const p = (w.t * 0.42 + i * 0.21) % 1, a = Math.min(1, b.steam) * Math.sin(p * Math.PI) * 0.2, r = (22 + 46 * p) * (0.5 + 0.6 * s);
        const x = b.x + (i - 2) * 62 * s + Math.sin(w.t * 1.6 + i * 2) * 11, y = b.y - 20 * s - p * 74, g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(255,250,240,${a})`); g.addColorStop(1, 'rgba(255,250,240,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    // Дым, если передержал
    for (const b of w.breads) if (b.place === 'oven' && b.bake > 1.06) for (let i = 0; i < 5; i += 1) { const p = (w.t * 0.5 + i * 0.2) % 1, x = OVEN.x - 30 + Math.sin(w.t + i * 2) * 22, y = OVEN.y - 60 - p * 190, r = 20 + 60 * p, a = Math.min(1, (b.bake - 1.06) * 5) * Math.sin(p * Math.PI) * 0.4, g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(60,48,44,${a})`); g.addColorStop(1, 'rgba(60,48,44,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  }

  lamp(w, light) {
    const { ctx } = this, x = 250, y = 96;
    ctx.strokeStyle = '#1a1210'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x, y - 22); ctx.stroke();
    ctx.fillStyle = '#33524a'; ctx.beginPath(); ctx.moveTo(x - 16, y - 26); ctx.lineTo(x + 16, y - 26); ctx.lineTo(x + 52, y + 12); ctx.lineTo(x - 52, y + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22382f'; ctx.fillRect(x - 54, y + 10, 108, 6);
    ctx.fillStyle = rgb([255, 236, 190], 0.2 + 0.8 * light.lamp * w.lamp); ctx.beginPath(); ctx.arc(x, y + 18, 13, 0, 7); ctx.fill();
  }

  water(w) {
    const { ctx } = this;
    const pulse = w.thirst ?? 0, beat = 0.5 + 0.5 * Math.sin(w.t * 6);
    const ring = (x, y, rx, ry, a, color = '190,226,255') => { ctx.strokeStyle = `rgba(${color},${a})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.stroke(); };
    this.rings = this.rings.filter((r) => w.t - r.t < 1);
    ctx.save(); ctx.beginPath(); ctx.ellipse(WATER.x, WATER.y, WATER.r * 1.05, WATER.r * 0.88, 0, 0, 7); ctx.clip();
    for (const r of this.rings) { const a = (w.t - r.t); ctx.strokeStyle = `rgba(240,250,255,${0.6 * (1 - a)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(r.x, r.y, 10 + a * 62, 8 + a * 50, 0, 0, 7); ctx.stroke(); }
    const g = 0.18 + pulse * (0.4 + 0.3 * Math.sin(w.t * 6));
    ctx.strokeStyle = `rgba(255,255,255,${g})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(WATER.x - 6, WATER.y - 8, 34 + Math.sin(w.t * 1.3) * 2, 25, 0, Math.PI * 1.05, Math.PI * 1.5); ctx.stroke();
    ctx.restore();
    if (pulse > 0) ring(WATER.x, WATER.y, WATER.r * 1.36, WATER.r * 1.17, 0.55 * pulse * beat);
    if (w.call === 'tea') ring(TEA.x, TEA.y, TEA.r * 1.38, TEA.r * 1.2, 0.25 + 0.6 * beat, '255,206,140');
    if (w.call === 'loaf' && !w.held) ring(BOARD.x, BOARD.y, 226, 138, 0.15 + 0.5 * beat, '255,226,170');
    if (w.call === 'oven' && !w.held && w.breads.some((b) => b.place === 'oven' && b.bake > 0.75)) { ctx.strokeStyle = `rgba(255,206,130,${0.2 + 0.6 * beat})`; ctx.lineWidth = 6; mouth(ctx, 14); ctx.stroke(); }
    // Кисточка в чае
    ctx.save(); ctx.translate(TEA.x + 16, TEA.y - 8); ctx.rotate(0.7);
    if (!w.brush) { ctx.rotate(w.call === 'tea' ? 0.08 * Math.sin(w.t * 9) : 0); drawBrush(ctx); }
    ctx.restore();
  }

  feel(event, w) {
    const rnd = (a, b) => a + (b - a) * Math.random();
    const puff = (x, y, many, spread) => { for (let i = 0; i < many; i += 1) { const a = rnd(0, 7), v = rnd(20, spread); this.dust.push({ x: x + Math.cos(a) * rnd(60, 215), y: y + Math.sin(a) * rnd(30, 125), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, t: 0, life: rnd(0.5, 1.2), r: rnd(6, 20), kind: 'flour' }); } };
    if (event.type === 'flour') puff(event.x, event.y, event.many, 90);
    if (event.type === 'splash') { this.rings.push({ x: event.x, y: event.y, t: w.t }, { x: event.x + 8, y: event.y + 5, t: w.t + 0.12 }); this.drops(event.x, event.y, 9); }
    if (event.type === 'drip') this.drops(event.x, event.y, 5);
    if (event.type === 'string' && event.bread) this.strings.push({ line: event.line, bread: event.bread, t: w.t });
    if (event.type === 'tear') for (let i = 0; i < 6; i += 1) this.dust.push({ x: event.x, y: event.y, vx: rnd(-70, 70), vy: rnd(-70, 40), t: 0, life: rnd(0.3, 0.6), r: rnd(1.5, 4), kind: 'crumb' });
  }

  drops(x, y, n) { for (let i = 0; i < n; i += 1) this.dust.push({ x, y, vx: (Math.random() - 0.5) * 190, vy: -60 - Math.random() * 130, t: 0, life: 0.5 + Math.random() * 0.25, r: 1.6 + Math.random() * 2.2, kind: 'drop' }); }

  particles() {
    const { ctx } = this;
    for (const p of this.dust) {
      const a = Math.max(0, 1 - p.t / p.life);
      if (p.kind === 'flour') { const r = p.r * (1 + p.t * 1.6), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, `rgba(255,250,238,${0.3 * a})`); g.addColorStop(1, 'rgba(255,250,238,0)'); ctx.fillStyle = g; ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2); } else {
        ctx.fillStyle = p.kind === 'drop' ? `rgba(226,244,255,${0.9 * a})` : `rgba(250,236,210,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      }
    }
  }

  // Свет комнаты: тёплый круг над столом, тёмные углы, зарево печи и лампы
  veil(w, light) {
    const { ctx, room } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const night = Math.max(0, light.lamp - 0.2) / 0.8, off = night * (1 - w.lamp), lamp = light.lamp * w.lamp;
    const dim = (c, k) => c.map((v, i) => v * (1 - off * [k, k * 0.92, k * 0.72][i]));
    // Когда смотрим на полку, свет сдвигается туда же
    const look = Math.min(1, (w.camera.zoom - 1) / 1.2), cx = BOARD.x - 60 + (w.camera.x - BOARD.x + 60) * look, cy = BOARD.y - 60 + (w.camera.y - BOARD.y + 60) * look;
    const g = ctx.createRadialGradient(cx, cy, 170, cx + 60 * (1 - look), cy + 40 * (1 - look), 860);
    g.addColorStop(0, rgb(dim(light.veil, 0.72))); g.addColorStop(1, rgb(dim(light.edge, 0.55)));
    ctx.fillStyle = g; ctx.fillRect(-SIDE, -200 - room.rise, room.width, STAGE.height + 600 + room.rise * 2);
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, color, a) => { if (a <= 0.01) return; const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgb(color, a)); q.addColorStop(1, rgb(color, 0)); ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    glow(250, 116, 330, [255, 190, 104], 0.3 * lamp);
    glow(250, 114, 60, [255, 226, 170], 0.5 * lamp);
    glow(OVEN.x, OVEN.y + 40, 340, [255, 120, 44], (0.16 + 0.03 * Math.sin(w.t * 7)) * (w.heat ?? 1) * (0.7 + 0.5 * light.lamp + 0.9 * off));
    // Утренний луч из окна ложится на полку
    if (look > 0 && w.day > 2.2) {
      const a = look * Math.min(1, (w.day - 2.2) / 0.4), beam = ctx.createLinearGradient(700, 0, 1290, 0);
      beam.addColorStop(0, `rgba(255,186,110,${0.34 * a})`); beam.addColorStop(1, 'rgba(255,170,90,0.05)');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(860, 30); ctx.lineTo(1300, -30); ctx.lineTo(1300, 190); ctx.lineTo(860, 214); ctx.closePath(); ctx.fill();
      glow(724, 158, 240, [255, 176, 96], 0.5 * a);
    }
    ctx.restore();
  }

  // Единственная подсказка: мышь, у которой надо зажать кнопку
  hint(w) {
    this.hintOn = (this.hintOn ?? 0) + ((w.hint ? 1 : 0) - (this.hintOn ?? 0)) * (1 - Math.exp(-w.dt / 0.12));
    if (this.hintOn < 0.02) return;
    if (w.hint) this.hintAt = w.hintAt ?? null;
    const { ctx } = this, x = this.hintAt?.x ?? w.hand.x + 96, y = this.hintAt?.y ?? w.hand.y - 96, blink = 0.5 + 0.5 * Math.sin(w.t * 5);
    ctx.save(); ctx.globalAlpha = this.hintOn; ctx.translate(x, y + (w.hint === 'press' ? blink * 5 : 0));
    ctx.fillStyle = 'rgba(28,16,10,.62)'; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6e4'; ctx.beginPath(); ctx.roundRect(-18, -27, 36, 54, 18); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.roundRect(-18, -27, 36, 54, 18); ctx.clip();
    ctx.fillStyle = `rgba(232,120,44,${w.hint === 'release' ? 1 - blink : 0.35 + 0.65 * blink})`; ctx.fillRect(-18, -27, 18, 24); ctx.restore();
    ctx.strokeStyle = '#4a2b1a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(0, -3); ctx.moveTo(-18, -3); ctx.lineTo(18, -3); ctx.stroke();
    ctx.restore();
  }
}

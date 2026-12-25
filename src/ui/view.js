// Собирает кадр: улица, стол, тесто, руки, свет.
import { WIDTH, HEIGHT } from '../core/dough.js';
import { STAGE, BOARD, WATER, TEA, OVEN } from '../core/world.js';
import { Painter } from './bread.js';
import { drawHand, handShadow, LOOKS, POSES, blend, count } from './hands.js';
import { Room, WINDOW, SHELF, SIDE, mouth } from './room.js';
import { lightAt, rgb } from './light.js';

const SHADOW = 0.2; // тени рисуются мелко и растягиваются, отсюда мягкий край

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.painter = new Painter();
    this.shadows = document.createElement('canvas');
    this.dust = [];
    this.rings = [];
    this.poses = new WeakMap();
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.fit = Math.min(w / STAGE.width, h / STAGE.height);
    this.left = (w - STAGE.width * this.fit) / 2; this.top = (h - STAGE.height * this.fit) / 2;
    this.scale = this.fit * dpr; this.dpr = dpr;
    const sharp = Math.min(2, Math.max(0.75, Math.ceil(this.scale * 4) / 4));
    if (this.room?.sharp !== sharp) { this.room = new Room(sharp); this.room.sharp = sharp; }
    this.shadows.width = Math.ceil((STAGE.width + SIDE * 2) * SHADOW); this.shadows.height = Math.ceil((STAGE.height + 200) * SHADOW);
    this.stale = true;
  }

  toStage(clientX, clientY) { return { x: (clientX - this.left) / this.fit, y: (clientY - this.top) / this.fit }; }

  // Поза меняется плавно, дрожь и рукав зависят от того, где у человека плечо
  prepare(hand, w, shoulder) {
    const target = typeof hand.pose === 'string' ? POSES[hand.pose] : typeof hand.pose === 'number' ? count(hand.pose) : hand.pose;
    const now = blend(this.poses.get(hand) ?? target, target, 1 - Math.exp(-w.dt / 0.07));
    this.poses.set(hand, now);
    const shake = hand.shake ?? 0;
    return {
      ...hand, pose: now, look: LOOKS[hand.look],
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
    ctx.setTransform(this.scale, 0, 0, this.scale, this.left * this.dpr, this.top * this.dpr);

    ctx.drawImage(room.wall, -SIDE, 0, room.width, 262);
    room.street(ctx, w, light);
    room.frame(ctx);
    this.lamp(w, light);
    ctx.drawImage(room.table, -SIDE, 0, room.width, STAGE.height + 200);
    room.frame(ctx);
    room.shelf(ctx);
    this.shelfBreads(w);
    room.fire(ctx, w, w.heat ?? 1);
    this.water(w);
    this.loaf(w, light);

    const mine = this.prepare(w.hand, w, { x: 800, y: 1120 });
    const master = this.prepare(w.master, w, { x: 1010, y: 1160 });
    const guests = w.guests.map((g) => this.prepare(g, w, { x: g.x, y: -900 }));
    const hands = [...guests, mine, master];
    this.shade(hands);
    for (const h of guests) { ctx.save(); ctx.beginPath(); ctx.rect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h); ctx.rect(-SIDE, WINDOW.y + WINDOW.h - 2, room.width, 900); ctx.clip(); drawHand(ctx, h); ctx.restore(); }
    drawHand(ctx, mine);
    drawHand(ctx, master);
    this.particles(w);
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

  shelfBreads(w) {
    const { ctx } = this;
    for (const b of w.shelf) {
      if (!b.sprite) continue;
      ctx.save(); ctx.translate(SHELF.x + b.x, SHELF.y + b.y); ctx.rotate(b.turn ?? -0.06); ctx.globalAlpha = b.alpha ?? 1;
      ctx.drawImage(b.sprite, -66, -72, 132, 84); ctx.restore();
    }
  }

  lamp(w, light) {
    const { ctx } = this, x = 250, y = 96;
    ctx.strokeStyle = '#1a1210'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x, y - 22); ctx.stroke();
    ctx.fillStyle = '#33524a'; ctx.beginPath(); ctx.moveTo(x - 16, y - 26); ctx.lineTo(x + 16, y - 26); ctx.lineTo(x + 52, y + 12); ctx.lineTo(x - 52, y + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22382f'; ctx.fillRect(x - 54, y + 10, 108, 6);
    ctx.fillStyle = rgb([255, 236, 190], 0.25 + 0.75 * light.lamp); ctx.beginPath(); ctx.arc(x, y + 18, 13, 0, 7); ctx.fill();
  }

  water(w) {
    const { ctx } = this;
    const pulse = w.thirst ?? 0;
    this.rings = this.rings.filter((r) => w.t - r.t < 1);
    ctx.save(); ctx.beginPath(); ctx.ellipse(WATER.x, WATER.y, WATER.r * 1.05, WATER.r * 0.88, 0, 0, 7); ctx.clip();
    for (const r of this.rings) { const a = (w.t - r.t); ctx.strokeStyle = `rgba(240,250,255,${0.6 * (1 - a)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(r.x, r.y, 10 + a * 62, 8 + a * 50, 0, 0, 7); ctx.stroke(); }
    const g = 0.18 + pulse * (0.4 + 0.3 * Math.sin(w.t * 6));
    ctx.strokeStyle = `rgba(255,255,255,${g})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(WATER.x - 6, WATER.y - 8, 34 + Math.sin(w.t * 1.3) * 2, 25, 0, Math.PI * 1.05, Math.PI * 1.5); ctx.stroke();
    ctx.restore();
    if (pulse > 0) { ctx.strokeStyle = `rgba(190,226,255,${0.55 * pulse * (0.5 + 0.5 * Math.sin(w.t * 6))})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(WATER.x, WATER.y, WATER.r * 1.36, WATER.r * 1.17, 0, 0, 7); ctx.stroke(); }
    // Кисточка в чае
    ctx.save(); ctx.translate(TEA.x + 16, TEA.y - 8); ctx.rotate(0.7);
    if (!w.brushTaken) { ctx.fillStyle = '#6a3d1f'; ctx.beginPath(); ctx.roundRect(-6, -96, 12, 84, 5); ctx.fill(); ctx.fillStyle = '#c9b08a'; ctx.fillRect(-8, -16, 16, 8); ctx.fillStyle = '#4a2a16'; ctx.beginPath(); ctx.roundRect(-10, -9, 20, 22, 6); ctx.fill(); }
    ctx.restore();
  }

  feel(event, w) {
    const rnd = (a, b) => a + (b - a) * Math.random();
    const puff = (x, y, many, spread) => { for (let i = 0; i < many; i += 1) { const a = rnd(0, 7), v = rnd(20, spread); this.dust.push({ x: x + Math.cos(a) * rnd(60, 215), y: y + Math.sin(a) * rnd(30, 125), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, t: 0, life: rnd(0.5, 1.2), r: rnd(6, 20), kind: 'flour' }); } };
    if (event.type === 'flour') puff(event.x, event.y, event.many, 90);
    if (event.type === 'splash') { this.rings.push({ x: event.x, y: event.y, t: w.t }, { x: event.x + 8, y: event.y + 5, t: w.t + 0.12 }); this.drops(event.x, event.y, 9); }
    if (event.type === 'drip') this.drops(event.x, event.y, 5);
    if (event.type === 'tear') for (let i = 0; i < 6; i += 1) this.dust.push({ x: event.x, y: event.y, vx: rnd(-70, 70), vy: rnd(-70, 40), t: 0, life: rnd(0.3, 0.6), r: rnd(1.5, 4), kind: 'crumb' });
  }

  drops(x, y, n) { for (let i = 0; i < n; i += 1) this.dust.push({ x, y, vx: (Math.random() - 0.5) * 190, vy: -60 - Math.random() * 130, t: 0, life: 0.5 + Math.random() * 0.25, r: 1.6 + Math.random() * 2.2, kind: 'drop' }); }

  particles(w) {
    const { ctx } = this;
    this.dust = this.dust.filter((p) => p.t < p.life);
    for (const p of this.dust) {
      p.t += w.dt; p.x += p.vx * w.dt; p.y += p.vy * w.dt;
      const a = 1 - p.t / p.life;
      if (p.kind === 'flour') { p.vx *= 0.94; p.vy *= 0.94; const r = p.r * (1 + p.t * 1.6), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, `rgba(255,250,238,${0.3 * a})`); g.addColorStop(1, 'rgba(255,250,238,0)'); ctx.fillStyle = g; ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2); } else {
        p.vy += 620 * w.dt; ctx.fillStyle = p.kind === 'drop' ? `rgba(226,244,255,${0.9 * a})` : `rgba(250,236,210,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      }
    }
  }

  // Свет комнаты: тёплый круг над столом, тёмные углы, зарево печи и лампы
  veil(w, light) {
    const { ctx, room } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const g = ctx.createRadialGradient(BOARD.x - 60, BOARD.y - 60, 170, BOARD.x, BOARD.y - 20, 860);
    g.addColorStop(0, rgb(light.veil)); g.addColorStop(1, rgb(light.edge));
    ctx.fillStyle = g; ctx.fillRect(-SIDE, -200, room.width, STAGE.height + 600);
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, color, a) => { if (a <= 0.01) return; const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgb(color, a)); q.addColorStop(1, rgb(color, 0)); ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    glow(250, 116, 330, [255, 190, 104], 0.3 * light.lamp);
    glow(250, 114, 60, [255, 226, 170], 0.5 * light.lamp);
    glow(OVEN.x, OVEN.y + 40, 340, [255, 120, 44], (0.16 + 0.03 * Math.sin(w.t * 7)) * (w.heat ?? 1) * (0.5 + 0.5 * light.lamp + 0.2));
    ctx.restore();
    void mouth;
  }

  // Единственная подсказка: мышь, у которой надо зажать кнопку
  hint(w) {
    this.hintOn = (this.hintOn ?? 0) + ((w.hint ? 1 : 0) - (this.hintOn ?? 0)) * (1 - Math.exp(-w.dt / 0.12));
    if (this.hintOn < 0.02) return;
    const { ctx } = this, x = w.hand.x + 96, y = w.hand.y - 96, blink = 0.5 + 0.5 * Math.sin(w.t * 5);
    ctx.save(); ctx.globalAlpha = this.hintOn; ctx.translate(x, y + (w.hint === 'press' ? blink * 5 : 0));
    ctx.fillStyle = 'rgba(28,16,10,.62)'; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6e4'; ctx.beginPath(); ctx.roundRect(-18, -27, 36, 54, 18); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.roundRect(-18, -27, 36, 54, 18); ctx.clip();
    ctx.fillStyle = `rgba(232,120,44,${w.hint === 'release' ? 1 - blink : 0.35 + 0.65 * blink})`; ctx.fillRect(-18, -27, 18, 24); ctx.restore();
    ctx.strokeStyle = '#4a2b1a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(0, -3); ctx.moveTo(-18, -3); ctx.lineTo(18, -3); ctx.stroke();
    ctx.restore();
  }
}

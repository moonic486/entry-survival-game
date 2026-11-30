// Small effects that sell the actions: chips of wood and stone, sparks and smoke from a fire,
// fireflies that only come out at night, blood when a wolf bites, and the floating "+1 wood" text.
// Particles are drawn in world space, after the darkness pass, so a spark still glows at midnight.
import { makeRng } from './random.js';

export class Particles {
  constructor(seed = 5) {
    this.list = [];
    this.rng = makeRng(seed);
    this.max = 460;
  }

  reset() {
    this.list.length = 0;
  }

  add(particle) {
    if (this.list.length >= this.max) this.list.shift();
    particle.maxLife = particle.life;
    this.list.push(particle);
  }

  burst(x, y, color, count = 8, options = {}) {
    for (let i = 0; i < count; i += 1) {
      const angle = options.angle ?? this.rng() * Math.PI * 2;
      const spread = options.spread ?? Math.PI * 2;
      const speed = (options.speed ?? 90) * (0.4 + this.rng() * 0.8);
      const a = angle + (this.rng() - 0.5) * spread;
      this.add({
        type: options.type ?? 'chip',
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - (options.lift ?? 40),
        gravity: options.gravity ?? 260,
        drag: options.drag ?? 1.5,
        size: (options.size ?? 3) * (0.6 + this.rng() * 0.8),
        color,
        life: (options.life ?? 0.65) * (0.6 + this.rng() * 0.8),
      });
    }
  }

  text(x, y, label, color = '#f1e3c6', size = 17) {
    this.add({ type: 'text', x, y, vx: 0, vy: -34, gravity: -8, drag: 1.2, size, color, label, life: 1.25 });
  }

  ember(x, y) {
    this.add({
      type: 'ember',
      x: x + (this.rng() - 0.5) * 22,
      y: y - 6,
      vx: (this.rng() - 0.5) * 16,
      vy: -30 - this.rng() * 46,
      gravity: -12,
      drag: 0.6,
      size: 1.4 + this.rng() * 2,
      color: this.rng() > 0.5 ? '#ffb45c' : '#ff7a2f',
      life: 1.1 + this.rng() * 1.4,
    });
  }

  smoke(x, y) {
    this.add({
      type: 'smoke',
      x: x + (this.rng() - 0.5) * 12,
      y: y - 18,
      vx: (this.rng() - 0.5) * 10,
      vy: -16 - this.rng() * 12,
      gravity: -2,
      drag: 0.4,
      size: 5 + this.rng() * 5,
      color: 'rgba(210,205,196,0.4)',
      life: 1.8 + this.rng() * 1.4,
    });
  }

  firefly(x, y) {
    this.add({
      type: 'firefly',
      x,
      y,
      vx: (this.rng() - 0.5) * 24,
      vy: (this.rng() - 0.5) * 18,
      gravity: 0,
      drag: 0.2,
      size: 1.6 + this.rng() * 1.8,
      color: '#e9f59a',
      life: 3 + this.rng() * 4,
      phase: this.rng() * Math.PI * 2,
      homeX: x,
      homeY: y,
    });
  }

  update(dt) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      if (p.type === 'firefly') {
        p.phase += dt * 1.7;
        p.vx += Math.sin(p.phase * 1.3) * 26 * dt;
        p.vy += Math.cos(p.phase) * 22 * dt;
        p.vx += (p.homeX - p.x) * 0.006;
        p.vy += (p.homeY - p.y) * 0.006;
        p.vx *= 0.98;
        p.vy *= 0.98;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'smoke') p.size += dt * 9;
    }
  }
}

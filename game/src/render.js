// The renderer: it bakes the island's terrain once, draws everything standing on it in depth
// order, then grades the frame for the hour (dusk warmth, night blue) and punches the firelight out
// of the dark. Every shape here is drawn with the canvas API: there are no images in this game.
import { COLORS, CAMPFIRE, TILE, WOLF } from './config.js';
import { clamp, hash2, lerp } from './random.js';

export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.viewW = 1280;
    this.viewH = 800;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.zoom = 1;
  }

  resize(width, height) {
    this.viewW = width;
    this.viewH = height;
  }

  snapTo(x, y) {
    this.x = x;
    this.y = y;
  }

  follow(target, dt, world) {
    const desiredX = target.x + (target.lastMoveX ?? 0) * 34;
    const desiredY = target.y + (target.lastMoveY ?? 0) * 34 - 16;
    const k = 1 - Math.pow(0.0008, dt);
    this.x = lerp(this.x, desiredX, k);
    this.y = lerp(this.y, desiredY, k);
    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    const maxX = world.cols * TILE;
    const maxY = world.rows * TILE;
    this.x = clamp(this.x, Math.min(halfW, maxX / 2), Math.max(maxX - halfW, maxX / 2));
    this.y = clamp(this.y, Math.min(halfH, maxY / 2), Math.max(maxY - halfH, maxY / 2));
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.4);
      this.shakeX = (Math.random() - 0.5) * this.shake * 14;
      this.shakeY = (Math.random() - 0.5) * this.shake * 14;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  get left() {
    return this.x - this.viewW / 2 + this.shakeX;
  }

  get top() {
    return this.y - this.viewH / 2 + this.shakeY;
  }

  toScreen(x, y) {
    return { x: x - this.left, y: y - this.top };
  }

  toWorld(sx, sy) {
    return { x: sx + this.left, y: sy + this.top };
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = new Camera();
    this.terrain = null;
    this.terrainSeed = -1;
    this.darkCanvas = document.createElement('canvas');
    this.darkCtx = this.darkCanvas.getContext('2d');
    this.width = 1280;
    this.height = 800;
    this.dpr = 1;
    this.rain = [];
    this.fireflies = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.darkCanvas.width = Math.round(width * dpr);
    this.darkCanvas.height = Math.round(height * dpr);
    this.darkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.resize(width, height);
    if (this.rain.length === 0) {
      for (let i = 0; i < 170; i += 1) {
        this.rain.push({ x: Math.random() * width, y: Math.random() * height, len: 8 + Math.random() * 16, speed: 520 + Math.random() * 420, alpha: 0.1 + Math.random() * 0.28 });
      }
    }
  }

  /** Bake the island's ground into one offscreen canvas, once per seed. */
  bakeTerrain(world) {
    if (this.terrainSeed === world.seed && this.terrain) return;
    const canvas = document.createElement('canvas');
    canvas.width = world.cols * TILE;
    canvas.height = world.rows * TILE;
    const ctx = canvas.getContext('2d');
    for (let ty = 0; ty < world.rows; ty += 1) {
      for (let tx = 0; tx < world.cols; tx += 1) {
        const tile = world.tileAt(tx, ty);
        const x = tx * TILE;
        const y = ty * TILE;
        ctx.fillStyle = world.tileColor(tile, tx, ty);
        ctx.fillRect(x, y, TILE + 1, TILE + 1);
        const n = hash2(tx, ty, world.seed + 11);
        if (tile === 3 || tile === 4) {
          // Grass: a soft second tone and a few blades, so the ground is not a flat checker.
          ctx.fillStyle = n > 0.62 ? COLORS.grassLight : COLORS.grassAlt;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.ellipse(x + TILE * 0.5, y + TILE * 0.55, TILE * 0.42, TILE * 0.3, n * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = tile === 4 ? 'rgba(38,74,44,0.55)' : 'rgba(60,104,50,0.5)';
          ctx.lineWidth = 1.4;
          for (let i = 0; i < 4; i += 1) {
            const bx = x + 6 + hash2(tx * 5 + i, ty, 3) * (TILE - 12);
            const by = y + 8 + hash2(tx, ty * 5 + i, 4) * (TILE - 14);
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.quadraticCurveTo(bx + 2, by - 6, bx + (n > 0.5 ? 4 : -3), by - 10);
            ctx.stroke();
          }
        } else if (tile === 2) {
          ctx.fillStyle = 'rgba(255,244,214,0.5)';
          for (let i = 0; i < 6; i += 1) {
            const px = x + hash2(tx * 7 + i, ty, 8) * TILE;
            const py = y + hash2(tx, ty * 7 + i, 9) * TILE;
            ctx.fillRect(px, py, 2, 2);
          }
        } else if (tile === 5) {
          ctx.fillStyle = 'rgba(96,72,48,0.4)';
          for (let i = 0; i < 3; i += 1) {
            const px = x + hash2(tx * 3 + i, ty * 2, 12) * TILE;
            const py = y + hash2(tx, ty * 3 + i, 13) * TILE;
            ctx.beginPath();
            ctx.ellipse(px, py, 5, 3, n * 2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (tile === 6) {
          ctx.fillStyle = 'rgba(210,214,220,0.35)';
          for (let i = 0; i < 4; i += 1) {
            const px = x + hash2(tx * 9 + i, ty, 21) * TILE;
            const py = y + hash2(tx, ty * 9 + i, 22) * TILE;
            ctx.fillRect(px, py, 3 + hash2(i, tx, 5) * 4, 2);
          }
        }
        if (tile === 0) {
          ctx.strokeStyle = 'rgba(120,190,210,0.18)';
          ctx.lineWidth = 2;
          const wob = Math.sin((tx + ty) * 0.9) * 4;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + 16 + wob);
          ctx.quadraticCurveTo(x + TILE / 2, y + 10 - wob, x + TILE - 4, y + 18 + wob);
          ctx.stroke();
        }
      }
    }
    // Foam where the shallows meet the beach.
    ctx.strokeStyle = COLORS.foam;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    for (let ty = 0; ty < world.rows; ty += 1) {
      for (let tx = 0; tx < world.cols; tx += 1) {
        const tile = world.tileAt(tx, ty);
        if (tile !== 1) continue;
        if (world.tileAt(tx, ty - 1) === 2 || world.tileAt(tx, ty + 1) === 2 || world.tileAt(tx - 1, ty) === 2 || world.tileAt(tx + 1, ty) === 2) {
          ctx.beginPath();
          ctx.moveTo(tx * TILE, ty * TILE + 6);
          ctx.quadraticCurveTo(tx * TILE + TILE / 2, ty * TILE + 2, tx * TILE + TILE, ty * TILE + 6);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    this.terrain = canvas;
    this.terrainSeed = world.seed;
  }

  draw(game) {
    const ctx = this.ctx;
    const camera = this.camera;
    const { world, clock } = game;
    this.bakeTerrain(world);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(-Math.round(camera.left), -Math.round(camera.top));

    // Ground.
    ctx.drawImage(this.terrain, 0, 0);

    // Ground-level marks: the fire ring's scorch, the shelter's floor.
    for (const structure of game.structures.list) this.drawStructureBase(ctx, structure);

    // Everything that stands up, sorted back to front, with the survivor among them.
    const drawables = [];
    for (const node of world.nodes) {
      if (!this.onScreen(node.x, node.y, 90)) continue;
      drawables.push({ y: node.y, kind: 'node', ref: node });
    }
    for (const structure of game.structures.list) {
      drawables.push({ y: structure.y, kind: 'structure', ref: structure });
    }
    for (const wolf of game.threats.wolves) {
      drawables.push({ y: wolf.y, kind: 'wolf', ref: wolf });
    }
    drawables.push({ y: game.player.y, kind: 'player', ref: game.player });
    drawables.sort((a, b) => a.y - b.y);

    for (const item of drawables) {
      if (item.kind === 'node') this.drawNode(ctx, item.ref, clock, game.time);
      else if (item.kind === 'structure') this.drawStructure(ctx, item.ref, clock, game.time);
      else if (item.kind === 'wolf') this.drawWolf(ctx, item.ref, clock);
      else this.drawPlayer(ctx, item.ref, game);
    }

    if (game.buildMode) this.drawBuildGhost(ctx, game.buildMode);
    this.drawParticles(ctx, game.particles);
    ctx.restore();

    this.drawLight(game);
    this.drawThreatOverlay(game);
    this.drawWeather(game);
    this.drawVignette(ctx, clock);
    this.drawCursor(ctx, game);
  }

  onScreen(x, y, margin = 0) {
    const c = this.camera;
    return x > c.left - margin && x < c.left + c.viewW + margin && y > c.top - margin && y < c.top + c.viewH + margin;
  }

  // ---- the standing things ----

  drawNode(ctx, node, clock, time) {
    const sway = Math.sin(time * 1.4 + node.sway) * 1.6;
    const hit = node.hitTimer > 0 ? Math.sin(node.hitTimer * 60) * 2.4 : 0;
    ctx.save();
    ctx.translate(node.x + sway + hit, node.y);
    if (node.depleted) {
      ctx.globalAlpha = 0.75;
      this.drawStump(ctx, node.kind);
      ctx.restore();
      return;
    }
    ctx.scale(node.scale, node.scale);
    this.drawShadow(ctx, 0, 0, node.kind === 'tree' ? 26 : 18, node.kind === 'tree' ? 11 : 7);
    switch (node.kind) {
      case 'tree':
        this.drawTree(ctx);
        break;
      case 'rock':
        this.drawRock(ctx);
        break;
      case 'berry':
        this.drawBerryBush(ctx);
        break;
      default:
        this.drawFiber(ctx);
        break;
    }
    ctx.restore();
  }

  drawShadow(ctx, x, y, rx, ry) {
    ctx.fillStyle = 'rgba(18,32,22,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawTree(ctx) {
    ctx.fillStyle = COLORS.trunk;
    ctx.beginPath();
    ctx.roundRect(-5, -26, 10, 28, 3);
    ctx.fill();
    ctx.fillStyle = '#54381f';
    ctx.fillRect(-5, -8, 10, 6);
    const blobs = [
      [-16, -46, 20, COLORS.treeLeafDark],
      [15, -44, 19, COLORS.treeLeafDark],
      [0, -58, 24, COLORS.treeLeaf],
      [-8, -70, 16, COLORS.treeLeafLit],
      [12, -64, 13, COLORS.treeLeaf],
    ];
    for (const [bx, by, r, color] of blobs) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.arc(-12, -72, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  drawStump(ctx, kind) {
    if (kind === 'tree') {
      ctx.fillStyle = '#7a5733';
      ctx.beginPath();
      ctx.ellipse(0, -4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5e4126';
      ctx.fillRect(-6, -4, 12, 5);
    } else if (kind === 'rock') {
      ctx.fillStyle = '#7b8089';
      ctx.beginPath();
      ctx.ellipse(0, -2, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(120,140,80,0.7)';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 4, 0);
        ctx.lineTo(i * 4 + 2, -5);
        ctx.stroke();
      }
    }
  }

  drawRock(ctx) {
    ctx.fillStyle = COLORS.stoneDark;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-14, -18);
    ctx.lineTo(2, -25);
    ctx.lineTo(18, -14);
    ctx.lineTo(20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.stone;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-9, -17);
    ctx.lineTo(3, -22);
    ctx.lineTo(13, -12);
    ctx.lineTo(9, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(-7, -15);
    ctx.lineTo(2, -20);
    ctx.lineTo(7, -14);
    ctx.closePath();
    ctx.fill();
  }

  drawBerryBush(ctx) {
    ctx.fillStyle = '#3f6b3a';
    ctx.beginPath();
    ctx.ellipse(0, -14, 20, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4f8046';
    ctx.beginPath();
    ctx.ellipse(-5, -19, 13, 10, 0.3, 0, Math.PI * 2);
    ctx.fill();
    for (const [bx, by] of [[-9, -14], [4, -20], [11, -11], [-2, -9], [7, -6]]) {
      ctx.fillStyle = COLORS.berry;
      ctx.beginPath();
      ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(bx - 1, by - 1, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawFiber(ctx) {
    ctx.strokeStyle = COLORS.fiber;
    ctx.lineWidth = 2.4;
    for (let i = -4; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 3.4, 0);
      ctx.quadraticCurveTo(i * 4.6, -12, i * 7 + 3, -22 - Math.abs(i) * 1.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(220,208,150,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, -6);
    ctx.quadraticCurveTo(4, -10, 9, -18);
    ctx.stroke();
  }

  drawStructureBase(ctx, structure) {
    if (structure.kind === 'campfire') {
      ctx.fillStyle = 'rgba(46,32,20,0.4)';
      ctx.beginPath();
      ctx.ellipse(structure.x, structure.y + 4, 34, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(60,44,30,0.5)';
      ctx.beginPath();
      ctx.ellipse(structure.x, structure.y + 2, 22, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (structure.kind === 'woodpile') {
      ctx.fillStyle = 'rgba(40,30,20,0.35)';
      ctx.beginPath();
      ctx.ellipse(structure.x, structure.y + 8, 34, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    } else {
      ctx.fillStyle = 'rgba(78,62,40,0.34)';
      ctx.beginPath();
      ctx.ellipse(structure.x, structure.y + 6, 46, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,124,80,0.5)';
      ctx.lineWidth = 2;
      for (let i = -3; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(structure.x - 40, structure.y + i * 6);
        ctx.lineTo(structure.x + 40, structure.y + i * 6 + 4);
        ctx.stroke();
      }
    }
  }

  drawStructure(ctx, structure, clock, time) {
    if (structure.kind === 'woodpile') {
      // A stack of logs split this morning: the gathered half of the camp.
      ctx.save();
      ctx.translate(structure.x, structure.y);
      const log = (x, y, w, angle, color) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.fillStyle = '#7a5733';
        ctx.beginPath();
        ctx.roundRect(-w / 2, -6, w, 12, 6);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(w / 2 - 3, 0, 3.2, 5.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(60,40,22,0.55)';
        ctx.beginPath();
        ctx.ellipse(w / 2 - 3, 0, 1.5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      log(0, 6, 40, 0.04, '#b07a45');
      log(-4, -4, 38, -0.06, '#a06c3d');
      log(3, -14, 34, 0.1, '#b98a4f');
      ctx.restore();
      return;
    }
    if (structure.kind === 'campfire') {
      ctx.save();
      ctx.translate(structure.x, structure.y);
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#8b9099' : '#767c85';
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 24, Math.sin(a) * 13 + 2, 7, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#6b4a2e';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-13, 2);
      ctx.lineTo(13, -6);
      ctx.moveTo(-13, -6);
      ctx.lineTo(13, 2);
      ctx.stroke();
      ctx.lineCap = 'butt';
      if (structure.lit) {
        const flick = Math.sin(structure.flicker) * 0.5 + Math.sin(structure.flicker * 2.7) * 0.3;
        const h = 34 + flick * 9;
        const glow = ctx.createRadialGradient(0, -16, 2, 0, -16, 52);
        glow.addColorStop(0, 'rgba(255,196,110,0.55)');
        glow.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -16, 52, 0, Math.PI * 2);
        ctx.fill();
        const flame = (hgt, width, color) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(-width, -2);
          ctx.quadraticCurveTo(-width * 0.9, -hgt * 0.6, flick * 4, -hgt);
          ctx.quadraticCurveTo(width * 0.9, -hgt * 0.6, width, -2);
          ctx.quadraticCurveTo(0, 6, -width, -2);
          ctx.fill();
        };
        flame(h, 13, '#ff8a34');
        flame(h * 0.74, 9, '#ffb45c');
        flame(h * 0.44, 5, '#ffe7a8');
      } else {
        ctx.fillStyle = 'rgba(120,120,120,0.5)';
        for (let i = 0; i < 3; i += 1) {
          const t = (time * 0.6 + i * 0.3) % 1;
          ctx.beginPath();
          ctx.arc(Math.sin(time + i) * 6, -8 - t * 26, 4 + t * 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }
    // Brush shelter: a lean-to of poles and thatch.
    ctx.save();
    ctx.translate(structure.x, structure.y);
    ctx.strokeStyle = '#6b4a2e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-30, 8);
    ctx.lineTo(-22, -38);
    ctx.moveTo(30, 8);
    ctx.lineTo(22, -38);
    ctx.moveTo(-30, 8);
    ctx.lineTo(26, 4);
    ctx.stroke();
    const thatch = ctx.createLinearGradient(0, -46, 0, 12);
    thatch.addColorStop(0, '#a98b4f');
    thatch.addColorStop(1, '#7d6438');
    ctx.fillStyle = thatch;
    ctx.beginPath();
    ctx.moveTo(-36, 10);
    ctx.lineTo(-24, -44);
    ctx.lineTo(24, -44);
    ctx.lineTo(36, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(74,56,30,0.55)';
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 9, -42);
      ctx.lineTo(i * 11, 8);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(24,20,16,0.75)';
    ctx.beginPath();
    ctx.moveTo(-13, 8);
    ctx.lineTo(-9, -14);
    ctx.quadraticCurveTo(0, -20, 9, -14);
    ctx.lineTo(13, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawWolf(ctx, wolf, clock) {
    ctx.save();
    ctx.translate(wolf.x, wolf.y);
    ctx.globalAlpha = wolf.dead ? Math.max(0, wolf.fade) : 1;
    if (!wolf.dead) {
      // A low red warning ring under a wolf that has the survivor's scent.
      const danger = Math.max(0, 1 - Math.hypot(wolf.x - this.camera.x, wolf.y - this.camera.y) / 340);
      if (danger > 0.05) {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
        g.addColorStop(0, `rgba(190,50,40,${danger * 0.3})`);
        g.addColorStop(1, 'rgba(190,50,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, 34, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.drawShadow(ctx, 0, 0, 22, 8);
    const run = wolf.state === 'charge' || wolf.state === 'flee';
    const legPhase = Math.sin(wolf.anim * (run ? 18 : 9)) * (run ? 5 : 2.5);
    const body = wolf.hitFlash > 0 ? '#c8b6a2' : wolf.state === 'windup' ? '#41414d' : '#50505c';
    ctx.save();
    ctx.scale(1.2, 1.2);
    if (wolf.dead) {
      ctx.rotate(Math.PI / 2.2);
      ctx.globalAlpha = Math.max(0, wolf.fade) * 0.85;
    }
    // Legs.
    ctx.strokeStyle = '#33333c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const [lx, dir] of [[-12, 1], [-8, -1], [10, -1], [14, 1]]) {
      ctx.beginPath();
      ctx.moveTo(lx, -14);
      ctx.lineTo(lx + legPhase * dir, 2);
      ctx.stroke();
    }
    // Tail.
    ctx.beginPath();
    ctx.moveTo(-18, -20);
    ctx.quadraticCurveTo(-30, -24 + Math.sin(wolf.anim * 5) * 3, -34, -32);
    ctx.stroke();
    // Body.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(-1, -20, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    const headX = wolf.facing > 0 ? 19 : -19;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(headX, -24, 10, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Snout.
    ctx.beginPath();
    ctx.moveTo(headX + (wolf.facing > 0 ? 6 : -6), -24);
    ctx.lineTo(headX + (wolf.facing > 0 ? 16 : -16), -21);
    ctx.lineTo(headX + (wolf.facing > 0 ? 6 : -6), -18);
    ctx.closePath();
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(headX - 4, -31);
    ctx.lineTo(headX - 1, -38);
    ctx.lineTo(headX + 3, -30);
    ctx.closePath();
    ctx.fill();
    // Moonlight catches the wolf's back, so the shape reads against the dark grass.
    if (clock && clock.darkness > 0.3) {
      ctx.strokeStyle = `rgba(158,184,226,${0.25 + clock.darkness * 0.3})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-1, -20, 20, 11, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(headX, -24, 10, 8.5, 0, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // Eyes: two embers, brighter the closer the wolf is.
    const glow = 0.55 + wolf.eyeGlow * 0.45;
    const eyeX = headX + (wolf.facing > 0 ? 4 : -4);
    if (clock && clock.darkness > 0.25) {
      const halo = ctx.createRadialGradient(eyeX, -26, 1, eyeX, -26, 14);
      halo.addColorStop(0, `rgba(255,206,92,${0.4 * clock.darkness})`);
      halo.addColorStop(1, 'rgba(255,206,92,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(eyeX, -26, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255,206,92,${glow})`;
    ctx.beginPath();
    ctx.arc(eyeX, -26, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(headX + (wolf.facing > 0 ? 8 : -8), -25, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Wind-up tell: a red arc that fills before the bite lands.
    if (wolf.state === 'windup' && !wolf.dead) {
      const p = clamp(wolf.stateTimer / WOLF.biteWindup, 0, 1);
      ctx.strokeStyle = `rgba(224,82,63,${0.35 + p * 0.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -18, 30 + p * 8, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
    }
    // A red alarm above a wolf that is hunting, so the threat reads at a glance.
    if (!wolf.dead && wolf.state !== 'flee' && (wolf.state === 'charge' || wolf.state === 'windup' || wolf.state === 'stalk')) {
      const d = Math.hypot(wolf.x - this.camera.x, wolf.y - this.camera.y);
      if (d < 380) {
        const bob = Math.sin(wolf.anim * 4) * 2;
        ctx.fillStyle = 'rgba(224,82,63,0.95)';
        ctx.beginPath();
        ctx.moveTo(0, -56 + bob);
        ctx.lineTo(5, -47 + bob);
        ctx.lineTo(-5, -47 + bob);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-1.2, -54 + bob, 2.4, 4.5);
      }
    }
    // Health pips over a wounded wolf.
    if (wolf.hp < wolf.maxHp && !wolf.dead) {
      const w = 30;
      ctx.fillStyle = 'rgba(12,10,8,0.7)';
      ctx.fillRect(-w / 2, -48, w, 4);
      ctx.fillStyle = '#d9534a';
      ctx.fillRect(-w / 2, -48, (w * wolf.hp) / wolf.maxHp, 4);
    }
    ctx.restore();
  }

  drawPlayer(ctx, player, game) {
    const { clock } = game;
    const walking = player.moving && !player.dead;
    const step = Math.sin(player.walkPhase * 2) * (walking ? 3.4 : 0.6);
    const bob = walking ? Math.abs(Math.sin(player.walkPhase)) * 2.2 : Math.sin(player.bob) * 0.7;
    ctx.save();
    ctx.translate(player.x, player.y);
    this.drawShadow(ctx, 0, 1, 15, 7);
    if (player.dead) ctx.globalAlpha = 0.55;
    // Hurt flash halo.
    if (player.hurtFlash > 0.01) {
      ctx.fillStyle = `rgba(224,82,63,${player.hurtFlash * 0.45})`;
      ctx.beginPath();
      ctx.arc(0, -18, 24 + player.hurtFlash * 10, 0, Math.PI * 2);
      ctx.fill();
    }
    // Torch flame carried at the shoulder.
    if (game.torch > 0) {
      const flick = Math.sin(game.time * 22) * 2;
      ctx.fillStyle = 'rgba(255,170,80,0.9)';
      ctx.beginPath();
      ctx.moveTo(14, -34);
      ctx.quadraticCurveTo(18, -44 - flick, 21, -34);
      ctx.quadraticCurveTo(18, -30, 14, -34);
      ctx.fill();
      ctx.fillStyle = '#ffe7a8';
      ctx.beginPath();
      ctx.arc(17.5, -35, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Legs.
    ctx.strokeStyle = '#4a3a2c';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-4 + step * 0.6, -1);
    ctx.moveTo(4, -10);
    ctx.lineTo(4 - step * 0.6, -1);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // Cloak.
    const cloak = ctx.createLinearGradient(0, -34, 0, -4);
    cloak.addColorStop(0, '#8a6a45');
    cloak.addColorStop(1, '#5f4630');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-11, -8 + bob * 0.2);
    ctx.lineTo(-9, -28 - bob * 0.4);
    ctx.quadraticCurveTo(0, -33 - bob * 0.5, 9, -28 - bob * 0.4);
    ctx.lineTo(11, -8 + bob * 0.2);
    ctx.quadraticCurveTo(0, -4 + bob * 0.3, -11, -8 + bob * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,28,18,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Fur trim and belt.
    ctx.fillStyle = '#d8c9a6';
    ctx.beginPath();
    ctx.moveTo(-9.5, -27 - bob * 0.4);
    ctx.quadraticCurveTo(0, -31 - bob * 0.5, 9.5, -27 - bob * 0.4);
    ctx.quadraticCurveTo(0, -24 - bob * 0.4, -9.5, -27 - bob * 0.4);
    ctx.fill();
    ctx.fillStyle = '#3b2c20';
    ctx.fillRect(-9, -16, 18, 3.4);
    ctx.fillStyle = '#c8a15a';
    ctx.fillRect(-2, -16.4, 4, 4.2);
    // Head and hood.
    ctx.fillStyle = '#7a5a3c';
    ctx.beginPath();
    ctx.arc(0, -36 - bob * 0.5, 9.4, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.fillStyle = '#e6bb8f';
    ctx.beginPath();
    ctx.arc(0, -35 - bob * 0.5, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,24,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#7a5a3c';
    ctx.beginPath();
    ctx.arc(0, -38 - bob * 0.5, 8.2, Math.PI, Math.PI * 2);
    ctx.fill();
    // Eyes look the way the survivor faces.
    const eyeX = player.facing === 'left' ? -2.4 : player.facing === 'right' ? 2.4 : 0;
    ctx.fillStyle = '#2a1f18';
    ctx.beginPath();
    ctx.arc(-2.6 + eyeX, -35 - bob * 0.5, 1.2, 0, Math.PI * 2);
    ctx.arc(2.6 + eyeX, -35 - bob * 0.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
    // Scarf.
    ctx.fillStyle = '#b5533f';
    ctx.beginPath();
    ctx.moveTo(-7, -28);
    ctx.lineTo(7, -28);
    ctx.lineTo(5, -24);
    ctx.lineTo(-5, -24);
    ctx.closePath();
    ctx.fill();
    // Arms and whatever they hold.
    const swing = player.action ? Math.sin((player.action.timer / player.action.duration) * Math.PI) : 0;
    const side = player.facing === 'left' ? -1 : 1;
    ctx.strokeStyle = '#e6bb8f';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    if (player.action && player.action.type === 'gather') {
      const ax = side * (12 + swing * 8);
      const ay = -22 - swing * 10;
      ctx.beginPath();
      ctx.moveTo(side * 7, -24);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      // A hand axe: handle and head, swung down into the trunk.
      ctx.strokeStyle = '#7a5733';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax - 4, ay - 12);
      ctx.lineTo(ax + 6, ay + 6);
      ctx.stroke();
      ctx.fillStyle = '#b9c0c9';
      ctx.beginPath();
      ctx.moveTo(ax - 9, ay - 15);
      ctx.lineTo(ax + 1, ay - 13);
      ctx.lineTo(ax - 3, ay - 5);
      ctx.closePath();
      ctx.fill();
    } else if (player.action && player.action.type === 'attack') {
      const thrust = swing * 18;
      ctx.strokeStyle = '#e6bb8f';
      ctx.beginPath();
      ctx.moveTo(side * 6, -24);
      ctx.lineTo(side * (14 + thrust), -22);
      ctx.stroke();
      ctx.strokeStyle = '#8b6a45';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(side * (12 + thrust), -22);
      ctx.lineTo(side * (34 + thrust), -24);
      ctx.stroke();
      ctx.fillStyle = '#cfd6de';
      ctx.beginPath();
      ctx.moveTo(side * (34 + thrust), -24);
      ctx.lineTo(side * (44 + thrust), -25);
      ctx.lineTo(side * (34 + thrust), -20);
      ctx.closePath();
      ctx.fill();
    } else {
      const sway = walking ? step * 0.6 : 0;
      ctx.beginPath();
      ctx.moveTo(-8, -26);
      ctx.lineTo(-10, -16 + sway);
      ctx.moveTo(8, -26);
      ctx.lineTo(10, -16 - sway);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    for (const p of particles.list) {
      const life = p.life / p.maxLife;
      ctx.globalAlpha = clamp(life, 0, 1);
      if (p.type === 'text') {
        ctx.font = `600 ${p.size}px "Trebuchet MS", "DejaVu Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(12,10,8,0.85)';
        ctx.strokeText(p.label, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.label, p.x, p.y);
        ctx.textAlign = 'left';
      } else if (p.type === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'firefly') {
        const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(p.phase * 2));
        ctx.globalAlpha = clamp(life, 0, 1) * twinkle;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = clamp(life, 0, 1) * twinkle * 0.25;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * (p.type === 'ember' ? 1 : clamp(life + 0.3, 0.3, 1));
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * The wolves' eyes and alarm read above the darkness: without this a night scene is a black
   * rectangle with a fire in it and no visible threat, which is no way to show a survival game.
   */
  drawThreatOverlay(game) {
    const ctx = this.ctx;
    const camera = this.camera;
    const clock = game.clock;
    if (clock.darkness < 0.12) return;
    const player = game.player;
    for (const wolf of game.threats.living()) {
      const s = camera.toScreen(wolf.x, wolf.y);
      if (s.x < -80 || s.y < -80 || s.x > this.width + 80 || s.y > this.height + 80) continue;
      const dist = Math.hypot(wolf.x - player.x, wolf.y - player.y);
      const near = Math.max(0, 1 - dist / 460);
      // A cold rim under the body, so the silhouette sits on the grass.
      ctx.save();
      ctx.globalAlpha = 0.18 + clock.darkness * 0.35;
      ctx.strokeStyle = 'rgba(150,176,226,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - 24, 26, 15, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
      ctx.restore();
      // Eyes: two amber points with a warm halo.
      const facing = wolf.facing > 0 ? 1 : -1;
      const eyeX = s.x + facing * 5;
      const eyeY = s.y - 31;
      const halo = ctx.createRadialGradient(eyeX, eyeY, 1, eyeX, eyeY, 22);
      const glow = 0.35 + near * 0.45;
      halo.addColorStop(0, `rgba(255,200,90,${glow})`);
      halo.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,224,150,${0.75 + near * 0.25})`;
      ctx.beginPath();
      ctx.arc(eyeX - 3, eyeY, 2.3, 0, Math.PI * 2);
      ctx.arc(eyeX + 4, eyeY + 1, 1.9, 0, Math.PI * 2);
      ctx.fill();
      // Alarm tell above a hunting wolf.
      const bob = Math.sin(wolf.anim * 4) * 2;
      ctx.save();
      ctx.globalAlpha = 0.75 + 0.25 * Math.abs(Math.sin(wolf.anim * 3));
      ctx.fillStyle = '#e8543f';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 74 + bob);
      ctx.lineTo(s.x + 7, s.y - 60 + bob);
      ctx.lineTo(s.x - 7, s.y - 60 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(s.x - 1.6, s.y - 71 + bob, 3.2, 7);
      ctx.restore();
      // Close wolves get a red ring at the feet.
      if (dist < 300) {
        ctx.save();
        ctx.globalAlpha = 0.25 + near * 0.4;
        ctx.strokeStyle = '#d8503c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + 2, 30, 15, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ---- light and weather ----

  drawLight(game) {
    const { clock, structures, player } = game;
    const ctx = this.ctx;
    const darkness = clock.darkness;
    if (darkness < 0.02) return;
    const dark = this.darkCtx;
    const w = this.width;
    const h = this.height;
    dark.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    dark.clearRect(0, 0, w, h);
    dark.globalCompositeOperation = 'source-over';
    if (clock.warmth > 0.18) {
      // Dusk is a frame with two halves: the sun still holds the left of the world while night
      // already has the right, so one shot shows the whole cycle.
      const shade = dark.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, `rgba(48,32,44,${darkness * 0.45})`);
      shade.addColorStop(0.45, `rgba(34,24,46,${darkness * 0.8})`);
      shade.addColorStop(1, `rgba(16,14,42,${Math.min(0.9, darkness * 1.35)})`);
      dark.fillStyle = shade;
    } else {
      dark.fillStyle = `rgba(8,16,36,${darkness})`;
    }
    dark.fillRect(0, 0, w, h);

    // Punch out the light: the survivor's own small circle, torches, and every lit fire.
    dark.globalCompositeOperation = 'destination-out';
    const punch = (x, y, radius, strength = 1) => {
      const s = this.camera.toScreen(x, y);
      if (s.x < -radius || s.y < -radius || s.x > w + radius || s.y > h + radius) return;
      const g = dark.createRadialGradient(s.x, s.y, radius * 0.12, s.x, s.y, radius);
      g.addColorStop(0, `rgba(0,0,0,${0.92 * strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${0.55 * strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dark.fillStyle = g;
      dark.beginPath();
      dark.arc(s.x, s.y, radius, 0, Math.PI * 2);
      dark.fill();
    };
    punch(player.x, player.y - 14, game.torch > 0 ? 190 : 92, 0.85);
    for (const fire of structures.campfires()) {
      if (!fire.lit) continue;
      const pulse = 1 + Math.sin(fire.flicker * 0.8) * 0.03;
      punch(fire.x, fire.y - 10, CAMPFIRE.lightRadius * pulse, 1);
    }
    dark.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.darkCanvas, 0, 0, w, h);

    // Warm glow on top of the dark, so firelight reads as firelight and not as a hole.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of structures.campfires()) {
      if (!fire.lit) continue;
      const s = this.camera.toScreen(fire.x, fire.y - 12);
      const g = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, CAMPFIRE.lightRadius * 0.8);
      g.addColorStop(0, `rgba(255,168,86,${0.42 * Math.min(1, darkness + 0.25)})`);
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, CAMPFIRE.lightRadius * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (game.torch > 0) {
      const s = this.camera.toScreen(player.x, player.y - 20);
      const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 170);
      g.addColorStop(0, 'rgba(255,180,96,0.22)');
      g.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 170, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Dusk: a warm wash over the ground, strongest toward the horizon side, plus a low moonlit
    // wash so a night scene still reads as a place and not as a black rectangle.
    if (clock.warmth > 0.02) {
      ctx.save();
      // A translucent wash rather than a blend mode: golden light on the sun's side, cool
      // shadow on the side the night is already in.
      const g = ctx.createLinearGradient(0, 0, this.width, this.height);
      g.addColorStop(0, `rgba(255, 170, 88, ${clock.warmth * 0.17})`);
      g.addColorStop(0.55, `rgba(236, 140, 96, ${clock.warmth * 0.1})`);
      g.addColorStop(1, `rgba(86, 66, 140, ${clock.warmth * 0.16})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (clock.darkness > 0.3) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cool = ctx.createLinearGradient(0, 0, 0, this.height);
      cool.addColorStop(0, `rgba(96,126,186,${(clock.darkness - 0.3) * 0.16})`);
      cool.addColorStop(1, `rgba(60,90,140,${(clock.darkness - 0.3) * 0.08})`);
      ctx.fillStyle = cool;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
  }

  drawWeather(game) {
    const { clock } = game;
    const ctx = this.ctx;
    const rain = game.rain ?? 0;
    if (rain > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(178,206,232,${0.28 + rain * 0.3})`;
      ctx.lineWidth = 1.2;
      for (const drop of this.rain) {
        drop.y += drop.speed * game.dt;
        drop.x -= drop.speed * 0.22 * game.dt;
        if (drop.y > this.height) {
          drop.y = -20;
          drop.x = Math.random() * (this.width + 200);
        }
        if (drop.x < -20) drop.x = this.width + 10;
        ctx.globalAlpha = drop.alpha * (0.35 + rain * 0.9);
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Low dawn mist that lifts as the sun climbs.
    if (clock.phase.id === 'dawn' || (clock.t > 0.55 && clock.t < 0.63)) {
      const strength = clock.phase.id === 'dawn' ? 0.16 : 0.1;
      ctx.save();
      ctx.globalAlpha = strength;
      for (let i = 0; i < 5; i += 1) {
        const y = ((game.time * 9 + i * 180) % (this.height + 260)) - 130;
        const g = ctx.createLinearGradient(0, y, 0, y + 160);
        g.addColorStop(0, 'rgba(214,226,222,0)');
        g.addColorStop(0.5, 'rgba(214,226,222,0.9)');
        g.addColorStop(1, 'rgba(214,226,222,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, this.width, 160);
      }
      ctx.restore();
    }
  }

  drawVignette(ctx, clock) {
    const g = ctx.createRadialGradient(this.width / 2, this.height / 2, Math.min(this.width, this.height) * 0.35, this.width / 2, this.height / 2, Math.max(this.width, this.height) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(6,8,14,${0.18 + clock.darkness * 0.22})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  /** The placement ghost for a building: a ring under the cursor, green when it may stand there. */
  drawBuildGhost(ctx, mode) {
    const { x, y } = mode;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = mode.valid ? 'rgba(150,220,140,0.9)' : 'rgba(224,110,90,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 44, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = mode.valid ? 'rgba(150,220,140,0.14)' : 'rgba(224,110,90,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 44, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.75;
    if (mode.recipe.id === 'campfire') {
      ctx.fillStyle = '#8b9099';
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 24, y + 4 + Math.sin(a) * 13, 6, 4, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,150,70,0.75)';
      ctx.beginPath();
      ctx.moveTo(x - 10, y + 2);
      ctx.quadraticCurveTo(x - 8, y - 26, x, y - 34);
      ctx.quadraticCurveTo(x + 9, y - 24, x + 10, y + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(169,139,79,0.8)';
      ctx.beginPath();
      ctx.moveTo(x - 34, y + 6);
      ctx.lineTo(x - 22, y - 42);
      ctx.lineTo(x + 22, y - 42);
      ctx.lineTo(x + 34, y + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawCursor(ctx, game) {
    if (!game.cursor || !game.cursor.inside) return;
    const { x, y } = game.cursor;
    const target = game.hoverNode;
    ctx.save();
    if (target) {
      ctx.strokeStyle = 'rgba(241,227,198,0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.ellipse(target.x, target.y + 2, target.radius + 8, (target.radius + 8) * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = 'rgba(241,227,198,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 7, y);
    ctx.lineTo(x + 7, y);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y + 7);
    ctx.stroke();
    ctx.restore();
  }
}

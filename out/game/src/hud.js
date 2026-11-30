// The HUD: a survivor card with health and hunger, a little sky window that shows the hour and the
// sun or moon, the objective card, the satchel with its four resources, the crafting bench, and the
// title, death and rescue screens. All of it is drawn in the same canvas and palette as the world.
import { COLORS, ITEMS, NIGHTS_TO_WIN, RECIPES, CAMPFIRE } from './config.js';
import { clamp, hash2, lerp } from './random.js';
import { costLabel } from './craft.js';

const FONT = '"Lato", "DejaVu Sans", sans-serif';
const SERIF = '"Liberation Serif", "DejaVu Serif", Georgia, serif';
const INK = COLORS.parchment;
const INK_DIM = COLORS.parchmentDim;

export function drawHud(ctx, game) {
  const w = game.width;
  const h = game.height;
  drawSurvivorCard(ctx, game, 24, 20);
  drawSkyCard(ctx, game, w / 2 - 190, 20, 380, 118);
  drawObjectiveCard(ctx, game, w - 24 - 286, 20, 286, 118);
  drawSatchel(ctx, game, 24, h - 20 - 118);
  drawCraftButton(ctx, game, w - 24 - 214, h - 20 - 60);
  drawThreatMarkers(ctx, game, w, h);
  drawHintBar(ctx, game, w, h);
  drawToasts(ctx, game, w);
  if (game.craftOpen) drawCraftBench(ctx, game, w, h);
  drawDangerVignette(ctx, game, w, h);
}

// ---- cards ----

function panel(ctx, x, y, w, h, alpha = 0.9) {
  ctx.save();
  ctx.fillStyle = `rgba(38, 29, 20, ${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(204, 158, 88, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(241, 227, 198, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 9);
  ctx.stroke();
  // Rivets in the corners.
  ctx.fillStyle = 'rgba(214, 172, 104, 0.7)';
  for (const [rx, ry] of [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function label(ctx, text, x, y, size = 11, color = INK_DIM, weight = 700, spacing = 1.8, align = 'left') {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = '0px';
  ctx.restore();
}

function drawSurvivorCard(ctx, game, x, y) {
  const w = 336;
  const h = 118;
  panel(ctx, x, y, w, h);
  const player = game.player;
  // Portrait.
  const px = x + 14;
  const py = y + 14;
  const size = 68;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, size, size, 10);
  ctx.clip();
  const gradient = ctx.createLinearGradient(px, py, px, py + size);
  gradient.addColorStop(0, '#3a3026');
  gradient.addColorStop(1, '#241d16');
  ctx.fillStyle = gradient;
  ctx.fillRect(px, py, size, size);
  // A small painted bust of the survivor.
  ctx.translate(px + size / 2, py + size / 2 + 6);
  ctx.fillStyle = '#7a5a3c';
  ctx.beginPath();
  ctx.arc(0, 2, 23, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e6bb8f';
  ctx.beginPath();
  ctx.arc(0, 4, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5a3c';
  ctx.beginPath();
  ctx.arc(0, -2, 18, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1f18';
  ctx.beginPath();
  ctx.arc(-6, 3, 2, 0, Math.PI * 2);
  ctx.arc(6, 3, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b5533f';
  ctx.fillRect(-16, 18, 32, 7);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(183,138,75,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(px, py, size, size, 10);
  ctx.stroke();
  ctx.restore();

  const tx = px + size + 14;
  ctx.save();
  ctx.font = `700 23px ${SERIF}`;
  ctx.fillStyle = INK;
  ctx.letterSpacing = '3px';
  ctx.fillText('WREN', tx, y + 38);
  ctx.letterSpacing = '0px';
  ctx.restore();
  label(ctx, `${game.clock.moodLabel} · Day ${game.clock.day}`, tx, y + 55, 12, INK_DIM, 700, 1.4);

  drawBar(ctx, tx, y + 66, 208, 15, player.healthRatio, COLORS.health, 'heart', `${Math.ceil(player.health)}`);
  drawBar(ctx, tx, y + 90, 208, 15, player.hungerRatio, COLORS.hunger, 'meat', `${Math.ceil(player.hunger)}`);
}

function drawBar(ctx, x, y, w, h, ratio, color, icon, value) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, color);
  grad.addColorStop(1, shade(color, -0.28));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, Math.max(2, (w - 4) * ratio), h - 4, 5);
  ctx.fill();
  if (ratio < 0.3) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.abs(Math.sin(performance.now() / 260));
    ctx.fillStyle = '#ffdfd2';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, (w - 4) * ratio, h - 4, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(241,227,198,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 7);
  ctx.stroke();
  drawIcon(ctx, icon, x - 15, y + h / 2, 18);
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 6, y + h - 4);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawSkyCard(ctx, game, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const clock = game.clock;
  const ix = x + 10;
  const iy = y + 10;
  const iw = w - 20;
  const ih = h - 26;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ix, iy, iw, ih, 8);
  ctx.clip();
  const phase = clock.phase.id;
  const sky = ctx.createLinearGradient(ix, iy, ix, iy + ih);
  if (phase === 'dawn') {
    sky.addColorStop(0, '#2c3c66');
    sky.addColorStop(0.55, '#9a6a72');
    sky.addColorStop(1, '#efb273');
  } else if (phase === 'day') {
    sky.addColorStop(0, '#4f93c7');
    sky.addColorStop(0.6, '#8fc3dd');
    sky.addColorStop(1, '#d8e7d8');
  } else if (phase === 'dusk') {
    sky.addColorStop(0, '#252a55');
    sky.addColorStop(0.5, '#8a4a5e');
    sky.addColorStop(0.82, '#d9713f');
    sky.addColorStop(1, '#f0ab5e');
  } else {
    sky.addColorStop(0, '#060b1c');
    sky.addColorStop(0.7, '#101d3a');
    sky.addColorStop(1, '#1c2c4c');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(ix, iy, iw, ih);

  // Stars, only once the sky is dark enough.
  const starAlpha = clamp(clock.darkness * 1.5 - 0.25, 0, 1);
  if (starAlpha > 0.02) {
    for (let i = 0; i < 34; i += 1) {
      const sx = ix + hash2(i, 3, 91) * iw;
      const sy = iy + hash2(i, 7, 92) * ih * 0.66;
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(clock.t * 40 + i));
      ctx.fillStyle = `rgba(238,244,255,${starAlpha * twinkle * 0.85})`;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
  }

  // The sun and moon ride one arc across the window.
  const horizon = iy + ih - 16;
  const daylight = phase === 'night' ? null : clock.t / 0.62;
  const nightT = phase === 'night' ? clock.nightProgress : null;
  const arcPos = (p) => ({
    x: ix + 26 + clamp(p, 0, 1) * (iw - 52),
    y: horizon - Math.sin(clamp(p, 0, 1) * Math.PI) * (ih - 34),
  });
  if (daylight !== null) {
    const pos = arcPos(daylight);
    const glow = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, 34);
    glow.addColorStop(0, 'rgba(255,244,204,0.95)');
    glow.addColorStop(0.35, 'rgba(255,220,140,0.4)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = clock.warmth > 0.4 ? '#ffcf87' : '#fff4cf';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 11, 0, Math.PI * 2);
    ctx.fill();
    // A second warm disc low on the far side during dusk, so day and night share the frame.
    if (clock.warmth > 0.3) {
      const moon = arcPos(0.82);
      ctx.globalAlpha = clamp((clock.warmth - 0.3) * 2, 0, 1) * 0.9;
      ctx.fillStyle = '#dfe6f5';
      ctx.beginPath();
      ctx.arc(moon.x, moon.y - 22, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9d3e6';
      ctx.beginPath();
      ctx.arc(moon.x - 3, moon.y - 25, 2.4, 0, Math.PI * 2);
      ctx.arc(moon.x + 2.4, moon.y - 17, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else {
    const pos = arcPos(0.1 + nightT * 0.82);
    const glow = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, 26);
    glow.addColorStop(0, 'rgba(214,228,255,0.5)');
    glow.addColorStop(1, 'rgba(190,210,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e4ebfa';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c2cde2';
    ctx.beginPath();
    ctx.arc(pos.x - 3, pos.y - 3, 2.4, 0, Math.PI * 2);
    ctx.arc(pos.x + 3, pos.y + 2, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two ridgelines of pines along the bottom of the window.
  const hills = (color, offset, heightScale, seed) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ix, iy + ih);
    for (let px = 0; px <= iw; px += 9) {
      const n = hash2(Math.floor(px / 9) + offset, seed, 44);
      const peak = horizon + 4 - (10 + n * 20) * heightScale;
      ctx.lineTo(ix + px, Math.min(peak, iy + ih));
    }
    ctx.lineTo(ix + iw, iy + ih);
    ctx.closePath();
    ctx.fill();
  };
  hills(phase === 'night' ? '#0a1226' : '#2b3242', 0, 0.9, 5);
  hills(phase === 'night' ? '#050a16' : '#1c2029', 6, 1.4, 9);

  // Campfire sputter at the base of the sky window: a warm dot on the horizon.
  const fire = game.structures.campfires().find((f) => f.lit);
  if (fire) {
    const fx = ix + iw * 0.68;
    const fy = iy + ih - 8;
    const glow = ctx.createRadialGradient(fx, fy, 1, fx, fy, 26);
    glow.addColorStop(0, 'rgba(255,180,90,0.75)');
    glow.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(fx, fy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffc46a';
    ctx.beginPath();
    ctx.arc(fx, fy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(183,138,75,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(ix, iy, iw, ih, 8);
  ctx.stroke();
  ctx.restore();

  // Ink on the sky: the hour, and what the hour means for wolves.
  const strip = ctx.createLinearGradient(ix, iy + ih - 24, ix, iy + ih);
  strip.addColorStop(0, 'rgba(10,8,6,0)');
  strip.addColorStop(1, 'rgba(10,8,6,0.75)');
  ctx.save();
  ctx.fillStyle = strip;
  ctx.fillRect(ix, iy + ih - 24, iw, 24);
  ctx.font = `700 13px ${FONT}`;
  ctx.letterSpacing = '2.4px';
  ctx.fillStyle = INK;
  ctx.fillText(`DAY ${clock.day} · ${clock.moodLabel.toUpperCase()}`, ix + 10, iy + ih - 8);
  ctx.textAlign = 'right';
  ctx.fillText(clock.timeLabel, ix + iw - 10, iy + ih - 8);
  ctx.textAlign = 'left';
  ctx.letterSpacing = '0px';
  ctx.restore();
}

function drawObjectiveCard(ctx, game, x, y, w, h) {
  panel(ctx, x, y, w, h);
  label(ctx, 'THE LONG NIGHT', x + 16, y + 27, 12, '#e2bf80', 800, 2.4);
  const clock = game.clock;
  const night = clock.nightNumber;
  const survived = game.nightsSurvived;
  // Three pips: a lit one for each night put behind you.
  for (let i = 0; i < NIGHTS_TO_WIN; i += 1) {
    const px = x + 16 + i * 30;
    const py = y + 42;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px + 10, py + 10, 9, 0, Math.PI * 2);
    if (i < survived) {
      ctx.fillStyle = '#e8973f';
      ctx.fill();
      ctx.strokeStyle = '#ffd28a';
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(183,138,75,0.7)';
    }
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (i < survived) {
      ctx.fillStyle = '#fff0c8';
      ctx.beginPath();
      ctx.arc(px + 10, py + 10, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.fillText(`Night ${night} of ${NIGHTS_TO_WIN}`, x + 116, y + 58);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = clock.isNight ? '#f0a08a' : INK_DIM;
  const status = clock.isNight
    ? `Wolves out — ${game.threats.living().length} circling`
    : clock.isDusk
      ? 'Light a fire before the sun goes'
      : survivorsLine(survived);
  ctx.fillText(status, x + 16, y + 84);
  const fire = game.structures.campfires().find((f) => f.lit);
  ctx.fillStyle = fire ? '#e8973f' : 'rgba(183,138,75,0.8)';
  ctx.beginPath();
  ctx.arc(x + 20, y + 101, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = fire ? '#e8c07a' : INK_DIM;
  ctx.fillText(fire ? `Campfire burning · ${Math.ceil(fire.fuel)} wood left` : 'No fire burning', x + 30, y + 105);
}

function survivorsLine(survived) {
  if (survived <= 0) return 'Survive three nights to be rescued';
  return `${survived} night${survived === 1 ? '' : 's'} survived — keep the fire fed`;
}

function drawSatchel(ctx, game, x, y) {
  const w = 366;
  const h = 118;
  panel(ctx, x, y, w, h);
  label(ctx, 'SATCHEL', x + 16, y + 24, 12, '#e2bf80', 800, 2.4);
  const inv = game.inventory;
  const keys = Object.keys(ITEMS);
  const slot = 64;
  const gap = 8;
  keys.forEach((key, index) => {
    const sx = x + 14 + index * (slot + gap);
    const sy = y + 34;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.roundRect(sx, sy, slot, slot, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(183,138,75,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const pulse = inv.pulse[key] ?? 0;
    if (pulse > 0.01) {
      ctx.strokeStyle = `rgba(255,222,150,${pulse * 0.9})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - 1, sy - 1, slot + 2, slot + 2, 10);
      ctx.stroke();
    }
    drawIcon(ctx, key, sx + 20, sy + 26, 30);
    ctx.font = `800 21px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(String(inv.count(key)), sx + slot - 7, sy + slot - 7);
    ctx.textAlign = 'left';
    ctx.font = `700 9.5px ${FONT}`;
    ctx.letterSpacing = '1px';
    ctx.fillStyle = INK_DIM;
    ctx.fillText(ITEMS[key].short, sx + 7, sy + 14);
    ctx.letterSpacing = '0px';
    ctx.restore();
  });
  // Gear chips: the spear and the torch, the two things that change a night.
  const gx = x + 12 + keys.length * (slot + gap) + 2;
  const gy = y + 34;
  const gear = [
    { key: 'spear', icon: 'spear', label: 'SPEAR', active: game.gear.spear, extra: game.gear.spear ? 'READY' : '—' },
    { key: 'torch', icon: 'torch', label: 'TORCH', active: game.torch > 0, extra: game.torch > 0 ? `${Math.ceil(game.torch)}s` : '—' },
  ];
  gear.forEach((item, index) => {
    const cw = 52;
    const cy = gy + index * 27;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.roundRect(gx, cy, cw, 24, 6);
    ctx.fill();
    ctx.globalAlpha = item.active ? 1 : 0.4;
    drawIcon(ctx, item.icon, gx + 12, cy + 12, 16);
    ctx.font = `800 8px ${FONT}`;
    ctx.fillStyle = INK_DIM;
    ctx.letterSpacing = '0.6px';
    ctx.fillText(item.label, gx + 23, cy + 10);
    ctx.fillStyle = item.active ? '#ffd28a' : INK_DIM;
    ctx.font = `800 8px ${FONT}`;
    ctx.fillText(item.extra, gx + 23, cy + 20);
    ctx.letterSpacing = '0px';
    ctx.restore();
  });
}

function drawCraftButton(ctx, game, x, y) {
  const w = 214;
  const h = 60;
  ctx.save();
  const hover = game.craftOpen;
  ctx.fillStyle = hover ? 'rgba(86,62,32,0.96)' : 'rgba(38,29,20,0.93)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = hover ? '#e0a54a' : 'rgba(183,138,75,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawIcon(ctx, 'campfire', x + 14, y + h / 2, 30);
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.letterSpacing = '1.6px';
  ctx.fillText(game.buildMode ? 'PLACING…' : 'CRAFT & BUILD', x + 36, y + 27);
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = INK_DIM;
  ctx.letterSpacing = '0.4px';
  ctx.fillText(game.buildMode ? game.buildMode.recipe.name : '[ C ]  open the bench', x + 36, y + 45);
  if (game.buildMode) {
    ctx.fillStyle = game.buildMode.valid ? '#8fd08a' : '#e08a7a';
    ctx.beginPath();
    ctx.arc(x + w - 14, y + 15, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.letterSpacing = '0px';
  ctx.restore();
}

function drawHintBar(ctx, game, w, h) {
  const hint = game.hint;
  if (!hint) return;
  ctx.save();
  ctx.font = `600 12px ${FONT}`;
  const width = ctx.measureText(hint).width + 34;
  const x = w / 2 - width / 2;
  const y = h - 46;
  ctx.fillStyle = 'rgba(16,13,10,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, width, 28, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(183,138,75,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = INK_DIM;
  ctx.textAlign = 'center';
  ctx.fillText(hint, w / 2, y + 19);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawToasts(ctx, game, w) {
  const list = game.toasts;
  if (!list || list.length === 0) return;
  let y = 156;
  for (const toast of list) {
    const life = toast.life / toast.maxLife;
    const alpha = clamp(Math.min(1, life * 2.2), 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 14px ${FONT}`;
    const width = ctx.measureText(toast.text).width + 34;
    const x = w / 2 - width / 2;
    ctx.fillStyle = 'rgba(18,14,10,0.86)';
    ctx.beginPath();
    ctx.roundRect(x, y, width, 34, 17);
    ctx.fill();
    const tone = toast.kind === 'danger' ? '#e0765f' : toast.kind === 'warn' ? '#e0b25a' : toast.kind === 'good' ? '#9fd08a' : '#d9c196';
    ctx.strokeStyle = tone;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = toast.kind === 'default' ? INK : tone;
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, w / 2, y + 22);
    ctx.textAlign = 'left';
    ctx.restore();
    y += 42;
  }
}

function drawDangerVignette(ctx, game, w, h) {
  const near = game.threats.nearestTo(game.player.x, game.player.y);
  const danger = near ? clamp(1 - near.distance / 320, 0, 1) : 0;
  const low = clamp(1 - game.player.health / 38, 0, 1);
  const strength = Math.max(danger * 0.55, low * 0.8);
  if (strength <= 0.02) return;
  const pulse = 0.55 + 0.45 * Math.sin(game.time * 4.2);
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(180,40,30,0)');
  g.addColorStop(1, `rgba(180,40,30,${strength * pulse * 0.55})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawThreatMarkers(ctx, game, w, h) {
  const wolves = game.threats.living();
  if (wolves.length === 0) return;
  const margin = 26;
  for (const wolf of wolves) {
    const s = game.renderer.camera.toScreen(wolf.x, wolf.y);
    if (s.x > 0 && s.x < w && s.y > 0 && s.y < h) continue;
    const cx = w / 2;
    const cy = h / 2;
    const angle = Math.atan2(s.y - cy, s.x - cx);
    const x = clamp(cx + Math.cos(angle) * (w / 2 - margin), margin, w - margin);
    const y = clamp(cy + Math.sin(angle) * (h / 2 - margin), margin, h - margin);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(224,82,63,${0.55 + 0.35 * Math.abs(Math.sin(game.time * 3))})`;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** The bench's geometry, shared with main.js so a click lands on the row it looks like. */
export function craftPanelRect(w) {
  const width = 398;
  const rowH = 76;
  return { x: w - 24 - width, y: 150, width, height: 88 + RECIPES.length * rowH, rowH };
}

export function craftRowAt(w, px, py) {
  const rect = craftPanelRect(w);
  if (px < rect.x || px > rect.x + rect.width) return null;
  const index = Math.floor((py - (rect.y + 62)) / rect.rowH);
  if (index < 0 || index >= RECIPES.length) return null;
  return RECIPES[index];
}

export function craftButtonRect(w, h) {
  return { x: w - 24 - 214, y: h - 80, width: 214, height: 60 };
}

function drawCraftBench(ctx, game, w, h) {
  const rect = craftPanelRect(w);
  const { width, height, rowH } = rect;
  const x = rect.x;
  const y = rect.y;
  panel(ctx, x, y, width, height, 0.96);
  label(ctx, 'CRAFT & BUILD', x + 18, y + 28, 13, '#f0c47c', 800, 2.6);
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = INK_DIM;
  ctx.fillText('Choose a recipe, then click the ground.', x + 18, y + 47);
  RECIPES.forEach((recipe, index) => {
    const ry = y + 62 + index * rowH;
    const affordable = game.inventory.canAfford(recipe.cost);
    const selected = game.buildMode && game.buildMode.recipe.id === recipe.id;
    ctx.save();
    ctx.fillStyle = selected ? 'rgba(150,104,48,0.62)' : 'rgba(58,44,30,0.6)';
    ctx.beginPath();
    ctx.roundRect(x + 12, ry, width - 24, rowH - 8, 9);
    ctx.fill();
    ctx.strokeStyle = selected ? '#f2c673' : 'rgba(204,158,88,0.45)';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    drawIcon(ctx, recipe.id, x + 38, ry + 25, 28);
    ctx.font = `700 16px ${FONT}`;
    ctx.fillStyle = affordable ? INK : 'rgba(241,227,198,0.45)';
    ctx.fillText(recipe.name, x + 60, ry + 22);
    // Cost chips.
    let cx = x + 60;
    for (const [item, amount] of Object.entries(recipe.cost)) {
      const enough = game.inventory.count(item) >= amount;
      ctx.font = `700 12px ${FONT}`;
      const text = `${amount} ${ITEMS[item].short.toLowerCase()}`;
      const chipW = ctx.measureText(text).width + 30;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(cx, ry + 30, chipW, 18, 9);
      ctx.fill();
      drawIcon(ctx, item, cx + 10, ry + 39, 13);
      ctx.fillStyle = enough ? '#cfe0b8' : '#e08a7a';
      ctx.fillText(text, cx + 19, ry + 43);
      cx += chipW + 6;
    }
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = 'rgba(214,196,160,0.9)';
    ctx.fillText(recipe.blurb.length > 58 ? `${recipe.blurb.slice(0, 57)}…` : recipe.blurb, x + 60, ry + 61);
    ctx.restore();
  });
  // The selected recipe's instruction, in the bench's footer.
  ctx.save();
  ctx.font = `700 11px ${FONT}`;
  ctx.fillStyle = game.buildMode ? '#e8c07a' : INK_DIM;
  ctx.fillText(game.buildMode ? `${game.buildMode.recipe.name}: ${game.buildMode.reason ?? 'click the ground to place'}` : 'Esc closes the bench', x + 18, y + height - 18);
  ctx.restore();
}

// ---- the screens ----

export function drawTitleScreen(ctx, game, w, h) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(8,10,18,0.78)');
  g.addColorStop(0.55, 'rgba(10,10,14,0.5)');
  g.addColorStop(1, 'rgba(8,8,10,0.82)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  const titleY = h * 0.36;
  // Embers drifting up behind the title.
  for (let i = 0; i < 26; i += 1) {
    const t = (game.time * 0.22 + i * 0.137) % 1;
    const x = cx + Math.sin(i * 2.7 + game.time * 0.4) * (90 + (i % 5) * 60);
    const y = h * 0.66 - t * h * 0.5;
    ctx.globalAlpha = (1 - t) * 0.55;
    ctx.fillStyle = i % 3 === 0 ? '#ffce8a' : '#ff9a4a';
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = `700 92px ${SERIF}`;
  ctx.letterSpacing = '14px';
  ctx.fillStyle = '#f2e2bd';
  ctx.shadowColor = 'rgba(255,150,60,0.35)';
  ctx.shadowBlur = 26;
  ctx.fillText('EMBERWILD', cx, titleY);
  ctx.shadowBlur = 0;
  ctx.letterSpacing = '3px';
  ctx.font = `500 19px ${SERIF}`;
  ctx.fillStyle = '#d8c39a';
  ctx.fillText('Survive three nights on the island.', cx, titleY + 44);
  ctx.letterSpacing = '0px';
  // Begin button.
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.6);
  ctx.fillStyle = `rgba(232,160,70,${0.16 + pulse * 0.12})`;
  ctx.beginPath();
  ctx.roundRect(cx - 150, titleY + 78, 300, 46, 23);
  ctx.fill();
  ctx.strokeStyle = `rgba(232,180,110,${0.55 + pulse * 0.4})`;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = '#f6e8c8';
  ctx.letterSpacing = '3px';
  ctx.fillText('CLICK TO BEGIN', cx, titleY + 107);
  ctx.letterSpacing = '0px';
  // Controls.
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = 'rgba(216,195,154,0.8)';
  ctx.fillText('WASD  move      Click  gather / strike      C  craft & build      E  eat      F  feed the fire', cx, h - 96);
  ctx.font = `500 12px ${FONT}`;
  ctx.fillStyle = 'rgba(216,195,154,0.5)';
  ctx.fillText('Gather wood, stone, berries and fibre. Build a campfire before dusk. Feed it wood to keep the wolves out.', cx, h - 70);
  ctx.restore();
  ctx.textAlign = 'left';
}

export function drawEndScreen(ctx, game, w, h) {
  const win = game.mode === 'win';
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (win) {
    g.addColorStop(0, 'rgba(20,18,28,0.55)');
    g.addColorStop(1, 'rgba(60,36,20,0.82)');
  } else {
    g.addColorStop(0, 'rgba(14,6,8,0.62)');
    g.addColorStop(1, 'rgba(40,8,10,0.9)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  ctx.textAlign = 'center';
  ctx.font = `700 64px ${SERIF}`;
  ctx.letterSpacing = '6px';
  ctx.fillStyle = win ? '#f6d9a2' : '#e8a08e';
  ctx.fillText(win ? 'RESCUED AT DAWN' : 'THE NIGHT TOOK YOU', cx, h * 0.4);
  ctx.letterSpacing = '0px';
  ctx.font = `500 17px ${SERIF}`;
  ctx.fillStyle = '#d8c39a';
  const line = win
    ? `Three nights survived. ${game.nightsSurvived} fires kept. ${game.wolvesDriven} wolves driven off.`
    : `You lasted to night ${Math.max(1, game.clock.nightNumber)}. The island keeps what it takes.`;
  ctx.fillText(line, cx, h * 0.4 + 44);
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.6);
  ctx.fillStyle = `rgba(232,160,70,${0.14 + pulse * 0.12})`;
  ctx.beginPath();
  ctx.roundRect(cx - 150, h * 0.4 + 82, 300, 46, 23);
  ctx.fill();
  ctx.strokeStyle = `rgba(232,180,110,${0.5 + pulse * 0.4})`;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = '#f6e8c8';
  ctx.letterSpacing = '3px';
  ctx.fillText(win ? 'CLICK TO PLAY AGAIN' : 'CLICK OR PRESS R', cx, h * 0.4 + 111);
  ctx.letterSpacing = '0px';
  ctx.restore();
  ctx.textAlign = 'left';
}

// ---- icons ----

function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const r = clamp(((value >> 16) & 255) + 255 * amount, 0, 255);
  const g = clamp(((value >> 8) & 255) + 255 * amount, 0, 255);
  const b = clamp((value & 255) + 255 * amount, 0, 255);
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/** Small vector icons, drawn centred on (x, y) and scaled to about `s` pixels. */
export function drawIcon(ctx, kind, x, y, s = 24) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 24, s / 24);
  switch (kind) {
    case 'heart':
      ctx.fillStyle = COLORS.health;
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(-13, 0, -9, -10, -4, -7);
      ctx.bezierCurveTo(-1, -5, -1, -3, 0, -2);
      ctx.bezierCurveTo(1, -3, 1, -5, 4, -7);
      ctx.bezierCurveTo(9, -10, 13, 0, 0, 9);
      ctx.fill();
      break;
    case 'meat':
      ctx.fillStyle = '#d9a15c';
      ctx.beginPath();
      ctx.ellipse(-2, -2, 7, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f0e2c2';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(3, 4);
      ctx.lineTo(10, 11);
      ctx.stroke();
      ctx.fillStyle = '#f0e2c2';
      ctx.beginPath();
      ctx.arc(11, 12, 2.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'wood':
      ctx.fillStyle = '#8a5a33';
      ctx.beginPath();
      ctx.roundRect(-11, -6, 22, 12, 5);
      ctx.fill();
      ctx.fillStyle = '#b07a45';
      ctx.beginPath();
      ctx.ellipse(-9, 0, 3.4, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a4a28';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-9, 0, 1.7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(60,38,20,0.6)';
      ctx.beginPath();
      ctx.moveTo(-2, -6);
      ctx.lineTo(-2, 6);
      ctx.moveTo(5, -6);
      ctx.lineTo(5, 6);
      ctx.stroke();
      break;
    case 'stone':
      ctx.fillStyle = '#9aa0a9';
      ctx.beginPath();
      ctx.moveTo(-10, 6);
      ctx.lineTo(-8, -5);
      ctx.lineTo(0, -9);
      ctx.lineTo(9, -3);
      ctx.lineTo(10, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c2c7cd';
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(0, -7);
      ctx.lineTo(5, -3);
      ctx.closePath();
      ctx.fill();
      break;
    case 'berry':
      ctx.strokeStyle = '#5f8f4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(3, -12, 7, -11);
      ctx.stroke();
      ctx.fillStyle = '#c8425a';
      ctx.beginPath();
      ctx.arc(-4, 2, 5.6, 0, Math.PI * 2);
      ctx.arc(4, 3, 5, 0, Math.PI * 2);
      ctx.arc(0, -3, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(-5.5, 0, 1.4, 0, Math.PI * 2);
      ctx.arc(2.6, 1, 1.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'fiber':
      ctx.strokeStyle = '#cdbd7f';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -3; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 2.8, 9);
        ctx.quadraticCurveTo(i * 3.6, -3, i * 5.4, -10 - Math.abs(i));
        ctx.stroke();
      }
      break;
    case 'spear':
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-10, 10);
      ctx.lineTo(7, -6);
      ctx.stroke();
      ctx.fillStyle = '#cfd6de';
      ctx.beginPath();
      ctx.moveTo(6, -12);
      ctx.lineTo(12, -4);
      ctx.lineTo(5, -3);
      ctx.closePath();
      ctx.fill();
      break;
    case 'torch':
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-3, 11);
      ctx.lineTo(3, -3);
      ctx.stroke();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(3, -3);
      ctx.quadraticCurveTo(-3, -8, 4, -14);
      ctx.quadraticCurveTo(10, -8, 6, -3);
      ctx.fill();
      ctx.fillStyle = '#ffe4a6';
      ctx.beginPath();
      ctx.arc(4.4, -7, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'campfire':
      ctx.fillStyle = '#8a5a33';
      ctx.save();
      ctx.rotate(0.35);
      ctx.beginPath();
      ctx.roundRect(-11, -2, 22, 5, 2.5);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(-0.35);
      ctx.beginPath();
      ctx.roundRect(-11, -2, 22, 5, 2.5);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.quadraticCurveTo(-6, -14, 0, -18);
      ctx.quadraticCurveTo(6, -13, 7, -2);
      ctx.quadraticCurveTo(0, 2, -7, -2);
      ctx.fill();
      ctx.fillStyle = '#ffe4a6';
      ctx.beginPath();
      ctx.moveTo(-3, -2);
      ctx.quadraticCurveTo(-2, -10, 0, -12);
      ctx.quadraticCurveTo(3, -8, 3, -2);
      ctx.fill();
      break;
    case 'shelter':
      ctx.fillStyle = '#a98b4f';
      ctx.beginPath();
      ctx.moveTo(-11, 7);
      ctx.lineTo(0, -11);
      ctx.lineTo(11, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5a4326';
      ctx.beginPath();
      ctx.moveTo(-4, 7);
      ctx.lineTo(0, 0);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      break;
    case 'bandage':
      ctx.fillStyle = '#efe4c8';
      ctx.save();
      ctx.rotate(-0.6);
      ctx.fillRect(-10, -4, 20, 8);
      ctx.restore();
      ctx.fillStyle = '#d9534a';
      ctx.fillRect(-2, -2, 4, 4);
      break;
    default:
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
  }
  ctx.restore();
}

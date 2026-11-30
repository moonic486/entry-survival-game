// Emberwild's game loop and rules: the title screen, the run, the day-clock transitions, what a
// click does (gather, strike, place a building, feed a fire), eating, crafting, and the win and
// death states. main.js only wires the modules together; each job lives in its own file.
import { CAMPFIRE, COLORS, ITEMS, NIGHTS_TO_WIN, PLAYER, RECIPES } from './config.js';
import { DayClock } from './time.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Inventory, Structures, costLabel, recipeById } from './craft.js';
import { ThreatDirector } from './threat.js';
import { Particles } from './particles.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { craftButtonRect, craftRowAt, drawEndScreen, drawHud, drawTitleScreen } from './hud.js';
import { stageShot, stageTitle } from './shots.js';

const MAX_TOASTS = 3;

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.particles = new Particles(17);
    this.clock = new DayClock();
    this.world = new World(7);
    this.player = new Player(this.world.spawn.x, this.world.spawn.y);
    this.inventory = new Inventory();
    this.structures = new Structures();
    this.threats = new ThreatDirector();
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.time = 0;
    this.dt = 1 / 60;
    this.mode = 'title';
    this.shot = null;
    this.craftOpen = false;
    this.buildMode = null;
    this.gear = { spear: false };
    this.torch = 0;
    this.rain = 0;
    this.nightsSurvived = 0;
    this.wolvesDriven = 0;
    this.toasts = [];
    this.hint = '';
    this.cursor = { x: this.width / 2, y: this.height / 2, inside: false };
    this.hoverNode = null;
    this.pursue = null;
    this.lastPhase = this.clock.phase.id;
    this.emberTimer = 0;
    this.smokeTimer = 0;
    this.fireflyTimer = 0;
    this.dawnToastShown = false;
    this.sound = () => {};
    this.statusEl = document.getElementById('status');
    this.statusTimer = 0;
    this.newRun(7);
    this.mode = 'title';
    stageTitle(this);
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.lastFrame = performance.now();
    });
    this.lastFrame = performance.now();
  }

  resize() {
    this.renderer.resize();
    this.width = window.innerWidth;
    this.height = window.innerHeight;
  }

  /** A fresh island, a fresh survivor, and the first morning. */
  newRun(seed) {
    this.seed = seed;
    this.world = new World(seed);
    this.clock.reset(0.025);
    this.player.reset(this.world.spawn.x, this.world.spawn.y);
    this.inventory.reset({ berry: 2 });
    this.structures.reset();
    this.threats.reset();
    this.particles.reset();
    this.toasts = [];
    this.craftOpen = false;
    this.buildMode = null;
    this.gear.spear = false;
    this.torch = 0;
    this.rain = 0;
    this.nightsSurvived = 0;
    this.wolvesDriven = 0;
    this.pursue = null;
    this.lastPhase = this.clock.phase.id;
    this.time = 0;
    this.hint = '';
    this.renderer.camera.snapTo(this.player.x, this.player.y - 18);
    this.mode = 'play';
  }

  startPlaying() {
    this.mode = 'play';
    this.toast('Gather wood and stone before dusk', 'default', 4.4);
    this.lastPhase = this.clock.phase.id;
  }

  boot() {
    const params = new URLSearchParams(window.location.search);
    this.shot = params.get('shot');
    if (this.shot) {
      stageShot(this, this.shot, Number(params.get('seed')) || 7);
    }
    this.mode = this.shot ? 'play' : 'title';
    this.loop(performance.now());
  }

  loop(now) {
    const raw = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0, raw));
    this.dt = dt || 1 / 60;
    this.time += this.dt;
    if (this.shot) this.updateStaged(this.dt);
    else this.update(this.dt);
    this.draw();
    this.input.endFrame();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    if (this.mode === 'play') {
      this.clock.update(dt);
      this.onClockChanged();
      this.updatePlayer(dt);
      this.threats.update(dt, this);
      this.structures.update(dt, this);
      this.particles.update(dt);
      this.inventory.update(dt);
      this.world.update(dt);
      this.updateTorch(dt);
      this.updateRain(dt);
      this.updateAmbient(dt);
      this.updateBuildGhost();
      this.renderer.camera.follow(this.player, dt, this.world);
      this.hint = this.contextHint();
      this.handlePlayInput();
    } else if (this.mode === 'title') {
      this.particles.update(dt);
      this.world.update(dt);
      for (const fire of this.structures.campfires()) fire.flicker += dt * 9;
      this.emitFireFx(dt);
      this.renderer.camera.follow(this.player, dt, this.world);
      const titleClicks = this.input.takeClicks();
      if (this.input.wasPressed('Enter', 'Space', 'KeyR') || titleClicks.length > 0) {
        this.newRun((Math.random() * 100000) | 0);
        this.startPlaying();
      }
    } else if (this.mode === 'dead' || this.mode === 'win') {
      this.particles.update(dt);
      this.updateAmbient(dt);
      this.emitFireFx(dt);
      const clicks = this.input.takeClicks();
      if (clicks.length > 0 || this.input.wasPressed('KeyR', 'Enter', 'Space')) {
        this.newRun((Math.random() * 100000) | 0);
        this.startPlaying();
      }
    }
    this.updateToasts(dt);
    this.cursor = { ...this.input.pointer };
    this.hoverNode = this.cursor.inside
      ? this.world.nodeAtPoint(this.renderer.camera.toWorld(this.cursor.x, this.cursor.y).x, this.renderer.camera.toWorld(this.cursor.x, this.cursor.y).y)
      : null;
    this.publishStatus();
  }

  /** A staged screenshot: the world is alive (fire, smoke, fireflies) but the scene holds still. */
  updateStaged(dt) {
    this.particles.update(dt);
    for (const fire of this.structures.campfires()) fire.flicker += dt * 9;
    for (const wolf of this.threats.wolves) wolf.anim += dt * 0.8;
    this.player.bob += dt * 2.2;
    this.emitFireFx(dt);
    this.updateAmbient(dt);
    this.hint = this.shotHint();
  }

  updatePlayer(dt) {
    const player = this.player;
    const axis = this.input.axis();
    if (axis.x !== 0 || axis.y !== 0) {
      this.pursue = null;
      player.walk(axis.x, axis.y, dt, this.world);
    } else if (this.pursue) {
      const target = this.pursue;
      if (target.depleted || !this.world.nodes.includes(target)) {
        this.pursue = null;
        player.moving = false;
      } else {
        const d = Math.hypot(target.x - player.x, target.y - player.y);
        if (d > PLAYER.reach * 0.72) {
          player.walk(target.x - player.x, target.y - player.y, dt, this.world);
        } else {
          this.pursue = null;
          player.moving = false;
          player.startGather(target);
        }
      }
    } else {
      player.moving = false;
    }
    player.clampToWorld(this.world);
    player.update(dt, this.world, this.clock, this);
  }

  updateTorch(dt) {
    if (this.torch > 0) {
      this.torch = Math.max(0, this.torch - dt);
      if (this.torch === 0) this.toast('Your torch gutters out', 'warn');
    }
  }

  updateRain(dt) {
    const target = this.clock.isNight ? Math.min(0.85, 0.22 + this.clock.day * 0.16) : 0;
    this.rain += (target - this.rain) * Math.min(1, dt * 0.7);
  }

  updateAmbient(dt) {
    // Fireflies drift out over the grass once the light is low.
    if (this.clock.darkness > 0.45) {
      this.fireflyTimer -= dt;
      if (this.fireflyTimer <= 0) {
        this.fireflyTimer = 0.32;
        const count = this.particles.list.filter((p) => p.type === 'firefly').length;
        if (count < 26) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 90 + Math.random() * 260;
          this.particles.firefly(this.player.x + Math.cos(angle) * radius, this.player.y + Math.sin(angle) * radius * 0.6);
        }
      }
    }
  }

  emitFireFx(dt) {
    this.emberTimer -= dt;
    this.smokeTimer -= dt;
    if (this.emberTimer <= 0) {
      this.emberTimer = 0.08;
      for (const fire of this.structures.list) {
        if (fire.kind === 'campfire' && fire.lit) this.particles.ember(fire.x, fire.y - 12);
      }
    }
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.5;
      for (const fire of this.structures.list) {
        if (fire.kind === 'campfire' && fire.lit) this.particles.smoke(fire.x, fire.y - 30);
      }
    }
  }

  onClockChanged() {
    const now = this.clock.phase.id;
    if (now === this.lastPhase) return;
    const previous = this.lastPhase;
    this.lastPhase = now;
    if (now === 'dusk') {
      this.toast('The sun is dropping — get a fire going', 'default', 4.2);
    } else if (now === 'night') {
      this.toast('Night falls. Stay inside the firelight', 'danger', 4.6);
    } else if (now === 'dawn' && previous === 'night') {
      this.nightsSurvived += 1;
      if (this.nightsSurvived >= NIGHTS_TO_WIN) {
        this.mode = 'win';
        this.toast('Rescue sails at dawn', 'good', 5);
      } else {
        this.toast(`Dawn — night ${this.nightsSurvived} survived`, 'good', 4.4);
      }
    }
  }

  contextHint() {
    if (this.buildMode) return `${this.buildMode.recipe.name}: ${this.buildMode.reason}`;
    if (this.craftOpen) return 'Click a recipe · Esc closes the bench';
    const near = this.structures.nearest(this.player.x, this.player.y, 'campfire');
    if (near && near.distance < 96 && near.structure.fuel < 30) return 'Press F to feed the campfire';
    if (this.player.hunger < 30 && this.inventory.count('berry') > 0) return 'Press E to eat a berry';
    if (this.threats.living().length > 0) return this.gear.spear ? 'Click a wolf to strike with the spear' : 'Wolves hunt the dark — get to the fire';
    return 'WASD move · Click to gather · C craft · E eat · F feed fire';
  }

  shotHint() {
    switch (this.shot) {
      case 'cover':
        return 'WASD move · Click to gather · C craft & build';
      case 'craft':
        return 'Campfire selected · click the ground to place it';
      case 'night':
        return 'Feeding the fire holds the wolves back';
      default:
        return 'Click a wolf to thrust the spear';
    }
  }

  handlePlayInput() {
    const clicks = this.input.takeClicks();
    for (const click of clicks) {
      if (click.button === 2) {
        this.cancelMode();
        continue;
      }
      this.onClick(click.x, click.y);
    }
    if (this.input.wasPressed('KeyC')) this.toggleCraft();
    if (this.input.wasPressed('KeyE')) this.player.eat(this);
    if (this.input.wasPressed('KeyF')) this.feedFire();
    if (this.input.wasPressed('Escape')) this.cancelMode();
    if (this.input.wasPressed('KeyR') && this.mode === 'dead') {
      this.newRun((Math.random() * 100000) | 0);
      this.startPlaying();
    }
  }

  onClick(sx, sy) {
    const world = this.renderer.camera.toWorld(sx, sy);
    const button = craftButtonRect(this.width, this.height);
    if (
      sx > button.x &&
      sx < button.x + button.width &&
      sy > button.y &&
      sy < button.y + button.height
    ) {
      this.toggleCraft();
      return;
    }
    if (this.craftOpen) {
      const recipe = craftRowAt(this.width, sx, sy);
      if (recipe) this.chooseRecipe(recipe.id);
      return;
    }
    if (this.buildMode) {
      this.placeBuilding(world.x, world.y);
      return;
    }
    // Clicking the fire feeds it; clicking a structure explains it.
    const fire = this.structures.nearest(world.x, world.y, 'campfire');
    if (fire && fire.distance < 52) {
      if (Math.hypot(fire.structure.x - this.player.x, fire.structure.y - this.player.y) > 110) {
        this.toast('Walk closer to the fire to feed it', 'warn');
      } else {
        this.feedFire();
      }
      return;
    }
    const shelter = this.structures.nearest(world.x, world.y, 'shelter');
    if (shelter && shelter.distance < 60) {
      this.toast('A shelter mends you while you stand inside it', 'default');
      return;
    }
    const wolf = this.threatAt(world.x, world.y);
    if (wolf) {
      if (!this.gear.spear) {
        this.toast('Bare hands will not do — craft a spear (C)', 'warn');
      } else if (Math.hypot(wolf.x - this.player.x, wolf.y - this.player.y) <= PLAYER.attackRange) {
        this.player.faceTowards(wolf.x, wolf.y);
        this.player.startAttack(wolf);
      } else {
        this.toast('Too far — get within a spear’s length', 'warn');
      }
      return;
    }
    const node = this.world.nodeAtPoint(world.x, world.y);
    if (node) {
      const d = Math.hypot(node.x - this.player.x, node.y - this.player.y);
      this.player.faceTowards(node.x, node.y);
      if (d <= PLAYER.reach) this.player.startGather(node);
      else this.pursue = node;
    }
  }

  threatAt(x, y) {
    let best = null;
    let bestDist = 40;
    for (const wolf of this.threats.living()) {
      const d = Math.hypot(wolf.x - x, wolf.y - (y - 10));
      if (d < bestDist) {
        best = wolf;
        bestDist = d;
      }
    }
    return best;
  }

  toggleCraft() {
    this.craftOpen = !this.craftOpen;
    if (this.craftOpen) this.buildMode = null;
  }

  cancelMode() {
    if (this.craftOpen) this.craftOpen = false;
    else if (this.buildMode) {
      this.buildMode = null;
      this.toast('Build cancelled', 'default');
    }
  }

  chooseRecipe(id) {
    const recipe = recipeById(id);
    if (!recipe) return;
    if (!this.inventory.canAfford(recipe.cost)) {
      this.toast(`Need ${costLabel(recipe.cost)}`, 'warn');
      return;
    }
    if (recipe.kind === 'build') {
      this.craftOpen = false;
      this.buildMode = { recipe, x: this.player.x, y: this.player.y + 40, valid: false, reason: 'Aim at open ground' };
      this.toast(`${recipe.name} selected — click the ground`, 'default', 3.4);
      return;
    }
    if (!this.inventory.pay(recipe.cost)) return;
    if (id === 'spear') {
      this.gear.spear = true;
      this.toast('Flint spear in hand — click a wolf to strike', 'good');
    } else if (id === 'torch') {
      this.torch = Math.min(150, this.torch + 55);
      this.toast('Torch lit — 55 seconds of light', 'good');
    } else if (id === 'bandage') {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 30);
      this.toast('Herb wrap — 30 health restored', 'good');
      this.particles.text(this.player.x, this.player.y - 46, '+30', '#9fd08a', 18);
    }
    this.craftOpen = false;
  }

  updateBuildGhost() {
    if (!this.buildMode) return;
    const world = this.renderer.camera.toWorld(this.input.pointer.x, this.input.pointer.y);
    this.buildMode.x = world.x;
    this.buildMode.y = world.y;
    let reason = this.world.canPlace(world.x, world.y, this.structures.list);
    if (!reason && Math.hypot(world.x - this.player.x, world.y - this.player.y) > 280) reason = 'Too far from you';
    if (!reason && !this.inventory.canAfford(this.buildMode.recipe.cost)) reason = `Need ${costLabel(this.buildMode.recipe.cost)}`;
    this.buildMode.valid = !reason;
    this.buildMode.reason = reason ?? 'Click to build here';
  }

  placeBuilding(x, y) {
    const mode = this.buildMode;
    if (!mode) return;
    const reason = this.world.canPlace(x, y, this.structures.list);
    if (reason) {
      this.toast(reason, 'warn');
      return;
    }
    if (Math.hypot(x - this.player.x, y - this.player.y) > 280) {
      this.toast('Too far from you — step closer', 'warn');
      return;
    }
    if (!this.inventory.pay(mode.recipe.cost)) {
      this.toast(`Need ${costLabel(mode.recipe.cost)}`, 'warn');
      return;
    }
    const structure = this.structures.add(mode.recipe.id, x, y);
    this.particles.burst(x, y, '#d9b878', 14, { speed: 120, lift: 60 });
    this.toast(`${mode.recipe.name} built`, 'good', 3.2);
    if (mode.recipe.id === 'campfire') {
      this.particles.text(x, y - 40, 'Fire lit', '#ffce8a', 17);
      structure.fuel = CAMPFIRE.fuelMax * 0.8;
      structure.lit = true;
    } else {
      this.particles.text(x, y - 40, 'Shelter raised', '#e8d8b0', 17);
    }
    this.buildMode = null;
  }

  feedFire() {
    const near = this.structures.nearest(this.player.x, this.player.y, 'campfire');
    if (!near || near.distance > 96) {
      this.toast('Stand beside a campfire to feed it', 'warn');
      return;
    }
    if (this.inventory.count('wood') < 1) {
      this.toast('No wood to burn — gather some first', 'warn');
      return;
    }
    this.inventory.take('wood', 1);
    const fire = this.structures.refuel(this.player.x, this.player.y, 1);
    this.particles.burst(fire.x, fire.y - 10, '#ffb45c', 10, { speed: 80, lift: 70 });
    this.particles.text(fire.x, fire.y - 44, '+26 fuel', '#ffce8a', 15);
    this.toast(`Fed the fire — ${Math.ceil(fire.fuel)} wood left`, 'good', 2.6);
  }

  // ---- events the other modules call ----

  resolveGather(node) {
    if (!node || node.depleted) return;
    const d = Math.hypot(node.x - this.player.x, node.y - this.player.y);
    if (d > PLAYER.reach + 26) return;
    const result = this.world.gather(node);
    if (!result) return;
    this.inventory.add(result.item, result.amount);
    const color = { wood: '#d7a463', stone: '#cfd6de', berry: '#e2647c', fiber: '#e6d79a' }[result.item] ?? '#f1e3c6';
    this.particles.text(node.x, node.y - 42, `+${result.amount} ${ITEMS[result.item].name}`, color, 16);
    this.particles.burst(node.x, node.y - 14, result.item === 'berry' ? '#d4516a' : result.item === 'stone' ? '#b9c0c9' : '#c08a4a', 7, { speed: 80, lift: 40 });
    this.renderer.camera.shake = 0.18;
    if (result.depleted) {
      this.toast(`${node.kind === 'tree' ? 'The tree' : node.kind === 'rock' ? 'The outcrop' : 'The bush'} is spent — it will grow back`, 'default', 2.8);
    }
  }

  resolveAttack(wolf, inRange) {
    if (!this.gear.spear || !wolf || wolf.dead) return;
    const d = Math.hypot(wolf.x - this.player.x, wolf.y - this.player.y);
    if (!inRange || d > PLAYER.attackRange + 26) {
      this.toast('The thrust falls short', 'warn', 1.8);
      return;
    }
    wolf.hit(PLAYER.attackDamage, this.player.x, this.player.y, this);
    this.particles.burst(wolf.x, wolf.y - 20, '#e8d8b0', 9, { speed: 110 });
    this.renderer.camera.shake = 0.45;
  }

  onPlayerHurt(amount) {
    this.renderer.camera.shake = 0.55;
    this.particles.text(this.player.x, this.player.y - 52, `-${amount}`, '#ff9a86', 18);
    this.particles.burst(this.player.x, this.player.y - 20, '#c8425a', 8, { speed: 90 });
  }

  onPlayerDeath() {
    this.mode = 'dead';
    this.craftOpen = false;
    this.buildMode = null;
    this.renderer.camera.shake = 1;
    this.toast('The island keeps what it takes', 'danger', 6);
  }

  onWolfDown(wolf) {
    this.wolvesDriven += 1;
    this.toast('Wolf driven off', 'good', 2.6);
    this.particles.burst(wolf.x, wolf.y - 20, '#5a5a66', 16, { speed: 120 });
    this.renderer.camera.shake = 0.6;
  }

  onWolfGrowl(wolf) {
    if (Math.hypot(wolf.x - this.player.x, wolf.y - this.player.y) < 260) {
      this.toast('A low growl, just past the light', 'danger', 2.4);
    }
  }

  onFireDied() {
    this.toast('Your campfire has gone out — feed it wood', 'danger', 4.6);
  }

  toast(text, kind = 'default', life = 3.2) {
    this.toasts.push({ text, kind, life, maxLife: life });
    while (this.toasts.length > MAX_TOASTS) this.toasts.shift();
  }

  updateToasts(dt) {
    for (const toast of this.toasts) toast.life -= dt;
    this.toasts = this.toasts.filter((toast) => toast.life > 0);
  }

  publishStatus() {
    this.statusTimer += this.dt;
    if (this.statusTimer < 4 || !this.statusEl) return;
    this.statusTimer = 0;
    const { player, clock } = this;
    this.statusEl.textContent = `${clock.moodLabel}, day ${clock.day}. Health ${Math.ceil(player.health)}. Hunger ${Math.ceil(player.hunger)}. Wood ${this.inventory.count('wood')}, stone ${this.inventory.count('stone')}, berries ${this.inventory.count('berry')}, fibre ${this.inventory.count('fiber')}.`;
  }

  // ---- drawing ----

  draw() {
    this.renderer.draw(this);
    if (this.mode === 'title') drawTitleScreen(this.renderer.ctx, this, this.width, this.height);
    else if (this.mode === 'dead' || this.mode === 'win') {
      drawHud(this.renderer.ctx, this);
      drawEndScreen(this.renderer.ctx, this, this.width, this.height);
    } else {
      drawHud(this.renderer.ctx, this);
    }
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
game.boot();
window.__emberwild = game;

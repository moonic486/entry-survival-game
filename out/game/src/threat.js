// The wolves and the night that sends them. A wolf stalks at the edge of the firelight, charges
// when the survivor is out in the open, winds up and bites, and breaks off when a spear finds it.
// The director decides how many come with each night and calls them home at dawn.
import { CAMPFIRE, WOLF } from './config.js';
import { clamp, makeRng } from './random.js';

const NIGHT_PACKS = [1, 2, 3];

export class Wolf {
  constructor(x, y, night = 1, seed = 1) {
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.homeY = y;
    this.hp = WOLF.hp;
    this.maxHp = WOLF.hp;
    this.night = night;
    this.state = 'stalk';
    this.stateTimer = 0;
    this.anim = Math.random() * 10;
    this.facing = -1;
    this.biteTimer = 0.6;
    this.hitFlash = 0;
    this.dead = false;
    this.fade = 1;
    this.hold = false;
    this.speed = WOLF.speed + (night - 1) * 8;
    this.radius = 18;
    this.eyeGlow = 0;
    this.rng = makeRng(seed * 977 + Math.round(x + y));
    this.strafe = this.rng() > 0.5 ? 1 : -1;
    this.growlCooldown = 2 + this.rng() * 4;
  }

  get alive() {
    return !this.dead;
  }

  /** A spear hit: knock the wolf back, interrupt its bite, and drive it off when its hp runs out. */
  hit(amount, fromX, fromY, game) {
    if (this.dead) return;
    this.hp -= amount;
    this.hitFlash = 0.3;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.x += (dx / d) * 26;
    this.y += (dy / d) * 26;
    this.state = 'stagger';
    this.stateTimer = 0.32;
    this.biteTimer = Math.max(this.biteTimer, 0.6);
    if (game && game.burst) game.burst(this.x, this.y - 20, '#d9c7a8', 7);
    if (this.hp <= 0) {
      this.dead = true;
      this.state = 'down';
      this.stateTimer = 0;
      this.fade = 1;
      if (game && game.onWolfDown) game.onWolfDown(this);
    }
  }

  update(dt, game) {
    this.anim += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3);
    if (this.dead) {
      this.fade = Math.max(0, this.fade - dt * 0.9);
      return;
    }
    if (this.hold) return;

    const { player, structures, clock, world } = game;
    const fire = structures.firelightAt(player.x, player.y);
    const distToPlayer = Math.hypot(player.x - this.x, player.y - this.y);
    const nearestFire = structures.nearest(this.x, this.y, 'campfire');
    const repelled = nearestFire && nearestFire.structure.lit && nearestFire.distance < CAMPFIRE.repelRadius;

    this.stateTimer += dt;
    this.biteTimer = Math.max(0, this.biteTimer - dt);
    this.growlCooldown -= dt;
    if (clock.isDay && clock.phase.id !== 'dusk') this.state = 'flee';

    if (this.state === 'stagger') {
      if (this.stateTimer > 0.34) this.state = 'stalk';
      return;
    }

    if (this.state === 'flee') {
      const dx = this.x - player.x;
      const dy = this.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      this.moveBy((dx / d) * this.speed * 1.4 * dt, (dy / d) * this.speed * 1.4 * dt, world);
      this.facing = dx < 0 ? -1 : 1;
      if (d > 760) this.fade = Math.max(0, this.fade - dt);
      return;
    }

    let targetX = player.x;
    let targetY = player.y;
    if (fire) {
      // The survivor is inside the fire ring: hold the edge of the light and pace there.
      const angle = Math.atan2(this.y - fire.y, this.x - fire.x);
      targetX = fire.x + Math.cos(angle) * (CAMPFIRE.repelRadius + 26);
      targetY = fire.y + Math.sin(angle) * (CAMPFIRE.repelRadius + 26);
    }

    const toTarget = Math.hypot(targetX - this.x, targetY - this.y);
    this.facing = targetX < this.x ? -1 : 1;

    if (distToPlayer < WOLF.biteRange && !fire && this.state !== 'windup' && this.state !== 'recover') {
      this.state = 'windup';
      this.stateTimer = 0;
    }

    switch (this.state) {
      case 'windup': {
        if (this.stateTimer >= WOLF.biteWindup) {
          if (distToPlayer < WOLF.biteRange + 16 && this.biteTimer <= 0) {
            player.damage(WOLF.biteDamage, this.x, this.y, game);
            this.biteTimer = WOLF.biteCooldown;
            if (game.sound) game.sound('bite');
          }
          this.state = 'recover';
          this.stateTimer = 0;
        }
        break;
      }
      case 'recover': {
        if (this.stateTimer > 0.5) this.state = 'charge';
        const away = Math.atan2(this.y - player.y, this.x - player.x);
        this.moveBy(Math.cos(away) * 50 * dt, Math.sin(away) * 50 * dt, world);
        break;
      }
      case 'charge': {
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = clock.t > 0.8 ? WOLF.chargeSpeed * 1.12 : WOLF.chargeSpeed;
        this.moveBy((dx / d) * speed * dt, (dy / d) * speed * dt, world);
        if (distToPlayer > WOLF.sight * 1.3) this.state = 'stalk';
        if (distToPlayer < WOLF.biteRange && !fire) {
          this.state = 'windup';
          this.stateTimer = 0;
        }
        break;
      }
      case 'stalk':
      default: {
        const orbit = fire ? 70 : 130;
        if (toTarget > orbit) {
          const dx = targetX - this.x;
          const dy = targetY - this.y;
          const d = Math.hypot(dx, dy) || 1;
          this.moveBy((dx / d) * this.speed * dt, (dy / d) * this.speed * dt, world);
        } else {
          const angle = Math.atan2(this.y - targetY, this.x - targetX) + this.strafe * 0.55 * dt;
          const radius = Math.max(orbit, Math.hypot(this.x - targetX, this.y - targetY));
          this.moveBy(
            (targetX + Math.cos(angle) * radius - this.x) * 0.9,
            (targetY + Math.sin(angle) * radius - this.y) * 0.9,
            world,
          );
        }
        if (distToPlayer < WOLF.sight && !fire && this.biteTimer <= 0.15) {
          this.state = 'charge';
          this.stateTimer = 0;
          if (game.sound) game.sound('growl');
        }
        if (repelled) this.state = 'stalk';
        break;
      }
    }

    if (this.growlCooldown <= 0 && distToPlayer < 300 && game && game.onWolfGrowl) {
      this.growlCooldown = 6 + this.rng() * 6;
      game.onWolfGrowl(this);
    }
    this.eyeGlow = clamp(1 - distToPlayer / 520, 0, 1);
  }

  moveBy(dx, dy, world) {
    if (!world.isWalkable(this.x + dx, this.y + dy)) {
      // Slide along the obstacle rather than stopping dead at the shoreline.
      if (world.isWalkable(this.x + dx, this.y)) this.x += dx;
      else if (world.isWalkable(this.x, this.y + dy)) this.y += dy;
      else {
        this.x -= dx * 0.6;
        this.y -= dy * 0.6;
      }
      return;
    }
    this.x += dx;
    this.y += dy;
  }
}

export class ThreatDirector {
  constructor() {
    this.wolves = [];
    this.spawnedNight = -1;
    this.pendingHowl = 0;
    this.rng = makeRng(4242);
  }

  reset() {
    this.wolves = [];
    this.spawnedNight = -1;
    this.pendingHowl = 0;
  }

  update(dt, game) {
    const { clock, world, player, structures } = game;
    for (const wolf of this.wolves) wolf.update(dt, game);
    this.wolves = this.wolves.filter((wolf) => !wolf.dead || wolf.fade > 0.02);

    if (clock.isNight) {
      const night = clock.day;
      if (this.spawnedNight !== night) {
        this.spawnedNight = night;
        this.pendingHowl = 2.2;
        if (game.toast) game.toast('A howl rolls over the ridge…', 'danger');
      }
      if (this.pendingHowl > 0) {
        this.pendingHowl -= dt;
        if (this.pendingHowl <= 0) this.spawnPack(game, night);
      }
      // Late in the night the pack grows bolder and one more wolf may slip in.
      if (clock.t > 0.9 && this.wolves.length < Math.min(4, night + 1) && this.rng() < dt * 0.02) {
        this.spawnOne(game, clock.day);
      }
    } else if (this.wolves.length > 0) {
      for (const wolf of this.wolves) if (!wolf.dead) wolf.state = 'flee';
    }
  }

  spawnPack(game, night) {
    const count = NIGHT_PACKS[Math.min(night - 1, NIGHT_PACKS.length - 1)] ?? 3;
    const startAngle = this.rng() * Math.PI * 2;
    for (let i = 0; i < count; i += 1) {
      const angle = startAngle + (i / count) * Math.PI * 2 + this.rng() * 0.3;
      this.spawnAt(game, angle, 400 + this.rng() * 90, night);
    }
    if (game.sound) game.sound('howl');
  }

  spawnOne(game, night) {
    this.spawnAt(game, this.rng() * Math.PI * 2, 430, night);
  }

  spawnAt(game, angle, distance, night) {
    const { player, world } = game;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const a = angle + attempt * 0.6;
      const d = distance + attempt * 12;
      const x = player.x + Math.cos(a) * d;
      const y = player.y + Math.sin(a) * d;
      if (!world.isWalkable(x, y)) continue;
      const wolf = new Wolf(x, y, night, this.rng.int(1, 9999));
      this.wolves.push(wolf);
      return wolf;
    }
    return null;
  }

  nearestTo(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const wolf of this.wolves) {
      if (wolf.dead) continue;
      const d = Math.hypot(wolf.x - x, wolf.y - y);
      if (d < bestDist) {
        best = wolf;
        bestDist = d;
      }
    }
    return best ? { wolf: best, distance: bestDist } : null;
  }

  living() {
    return this.wolves.filter((wolf) => !wolf.dead);
  }
}

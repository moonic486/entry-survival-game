// The survivor: walking, swinging at a resource, thrusting a spear at a wolf, eating, and the slow
// arithmetic of hunger, health, exhaustion and invulnerability that makes a night dangerous.
import { HEALTH_MAX, HUNGER_DRAIN, HUNGER_MAX, PLAYER, STARVE_DAMAGE } from './config.js';
import { clamp } from './random.js';

export class Player {
  constructor(x = 0, y = 0) {
    this.maxHealth = HEALTH_MAX;
    this.maxHunger = HUNGER_MAX;
    this.x = x;
    this.y = y;
    this.radius = PLAYER.radius;
    this.reset(x, y);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.health = this.maxHealth;
    this.hunger = 64;
    this.facing = 'down';
    this.moving = false;
    this.walkPhase = 0;
    this.bob = 0;
    this.hurtFlash = 0;
    this.invuln = 0;
    this.dead = false;
    this.action = null;
    this.target = null;
    this.pursue = null;
    this.knockX = 0;
    this.knockY = 0;
    this.regenDelay = 0;
    this.starveTimer = 0;
    this.lastMoveX = 0;
    this.lastMoveY = 0;
    this.eatFlash = 0;
    this.distanceWalked = 0;
  }

  get isBusy() {
    return this.action !== null;
  }

  get healthRatio() {
    return clamp(this.health / this.maxHealth, 0, 1);
  }

  get hungerRatio() {
    return clamp(this.hunger / this.maxHunger, 0, 1);
  }

  /** Walk in a direction for this frame, sliding along water and cliffs instead of sticking. */
  walk(dx, dy, dt, world) {
    if (this.dead) return;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) {
      this.moving = false;
      return;
    }
    const nx = dx / length;
    const ny = dy / length;
    const step = PLAYER.speed * dt;
    let movedX = 0;
    let movedY = 0;
    if (world.isWalkable(this.x + nx * step, this.y)) {
      this.x += nx * step;
      movedX = nx * step;
    }
    if (world.isWalkable(this.x, this.y + ny * step)) {
      this.y += ny * step;
      movedY = ny * step;
    }
    if (Math.abs(nx) > Math.abs(ny)) this.facing = nx > 0 ? 'right' : 'left';
    else if (Math.abs(ny) > 0.1) this.facing = ny > 0 ? 'down' : 'up';
    const moved = Math.hypot(movedX, movedY);
    this.moving = moved > 0.01;
    this.distanceWalked += moved;
    if (this.moving) this.walkPhase += moved * 0.055;
    this.lastMoveX = nx;
    this.lastMoveY = ny;
  }

  faceTowards(x, y) {
    const dx = x - this.x;
    const dy = y - this.y;
    if (Math.abs(dx) > Math.abs(dy)) this.facing = dx > 0 ? 'right' : 'left';
    else this.facing = dy > 0 ? 'down' : 'up';
  }

  startGather(node) {
    if (this.dead || this.isBusy || !node) return false;
    this.pursue = null;
    this.target = node;
    this.faceTowards(node.x, node.y);
    this.action = { type: 'gather', node, timer: 0, duration: PLAYER.swingTime, fired: false };
    return true;
  }

  startAttack(wolf) {
    if (this.dead || this.isBusy || !wolf) return false;
    this.pursue = null;
    this.target = wolf;
    this.faceTowards(wolf.x, wolf.y);
    const dist = Math.hypot(wolf.x - this.x, wolf.y - this.y);
    this.action = { type: 'attack', wolf, timer: 0, duration: PLAYER.attackTime, fired: false, inRange: dist <= PLAYER.attackRange };
    return true;
  }

  cancelAction() {
    this.action = null;
  }

  damage(amount, sourceX, sourceY, game) {
    if (this.dead || this.invuln > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invuln = PLAYER.invulnTime;
    this.hurtFlash = 1;
    this.regenDelay = 5;
    const dx = this.x - sourceX;
    const dy = this.y - sourceY;
    const d = Math.hypot(dx, dy) || 1;
    this.knockX = (dx / d) * 190;
    this.knockY = (dy / d) * 190;
    this.action = null;
    if (game && game.onPlayerHurt) game.onPlayerHurt(amount, this);
    if (this.health <= 0) {
      this.dead = true;
      if (game && game.onPlayerDeath) game.onPlayerDeath();
    }
    return true;
  }

  eat(game) {
    if (this.dead) return false;
    if (!game.inventory.take('berry', 1)) {
      if (game.toast) game.toast('No berries left — find a bush', 'warn');
      return false;
    }
    const before = this.hunger;
    this.hunger = Math.min(this.maxHunger, this.hunger + PLAYER.eatHunger);
    this.health = Math.min(this.maxHealth, this.health + PLAYER.eatHealth);
    this.eatFlash = 1;
    if (game.toast) game.toast(`Ate a berry  +${Math.round(this.hunger - before)} hunger`, 'good');
    if (game.burst) game.burst(this.x, this.y - 26, '#d4516a', 8);
    if (game.sound) game.sound('eat');
    return true;
  }

  update(dt, world, clock, game) {
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2);
    this.eatFlash = Math.max(0, this.eatFlash - dt * 1.6);
    this.invuln = Math.max(0, this.invuln - dt);
    this.regenDelay = Math.max(0, this.regenDelay - dt);

    // Knockback slides out under its own friction.
    if (Math.abs(this.knockX) > 1 || Math.abs(this.knockY) > 1) {
      const stepX = this.knockX * dt;
      const stepY = this.knockY * dt;
      if (world.isWalkable(this.x + stepX, this.y)) this.x += stepX;
      if (world.isWalkable(this.x, this.y + stepY)) this.y += stepY;
      this.knockX *= 0.86;
      this.knockY *= 0.86;
    }

    if (this.dead) {
      this.moving = false;
      return;
    }

    // Hunger is the clock behind the clock: it drains faster at night and on the move.
    const effort = this.moving ? 1.22 : 1;
    const nightTax = clock.isNight ? 1.2 : 1;
    this.hunger = Math.max(0, this.hunger - HUNGER_DRAIN * effort * nightTax * dt);
    if (this.hunger <= 0) {
      this.starveTimer += dt;
      if (this.starveTimer >= 1.4) {
        this.starveTimer = 0;
        this.damage(STARVE_DAMAGE, this.x, this.y - 1, game);
        if (game && game.toast) game.toast('Starving — eat something', 'warn');
      }
    } else {
      this.starveTimer = 0;
    }

    // A full belly and a quiet moment mend you slowly; a fire mends faster (craft.js applies that).
    if (this.hunger > 52 && this.health < this.maxHealth && this.regenDelay <= 0) {
      const rate = clock.isNight ? 0.45 : 0.9;
      this.health = Math.min(this.maxHealth, this.health + rate * dt);
    }

    if (this.moving) this.bob += dt * 9;
    else this.bob += dt * 2.2;

    if (this.action) {
      this.action.timer += dt;
      if (!this.action.fired && this.action.timer >= this.action.duration) {
        this.action.fired = true;
        if (this.action.type === 'gather') {
          if (game && game.resolveGather) game.resolveGather(this.action.node);
        } else if (this.action.type === 'attack') {
          if (game && game.resolveAttack) game.resolveAttack(this.action.wolf, this.action.inRange);
        }
      }
      if (this.action.timer >= this.action.duration + 0.06) this.action = null;
    }
  }

  /** Bounds the player inside the island, so a long slide can never leave them in the sea. */
  clampToWorld(world) {
    this.x = clamp(this.x, 52, world.cols * 48 - 52);
    this.y = clamp(this.y, 52, world.rows * 48 - 52);
  }
}

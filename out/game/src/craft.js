// The satchel, the workshop and the buildings it puts in the world. Inventory is four gathered
// resources with a stack count each; Structures owns the campfires and brush shelters, keeps the
// fires burning and answers the two questions the rest of the game asks of it: is there firelight
// here, and is there a shelter to crawl back to?
import { CAMPFIRE, RECIPES } from './config.js';

export class Inventory {
  constructor() {
    this.counts = { wood: 0, stone: 0, berry: 0, fiber: 0 };
    this.pulse = { wood: 0, stone: 0, berry: 0, fiber: 0 };
  }

  reset(start = {}) {
    for (const key of Object.keys(this.counts)) {
      this.counts[key] = start[key] ?? 0;
      this.pulse[key] = 0;
    }
  }

  count(item) {
    return this.counts[item] ?? 0;
  }

  add(item, amount) {
    if (!(item in this.counts)) return;
    this.counts[item] += amount;
    this.pulse[item] = 1;
  }

  take(item, amount = 1) {
    if (this.count(item) < amount) return false;
    this.counts[item] -= amount;
    return true;
  }

  canAfford(cost) {
    return Object.entries(cost).every(([item, amount]) => this.count(item) >= amount);
  }

  pay(cost) {
    if (!this.canAfford(cost)) return false;
    for (const [item, amount] of Object.entries(cost)) this.counts[item] -= amount;
    return true;
  }

  update(dt) {
    for (const key of Object.keys(this.pulse)) this.pulse[key] = Math.max(0, this.pulse[key] - dt * 2.4);
  }
}

export function recipeById(id) {
  return RECIPES.find((recipe) => recipe.id === id) ?? null;
}

/** The cost of a recipe written as "4 wood · 3 stone", for the craft panel. */
export function costLabel(cost) {
  return Object.entries(cost)
    .map(([item, amount]) => `${amount} ${item}`)
    .join('  ·  ');
}

export class Structures {
  constructor() {
    this.list = [];
  }

  reset() {
    this.list = [];
  }

  add(kind, x, y) {
    const structure = {
      kind,
      x,
      y,
      fuel: kind === 'campfire' ? CAMPFIRE.fuelMax * 0.72 : 0,
      lit: kind === 'campfire',
      flicker: Math.random() * Math.PI * 2,
      used: false,
    };
    this.list.push(structure);
    return structure;
  }

  campfires() {
    return this.list.filter((s) => s.kind === 'campfire');
  }

  shelters() {
    return this.list.filter((s) => s.kind === 'shelter');
  }

  nearest(x, y, kind = null) {
    let best = null;
    let bestDist = Infinity;
    for (const structure of this.list) {
      if (kind && structure.kind !== kind) continue;
      const d = Math.hypot(structure.x - x, structure.y - y);
      if (d < bestDist) {
        best = structure;
        bestDist = d;
      }
    }
    return best ? { structure: best, distance: bestDist } : null;
  }

  /** A lit campfire whose ring (x, y) is standing in, or null. */
  firelightAt(x, y) {
    for (const fire of this.campfires()) {
      if (!fire.lit) continue;
      if (Math.hypot(fire.x - x, fire.y - y) < CAMPFIRE.repelRadius) return fire;
    }
    return null;
  }

  shelterAt(x, y) {
    for (const shelter of this.shelters()) {
      if (shelter.used) continue;
      if (Math.hypot(shelter.x - x, shelter.y - y) < 92) return shelter;
    }
    return null;
  }

  /** Add a log to the nearest fire within reach. Returns the fire, or null. */
  refuel(x, y, wood = 1) {
    const near = this.nearest(x, y, 'campfire');
    if (!near || near.distance > 96) return null;
    const fire = near.structure;
    fire.fuel = Math.min(CAMPFIRE.fuelMax, fire.fuel + CAMPFIRE.fuelPerWood * wood);
    fire.lit = true;
    return fire;
  }

  update(dt, game) {
    for (const fire of this.campfires()) {
      if (fire.lit) {
        fire.fuel -= CAMPFIRE.fuelDrain * dt;
        if (fire.fuel <= 0) {
          fire.fuel = 0;
          fire.lit = false;
          if (game && game.onFireDied) game.onFireDied(fire);
        }
      }
      fire.flicker += dt * 9;
    }
    if (game && game.player) {
      const shelter = this.shelterAt(game.player.x, game.player.y);
      if (shelter) {
        if (game.player.health < game.player.maxHealth && game.player.hunger > 25) {
          game.player.health = Math.min(game.player.maxHealth, game.player.health + 1.6 * dt);
        }
      }
    }
  }
}

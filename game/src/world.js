// The island: terrain generated from a seed, the gatherable nodes that stand on it (trees, stone
// outcrops, berry bushes, fibre clumps), their regrowth, and the walkability and placement tests
// that movement, wolves and building all share.
import { COLORS, COLS, ROWS, TILE } from './config.js';
import { fbm, hash2, makeRng, smoothNoise } from './random.js';

export const WATER = 0;
export const SHALLOW = 1;
export const SAND = 2;
export const GRASS = 3;
export const DARK_GRASS = 4;
export const DIRT = 5;
export const ROCKY = 6;

const NODE_KINDS = {
  tree: { hp: 3, item: 'wood', yield: 1, regrow: 68, radius: 26, label: 'Tree' },
  rock: { hp: 4, item: 'stone', yield: 1, regrow: 84, radius: 24, label: 'Stone' },
  berry: { hp: 2, item: 'berry', yield: 2, regrow: 52, radius: 21, label: 'Berry bush' },
  fiber: { hp: 1, item: 'fiber', yield: 2, regrow: 42, radius: 19, label: 'Fibre' },
};

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.cols = COLS;
    this.rows = ROWS;
    this.tiles = new Uint8Array(COLS * ROWS);
    this.nodes = [];
    this.time = 0;
    this.nextId = 1;
    this.generate();
  }

  generate() {
    const rng = makeRng(this.seed);
    const cx = this.cols / 2;
    const cy = this.rows / 2;
    for (let ty = 0; ty < this.rows; ty += 1) {
      for (let tx = 0; tx < this.cols; tx += 1) {
        const nx = (tx - cx) / (this.cols * 0.5);
        const ny = (ty - cy) / (this.rows * 0.5);
        const radial = Math.hypot(nx * 1.02, ny * 1.22);
        const coast = fbm(tx * 0.11, ty * 0.11, this.seed) * 0.28;
        const d = radial + coast - 0.14;
        let tile;
        if (d > 0.86) tile = WATER;
        else if (d > 0.8) tile = SHALLOW;
        else if (d > 0.7) tile = SAND;
        else {
          const forest = smoothNoise(tx * 0.18 + 4, ty * 0.18 + 9, this.seed + 31);
          const stony = smoothNoise(tx * 0.22 + 40, ty * 0.22 + 2, this.seed + 77);
          tile = GRASS;
          if (forest > 0.62) tile = DARK_GRASS;
          if (stony > 0.74) tile = ROCKY;
        }
        this.tiles[ty * this.cols + tx] = tile;
      }
    }
    // A trampled clearing at the island's heart, where every survivor wakes.
    this.spawn = { x: cx * TILE, y: cy * TILE };
    for (let ty = 0; ty < this.rows; ty += 1) {
      for (let tx = 0; tx < this.cols; tx += 1) {
        const blend = smoothNoise(tx * 0.5 + 3, ty * 0.5 + 5, this.seed + 5);
        const d = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy);
        if (d < 2.59 && this.tiles[ty * this.cols + tx] >= GRASS && blend > 0.22) {
          this.tiles[ty * this.cols + tx] = DIRT;
        } else if (d < 3.3 && this.tiles[ty * this.cols + tx] === DARK_GRASS) {
          this.tiles[ty * this.cols + tx] = GRASS;
        }
      }
    }
    this.placeNodes(rng);
    this.placeStarterNodes();
  }

  placeNodes(rng) {
    for (let ty = 1; ty < this.rows - 1; ty += 1) {
      for (let tx = 1; tx < this.cols - 1; tx += 1) {
        const tile = this.tileAt(tx, ty);
        if (tile < SAND) continue;
        const x = tx * TILE + TILE / 2 + (rng() - 0.5) * 22;
        const y = ty * TILE + TILE / 2 + (rng() - 0.5) * 18;
        if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 128) continue;
        const density = smoothNoise(tx * 0.19 + 8, ty * 0.19 + 2, this.seed + 13);
        const roll = rng();
        if (tile === SAND) {
          if (roll < 0.035) this.addNode('fiber', x, y);
          else if (roll < 0.055) this.addNode('rock', x, y);
        } else if (tile === ROCKY) {
          if (roll < 0.28) this.addNode('rock', x, y);
          else if (roll < 0.36) this.addNode('fiber', x, y);
        } else if (tile === DARK_GRASS || density > 0.55) {
          if (roll < 0.46) this.addNode('tree', x, y);
          else if (roll < 0.55) this.addNode('fiber', x, y);
          else if (roll < 0.6) this.addNode('berry', x, y);
          else if (roll < 0.63) this.addNode('rock', x, y);
        } else if (roll < 0.12) {
          this.addNode('tree', x, y);
        } else if (roll < 0.2) {
          this.addNode('fiber', x, y);
        } else if (roll < 0.235) {
          this.addNode('berry', x, y);
        } else if (roll < 0.25) {
          this.addNode('rock', x, y);
        }
      }
    }
  }

  /** A guaranteed handful of each resource within sight of the camp, so the first minute works. */
  placeStarterNodes() {
    const spots = [
      ['tree', -170, -96],
      ['tree', 168, -120],
      ['tree', -236, 74],
      ['rock', 150, 92],
      ['rock', 62, -152],
      ['berry', 96, 152],
      ['berry', -120, 158],
      ['fiber', -74, 108],
      ['fiber', 214, 34],
      ['fiber', 24, 186],
    ];
    for (const [kind, dx, dy] of spots) this.addNode(kind, this.spawn.x + dx, this.spawn.y + dy);
  }

  addNode(kind, x, y) {
    const spec = NODE_KINDS[kind];
    if (!spec) return null;
    const node = {
      id: this.nextId++,
      kind,
      x,
      y,
      hp: spec.hp,
      maxHp: spec.hp,
      item: spec.item,
      yield: spec.yield,
      regrowTimer: 0,
      depleted: false,
      radius: spec.radius,
      sway: hash2(Math.round(x), Math.round(y), this.seed) * Math.PI * 2,
      hitTimer: 0,
      scale: 0.9 + hash2(Math.round(y), Math.round(x), 9) * 0.22,
    };
    this.nodes.push(node);
    return node;
  }

  tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return WATER;
    return this.tiles[ty * this.cols + tx];
  }

  isWaterAt(x, y) {
    return this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) <= SHALLOW;
  }

  isWalkable(x, y) {
    if (x < TILE || y < TILE || x > (this.cols - 1) * TILE || y > (this.rows - 1) * TILE) return false;
    const tile = this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
    return tile !== WATER && tile !== SHALLOW;
  }

  /** The nearest standing node whose clickable disc contains (x, y), or null. */
  nodeAtPoint(x, y, padding = 10) {
    let best = null;
    let bestDist = Infinity;
    for (const node of this.nodes) {
      if (node.depleted) continue;
      const r = node.radius + padding;
      const dx = x - node.x;
      const dy = y - (node.y - 8);
      const d = dx * dx + dy * dy;
      if (d < r * r && d < bestDist) {
        best = node;
        bestDist = d;
      }
    }
    return best;
  }

  /** The nearest standing node within `range` of a point, or null. */
  nearestNode(x, y, range) {
    let best = null;
    let bestDist = range * range;
    for (const node of this.nodes) {
      if (node.depleted) continue;
      const d = (x - node.x) ** 2 + (y - node.y) ** 2;
      if (d < bestDist) {
        best = node;
        bestDist = d;
      }
    }
    return best;
  }

  /** Strike a node: it drops its resource and, when its last hit lands, is left bare to regrow. */
  gather(node) {
    if (!node || node.depleted) return null;
    node.hp -= 1;
    node.hitTimer = 0.22;
    const result = { kind: node.kind, item: node.item, amount: node.yield, depleted: false };
    if (node.hp <= 0) {
      node.depleted = true;
      node.regrowTimer = NODE_KINDS[node.kind].regrow;
      result.depleted = true;
    }
    return result;
  }

  update(dt) {
    this.time += dt;
    for (const node of this.nodes) {
      if (node.hitTimer > 0) node.hitTimer = Math.max(0, node.hitTimer - dt);
      if (!node.depleted) continue;
      node.regrowTimer -= dt;
      if (node.regrowTimer <= 0) {
        node.depleted = false;
        node.hp = node.maxHp;
      }
    }
  }

  /**
   * Whether a structure may stand at (x, y): dry land with room around it, clear of standing nodes
   * and of other structures. Returns the reason it cannot, for the placement ghost.
   */
  canPlace(x, y, structures = [], radius = 30) {
    for (const [ox, oy] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius], [radius * 0.7, radius * 0.7], [-radius * 0.7, radius * 0.7]]) {
      if (!this.isWalkable(x + ox, y + oy)) return 'Needs dry, open ground';
    }
    for (const node of this.nodes) {
      if (node.depleted) continue;
      if (Math.hypot(node.x - x, node.y - y) < radius + node.radius * 0.55) return 'Too close to a tree or rock';
    }
    for (const structure of structures) {
      if (Math.hypot(structure.x - x, structure.y - y) < 78) return 'Too close to your other buildings';
    }
    return null;
  }

  nodeSpec(kind) {
    return NODE_KINDS[kind];
  }

  tileColor(tile, tx, ty) {
    const n = hash2(tx, ty, this.seed + 3);
    switch (tile) {
      case WATER:
        return COLORS.waterDeep;
      case SHALLOW:
        return COLORS.waterShallow;
      case SAND:
        return n > 0.5 ? COLORS.sand : COLORS.sandAlt;
      case GRASS:
        return n > 0.5 ? COLORS.grass : COLORS.grassAlt;
      case DARK_GRASS:
        return n > 0.6 ? COLORS.darkGrass : COLORS.grassAlt;
      case DIRT:
        return n > 0.5 ? COLORS.dirt : COLORS.dirtAlt;
      case ROCKY:
        return n > 0.5 ? COLORS.rockGround : COLORS.rockGroundAlt;
      default:
        return COLORS.grass;
    }
  }
}

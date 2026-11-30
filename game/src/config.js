// Tuning and palette for Emberwild. Everything a designer would touch lives here: the map and
// tile size, how fast the survivor walks, how the three-night clock is divided into phases, the
// resource and structure colours, and the four crafting recipes.
export const TILE = 48;
export const COLS = 46;
export const ROWS = 34;

export const STEP = 1 / 60;
export const SECONDS_PER_DAY = 168;

// A day runs 06:00 to 06:00: a short dawn, a long safe day, a warning dusk, then the long night.
export const PHASES = [
  { id: 'dawn', from: 0.0, to: 0.12, label: 'Dawn' },
  { id: 'day', from: 0.12, to: 0.5, label: 'Day' },
  { id: 'dusk', from: 0.5, to: 0.62, label: 'Dusk' },
  { id: 'night', from: 0.62, to: 1.0, label: 'Night' },
];
export const NIGHTS_TO_WIN = 3;

export const HUNGER_MAX = 100;
export const HEALTH_MAX = 100;
export const HUNGER_DRAIN = 0.5;
export const STARVE_DAMAGE = 2.4;

export const PLAYER = {
  speed: 142,
  radius: 12,
  reach: 78,
  swingTime: 0.42,
  attackTime: 0.3,
  attackCooldown: 0.5,
  attackRange: 84,
  attackDamage: 30,
  eatHunger: 22,
  eatHealth: 5,
  invulnTime: 0.8,
  regenPerSecond: 0.9,
};

export const CAMPFIRE = {
  lightRadius: 205,
  repelRadius: 175,
  fuelMax: 90,
  fuelDrain: 1.0,
  fuelPerWood: 26,
  warmthRegen: 2.2,
};

export const WOLF = {
  hp: 66,
  speed: 104,
  chargeSpeed: 158,
  sight: 430,
  biteRange: 40,
  biteDamage: 10,
  biteWindup: 0.34,
  biteCooldown: 1.5,
  fleeAtDawn: true,
};

export const COLORS = {
  grass: '#71a854',
  grassAlt: '#68a04c',
  grassLight: '#88bd66',
  darkGrass: '#5c8c44',
  sand: '#e0c996',
  sandAlt: '#d6bf8a',
  dirt: '#96734e',
  dirtAlt: '#8c6945',
  water: '#2f7ba1',
  waterDeep: '#25637f',
  waterShallow: '#3f92b4',
  rockGround: '#7b818a',
  rockGroundAlt: '#6f757e',
  foam: 'rgba(226,244,250,0.75)',
  treeLeaf: '#3f6b3a',
  treeLeafLit: '#588a45',
  treeLeafDark: '#2e5230',
  trunk: '#6b4a2e',
  stone: '#8b9099',
  stoneDark: '#6e747d',
  berry: '#c8425a',
  berryDark: '#962b44',
  fiber: '#b3a465',
  ember: '#ffb45c',
  flame: '#ff8a34',
  panel: 'rgba(20, 16, 12, 0.9)',
  panelEdge: '#b78a4b',
  panelEdgeDim: '#7a5c32',
  parchment: '#f1e3c6',
  parchmentDim: '#c9b793',
  health: '#d9534a',
  hunger: '#e2a63c',
  danger: '#e0523f',
  night: '#0b1830',
};

export const ITEMS = {
  wood: { name: 'Wood', short: 'WOOD', color: '#b07a45' },
  stone: { name: 'Stone', short: 'STONE', color: '#a8adb6' },
  berry: { name: 'Berries', short: 'BERRY', color: '#d4516a' },
  fiber: { name: 'Fibre', short: 'FIBRE', color: '#cdbd7f' },
};

// Costs are spent from the satchel when the recipe is crafted or the structure is placed.
export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    kind: 'build',
    cost: { wood: 4, stone: 3 },
    blurb: 'Warm light that wolves will not enter. Burns one wood every 26 seconds.',
    hint: 'Click the ground to build',
  },
  {
    id: 'shelter',
    name: 'Brush Shelter',
    kind: 'build',
    cost: { wood: 6, fiber: 4 },
    blurb: 'A windbreak to sleep under. Mends you slowly and saves you once from death.',
    hint: 'Click the ground to build',
  },
  {
    id: 'spear',
    name: 'Flint Spear',
    kind: 'gear',
    cost: { wood: 3, stone: 2 },
    blurb: 'A weapon. Click a wolf at arm’s length to drive it back.',
    hint: 'Crafted once, kept for good',
  },
  {
    id: 'torch',
    name: 'Pitch Torch',
    kind: 'gear',
    cost: { wood: 2, fiber: 1 },
    blurb: 'A carried flame for 55 seconds of safer night walking.',
    hint: 'Burns down while you walk',
  },
  {
    id: 'bandage',
    name: 'Herb Wrap',
    kind: 'use',
    cost: { fiber: 3, berry: 1 },
    blurb: 'Chewed herbs and a clean wrap. Restores 30 health at once.',
    hint: 'Used as it is made',
  },
];

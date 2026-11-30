// The screenshot scenes behind ?shot=cover|night|craft|threat. Each one builds a real camp out of
// the game's own structures and resource nodes, sets the clock to the hour it wants, and lets the
// live animation (fire, smoke, fireflies) run, so every frame is an unedited render of the game.
import { Wolf } from './threat.js';

const PERSIST = 1e9;

/** Clear a ring of ground around the campfire, then dress the scene with the nodes in view. */
function buildCamp(game) {
  const { world } = game;
  const sx = world.spawn.x;
  const sy = world.spawn.y;
  world.nodes = world.nodes.filter((node) => Math.hypot(node.x - sx, node.y - sy) > 340);

  const nodes = [
    ['tree', -300, -120],
    ['tree', 260, -200],
    ['tree', 420, 140],
    ['tree', -420, 120],
    ['tree', 60, -260],
    ['rock', 160, 100],
    ['rock', -250, 210],
    ['berry', -170, 100],
    ['berry', 320, 210],
    ['fiber', -260, 30],
    ['fiber', 120, 190],
    ['fiber', 360, -20],
  ];
  for (const [kind, dx, dy] of nodes) world.addNode(kind, sx + dx, sy + dy);
  // Two spent trees: evidence of a morning's gathering.
  for (const [dx, dy] of [[-60, 190], [110, -170]]) {
    const stump = world.addNode('tree', sx + dx, sy + dy);
    if (stump) {
      stump.depleted = true;
      stump.regrowTimer = 999;
    }
  }

  const fire = game.structures.add('campfire', sx + 35, sy + 10);
  fire.fuel = 54;
  fire.lit = true;
  game.structures.add('shelter', sx - 95, sy - 45);
  game.structures.add('woodpile', sx - 82, sy + 12);
  return { sx, sy, fire };
}

function stageCharacters(game, sx, sy) {
  game.player.x = sx - 15;
  game.player.y = sy + 58;
  game.player.facing = 'right';
  game.player.moving = false;
  game.player.bob = 0.4;
}

function addWolf(game, x, y, night, options = {}) {
  const wolf = new Wolf(x, y, night, (Math.abs(x * 7 + y * 13) | 0) % 9973 + 1);
  wolf.hold = options.hold !== false;
  wolf.state = options.state ?? 'stalk';
  wolf.facing = options.facing ?? -1;
  wolf.eyeGlow = 1;
  wolf.hp = options.hp ?? wolf.maxHp;
  if (options.stateTimer) wolf.stateTimer = options.stateTimer;
  game.threats.wolves.push(wolf);
  return wolf;
}

function seedFireflies(game, count = 22) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 60 + Math.random() * 300;
    game.particles.firefly(game.player.x + Math.cos(angle) * radius, game.player.y + Math.sin(angle) * radius * 0.62);
  }
}

function setStats(game, { wood, stone, berry, fiber, health, hunger }) {
  game.inventory.reset({ wood, stone, berry, fiber });
  game.player.health = health;
  game.player.hunger = hunger;
}

function frameCamera(game, sx, sy, dx = 50, dy = 10) {
  game.renderer.camera.snapTo(sx + dx, sy + dy);
}

export function stageShot(game, name, seed = 7) {
  game.newRun(seed);
  game.shot = name;
  game.mode = 'play';
  game.craftOpen = false;
  game.buildMode = null;
  game.rain = 0;
  game.threats.reset();
  game.toasts = [];
  const { sx, sy } = buildCamp(game);
  stageCharacters(game, sx, sy);

  switch (name) {
    case 'night': {
      game.clock.day = 1;
      game.clock.setPhase('night', 0.32);
      game.player.x = sx - 6;
      game.player.y = sy + 52;
      game.player.health = 47;
      game.player.hunger = 36;
      game.gear.spear = true;
      game.torch = 0;
      game.rain = 0.3;
      setStats(game, { wood: 6, stone: 4, berry: 3, fiber: 2, health: 47, hunger: 36 });
      addWolf(game, sx + 236, sy - 26, 1, { state: 'stalk' });
      addWolf(game, sx + 188, sy + 128, 1, { state: 'stalk', facing: -1 });
      addWolf(game, sx + 400, sy - 130, 1, { state: 'stalk' });
      seedFireflies(game, 26);
      frameCamera(game, sx, sy, 40, 6);
      game.toast('A wolf circles the firelight', 'danger', PERSIST);
      break;
    }
    case 'craft': {
      game.clock.day = 1;
      game.clock.setPhase('day', 0.56);
      setStats(game, { wood: 9, stone: 6, berry: 4, fiber: 3, health: 90, hunger: 74 });
      game.gear.spear = false;
      game.craftOpen = true;
      game.buildMode = {
        recipe: { id: 'campfire', name: 'Campfire', kind: 'build', cost: { wood: 4, stone: 3 } },
        x: sx + 170,
        y: sy + 105,
        valid: true,
        reason: 'Click to build here',
      };
      game.player.x = sx - 40;
      game.player.y = sy + 46;
      frameCamera(game, sx, sy, 40, 26);
      game.toast('Pick a recipe, then click the ground', 'default', PERSIST);
      break;
    }
    case 'threat': {
      game.clock.day = 2;
      game.clock.setPhase('night', 0.56);
      game.player.x = sx - 4;
      game.player.y = sy + 44;
      game.player.health = 34;
      game.player.hunger = 28;
      game.gear.spear = true;
      game.torch = 0;
      game.rain = 0.85;
      setStats(game, { wood: 3, stone: 2, berry: 1, fiber: 4, health: 34, hunger: 28 });
      const near = addWolf(game, sx + 128, sy + 44, 2, { state: 'windup', stateTimer: 0.2 });
      addWolf(game, sx - 168, sy - 6, 2, { state: 'charge' });
      addWolf(game, sx + 96, sy - 150, 2, { state: 'stalk' });
      game.player.facing = 'right';
      game.player.action = { type: 'attack', wolf: near, timer: 0.14, duration: 0.3, fired: true, inRange: true };
      game.threats.wolves[0].hp = 38;
      game.structures.campfires()[0].fuel = 14;
      seedFireflies(game, 10);
      frameCamera(game, sx, sy, 20, 10);
      game.toast('They are closing in', 'danger', PERSIST);
      break;
    }
    case 'cover':
    default: {
      game.clock.day = 1;
      game.clock.setPhase('dusk', 0.42);
      setStats(game, { wood: 12, stone: 8, berry: 6, fiber: 5, health: 82, hunger: 58 });
      game.gear.spear = true;
      game.torch = 0;
      game.rain = 0;
      addWolf(game, sx + 205, sy + 38, 1, { state: 'stalk' });
      addWolf(game, sx + 355, sy - 128, 1, { state: 'stalk' });
      game.structures.campfires()[0].fuel = 55;
      seedFireflies(game, 8);
      frameCamera(game, sx, sy, 50, 10);
      game.toast('Camp raised — fire lit before dusk', 'good', PERSIST);
      game.toast('Dusk — the wolves are waking', 'danger', PERSIST);
      break;
    }
  }
  game.hint = game.shotHint();
  game.lastPhase = game.clock.phase.id;
}

/** The title screen's backdrop: the same camp at dusk, without the wolves. */
export function stageTitle(game) {
  game.newRun(7);
  game.shot = null;
  game.mode = 'title';
  game.toasts = [];
  const { sx, sy } = buildCamp(game);
  stageCharacters(game, sx, sy);
  game.clock.day = 1;
  game.clock.setPhase('dusk', 0.5);
  setStats(game, { wood: 4, stone: 2, berry: 3, fiber: 1, health: 100, hunger: 72 });
  seedFireflies(game, 10);
  frameCamera(game, sx, sy, 50, 20);
  game.hint = '';
}

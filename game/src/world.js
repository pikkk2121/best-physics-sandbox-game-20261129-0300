// world.js — the game world: bodies, the ground, scene setups, undo and score.
// The physics engine owns motion; this file owns what is in the scene and
// what the player has built.

import { createBody, createWorld, addBody, removeBody, explode } from './physics.js';
import { MATERIALS } from './materials.js';

export function createGameWorld(width, height) {
  const world = createWorld(width, height);
  const game = {
    world,
    width,
    height,
    groundY: height - 80,
    mode: 'sandbox', // 'sandbox' | 'tower' | 'bridge' | 'star'
    bodies: world.bodies,
    score: 0,
    partsUsed: 0,
    partsLimit: 0, // 0 = unlimited
    ballsLeft: 0,
    undoStack: [],
    challenge: null, // { id, name, goal, stars, done, result }
    statics: [],
    goalZone: null, // { x, y, w, h, label }
    ballSpawn: null, // { x, y } where the challenge ball appears
    knocked: new Set(), // bodies already scored for falling
    startTime: 0,
  };
  buildGround(game);
  return game;
}

function buildGround(game) {
  const { world, width, groundY } = game;
  const ground = createBody({
    id: world.nextId++,
    shape: 'box',
    x: width / 2,
    y: groundY + 40,
    w: width + 400,
    h: 80,
    density: 0,
    restitution: 0.1,
    friction: 0.9,
    isStatic: true,
    material: 'stone',
  });
  addBody(world, ground);
  game.statics.push(ground);
  // Invisible side walls keep every part in view.
  const left = createBody({
    id: world.nextId++,
    shape: 'box',
    x: -60,
    y: groundY - 400,
    w: 40,
    h: 1200,
    density: 0,
    restitution: 0.3,
    friction: 0.4,
    isStatic: true,
    material: 'stone',
  });
  const right = createBody({
    id: world.nextId++,
    shape: 'box',
    x: width + 60,
    y: groundY - 400,
    w: 40,
    h: 1200,
    density: 0,
    restitution: 0.3,
    friction: 0.4,
    isStatic: true,
    material: 'stone',
  });
  addBody(world, left);
  addBody(world, right);
  game.statics.push(left, right);
}

function addStatic(game, opts) {
  const b = createBody({ id: game.world.nextId++, ...opts, isStatic: true });
  addBody(game.world, b);
  game.statics.push(b);
  return b;
}

export function spawnPart(game, material, x, y, angle, counted = true) {
  const mat = MATERIALS[material];
  if (!mat) return null;
  if (game.partsLimit > 0 && game.partsUsed >= game.partsLimit) return null;
  const body = createBody({
    id: game.world.nextId++,
    shape: mat.shape,
    x,
    y,
    angle: angle || 0,
    w: mat.w,
    h: mat.h,
    r: mat.r,
    density: mat.density,
    restitution: mat.restitution,
    friction: mat.friction,
    material,
    explosive: !!mat.explosive,
  });
  // `counted` marks a player-placed part: only those count against the
  // part limit, so erasing one refunds its slot. Scene props (the bridge
  // starter planks, the challenge ball) are free and never count.
  body.counted = counted;
  addBody(game.world, body);
  if (counted) game.partsUsed++;
  game.undoStack.push({ type: 'spawn', body });
  return body;
}

export function spawnWrecker(game, anchorX, anchorY, startX, startY, counted = true) {
  const mat = MATERIALS.wrecker;
  const body = createBody({
    id: game.world.nextId++,
    shape: 'circle',
    x: startX,
    y: startY,
    r: mat.r,
    density: mat.density,
    restitution: mat.restitution,
    friction: mat.friction,
    material: 'wrecker',
  });
  body.counted = counted;
  addBody(game.world, body);
  const length = Math.hypot(startX - anchorX, startY - anchorY);
  game.world.constraints.push({ anchorX, anchorY, length, body });
  if (counted) game.partsUsed++;
  game.undoStack.push({ type: 'spawn', body });
  return body;
}

export function deleteBody(game, body) {
  if (!body || body.isStatic) return false;
  game.world.constraints = game.world.constraints.filter((c) => c.body !== body);
  removeBody(game.world, body);
  // Erasing a counted part refunds its slot; a free prop refunds nothing.
  if (body.counted) game.partsUsed = Math.max(0, game.partsUsed - 1);
  game.undoStack.push({ type: 'delete', body });
  return true;
}

export function undo(game) {
  const action = game.undoStack.pop();
  if (!action) return false;
  if (action.type === 'spawn') {
    game.world.constraints = game.world.constraints.filter((c) => c.body !== action.body);
    removeBody(game.world, action.body);
    if (action.body.counted) game.partsUsed = Math.max(0, game.partsUsed - 1);
  } else if (action.type === 'delete') {
    addBody(game.world, action.body);
    action.body.dead = false;
    // Undoing an erase puts the part back, so its slot is used again.
    if (action.body.counted) game.partsUsed++;
  }
  return true;
}

export function clearDynamic(game) {
  for (let i = game.world.bodies.length - 1; i >= 0; i--) {
    const b = game.world.bodies[i];
    if (!b.isStatic) game.world.bodies.splice(i, 1);
  }
  game.world.constraints.length = 0;
  game.undoStack.length = 0;
  game.partsUsed = 0;
  game.knocked.clear();
}

export function resetScene(game) {
  clearDynamic(game);
  game.score = 0;
  game.challenge = null;
  game.goalZone = null;
  game.ballSpawn = null;
  game.startTime = 0;
  setupScene(game, game.mode);
}

// ---- scene setups: a starting scene for every mode ----

export function setupScene(game, mode) {
  game.mode = mode;
  const { width, groundY } = game;
  const cx = width / 2;
  if (mode === 'sandbox') {
    // A little town to smash: a tower, a pyramid and a ball on a ledge.
    buildTower(game, cx - 180, groundY, 4);
    buildPyramid(game, cx + 220, groundY);
    spawnPart(game, 'ball', cx + 60, groundY - 300, 0);
    spawnPart(game, 'wheel', cx - 320, groundY - 60, 0);
  } else if (mode === 'tower') {
    // Tower Takedown: a tall tower with a golden crown block on top.
    game.partsLimit = 0;
    game.ballsLeft = 3;
    buildTower(game, cx, groundY, 6, true);
    addStatic(game, {
      shape: 'box', x: cx - 330, y: groundY - 26, w: 90, h: 52,
      density: 0, restitution: 0.2, friction: 0.8, material: 'stone',
    });
  } else if (mode === 'bridge') {
    // Bridge the Gap: two ledges, a gap, and a ball that must roll across.
    // A stone pier stands in the middle of the gap with its top flush
    // with the ledges, so two beams laid end to end rest on ledge and
    // pier and hold: a flat bridge the ball can roll over.
    game.partsLimit = 8;
    const gap = 200;
    addStatic(game, {
      shape: 'box', x: cx - gap / 2 - 130, y: groundY - 110, w: 260, h: 26,
      density: 0, restitution: 0.2, friction: 0.8, material: 'stone',
    });
    addStatic(game, {
      shape: 'box', x: cx + gap / 2 + 130, y: groundY - 110, w: 260, h: 26,
      density: 0, restitution: 0.2, friction: 0.8, material: 'stone',
    });
    addStatic(game, {
      shape: 'box', x: cx, y: groundY - 62, w: 60, h: 124,
      density: 0, restitution: 0.2, friction: 0.8, material: 'stone',
    });
    game.goalZone = { x: cx + gap / 2 + 130, y: groundY - 160, w: 120, h: 80, label: 'GOAL' };
    game.ballSpawn = { x: cx - gap / 2 - 130, y: groundY - 190 };
    // Two starter planks resting flat on the ledges, showing where the
    // bridge begins. They are free: the part count starts at 0, and
    // erasing one refunds nothing.
    spawnPart(game, 'wood', cx - gap / 2 - 130, groundY - 132, 0, false);
    spawnPart(game, 'wood', cx + gap / 2 + 130, groundY - 132, 0, false);
    game.partsUsed = 0; // starter planks are free
    game.undoStack.length = 0;
  } else if (mode === 'star') {
    // Barrel Blast: blast the golden star block off its pedestal.
    // A stone pedestal holds a golden star block; the player places a
    // powder barrel in the dashed DROP zone and drops a ball on it.
    // The blast knocks the star off its pedestal.
    game.partsLimit = 6;
    addStatic(game, {
      shape: 'box', x: cx + 220, y: groundY - 26, w: 90, h: 52,
      density: 0, restitution: 0.2, friction: 0.8, material: 'stone',
    });
    const star = createBody({
      id: game.world.nextId++,
      shape: 'box',
      x: cx + 220, y: groundY - 80, w: 56, h: 56,
      density: 1.2, restitution: 0.2, friction: 0.6,
      material: 'gold', label: 'star',
    });
    addBody(game.world, star);
    game.starBlock = star;
    game.starPedestalX = cx + 220;
    // Dashed DROP zone on the ground: where the barrel goes.
    game.goalZone = { x: cx + 150, y: groundY - 30, w: 110, h: 60, label: 'DROP' };
    game.ballSpawn = { x: cx + 150, y: 120 };
  }
}

function buildTower(game, baseX, groundY, levels, crown) {
  const bw = 62;
  const bh = 62;
  for (let lvl = 0; lvl < levels; lvl++) {
    const y = groundY - bh / 2 - lvl * bh;
    if (lvl % 2 === 0) {
      spawnPart(game, 'stone', baseX - bw / 2, y, 0);
      spawnPart(game, 'stone', baseX + bw / 2, y, 0);
      spawnPart(game, 'wood', baseX, y - bh / 2 - 9, 0);
    } else {
      spawnPart(game, 'wood', baseX, y, 0);
      spawnPart(game, 'stone', baseX - bw, y, 0);
      spawnPart(game, 'stone', baseX + bw, y, 0);
    }
  }
  if (crown) {
    const topY = groundY - levels * bh - 9;
    const crownBody = createBody({
      id: game.world.nextId++,
      shape: 'box',
      x: baseX,
      y: topY - 20,
      w: 56,
      h: 56,
      density: 1.2,
      restitution: 0.2,
      friction: 0.6,
      material: 'gold',
      label: 'crown',
    });
    // Gold is drawn by the materials renderer (star face) but behaves like stone.
    addBody(game.world, crownBody);
    game.undoStack.length = 0;
    game.partsUsed = 0;
  }
}

function buildPyramid(game, baseX, groundY) {
  const s = 62;
  for (let row = 0; row < 3; row++) {
    const count = 3 - row;
    for (let i = 0; i < count; i++) {
      const x = baseX + (i - (count - 1) / 2) * s;
      const y = groundY - s / 2 - row * s;
      spawnPart(game, row === 0 ? 'stone' : 'wood', x, y, 0);
    }
  }
  spawnPart(game, 'ball', baseX, groundY - 3 * s - 30, 0);
}

// Detonate a barrel: radial impulse, particles handled by the caller.
export function detonate(game, barrel) {
  barrel.dead = true;
  explode(game.world, barrel.x, barrel.y, 260, 900);
}

// Score for knockdowns: a body that falls well below its spawn height, or
// leaves its perch, earns points once.
export function scoreFalls(game, floatTextFn) {
  for (const b of game.world.bodies) {
    if (b.isStatic || b.dead || game.knocked.has(b.id)) continue;
    if (b.y > game.groundY - 30 && b.moved > 120) {
      game.knocked.add(b.id);
      game.score += 10;
      if (floatTextFn) floatTextFn(b.x, b.y - 30, '+10');
    }
  }
}

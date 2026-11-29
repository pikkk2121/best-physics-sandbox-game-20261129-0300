// physics.js — a small hand-rolled 2D rigid-body engine for Crashworks.
// Circles and rotated boxes, gravity, impulse-based collision with friction
// and restitution, positional correction, a distance constraint (chain) and
// radial explosions. No libraries: every line here is ours.
// Coordinate system: pixels, y down, angles in radians (clockwise positive).

export function createBody(opts) {
  const b = {
    id: opts.id,
    shape: opts.shape, // 'circle' | 'box'
    x: opts.x,
    y: opts.y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    angle: opts.angle || 0,
    angVel: opts.angVel || 0,
    w: opts.w || 0,
    h: opts.h || 0,
    r: opts.r || 0,
    density: opts.density || 1,
    restitution: opts.restitution ?? 0.2,
    friction: opts.friction ?? 0.5,
    isStatic: !!opts.isStatic,
    material: opts.material || 'wood',
    label: opts.label || '',
    explosive: !!opts.explosive,
    // runtime state
    mass: 0,
    invMass: 0,
    inertia: 0,
    invInertia: 0,
    sleeping: false,
    sleepTimer: 0,
    dead: false,
    lastImpact: 0, // strongest impact speed this step, for effects/score
    moved: 0, // distance moved since spawn, for scoring
  };
  if (b.isStatic) {
    b.mass = Infinity;
    b.invMass = 0;
    b.inertia = Infinity;
    b.invInertia = 0;
  } else if (b.shape === 'circle') {
    b.mass = b.density * Math.PI * b.r * b.r * 0.001;
    b.inertia = 0.5 * b.mass * b.r * b.r;
    b.invMass = 1 / b.mass;
    b.invInertia = 1 / b.inertia;
  } else {
    b.mass = b.density * b.w * b.h * 0.001;
    b.inertia = (b.mass * (b.w * b.w + b.h * b.h)) / 12;
    b.invMass = 1 / b.mass;
    b.invInertia = 1 / b.inertia;
  }
  return b;
}

export function createWorld(width, height) {
  return {
    width,
    height,
    gravity: 1400,
    gravityOn: true,
    bodies: [],
    constraints: [], // { anchorX, anchorY, length, body }
    nextId: 1,
    time: 0,
    impacts: [], // { x, y, speed, body } collected during this step
  };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i >= 0) world.bodies.splice(i, 1);
}

// ---- geometry helpers ----

function boxCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  const pts = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return pts.map(([px, py]) => ({
    x: b.x + px * c - py * s,
    y: b.y + px * s + py * c,
  }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function project(corners, ax) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax.x + p.y * ax.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInBox(px, py, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = px - box.x;
  const dy = py - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= box.w / 2 && Math.abs(ly) <= box.h / 2;
}

// ---- narrowphase: returns contacts [{ax, ay, nx, ny, pen}] or null ----

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const rSum = a.r + b.r;
  if (distSq >= rSum * rSum || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const pen = rSum - dist;
  return [{ ax: a.x + nx * a.r, ay: a.y + ny * a.r, nx, ny, pen }];
}

function collideCircleBox(circle, box) {
  // Transform circle centre into the box's local frame.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const ddx = lx - cx;
  const ddy = ly - cy;
  const distSq = ddx * ddx + ddy * ddy;
  if (distSq >= circle.r * circle.r) return null;
  // Closest point in world space.
  const cc = Math.cos(box.angle);
  const ss = Math.sin(box.angle);
  const wx = box.x + cx * cc - cy * ss;
  const wy = box.y + cx * ss + cy * cc;
  let nx;
  let ny;
  let pen;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    nx = (circle.x - wx) / dist;
    ny = (circle.y - wy) / dist;
    pen = circle.r - dist;
  } else {
    // Centre inside the box: push out along the smallest axis.
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    if (px < py) {
      const sign = lx >= 0 ? 1 : -1;
      nx = sign * cc;
      ny = sign * ss;
      pen = circle.r + px;
    } else {
      const sign = ly >= 0 ? 1 : -1;
      nx = -sign * ss;
      ny = sign * cc;
      pen = circle.r + py;
    }
  }
  return [{ ax: wx, ay: wy, nx, ny, pen }];
}

function collideBoxBox(a, b) {
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const ax of axes) {
    const pa = project(cornersA, ax);
    const pb = project(cornersB, ax);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = ax;
    }
  }
  // Make the normal point from A to B.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: vertices of each box that lie inside the other.
  const points = [];
  for (const p of cornersA) if (pointInBox(p.x, p.y, b)) points.push(p);
  for (const p of cornersB) if (pointInBox(p.x, p.y, a)) points.push(p);
  if (points.length === 0) {
    // Edge-edge case: use the midpoint between the centres, pushed along the normal.
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep at most two points, the farthest apart, for a stable stack.
  let kept = points;
  if (points.length > 2) {
    let far = 0;
    let pi = 0;
    let pj = 1;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const d = (points[i].x - points[j].x) ** 2 + (points[i].y - points[j].y) ** 2;
        if (d > far) {
          far = d;
          pi = i;
          pj = j;
        }
      }
    }
    kept = [points[pi], points[pj]];
  }
  return kept.map((p) => ({ ax: p.x, ay: p.y, nx, ny, pen: minOverlap }));
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const contacts = collideCircleBox(a, b);
    if (!contacts) return null;
    // Normal must point from A (circle) to B (box): flip.
    return contacts.map((ct) => ({ ...ct, nx: -ct.nx, ny: -ct.ny }));
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

// ---- impulse solver ----

function applyImpulse(body, jx, jy, px, py) {
  if (body.isStatic || body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * (rx * jy - ry * jx);
}

function velocityAt(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return {
    x: body.vx - body.angVel * ry,
    y: body.vy + body.angVel * rx,
  };
}

function solveContact(a, b, ct) {
  const va = velocityAt(a, ct.ax, ct.ay);
  const vb = velocityAt(b, ct.ax, ct.ay);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * ct.nx + rvy * ct.ny;
  const invMassSum = a.invMass + b.invMass;
  if (invMassSum === 0) return;
  // Restitution only when the impact is fast enough to bounce.
  const e = vn < -60 ? Math.max(a.restitution, b.restitution) : 0;
  // Rotational terms.
  const rax = ct.ax - a.x;
  const ray = ct.ay - a.y;
  const rbx = ct.ax - b.x;
  const rby = ct.ay - b.y;
  const raCrossN = rax * ct.ny - ray * ct.nx;
  const rbCrossN = rbx * ct.ny - rby * ct.nx;
  const kn =
    invMassSum +
    a.invInertia * raCrossN * raCrossN +
    b.invInertia * rbCrossN * rbCrossN;
  let jn = (-(vn + e * Math.min(vn, 0)) - 0) / kn;
  // Accumulate only pushing impulses (no pulling).
  if (jn < 0) jn = 0;
  const jx = jn * ct.nx;
  const jy = jn * ct.ny;
  applyImpulse(a, -jx, -jy, ct.ax, ct.ay);
  applyImpulse(b, jx, jy, ct.ax, ct.ay);
  // Friction.
  const tx = -ct.ny;
  const ty = ct.nx;
  const va2 = velocityAt(a, ct.ax, ct.ay);
  const vb2 = velocityAt(b, ct.ax, ct.ay);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const raCrossT = rax * ty - ray * tx;
  const rbCrossT = rbx * ty - rby * tx;
  const kt =
    invMassSum +
    a.invInertia * raCrossT * raCrossT +
    b.invInertia * rbCrossT * rbCrossT;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -vt / kt;
  const maxFriction = mu * jn;
  if (jt > maxFriction) jt = maxFriction;
  if (jt < -maxFriction) jt = -maxFriction;
  applyImpulse(a, -jt * tx, -jt * ty, ct.ax, ct.ay);
  applyImpulse(b, jt * tx, jt * ty, ct.ax, ct.ay);
  // Record the impact for effects and scoring.
  const impactSpeed = Math.max(0, -vn);
  if (impactSpeed > 120) {
    if (impactSpeed > a.lastImpact) a.lastImpact = impactSpeed;
    if (impactSpeed > b.lastImpact) b.lastImpact = impactSpeed;
  }
}

function positionalCorrection(a, b, ct) {
  const invMassSum = a.invMass + b.invMass;
  if (invMassSum === 0) return;
  const slop = 0.5;
  const percent = 0.8;
  const correction = (Math.max(ct.pen - slop, 0) / invMassSum) * percent;
  const cx = ct.nx * correction;
  const cy = ct.ny * correction;
  if (!a.isStatic) {
    a.x -= cx * a.invMass;
    a.y -= cy * a.invMass;
  }
  if (!b.isStatic) {
    b.x += cx * b.invMass;
    b.y += cy * b.invMass;
  }
}

function wake(body) {
  if (body.sleeping) {
    body.sleeping = false;
    body.sleepTimer = 0;
  }
}

// A distance constraint: the body's centre stays `length` from a fixed anchor.
function solveConstraint(world, con) {
  const b = con.body;
  if (!b || b.dead || b.isStatic) return;
  const dx = b.x - con.anchorX;
  const dy = b.y - con.anchorY;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const diff = (dist - con.length) / dist;
  b.x -= dx * diff;
  b.y -= dy * diff;
  // Remove the radial part of the velocity so the swing keeps its energy.
  const nx = dx / dist;
  const ny = dy / dist;
  const radial = b.vx * nx + b.vy * ny;
  b.vx -= nx * radial;
  b.vy -= ny * radial;
}

export function stepWorld(world, dt) {
  world.time += dt;
  world.impacts.length = 0;
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    // Integrate forces and velocities.
    for (const b of world.bodies) {
      if (b.isStatic || b.sleeping || b.dead) continue;
      if (world.gravityOn) b.vy += world.gravity * h;
      // Mild air drag keeps chaotic scenes fair.
      b.vx *= 0.9995;
      b.vy *= 0.9995;
      b.angVel *= 0.999;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.angVel * h;
      b.moved += Math.hypot(b.vx * h, b.vy * h);
    }
    // Chain constraints.
    for (let i = 0; i < 3; i++) {
      for (const con of world.constraints) solveConstraint(world, con);
    }
    // Broadphase: cheap AABB check, then narrowphase.
    const bodies = world.bodies;
    const contacts = [];
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.dead) continue;
        if (a.isStatic && b.isStatic) continue;
        // AABB reject.
        const ar = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
        const br = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        if (Math.abs(a.x - b.x) > ar + br || Math.abs(a.y - b.y) > ar + br) continue;
        const found = collide(a, b);
        if (!found) continue;
        for (const ct of found) contacts.push({ a, b, ct });
        // A moving body hitting a sleeping one wakes it.
        const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        if (relSpeed > 40) {
          wake(a);
          wake(b);
        }
      }
    }
    // Solve impulses several times so stacks settle.
    for (let iter = 0; iter < 8; iter++) {
      for (const { a, b, ct } of contacts) solveContact(a, b, ct);
    }
    for (const { a, b, ct } of contacts) positionalCorrection(a, b, ct);
    // Collect hard impacts for particles and sound-less feedback.
    for (const b of bodies) {
      if (b.lastImpact > 200) {
        world.impacts.push({ x: b.x, y: b.y, speed: b.lastImpact, body: b });
      }
      b.lastImpact = 0;
    }
    // Sleeping: still bodies rest so towers stop jittering.
    for (const b of bodies) {
      if (b.isStatic || b.dead) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed < 8 && Math.abs(b.angVel) < 0.12) {
        b.sleepTimer++;
        if (b.sleepTimer > 50) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.angVel = 0;
        }
      } else {
        b.sleepTimer = 0;
      }
    }
  }
  // Sweep dead bodies out.
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    if (world.bodies[i].dead) world.bodies.splice(i, 1);
  }
}

// Push every body near (x, y) away from the blast: the barrel's payoff.
export function explode(world, x, y, radius, power) {
  for (const b of world.bodies) {
    if (b.isStatic || b.dead) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const nx = dist > 0.01 ? dx / dist : 0;
    const ny = dist > 0.01 ? dy / dist : -1;
    const impulse = power * falloff;
    wake(b);
    b.vx += nx * impulse * b.invMass * 60;
    b.vy += (ny * impulse - 0.35 * impulse) * b.invMass * 60;
    b.angVel += (Math.random() - 0.5) * 6 * falloff;
    // Keep the blast believable: uncapped, a light body could leave at
    // ~8,000 px/s, which reads as cartoon, not weight. 3,000 px/s is
    // still about twice the fastest thing in the game, and still throws
    // the Barrel Blast star clean off its pedestal.
    const speed = Math.hypot(b.vx, b.vy);
    const MAX_BLAST_SPEED = 3000;
    if (speed > MAX_BLAST_SPEED) {
      const s = MAX_BLAST_SPEED / speed;
      b.vx *= s;
      b.vy *= s;
    }
  }
}

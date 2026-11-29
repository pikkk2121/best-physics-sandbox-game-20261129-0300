// effects.js — particles, screen shake and floating score text.
// Purely visual: nothing here changes the simulation, so a chaotic scene can
// look violent while the physics stays fair.

export function createEffects() {
  return {
    particles: [],
    texts: [],
    shake: 0,
    shakeX: 0,
    shakeY: 0,
  };
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function burst(effects, x, y, opts) {
  const count = opts.count || 14;
  const colors = opts.colors || ['#d8cbb2', '#b8a888', '#8a7a5c'];
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const speed = rand(40, opts.speed || 220);
    effects.particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 60,
      life: rand(0.35, opts.life || 0.8),
      maxLife: opts.life || 0.8,
      size: rand(2, opts.size || 6),
      color: colors[(Math.random() * colors.length) | 0],
      gravity: opts.gravity ?? 500,
    });
  }
}

export function explosionBurst(effects, x, y) {
  burst(effects, x, y, {
    count: 42,
    speed: 420,
    life: 0.9,
    size: 8,
    colors: ['#ff9f43', '#ff6b35', '#feca57', '#576574', '#2f3542'],
  });
  burst(effects, x, y, {
    count: 18,
    speed: 140,
    life: 1.3,
    size: 10,
    colors: ['#7a6a52', '#5d5342', '#8a7a5c'],
  });
  effects.shake = Math.max(effects.shake, 14);
}

export function impactBurst(effects, x, y, speed) {
  const strength = Math.min(1, speed / 900);
  burst(effects, x, y, {
    count: Math.round(4 + 12 * strength),
    speed: 90 + 160 * strength,
    life: 0.6,
    size: 5,
    colors: ['#d8cbb2', '#b8a888', '#a89a7c'],
  });
  if (speed > 500) effects.shake = Math.max(effects.shake, 3 + 5 * strength);
}

export function floatText(effects, x, y, text, color) {
  effects.texts.push({ x, y, text, color: color || '#ffd32a', life: 1.1, maxLife: 1.1 });
}

export function updateEffects(effects, dt) {
  for (let i = effects.particles.length - 1; i >= 0; i--) {
    const p = effects.particles[i];
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
    p.life -= dt;
    if (p.life <= 0) effects.particles.splice(i, 1);
  }
  for (let i = effects.texts.length - 1; i >= 0; i--) {
    const t = effects.texts[i];
    t.y -= 42 * dt;
    t.life -= dt;
    if (t.life <= 0) effects.texts.splice(i, 1);
  }
  // Shake decays fast and jitters the view by a few pixels.
  effects.shake *= Math.pow(0.02, dt);
  if (effects.shake < 0.2) effects.shake = 0;
  effects.shakeX = (Math.random() - 0.5) * 2 * effects.shake;
  effects.shakeY = (Math.random() - 0.5) * 2 * effects.shake;
}

export function drawEffects(ctx, effects) {
  for (const p of effects.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const t of effects.texts) {
    ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
    ctx.font = 'bold 20px sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,20,30,0.8)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

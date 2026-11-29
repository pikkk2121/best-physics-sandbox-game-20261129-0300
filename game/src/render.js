// render.js — everything the player sees on the canvas: sky, hills, ground,
// bodies with their material textures, chains, goal zones and the ghost
// preview of the part about to be placed. The DOM owns the toolbar and HUD;
// this file owns the world picture.

import { drawBody } from './materials.js';
import { drawEffects } from './effects.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // A few clouds, placed once so the sky does not jump between frames.
  const clouds = [
    { x: 0.12, y: 0.12, s: 1.0 },
    { x: 0.38, y: 0.07, s: 0.7 },
    { x: 0.62, y: 0.15, s: 1.2 },
    { x: 0.85, y: 0.08, s: 0.8 },
  ];
  return { canvas, ctx, clouds };
}

function drawSky(renderer, game) {
  const { ctx, canvas } = renderer;
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#7ec8e3');
  grad.addColorStop(0.55, '#a8dcf0');
  grad.addColorStop(1, '#e8f6e8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun with a soft halo.
  ctx.beginPath();
  ctx.arc(w * 0.88, 90, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd93b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.88, 90, 58, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,217,59,0.25)';
  ctx.fill();
  // Clouds drift slowly with time.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of renderer.clouds) {
    const cx = ((c.x * w + game.world.time * 6) % (w + 200)) - 100;
    const cy = c.y * h;
    const s = c.s;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30 * s, cy + 4 * s, 34 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 32 * s, cy + 5 * s, 30 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rolling hills far behind the playfield.
  ctx.fillStyle = '#8fc98a';
  ctx.beginPath();
  ctx.moveTo(0, game.groundY - 60);
  ctx.quadraticCurveTo(w * 0.25, game.groundY - 150, w * 0.5, game.groundY - 70);
  ctx.quadraticCurveTo(w * 0.75, game.groundY - 130, w, game.groundY - 60);
  ctx.lineTo(w, game.groundY);
  ctx.lineTo(0, game.groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7ab873';
  ctx.beginPath();
  ctx.moveTo(0, game.groundY - 20);
  ctx.quadraticCurveTo(w * 0.3, game.groundY - 80, w * 0.65, game.groundY - 25);
  ctx.quadraticCurveTo(w * 0.85, game.groundY - 60, w, game.groundY - 20);
  ctx.lineTo(w, game.groundY);
  ctx.lineTo(0, game.groundY);
  ctx.closePath();
  ctx.fill();
}

function drawGround(renderer, game) {
  const { ctx, canvas } = renderer;
  const w = canvas.width;
  const gy = game.groundY;
  // Dirt.
  ctx.fillStyle = '#8a6b48';
  ctx.fillRect(0, gy, w, canvas.height - gy);
  ctx.fillStyle = '#75573a';
  for (let x = 20; x < w; x += 90) {
    ctx.beginPath();
    ctx.arc(x, gy + 34, 5, 0, Math.PI * 2);
    ctx.arc(x + 40, gy + 58, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass strip on top.
  ctx.fillStyle = '#5da24a';
  ctx.fillRect(0, gy, w, 12);
  ctx.fillStyle = '#4c8a3d';
  for (let x = 8; x < w; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + 4, gy - 9);
    ctx.lineTo(x + 8, gy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGoalZone(renderer, game) {
  const { ctx } = renderer;
  const z = game.goalZone;
  if (!z) return;
  const pulse = 0.5 + 0.5 * Math.sin(game.world.time * 4);
  ctx.save();
  ctx.globalAlpha = 0.75 + 0.25 * pulse;
  ctx.fillStyle = 'rgba(255,211,42,0.25)';
  ctx.strokeStyle = '#f5b301';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.rect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#8a6d00';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(z.label, z.x, z.y - z.h / 2 - 12);
  ctx.restore();
}

function drawChains(renderer, game) {
  const { ctx } = renderer;
  for (const con of game.world.constraints) {
    const b = con.body;
    if (!b || b.dead) continue;
    ctx.save();
    ctx.strokeStyle = '#3d4450';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(con.anchorX, con.anchorY);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#7a8290';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(con.anchorX, con.anchorY);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // The anchor bolt.
    ctx.fillStyle = '#2f3542';
    ctx.beginPath();
    ctx.arc(con.anchorX, con.anchorY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGhost(renderer, ghost) {
  if (!ghost) return;
  const { ctx } = renderer;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle);
  const mat = ghost.material;
  if (ghost.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, ghost.r, 0, Math.PI * 2);
    ctx.fillStyle = mat.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
  } else {
    ctx.fillStyle = mat.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.rect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
  // A thin guide line down to the ground helps precise placement.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(ghost.x, ghost.y + (ghost.h || ghost.r * 2) / 2);
  ctx.lineTo(ghost.x, ghost.y + 200);
  ctx.stroke();
  ctx.restore();
}

export function render(renderer, game, effects, ghost) {
  const { ctx, canvas } = renderer;
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(effects.shakeX, effects.shakeY);
  drawSky(renderer, game);
  drawGround(renderer, game);
  drawGoalZone(renderer, game);
  drawChains(renderer, game);
  // Bodies, static first so dynamic ones draw on top.
  const bodies = game.world.bodies;
  for (const b of bodies) if (b.isStatic && !b.dead) drawBody(ctx, b);
  for (const b of bodies) if (!b.isStatic && !b.dead) drawBody(ctx, b);
  drawGhost(renderer, ghost);
  drawEffects(ctx, effects);
  ctx.restore();
}

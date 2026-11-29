// input.js — mouse and keyboard. The toolbar picks a part; the canvas places
// it. Dragging a body grabs it with a spring; R rotates the ghost; Delete or
// the eraser removes a body; Ctrl+Z undoes; Space pauses; G flips gravity.

import { MATERIALS } from './materials.js';

export function createInput(canvas, callbacks) {
  const input = {
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    selected: 'wood', // material key, 'erase', or null (drag-only)
    ghostAngle: 0,
    grabbed: null, // { body, ox, oy } — the body under the mouse spring
    hovered: null,
    callbacks,
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function bodyAt(game, x, y) {
    // Topmost dynamic body whose shape contains the point.
    const bodies = game.world.bodies;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if (b.isStatic || b.dead) continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
      } else {
        const c = Math.cos(-b.angle);
        const s = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * c - dy * s;
        const ly = dx * s + dy * c;
        if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
      }
    }
    return null;
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toWorld(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.hovered = bodyAt(callbacks.game(), p.x, p.y);
    canvas.style.cursor = input.hovered ? 'grab' : 'crosshair';
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const p = toWorld(event);
    input.mouseDown = true;
    const game = callbacks.game();
    if (input.selected === 'erase') {
      const hit = bodyAt(game, p.x, p.y);
      if (hit) callbacks.onErase(hit);
      return;
    }
    if (input.selected === null) {
      // Drag-only mode: grab whatever is under the cursor.
      const hit = bodyAt(game, p.x, p.y);
      if (hit) {
        input.grabbed = { body: hit, ox: p.x - hit.x, oy: p.y - hit.y };
        hit.sleeping = false;
      }
      return;
    }
    // A part is selected: place it where clicked.
    callbacks.onPlace(input.selected, p.x, p.y, input.ghostAngle);
  });

  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
    input.grabbed = null;
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const p = toWorld(event);
    const hit = bodyAt(callbacks.game(), p.x, p.y);
    if (hit) callbacks.onErase(hit);
  });

  window.addEventListener('keydown', (event) => {
    const game = callbacks.game();
    if (event.key === 'r' || event.key === 'R') {
      // R rotates 15 degrees; Shift+R rotates back the other way.
      input.ghostAngle += event.shiftKey ? -Math.PI / 12 : Math.PI / 12;
    } else if (event.key === 'Escape') {
      input.selected = null;
      input.grabbed = null;
      callbacks.onSelect(null);
    } else if (event.key === ' ' && event.target === document.body) {
      event.preventDefault();
      callbacks.onPauseToggle();
    } else if (event.key === 'g' || event.key === 'G') {
      callbacks.onGravityToggle();
    } else if ((event.key === 'z' || event.key === 'Z') && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      callbacks.onUndo();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (input.hovered) callbacks.onErase(input.hovered);
    } else if (event.key >= '1' && event.key <= '7') {
      const keys = ['wood', 'stone', 'metal', 'ball', 'wheel', 'barrel', 'wrecker'];
      const mat = keys[Number(event.key) - 1];
      if (mat) {
        input.selected = mat;
        callbacks.onSelect(mat);
      }
    }
  });

  return input;
}

// The ghost preview: the part the player is about to place, following the
// mouse, rotated by R. Null when no part is selected.
export function currentGhost(input) {
  if (!input.selected || input.selected === 'erase') return null;
  const mat = MATERIALS[input.selected];
  if (!mat) return null;
  return {
    x: input.mouseX,
    y: input.mouseY,
    angle: input.ghostAngle,
    shape: mat.shape,
    w: mat.w,
    h: mat.h,
    r: mat.r,
    material: mat,
  };
}

// The mouse spring: each frame, accelerate the grabbed body toward the
// cursor. Heavy bodies feel heavy: the acceleration scales with how much
// lighter the body is than a wood plank.
export function applyMouseSpring(input, dt) {
  const g = input.grabbed;
  if (!g || !g.body || g.body.dead) return;
  const b = g.body;
  const px = b.x + g.ox;
  const py = b.y + g.oy;
  const weight = Math.min(1, 1.3 / Math.max(b.mass, 0.2));
  const ax = ((input.mouseX - px) * 40 - b.vx * 10) * weight;
  const ay = ((input.mouseY - py) * 40 - b.vy * 10) * weight;
  b.vx += ax * dt;
  b.vy += ay * dt;
  b.sleeping = false;
  b.sleepTimer = 0;
}

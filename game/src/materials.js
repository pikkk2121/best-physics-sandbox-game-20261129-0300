// materials.js — every part a player can place, and how each one looks.
// Density decides weight (stone sinks, wood floats on top), restitution decides
// bounce (the ball is lively, stone is dead), friction decides grip and roll.

export const MATERIALS = {
  wood: {
    name: 'Wood Plank',
    shape: 'box',
    w: 120,
    h: 18,
    density: 0.6,
    restitution: 0.2,
    friction: 0.6,
    color: '#b07d4a',
    dark: '#8a5f36',
    light: '#d09a5f',
    blurb: 'Light and grippy — good for beams and ramps.',
  },
  stone: {
    name: 'Stone Block',
    shape: 'box',
    w: 62,
    h: 62,
    density: 1.8,
    restitution: 0.05,
    friction: 0.85,
    color: '#8a8f96',
    dark: '#6b7076',
    light: '#aab0b8',
    blurb: 'Heavy and solid — the best foundation.',
  },
  metal: {
    name: 'Metal Beam',
    shape: 'box',
    w: 150,
    h: 14,
    density: 2.6,
    restitution: 0.1,
    friction: 0.4,
    color: '#5b7fa6',
    dark: '#3e5c7d',
    light: '#7fa3c4',
    blurb: 'The heaviest beam — spans gaps, crushes wood.',
  },
  ball: {
    name: 'Bouncy Ball',
    shape: 'circle',
    r: 22,
    density: 0.8,
    restitution: 0.85,
    friction: 0.2,
    color: '#e05252',
    dark: '#a83a3a',
    light: '#f27d7d',
    blurb: 'Very bouncy — great for knocking things over.',
  },
  wheel: {
    name: 'Wheel',
    shape: 'circle',
    r: 28,
    density: 1.0,
    restitution: 0.3,
    friction: 0.15,
    color: '#3d4450',
    dark: '#262b33',
    light: '#5a6373',
    blurb: 'Low grip, so it rolls far and fast.',
  },
  barrel: {
    name: 'Powder Barrel',
    shape: 'circle',
    r: 24,
    density: 0.9,
    restitution: 0.2,
    friction: 0.5,
    color: '#c0392b',
    dark: '#8e2a1e',
    light: '#e0705f',
    explosive: true,
    blurb: 'Explodes on a hard hit — stand back!',
  },
  wrecker: {
    name: 'Wrecking Ball',
    shape: 'circle',
    r: 30,
    density: 2.0,
    restitution: 0.2,
    friction: 0.4,
    color: '#2f3542',
    dark: '#1c2029',
    light: '#4a5265',
    blurb: 'Swings from a chain — drag it back and let go.',
  },
  gold: {
    name: 'Crown Block',
    shape: 'box',
    w: 56,
    h: 56,
    density: 1.2,
    restitution: 0.2,
    friction: 0.6,
    color: '#f5c542',
    dark: '#b98a1d',
    light: '#ffe066',
    blurb: 'The prize on top of the tower.',
  },
};

// The toolbar order: build parts first, then the wrecking ball, then tools.
export const TOOLBAR = ['wood', 'stone', 'metal', 'ball', 'wheel', 'barrel', 'wrecker'];

// Draw one body on the canvas. Textures are drawn, not images: grain lines on
// wood, speckles on stone, rivets on metal, spokes on the wheel.
export function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const mat = MATERIALS[b.material];
  if (b.shape === 'circle') {
    const r = b.r;
    // Soft shadow under the body, painted in world space below.
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = mat.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = mat.dark;
    ctx.stroke();
    // Top-left highlight gives the circle weight.
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.4, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    if (b.material === 'wheel') {
      ctx.strokeStyle = mat.light;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = mat.dark;
      ctx.fill();
    }
    if (b.material === 'barrel') {
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(r * 0.9)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
    if (b.material === 'wrecker') {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = mat.light;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else {
    const w = b.w;
    const h = b.h;
    ctx.fillStyle = mat.color;
    ctx.strokeStyle = mat.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fill();
    ctx.stroke();
    if (b.material === 'wood') {
      ctx.strokeStyle = 'rgba(90,60,25,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 6, -h / 6);
      ctx.lineTo(w / 2 - 6, -h / 6);
      ctx.moveTo(-w / 2 + 6, h / 6);
      ctx.lineTo(w / 2 - 6, h / 6);
      ctx.stroke();
      // End caps.
      ctx.fillStyle = mat.dark;
      ctx.fillRect(-w / 2, -h / 2, 4, h);
      ctx.fillRect(w / 2 - 4, -h / 2, 4, h);
    }
    if (b.material === 'stone') {
      // Each speckle is its own path: arcs in one path join into a triangle.
      const speckles = [
        [-w * 0.22, -h * 0.2, 3, 'rgba(255,255,255,0.16)'],
        [w * 0.25, h * 0.15, 2.5, 'rgba(255,255,255,0.16)'],
        [w * 0.1, -h * 0.28, 2, 'rgba(255,255,255,0.16)'],
        [-w * 0.05, h * 0.25, 3, 'rgba(0,0,0,0.14)'],
        [w * 0.3, -h * 0.05, 2, 'rgba(0,0,0,0.14)'],
      ];
      for (const [sx, sy, sr, color] of speckles) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    if (b.material === 'metal') {
      ctx.fillStyle = mat.light;
      ctx.fillRect(-w / 2, -h / 2, w, 3);
      ctx.fillStyle = mat.dark;
      for (const rx of [-w / 2 + 10, 0, w / 2 - 10]) {
        ctx.beginPath();
        ctx.arc(rx, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (b.material === 'gold') {
      // The crown block of the tower challenge: a drawn five-point star
      // (a ★ character has no glyph in the headless test font, so it is
      // drawn as a path instead of text).
      const R = h * 0.34;
      const r = R * 0.45;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? R : r;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#fff3b0';
      ctx.fill();
      ctx.strokeStyle = '#b98a1d';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// A small swatch icon for the toolbar: a mini canvas drawing of the part.
export function drawSwatch(canvas, material) {
  const ctx = canvas.getContext('2d');
  const fake = {
    shape: MATERIALS[material].shape,
    x: canvas.width / 2,
    y: canvas.height / 2,
    angle: material === 'wood' || material === 'metal' ? -0.35 : 0,
    w: MATERIALS[material].w,
    h: MATERIALS[material].h,
    r: MATERIALS[material].r,
    material,
  };
  // Shrink to fit the swatch.
  const scale = Math.min(
    (canvas.width - 14) / (fake.w || fake.r * 2),
    (canvas.height - 14) / (fake.h || fake.r * 2),
  );
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-canvas.width / 2, -canvas.height / 2);
  drawBody(ctx, fake);
  ctx.restore();
}

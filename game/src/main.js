// main.js — Crashworks bootstrap: the game loop, the toolbar and HUD wiring,
// mode switching, challenge actions, and the ?shot= scenes the screenshots
// are taken from. The physics lives in physics.js, the scenes in world.js.

import { stepWorld, explode } from './physics.js';
import { MATERIALS, TOOLBAR, drawSwatch } from './materials.js';
import {
  createGameWorld,
  setupScene,
  spawnPart,
  spawnWrecker,
  deleteBody,
  undo,
  clearDynamic,
  resetScene,
  detonate,
  scoreFalls,
} from './world.js';
import { CHALLENGES, startChallenge, checkChallenge, resetChallengeState } from './challenges.js';
import { createEffects, burst, explosionBurst, impactBurst, floatText, updateEffects } from './effects.js';
import { createRenderer, render } from './render.js';
import { createInput, currentGhost, applyMouseSpring } from './input.js';

const canvas = document.getElementById('game');
const app = document.getElementById('app');
const toolbarEl = document.getElementById('toolbar');
const modeTabsEl = document.getElementById('mode-tabs');
const scoreEl = document.getElementById('score');
const partsEl = document.getElementById('parts');
const statusEl = document.getElementById('status-line');
const bannerEl = document.getElementById('banner');
const bannerTitle = document.getElementById('banner-title');
const bannerText = document.getElementById('banner-text');
const bannerStars = document.getElementById('banner-stars');
const bannerClose = document.getElementById('banner-close');
const actionBtn = document.getElementById('action-btn');
const pauseBtn = document.getElementById('pause-btn');
const gravityBtn = document.getElementById('gravity-btn');
const undoBtn = document.getElementById('undo-btn');
const clearBtn = document.getElementById('clear-btn');
const resetBtn = document.getElementById('reset-btn');
const challengeHint = document.getElementById('challenge-hint');

let game = null;
let renderer = null;
let effects = null;
let input = null;
let paused = false;
let lastTime = 0;
let accumulator = 0;
const STEP = 1 / 60;

function sizeCanvas() {
  const rect = app.getBoundingClientRect();
  const w = Math.max(640, Math.floor(rect.width));
  const h = Math.max(480, Math.floor(rect.height));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    return true;
  }
  return false;
}

function newGame(mode) {
  sizeCanvas();
  game = createGameWorld(canvas.width, canvas.height);
  effects = createEffects();
  renderer = createRenderer(canvas);
  setupScene(game, mode);
  if (mode !== 'sandbox') startChallenge(game, mode);
  updateToolbar();
  updateHud();
  updateChallengePanel();
}

function updateToolbar() {
  toolbarEl.innerHTML = '';
  const mkBtn = (key, label, sub) => {
    const btn = document.createElement('button');
    btn.className = 'tool' + (input.selected === key ? ' active' : '');
    btn.dataset.tool = key;
    const sw = document.createElement('canvas');
    sw.width = 44;
    sw.height = 32;
    btn.appendChild(sw);
    const span = document.createElement('span');
    span.innerHTML = `<b>${label}</b><i>${sub}</i>`;
    btn.appendChild(span);
    btn.addEventListener('click', () => selectTool(key));
    toolbarEl.appendChild(btn);
    return sw;
  };
  for (const key of TOOLBAR) {
    const mat = MATERIALS[key];
    const sw = mkBtn(key, mat.name, mat.blurb);
    drawSwatch(sw, key);
  }
  // Tools: erase, then drag (hand).
  const erase = document.createElement('button');
  erase.className = 'tool' + (input.selected === 'erase' ? ' active' : '');
  erase.dataset.tool = 'erase';
  erase.innerHTML = '<span class="tool-icon">✕</span><span><b>Eraser</b><i>Click a part to remove it. Right-click works too.</i></span>';
  erase.addEventListener('click', () => selectTool('erase'));
  toolbarEl.appendChild(erase);
  const drag = document.createElement('button');
  drag.className = 'tool' + (input.selected === null ? ' active' : '');
  drag.dataset.tool = 'drag';
  drag.innerHTML = '<span class="tool-icon">✋</span><span><b>Grab</b><i>Drag any part around. Esc selects this.</i></span>';
  drag.addEventListener('click', () => selectTool(null));
  toolbarEl.appendChild(drag);
}

function selectTool(key) {
  input.selected = key;
  input.ghostAngle = 0;
  updateToolbar();
  updateHud();
}

function updateHud() {
  scoreEl.textContent = `Score ${game.score}`;
  const limit = game.partsLimit > 0 ? ` / ${game.partsLimit}` : '';
  partsEl.textContent = `Parts ${game.partsUsed}${limit}`;
  const balls =
    game.mode === 'tower' ? ` · Balls left ${game.ballsLeft}` : '';
  statusEl.textContent =
    (input.selected && MATERIALS[input.selected]
      ? `${MATERIALS[input.selected].name} — click to place, R to rotate, 1–7 to switch.`
      : input.selected === 'erase'
        ? 'Eraser — click a part to remove it.'
        : 'Grab — drag any part around.') + balls;
  gravityBtn.textContent = game.world.gravityOn ? 'Gravity: on' : 'Gravity: off';
  pauseBtn.textContent = paused ? '▶ Resume' : '⏸ Pause';
}

function updateChallengePanel() {
  const ch = game.challenge;
  if (!ch) {
    challengeHint.textContent = 'Sandbox — build anything, then break it. Try the challenges above for goals.';
    actionBtn.style.display = 'none';
    return;
  }
  challengeHint.innerHTML = `<b>${ch.name}.</b> ${ch.tagline}<br><span class="hint">${ch.hint}</span>`;
  if (ch.id === 'bridge') {
    actionBtn.style.display = '';
    actionBtn.textContent = '▶ Roll the ball';
    actionBtn.disabled = ch.ballRolled;
  } else if (ch.id === 'star') {
    actionBtn.style.display = '';
    actionBtn.textContent = '● Drop the ball';
    actionBtn.disabled = ch.ballDropped;
  } else {
    actionBtn.style.display = 'none';
  }
}

function starSvg(filled) {
  // Inline SVG stars: the ★ character has no glyph in the headless test
  // font, so the banner draws its stars as shapes instead of text.
  const fill = filled ? '#ffd32a' : 'none';
  const stroke = filled ? '#ffd32a' : '#5a6378';
  return `<svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="${fill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
}

function showBanner(won, title, text, stars) {
  bannerTitle.textContent = title;
  bannerText.textContent = text;
  bannerStars.innerHTML = won
    ? [0, 1, 2].map((i) => starSvg(i < stars)).join('')
    : '';
  bannerEl.classList.toggle('won', won);
  bannerEl.classList.toggle('lost', !won);
  bannerEl.hidden = false;
}

function hideBanner() {
  bannerEl.hidden = true;
}

function placePart(material, x, y, angle) {
  if (material === 'wrecker') {
    // The wrecking ball hangs from an anchor above the click point.
    const anchorX = x;
    const anchorY = Math.max(40, y - 260);
    spawnWrecker(game, anchorX, anchorY, x, y);
    updateHud();
    return;
  }
  if (game.mode === 'tower' && material === 'ball') {
    if (game.ballsLeft <= 0) return;
    game.ballsLeft--;
  }
  const body = spawnPart(game, material, x, y, angle);
  if (!body) return;
  // A fresh part drops in with a little dust.
  burst(effects, x, y, { count: 6, speed: 60, life: 0.5, size: 4 });
  updateHud();
}

function eraseBody(body) {
  if (deleteBody(game, body)) {
    burst(effects, body.x, body.y, { count: 10, speed: 120, life: 0.5, size: 5 });
    updateHud();
  }
}

function switchMode(mode) {
  hideBanner();
  paused = false;
  newGame(mode);
  for (const tab of modeTabsEl.querySelectorAll('button')) {
    tab.classList.toggle('active', tab.dataset.mode === mode);
  }
}

function doAction() {
  const ch = game.challenge;
  if (!ch) return;
  if (ch.id === 'bridge' && !ch.ballRolled) {
    ch.ballRolled = true;
    ch.dropTime = performance.now();
    const s = game.ballSpawn;
    const ball = spawnPart(game, 'ball', s.x, s.y, 0, false);
    // The ball needs a real push to roll across: it starts on the left
    // ledge with rightward speed and keeps it over a flat bridge.
    if (ball) ball.vx = 550;
    ch.ball = ball;
    actionBtn.disabled = true;
    updateHud();
  } else if (ch.id === 'star' && !ch.ballDropped) {
    ch.ballDropped = true;
    ch.dropTime = performance.now();
    const s = game.ballSpawn;
    const ball = spawnPart(game, 'ball', s.x, s.y, 0, false);
    ch.ball = ball;
    actionBtn.disabled = true;
    updateHud();
  }
}

function tryAgain() {
  hideBanner();
  resetChallengeState(game);
  // Remove the spent challenge ball, keep the player's build.
  const ch = game.challenge;
  if (ch && ch.ball && !ch.ball.dead) {
    game.world.constraints = game.world.constraints.filter((c) => c.body !== ch.ball);
    ch.ball.dead = true;
  }
  updateChallengePanel();
  updateHud();
}

// ---- the loop ----

function frame(now) {
  requestAnimationFrame(frame);
  if (!lastTime) lastTime = now;
  let dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (paused) {
    render(renderer, game, effects, currentGhost(input));
    return;
  }
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    applyMouseSpring(input, STEP);
    stepWorld(game.world, STEP);
    handleImpacts();
    scoreFalls(game, (x, y, t) => floatText(effects, x, y, t));
    const result = checkChallenge(game);
    if (result) {
      if (result.won) {
        showBanner(true, `${game.challenge.name} complete!`, `${result.message} Score +${100 * game.challenge.stars}.`, game.challenge.stars);
      } else {
        showBanner(false, 'Not quite!', result.message, 0);
      }
      updateChallengePanel();
      updateHud();
    }
    accumulator -= STEP;
    steps++;
  }
  if (steps === 5) accumulator = 0; // drop lag rather than spiral
  updateEffects(effects, dt);
  render(renderer, game, effects, currentGhost(input));
}

function handleImpacts() {
  for (const impact of game.world.impacts) {
    const b = impact.body;
    if (!b || b.dead) continue;
    if (b.explosive && impact.speed > 420) {
      detonate(game, b);
      explosionBurst(effects, b.x, b.y);
      floatText(effects, b.x, b.y - 40, 'BOOM!');
      game.score += 25;
      updateHud();
    } else if (impact.speed > 300) {
      impactBurst(effects, impact.x, impact.y, impact.speed);
    }
  }
}

// ---- wire the DOM ----

function buildModeTabs() {
  const modes = [
    ['sandbox', 'Sandbox'],
    ['tower', 'Tower Takedown'],
    ['bridge', 'Bridge the Gap'],
    ['star', 'Barrel Blast'],
  ];
  for (const [mode, label] of modes) {
    const btn = document.createElement('button');
    btn.dataset.mode = mode;
    btn.textContent = label;
    btn.className = mode === 'sandbox' ? 'active' : '';
    btn.addEventListener('click', () => switchMode(mode));
    modeTabsEl.appendChild(btn);
  }
}

function wireButtons() {
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    updateHud();
  });
  gravityBtn.addEventListener('click', () => {
    game.world.gravityOn = !game.world.gravityOn;
    updateHud();
  });
  undoBtn.addEventListener('click', () => {
    undo(game);
    updateHud();
  });
  clearBtn.addEventListener('click', () => {
    clearDynamic(game);
    updateHud();
  });
  resetBtn.addEventListener('click', () => {
    hideBanner();
    resetScene(game);
    if (game.mode !== 'sandbox') startChallenge(game, game.mode);
    updateChallengePanel();
    updateHud();
  });
  actionBtn.addEventListener('click', doAction);
  bannerClose.addEventListener('click', () => {
    if (game.challenge && game.challenge.done && game.challenge.won) {
      hideBanner();
    } else {
      tryAgain();
    }
  });
  window.addEventListener('resize', () => {
    if (sizeCanvas()) {
      // The ground follows the new height; bodies keep their places.
      const oldGround = game.groundY;
      game.height = canvas.height;
      game.width = canvas.width;
      game.groundY = canvas.height - 80;
      const dy = game.groundY - oldGround;
      for (const s of game.statics) s.y += dy;
    }
  });
}

// ---- ?shot= scenes for the screenshots ----

function applyShot(shot) {
  if (shot === 'action') {
    // Sandbox mid-play: balls already falling, wheel rolling.
    spawnPart(game, 'ball', game.width / 2 + 40, game.groundY - 420, 0);
    spawnPart(game, 'ball', game.width / 2 - 140, game.groundY - 520, 0);
    spawnPart(game, 'ball', game.width / 2 + 260, game.groundY - 360, 0);
    spawnPart(game, 'wheel', game.width / 2 - 320, game.groundY - 260, 0);
    preStep(40);
    // The spawns raised partsUsed: refresh the HUD so the shot shows the
    // true count ("Parts 25") instead of the stale "Parts 21".
    updateHud();
  } else if (shot === 'collapse') {
    // Tower Takedown with a wrecking ball already swinging into the tower.
    switchMode('tower');
    const cx = game.width / 2;
    const anchorX = cx - 260;
    const anchorY = 120;
    spawnWrecker(game, anchorX, anchorY, cx - 420, 320);
    preStep(78);
    // The wrecker spawn raised partsUsed: refresh the HUD so the shot shows
    // the true count ("Parts 1") instead of the stale "Parts 0".
    updateHud();
  } else if (shot === 'build') {
    // Bridge the Gap with a real bridge: two flat metal beams resting on
    // the ledges and the pier, plus the ghost of the next plank over the gap.
    switchMode('bridge');
    const cx = game.width / 2;
    spawnPart(game, 'metal', cx - 75, game.groundY - 130, 0);
    spawnPart(game, 'metal', cx + 75, game.groundY - 130, 0);
    // The spawns raised partsUsed: refresh the HUD so the shot shows the
    // true count ("Parts 2 / 8") instead of the stale "Parts 0 / 8".
    updateHud();
    input.selected = 'wood';
    input.mouseX = cx + 120;
    input.mouseY = game.groundY - 170;
    input.ghostAngle = 0.12;
    updateToolbar();
  } else if (shot === 'result') {
    // Tower Takedown already won: crown on the ground, banner with 3 stars.
    switchMode('tower');
    const crown = game.world.bodies.find((b) => b.label === 'crown');
    if (crown) {
      crown.x = game.width / 2 + 190;
      crown.y = game.groundY - 30;
      crown.angle = 0.6;
      crown.sleeping = false;
    }
    preStep(30);
    const ch = game.challenge;
    ch.done = true;
    ch.won = true;
    ch.stars = 3;
    ch.message = 'The crown is down!';
    game.score = 430;
    // A real 1-ball win has spent a ball: show "Balls left 2", not the
    // untouched 3 the staged scene would otherwise leave behind.
    game.ballsLeft = 2;
    showBanner(true, 'Tower Takedown complete!', 'The crown is down! Score +300.', 3);
    updateHud();
  }
}

// Run the simulation forward N steps before the first frame, so a screenshot
// catches the scene mid-motion instead of at rest.
function preStep(n) {
  for (let i = 0; i < n; i++) {
    applyMouseSpring(input, STEP);
    stepWorld(game.world, STEP);
    handleImpacts();
  }
}

// ---- boot ----

buildModeTabs();
// A stub input until createInput runs: newGame's toolbar/HUD reads the
// selected tool, and it must exist before the first scene is built.
input = { selected: 'wood', ghostAngle: 0, mouseX: 0, mouseY: 0, grabbed: null, hovered: null };
newGame('sandbox');
input = createInput(canvas, {
  game: () => game,
  onPlace: (material, x, y, angle) => placePart(material, x, y, angle),
  onErase: (body) => eraseBody(body),
  onSelect: (key) => {
    input.selected = key;
    updateToolbar();
    updateHud();
  },
  onPauseToggle: () => {
    paused = !paused;
    updateHud();
  },
  onGravityToggle: () => {
    game.world.gravityOn = !game.world.gravityOn;
    updateHud();
  },
  onUndo: () => {
    undo(game);
    updateHud();
  },
});
wireButtons();
updateToolbar();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) applyShot(shot);
requestAnimationFrame(frame);

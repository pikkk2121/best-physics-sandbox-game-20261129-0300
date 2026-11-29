// challenges.js — the goals beyond free play. Each challenge has a setup
// (built by world.js), a win check run every frame, and stars: 3 for a clean
// run, 2 for a good one, 1 for just finishing.

export const CHALLENGES = {
  tower: {
    id: 'tower',
    name: 'Tower Takedown',
    tagline: 'Knock the golden crown off the tower. You get 3 balls — aim well.',
    hint: 'Click Bouncy Ball in the toolbar, then click above the tower to drop it. Heavy hits topple more.',
    par: 3, // balls to earn 3 stars
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    tagline: 'Build a bridge across the gap, then roll the ball over it to the goal.',
    hint: 'Place planks and beams across the gap. Press ROLL to send the ball. 8 parts max.',
    par: 5, // parts to earn 3 stars
  },
  star: {
    id: 'star',
    name: 'Barrel Blast',
    tagline: 'Blast the golden star block off its pedestal. 6 parts max.',
    hint: 'Place a powder barrel in the dashed DROP zone, then press DROP to drop the ball on it. The blast knocks the star off.',
    par: 1, // parts to earn 3 stars (just the barrel)
  },
};

export function startChallenge(game, id) {
  const def = CHALLENGES[id];
  if (!def) return null;
  game.challenge = {
    id,
    name: def.name,
    tagline: def.tagline,
    hint: def.hint,
    par: def.par,
    done: false,
    won: false,
    stars: 0,
    message: '',
    ballDropped: false,
    ballRolled: false,
    ball: null,
  };
  game.startTime = performance.now();
  return game.challenge;
}

function elapsedSeconds(game) {
  return (performance.now() - game.startTime) / 1000;
}

function awardStars(game, used) {
  const ch = game.challenge;
  if (used <= ch.par) return 3;
  if (used <= ch.par + 2) return 2;
  return 1;
}

// The tower is won when the crown block leaves its pedestal: it has fallen
// to the ground or tipped well off the tower's top.
function checkTower(game) {
  const crown = game.world.bodies.find((b) => b.label === 'crown' && !b.dead);
  if (!crown) return null;
  if (crown.y > game.groundY - 90 || Math.abs(crown.x - game.width / 2) > 160) {
    const used = 3 - game.ballsLeft;
    return { won: true, stars: awardStars(game, Math.max(1, used)), message: 'The crown is down!' };
  }
  return null;
}

// The bridge is won when the rolled ball reaches the goal zone.
function checkBridge(game) {
  const ball = game.challenge.ball;
  if (!ball || ball.dead) return null;
  const z = game.goalZone;
  if (!z) return null;
  if (ball.x > z.x - z.w / 2 && ball.x < z.x + z.w / 2 && ball.y > z.y - z.h && ball.y < z.y + z.h / 2) {
    return { won: true, stars: awardStars(game, game.partsUsed), message: 'The ball reached the goal!' };
  }
  // The ball is down on the ground left of the goal, or has come to rest
  // somewhere short of it: the attempt is over.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (ball.sleeping || (ball.y > game.groundY - 40 && ball.x < z.x - z.w / 2 && speed < 15)) {
    return { won: false, message: 'The ball fell short of the goal. Rebuild and try again.' };
  }
  return null;
}

// The star is won when the golden star block is blasted off its pedestal.
function checkStar(game) {
  const star = game.starBlock;
  if (!star || star.dead) return null;
  // The star sits on its pedestal at groundY-80; it counts as blasted
  // off only once it has fallen to near the ground or flown well clear.
  if (star.y > game.groundY - 40 || Math.abs(star.x - game.starPedestalX) > 120) {
    return { won: true, stars: awardStars(game, game.partsUsed), message: 'Star blasted off!' };
  }
  // The ball has been dropped and settled without moving the star.
  const ball = game.challenge.ball;
  if (ball && (ball.sleeping || (game.challenge.dropTime && performance.now() - game.challenge.dropTime > 6000))) {
    return { won: false, message: 'The star is still on its pedestal. Try a bigger blast.' };
  }
  return null;
}

export function checkChallenge(game) {
  const ch = game.challenge;
  if (!ch || ch.done) return null;
  let result = null;
  if (ch.id === 'tower') result = checkTower(game);
  else if (ch.id === 'bridge') result = checkBridge(game);
  else if (ch.id === 'star') result = checkStar(game);
  if (!result) return null;
  ch.done = true;
  ch.won = result.won;
  ch.stars = result.stars || 0;
  ch.message = result.message;
  ch.timeSeconds = elapsedSeconds(game);
  if (result.won) {
    game.score += 100 * ch.stars;
  }
  return result;
}

export function resetChallengeState(game) {
  if (game.challenge) {
    game.challenge.done = false;
    game.challenge.won = false;
    game.challenge.stars = 0;
    game.challenge.message = '';
    game.challenge.ballDropped = false;
    game.challenge.ballRolled = false;
    game.challenge.ball = null;
  }
  game.startTime = performance.now();
}

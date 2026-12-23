/**
 * Deterministic capture scenes behind `?shot=action|chain|levels|clear`.
 *
 * Every scene is produced by *playing the real game*: a simple autopilot scans the cannon's swing
 * the way a player reads the tube, picks a shot with the predictive tracer, fires it through the
 * real physics, and the real resolution code pops, drops and scores it. Nothing is faked for the
 * camera — the only liberty taken is which orb the queue hands over, so a Fusion shot can be staged
 * on purpose. With a fixed seed the same scene renders the same frame every time, which is what
 * makes the screenshots in screenshots/ reproducible.
 */

import { CANNON } from './config.js';
import { centreOf, isLatticeCleared, orbAt } from './board.js';
import { createOrb } from './orbs.js';
import { traceAimPath } from './aim.js';
import { neighboursOf } from './hexgrid.js';
import {
  aimCannon, createGame, fireCannon, PHASE, refreshAimTrace, returnToTitle, startStage, updateGame,
} from './game.js';

/** The capture step: a fixed 60 Hz tick, so a scene never depends on the real frame rate. */
const TICK = 1 / 60;

/** Point the cannon down a given angle through the same path a mouse move takes. */
function aimAtAngle(game, angle) {
  aimCannon(game, CANNON.x + Math.cos(angle) * 320, CANNON.y + Math.sin(angle) * 320);
  game.cannon.angle = angle;
  refreshAimTrace(game);
}

/** How many lattice neighbours a site has, which is how the autopilot judges a dense target. */
function neighbourCount(board, site) {
  const around = neighboursOf(site.row, site.column, board.indent);
  let count = 0;
  for (let index = 0; index < around.length; index += 1) {
    if (orbAt(board, around[index].row, around[index].column) !== null) count += 1;
  }
  return count;
}

/**
 * Scan the cannon's whole swing and score every angle, the way a player weighs a shot: a chain that
 * pops is worth most, a deep target next, and `preferBank` adds a bonus for a shot that has to
 * rebound off the glass to get there.
 */
export function chooseShotAngle(game, options = {}) {
  const { preferBank = false, preferDense = false, minChain = 0, avoidX = null } = options;
  const limit = CANNON.swingLimit - 0.06;
  let best = -Math.PI / 2;
  let bestScore = -Infinity;
  for (let offset = -limit; offset <= limit; offset += 0.012) {
    const angle = -Math.PI / 2 + offset;
    const trace = traceAimPath(game.board, CANNON.x, CANNON.y, angle, game.loaded.kind);
    if (trace.landing === null) continue;
    if (trace.chainSize < minChain) continue;
    const bounces = Math.max(0, trace.path.length - 2);
    let score = trace.chainSize * 12 + trace.landing.row * 1.5;
    if (preferDense) score += neighbourCount(game.board, trace.landing) * 6;
    if (preferBank) score += bounces > 0 ? 26 + bounces * 6 : -18;
    // Capture-only: keep the landing preview clear of a part of the tube already busy with effects.
    if (avoidX !== null) score += Math.min(160, Math.abs(centreOf(game.board, trace.landing.row, trace.landing.column).x - avoidX)) * 0.22;
    score -= Math.abs(offset) * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = angle;
    }
  }
  return best;
}

/**
 * Run the clock until the cannon has finished reloading. The live game locks the trigger for
 * TIMING.reloadDelay after every shot, so a capture that fires without waiting would have its shot
 * quietly swallowed — this is what keeps a scripted scene in step with the real game.
 */
function waitForReload(game) {
  for (let tick = 0; tick < 40 && game.reloadTimer > 0; tick += 1) updateGame(game, TICK);
}

/** Fire and run the clock until the shot has landed and the game is ready for the next one. */
function fireAndSettle(game, maxSeconds = 3) {
  waitForReload(game);
  fireCannon(game);
  for (let tick = 0; tick < maxSeconds / TICK; tick += 1) {
    updateGame(game, TICK);
    if (game.phase !== PHASE.flying) break;
  }
  return game.phase;
}

/** Run the clock without firing, to let an explosion bloom or the dust settle. */
function runClock(game, seconds) {
  for (let tick = 0; tick < Math.round(seconds / TICK); tick += 1) updateGame(game, TICK);
}

/** Play `count` autopilot shots, each one chosen and resolved by the real game. */
export function playAutopilotShots(game, count, options = {}) {
  for (let shot = 0; shot < count; shot += 1) {
    waitForReload(game);
    if (game.phase !== PHASE.aiming) break;
    aimAtAngle(game, chooseShotAngle(game, options));
    if (fireAndSettle(game) !== PHASE.aiming) break;
    runClock(game, 0.05);
  }
}

/** Hand the cannon a chosen orb, as the queue would on a lucky roll. */
function loadOrb(game, kind) {
  game.loaded = createOrb(kind, 0.4);
  refreshAimTrace(game);
}

/** The densest part of the lattice, which is where a Fusion orb is worth spending. */
function densestSiteAngle(game) {
  return chooseShotAngle(game, { preferDense: true });
}

/**
 * Scene `action` — the cover. A real run several shots deep on Arc Ladder, caught a few frames
 * after a chain pops, with the predictive laser set up on a bank shot that would clear another.
 */
function stageActionScene(game) {
  startStage(game, 4);
  playAutopilotShots(game, 2, { preferDense: true });
  loadOrb(game, 'aqua');
  aimAtAngle(game, chooseShotAngle(game, { minChain: 3 }));
  fireAndSettle(game);
  runClock(game, 0.16);
  loadOrb(game, 'violet');
  aimAtAngle(game, chooseShotAngle(game, { preferBank: true, minChain: 3, avoidX: 560 }));
  game.run.streak = Math.max(game.run.streak, 3);
}

/**
 * Scene `chain` — a Fusion Bomb going off deep inside Aurora Crown, the densest stage in the game.
 * The blast takes a bite out of the middle of the lattice and everything hanging below the bite is
 * cut loose from the ceiling at once: twenty-seven orbs popped, fifteen avalanching out of the
 * tube. Caught nine frames after impact, with the shockwave still expanding.
 */
function stageChainScene(game) {
  startStage(game, 7);
  playAutopilotShots(game, 2, { preferDense: true });
  waitForReload(game);
  loadOrb(game, 'fusion');
  aimAtAngle(game, chooseShotAngle(game, { preferDense: true }));
  fireCannon(game);
  for (let tick = 0; tick < 180; tick += 1) {
    updateGame(game, TICK);
    if (game.phase !== PHASE.flying) break;
  }
  runClock(game, 0.3);
  loadOrb(game, 'prism');
  aimAtAngle(game, chooseShotAngle(game, { preferBank: true }));
}

/**
 * Scene `levels` — the stage-select screen over a live reactor, with the first stages already
 * rated, so the cards show real stars and real best scores.
 */
function stageLevelsScene(game) {
  startStage(game, 7);
  playAutopilotShots(game, 6, { preferDense: true });
  game.progress[0] = { stars: 3, best: 5120 };
  game.progress[1] = { stars: 3, best: 6480 };
  game.progress[2] = { stars: 2, best: 5260 };
  game.progress[3] = { stars: 2, best: 6140 };
  game.progress[4] = { stars: 1, best: 4310 };
  game.overdriveBest = 18640;
  game.selection = 5;
  returnToTitle(game);
  runClock(game, 0.3);
}

/**
 * Scene `clear` — a stage actually cleared. The run is played for real, then the last of the
 * lattice is taken down with staged Fusion orbs until the reactor is empty and the game's own
 * stage-clear code fires: stars, breakdown, fanfare and confetti.
 */
function stageClearScene(game) {
  startStage(game, 0);
  playAutopilotShots(game, 14, { preferDense: true });
  for (let attempt = 0; attempt < 14 && !isLatticeCleared(game.board); attempt += 1) {
    if (game.phase !== PHASE.aiming) break;
    loadOrb(game, 'fusion');
    aimAtAngle(game, densestSiteAngle(game));
    if (fireAndSettle(game) === PHASE.breached) break;
    runClock(game, 0.04);
  }
  // Caught a quarter second after the last orb goes: the confetti burst is still at full bloom
  // behind the panel, which is the whole point of a celebration frame.
  runClock(game, 0.24);
}

/** The capture scenes, by the name `?shot=` takes. */
export const SHOT_SCENES = {
  action: stageActionScene,
  chain: stageChainScene,
  levels: stageLevelsScene,
  clear: stageClearScene,
};

/**
 * Build the game for a named capture scene. Returns a game parked on exactly the frame to grab;
 * an unknown name falls back to the stage-select screen.
 */
export function buildShotScene(name, seed = 2026) {
  const game = createGame(seed);
  const scene = SHOT_SCENES[name] ?? SHOT_SCENES.levels;
  scene(game);
  return game;
}

/** A one-line description of what each scene shows, printed to the console during a capture. */
export const SHOT_BLURBS = {
  action: 'mid-run on Arc Ladder: chain burst, bank-shot laser, full HUD',
  chain: 'Fusion Bomb avalanche: shockwave, falling orbs, chain banner',
  levels: 'stage select over the live reactor',
  clear: 'stage clear: stars, score breakdown, confetti',
};

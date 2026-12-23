/**
 * The rules of PRISM POP: state, shooting, resolution, pressure, winning and losing.
 *
 * One `game` object holds everything: which phase the game is in, the lattice, the cannon and its
 * queue, the run's statistics and the effect field. Nothing in here draws or listens to input — the
 * renderer reads this state, and input.js calls the few intents exported at the bottom (`aimCannon`,
 * `fireCannon`, `swapHeldOrb`, `startStage`, `advanceAfterClear`). Keeping the rules in one
 * side-effect-free place is what lets shots.js replay exact frames for the screenshots.
 */

import { CANNON, GRID, ORB, PRESSURE, TIMING } from './config.js';
import {
  centreOf, clearCell, collectChain, countClearableOrbs, deepestRow, findDetachedOrbs,
  huesPresent, isLatticeCleared, lowestOrbEdge, orbAt, pushCeilingRow, setOrb, trimEmptyRows,
} from './board.js';
import { columnsInRow } from './hexgrid.js';
import { createOrb, isPowerOrb, rollNextOrb } from './orbs.js';
import { buildOverdriveBoard, buildStageBoard, generateEndlessRow, OVERDRIVE, REACTOR_STAGES, starsForScore } from './levels.js';
import { advanceShot, createShot } from './projectile.js';
import { traceAimPath } from './aim.js';
import { detonatePower, powersAmong } from './powers.js';
import { chainLabel, chainScore, dropScore, formatScore, summariseStage } from './scoring.js';
import { addShake, burstOrb, createParticleField, dropOrb, emitArcBolt, emitShockwave, spawnBanner, spawnPopup, updateParticles } from './particles.js';
import { createSeededRandom } from './random.js';

/** The phases the game moves through. */
export const PHASE = {
  title: 'title',
  aiming: 'aiming',
  flying: 'flying',
  cleared: 'cleared',
  breached: 'breached',
  paused: 'paused',
};

/** A new game, parked on the stage-select screen. */
export function createGame(seed = 7) {
  const random = createSeededRandom(seed);
  const game = {
    seed,
    random,
    phase: PHASE.title,
    mode: 'campaign',
    stageIndex: 0,
    stage: REACTOR_STAGES[0],
    board: buildStageBoard(REACTOR_STAGES[0], createSeededRandom(seed ^ 0x51f3)),
    particles: createParticleField(random),
    sound: null,
    cannon: { angle: -Math.PI / 2, recoil: 0, charge: 0 },
    loaded: createOrb('aqua'),
    queued: createOrb('rose'),
    held: null,
    shot: null,
    aim: { x: CANNON.x, y: CANNON.y - 200, trace: null, active: false },
    run: emptyRun(REACTOR_STAGES[0]),
    progress: REACTOR_STAGES.map(() => ({ stars: 0, best: 0 })),
    overdriveBest: 0,
    summary: null,
    log: [],
    time: 0,
    selection: 0,
    reloadTimer: 0,
    breachReason: '',
  };
  reloadCannon(game, true);
  return game;
}

/** A blank run record for a stage. */
function emptyRun(stage) {
  return {
    score: 0,
    popped: 0,
    dropped: 0,
    chains: 0,
    streak: 0,
    bestStreak: 0,
    bestChain: 0,
    charges: stage.charges,
    shotsFired: 0,
    shotsSinceDescent: 0,
    descents: 0,
    startingOrbs: 0,
  };
}

/** Record how full the lattice was when the stage began, for the objective meter. */
function noteStartingOrbs(game) {
  game.run.startingOrbs = Math.max(1, countClearableOrbs(game.board));
}

/** Push a line onto the reactor log the right panel prints. */
export function logEvent(game, text, colour) {
  game.log.unshift({ text, colour, age: 0 });
  if (game.log.length > 7) game.log.pop();
}

/** Begin a campaign stage by index. */
export function startStage(game, index) {
  const stage = REACTOR_STAGES[index];
  game.mode = 'campaign';
  game.stageIndex = index;
  game.stage = stage;
  game.board = buildStageBoard(stage, createSeededRandom(game.seed ^ (index * 2654435761)));
  game.particles = createParticleField(game.random);
  game.run = emptyRun(stage);
  game.summary = null;
  game.held = null;
  game.log = [];
  game.phase = PHASE.aiming;
  game.cannon.angle = -Math.PI / 2;
  noteStartingOrbs(game);
  reloadCannon(game, true);
  logEvent(game, `Stage ${index + 1}: ${stage.name}`, 'accent');
  return game;
}

/** Begin the endless Overdrive mode. */
export function startOverdrive(game) {
  game.mode = 'overdrive';
  game.stage = OVERDRIVE;
  game.board = buildOverdriveBoard(createSeededRandom(game.seed ^ 0x0ff1ce));
  game.particles = createParticleField(game.random);
  game.run = emptyRun(OVERDRIVE);
  game.summary = null;
  game.held = null;
  game.log = [];
  game.phase = PHASE.aiming;
  game.cannon.angle = -Math.PI / 2;
  noteStartingOrbs(game);
  reloadCannon(game, true);
  logEvent(game, 'Overdrive engaged', 'gold');
  return game;
}

/** Back to the stage-select screen, leaving the lattice on show behind it. */
export function returnToTitle(game) {
  game.phase = PHASE.title;
  game.shot = null;
  game.summary = null;
  game.particles.banners.length = 0;
}

/** How likely the next orb is a power orb: rarer when safe, more generous under pressure. */
function powerChanceFor(game) {
  const depth = deepestRow(game.board);
  const pressure = Math.max(0, Math.min(1, (depth - 5) / 7));
  return 0.055 + pressure * 0.1 + (game.mode === 'overdrive' ? 0.03 : 0);
}

/** Move the queue forward: the queued orb loads, a fresh one is rolled behind it. */
export function reloadCannon(game, immediate = false) {
  const hues = huesPresent(game.board);
  game.loaded = game.queued ?? rollNextOrb(game.random, hues, powerChanceFor(game));
  game.queued = rollNextOrb(game.random, hues, powerChanceFor(game));
  game.reloadTimer = immediate ? 0 : TIMING.reloadDelay;
}

/** Point the cannon at a position in virtual pixels, clamped to its swing limit. */
export function aimCannon(game, x, y) {
  const dx = x - CANNON.x;
  const dy = Math.min(y - CANNON.y, -12);
  let angle = Math.atan2(dy, dx);
  const limit = CANNON.swingLimit;
  const fromUp = angle + Math.PI / 2;
  if (fromUp > limit) angle = -Math.PI / 2 + limit;
  if (fromUp < -limit) angle = -Math.PI / 2 - limit;
  game.cannon.angle = angle;
  game.aim.x = x;
  game.aim.y = y;
  game.aim.active = true;
  refreshAimTrace(game);
}

/** Re-solve the predictive laser for the cannon's current angle. */
export function refreshAimTrace(game) {
  if (game.phase !== PHASE.aiming) {
    game.aim.trace = null;
    return;
  }
  game.aim.trace = traceAimPath(game.board, CANNON.x, CANNON.y, game.cannon.angle, game.loaded.kind);
}

/** Swap the loaded orb with the hold slot — the one way to keep a power orb for later. */
export function swapHeldOrb(game) {
  if (game.phase !== PHASE.aiming) return;
  const previous = game.held;
  game.held = game.loaded;
  game.loaded = previous ?? game.queued;
  if (previous === null) game.queued = rollNextOrb(game.random, huesPresent(game.board), powerChanceFor(game));
  game.sound?.playSwapWhoosh();
  refreshAimTrace(game);
}

/** Fire. The loaded orb becomes a shot and the game moves to its flying phase. */
export function fireCannon(game) {
  if (game.phase !== PHASE.aiming || game.reloadTimer > 0) return;
  const muzzleX = CANNON.x + Math.cos(game.cannon.angle) * CANNON.length;
  const muzzleY = CANNON.y + Math.sin(game.cannon.angle) * CANNON.length;
  game.shot = createShot(muzzleX, muzzleY, game.cannon.angle, game.loaded);
  game.phase = PHASE.flying;
  game.cannon.recoil = 1;
  game.run.shotsFired += 1;
  if (Number.isFinite(game.run.charges)) game.run.charges -= 1;
  game.sound?.playLaunchThump();
  game.aim.trace = null;
}

/** Remove a list of sites from the lattice, bursting each one in turn up the pop ladder. */
function clearSites(game, sites, strength) {
  for (let index = 0; index < sites.length; index += 1) {
    const site = sites[index];
    const orb = orbAt(game.board, site.row, site.column);
    if (orb === null) continue;
    const centre = centreOf(game.board, site.row, site.column);
    burstOrb(game.particles, centre.x, centre.y, orb.kind, strength);
    game.sound?.playOrbPop(index);
    clearCell(game.board, site.row, site.column);
  }
}

/** Cut everything no longer hanging from the ceiling loose and tumble it out of the tube. */
function dropDetachedOrbs(game) {
  const detached = findDetachedOrbs(game.board);
  for (let index = 0; index < detached.length; index += 1) {
    const at = detached[index];
    const centre = centreOf(game.board, at.row, at.column);
    dropOrb(game.particles, centre.x, centre.y, at.orb.kind, (centre.x - CANNON.x) * 0.25);
    clearCell(game.board, at.row, at.column);
  }
  if (detached.length > 0) game.sound?.playAvalancheRush(detached.length);
  return detached.length;
}

/** Play the visual and audible signature of a power orb going off. */
function stagePowerEffect(game, effect) {
  if (effect === null) return;
  if (effect.type === 'fusion') {
    emitShockwave(game.particles, effect.x, effect.y, effect.radius, 'rgba(255,150,40,0.85)');
    game.sound?.playFusionBoom();
  } else if (effect.type === 'arc') {
    const width = columnsInRow(effect.row, game.board.indent);
    const left = centreOf(game.board, effect.row, 0);
    const right = centreOf(game.board, effect.row, width - 1);
    emitArcBolt(game.particles, left.x - 24, left.y, right.x + 24, right.y, '#9df4ff');
    emitShockwave(game.particles, effect.x, effect.y, 70, 'rgba(120,235,255,0.8)');
    game.sound?.playArcZap();
  } else if (effect.type === 'prism') {
    emitShockwave(game.particles, effect.x, effect.y, 96, 'rgba(255,255,255,0.75)');
    game.sound?.playPrismShimmer();
  }
  addShake(game.particles, effect.shake ?? 6);
}

/**
 * Everything that happens once a shot comes to rest: the orb is placed, powers go off (and set off
 * any power they engulf), colour chains of three or more pop, whatever that cuts loose falls, and
 * the points, combo streak and banners are settled.
 */
function resolveLanding(game, landing) {
  const fired = game.shot.orb;
  const site = { row: landing.row, column: landing.column };
  setOrb(game.board, site.row, site.column, createOrb(fired.kind, game.random.next() * 6.28));
  const landedOrb = orbAt(game.board, site.row, site.column);
  landedOrb.settle = 1;

  let cleared = [];
  let bonus = 0;
  let poweredUp = false;

  if (isPowerOrb(fired.kind)) {
    poweredUp = true;
    const blast = detonatePower(game.board, fired.kind, site);
    if (fired.kind === 'prism' && blast.adopted !== null) landedOrb.kind = blast.adopted;
    cleared = blast.cleared;
    bonus += blast.bonus;
    stagePowerEffect(game, blast.effect);
    // A blast that engulfs another power orb sets it off too, up to three links deep.
    let secondary = powersAmong(cleared);
    for (let depth = 0; depth < 3 && secondary.length > 0; depth += 1) {
      const next = [];
      for (let index = 0; index < secondary.length; index += 1) {
        const chained = detonatePower(game.board, secondary[index].kind, secondary[index]);
        stagePowerEffect(game, chained.effect);
        bonus += chained.bonus;
        for (let n = 0; n < chained.cleared.length; n += 1) {
          const already = cleared.some((c) => c.row === chained.cleared[n].row && c.column === chained.cleared[n].column);
          if (!already) {
            cleared.push(chained.cleared[n]);
            next.push(chained.cleared[n]);
          }
        }
      }
      secondary = powersAmong(next);
    }
    if (cleared.length === 0 && fired.kind === 'prism') logEvent(game, 'Prism found no colour', 'dim');
  } else {
    const chain = collectChain(game.board, site.row, site.column, fired.kind);
    if (chain.length >= 3) {
      cleared = chain.map((at) => ({ row: at.row, column: at.column, orb: orbAt(game.board, at.row, at.column) }));
    }
  }

  const popped = cleared.length;
  const strength = Math.min(2.2, 0.9 + popped * 0.06);
  clearSites(game, cleared, strength);
  const dropped = popped > 0 ? dropDetachedOrbs(game) : 0;

  if (popped > 0) {
    game.run.streak += 1;
    game.run.chains += 1;
    game.run.bestStreak = Math.max(game.run.bestStreak, game.run.streak);
    game.run.bestChain = Math.max(game.run.bestChain, popped + dropped);
    if (game.run.streak >= 2) game.sound?.playComboChime(game.run.streak);
  } else {
    game.run.streak = 0;
  }

  const points = chainScore(popped, game.run.streak) + dropScore(dropped, game.run.streak) + bonus;
  game.run.score += points;
  game.run.popped += popped;
  game.run.dropped += dropped;

  if (points > 0) {
    const centre = centreOf(game.board, site.row, site.column);
    const streakNote = game.run.streak >= 2 ? `COMBO x${game.run.streak}` : '';
    spawnPopup(game.particles, centre.x, centre.y - 12, `+${formatScore(points)}`, popped + dropped >= 8 ? 'gold' : 'bright', streakNote, popped + dropped >= 8 ? 38 : 30);
    const label = chainLabel(popped + dropped);
    if (label !== null) spawnBanner(game.particles, label, `${popped + dropped} orbs · +${formatScore(points)}`, dropped >= 6 ? 'gold' : 'accent');
    if (dropped > 0) logEvent(game, `${dropped} orb${dropped === 1 ? '' : 's'} cut loose · +${formatScore(dropScore(dropped, game.run.streak))}`, 'gold');
    else logEvent(game, `${popped} orb chain · +${formatScore(points)}`, poweredUp ? 'accent' : 'body');
    addShake(game.particles, Math.min(14, 3 + (popped + dropped) * 0.5));
  } else {
    logEvent(game, 'No match — the lattice grows', 'dim');
  }

  trimEmptyRows(game.board);
  applyPressure(game);
  settleRound(game);
}

/** Count the shot against the descent timer and grind the ceiling down when it is due. */
function applyPressure(game) {
  game.run.shotsSinceDescent += 1;
  const interval = game.mode === 'overdrive' ? PRESSURE.endlessShotsPerDescent : game.stage.descentShots;
  if (game.run.shotsSinceDescent < interval || isLatticeCleared(game.board)) return;
  game.run.shotsSinceDescent = 0;
  game.run.descents += 1;
  const width = columnsInRow(0, (game.board.indent + 1) % 2);
  const cells = generateEndlessRow(game.random, game.run.descents, width);
  let column = -1;
  pushCeilingRow(game.board, () => {
    column += 1;
    return cells[column];
  });
  game.sound?.playCeilingGrind();
  addShake(game.particles, 7);
  logEvent(game, 'Ceiling descends', 'danger');
}

/** Decide whether the stage is clear, the reactor has breached, or play simply continues. */
function settleRound(game) {
  game.shot = null;
  if (game.mode === 'campaign' && isLatticeCleared(game.board)) {
    game.summary = summariseStage(game.stage, game.run);
    const record = game.progress[game.stageIndex];
    record.stars = Math.max(record.stars, game.summary.stars);
    record.best = Math.max(record.best, game.summary.total);
    game.phase = PHASE.cleared;
    // The clear panel is the celebration; a chain banner left floating behind it only competes.
    game.particles.banners.length = 0;
    game.sound?.playStageFanfare();
    celebrate(game);
    return;
  }
  if (lowestOrbEdge(game.board) > GRID.breachY) {
    breach(game, 'The lattice crossed the breach line');
    return;
  }
  if (Number.isFinite(game.run.charges) && game.run.charges <= 0) {
    breach(game, 'Out of charges');
    return;
  }
  reloadCannon(game);
  game.phase = PHASE.aiming;
  refreshAimTrace(game);
}

/** End the run. */
function breach(game, reason) {
  game.breachReason = reason;
  game.phase = PHASE.breached;
  if (game.mode === 'overdrive') game.overdriveBest = Math.max(game.overdriveBest, game.run.score);
  else game.progress[game.stageIndex].best = Math.max(game.progress[game.stageIndex].best, game.run.score);
  game.sound?.playBreachAlarm();
  addShake(game.particles, 16);
  spawnBanner(game.particles, 'REACTOR BREACH', reason, 'danger');
}

/** Throw confetti across the tube when a stage falls. */
function celebrate(game) {
  for (let index = 0; index < 26; index += 1) {
    const x = game.random.range(380, 866);
    const y = game.random.range(120, 420);
    burstOrb(game.particles, x, y, game.random.pick(['rose', 'amber', 'lime', 'aqua', 'violet', 'azure']), 0.8);
  }
  addShake(game.particles, 9);
}

/** From the stage-clear panel: on to the next stage, or back to the title after the last. */
export function advanceAfterClear(game) {
  const next = game.stageIndex + 1;
  if (next < REACTOR_STAGES.length) {
    game.selection = next;
    startStage(game, next);
  } else {
    game.selection = REACTOR_STAGES.length;
    returnToTitle(game);
  }
}

/** Replay the stage that was just lost. */
export function retryStage(game) {
  if (game.mode === 'overdrive') startOverdrive(game);
  else startStage(game, game.stageIndex);
}

/** How close the lattice is to the breach line, 0 (safe) to 1 (touching). */
export function dangerLevel(game) {
  const lowest = lowestOrbEdge(game.board);
  if (lowest === 0) return 0;
  const span = GRID.breachY - GRID.firstRowY - ORB.radius;
  return Math.max(0, Math.min(1, (lowest - GRID.firstRowY - ORB.radius * 4) / span));
}

/** How many orbs are left to clear, for the stage objective readout. */
export function orbsRemaining(game) {
  return countClearableOrbs(game.board);
}

/** Advance the whole game by `dt` seconds. */
export function updateGame(game, dt) {
  game.time += dt;
  game.cannon.recoil = Math.max(0, game.cannon.recoil - dt * 5.5);
  game.cannon.charge = (game.cannon.charge + dt) % 1000;
  game.reloadTimer = Math.max(0, game.reloadTimer - dt);
  if (game.board.slide < 0) game.board.slide = Math.min(0, game.board.slide + Math.abs(game.board.slide) * Math.min(1, dt * 11) + dt * 6);
  for (let index = 0; index < game.log.length; index += 1) game.log[index].age += dt;

  if (game.phase === PHASE.flying && game.shot !== null) {
    const result = advanceShot(game.shot, game.board, dt);
    if (result.state === 'landed') resolveLanding(game, result);
    else if (result.state === 'lost') settleRound(game);
  }
  updateParticles(game.particles, dt);
  if (game.phase === PHASE.aiming && game.aim.trace === null) refreshAimTrace(game);
}

/** The stars earned on a stage so far, for the stage-select cards. */
export function starsOnStage(game, index) {
  return Math.max(game.progress[index].stars, starsForScore(REACTOR_STAGES[index], game.progress[index].best));
}

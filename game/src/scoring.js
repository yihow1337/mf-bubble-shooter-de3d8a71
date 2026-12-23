/**
 * Points, combos and the three-star rating.
 *
 * A pop is worth little on its own: the escalating values here are what push a player to hold fire,
 * set up a drop and cash a whole wall at once. The Nth orb of one chain is worth N times the base,
 * so twelve orbs together are worth more than four chains of three; cutting orbs loose from the
 * ceiling pays more than popping them; and a combo streak — consecutive shots that each clear
 * something — multiplies the lot.
 */

import { SCORING } from './config.js';
import { starsForScore } from './levels.js';

/** The multiplier a combo streak of `streak` consecutive scoring shots is worth. */
export function comboMultiplier(streak) {
  return 1 + Math.min(1.5, Math.max(0, streak - 1) * 0.25);
}

/** What popping `count` matched orbs is worth at a combo streak. */
export function chainScore(count, streak) {
  let total = 0;
  for (let index = 1; index <= count; index += 1) total += SCORING.orbBase * index;
  return Math.round(total * comboMultiplier(streak));
}

/** What cutting `count` orbs loose from the ceiling is worth — the avalanche payout. */
export function dropScore(count, streak) {
  let total = 0;
  for (let index = 1; index <= count; index += 1) total += SCORING.dropBase * index;
  return Math.round(total * comboMultiplier(streak));
}

/** The label a chain or drop of this size earns, or null when it is too small to shout about. */
export function chainLabel(count) {
  if (count >= 18) return 'REACTOR BREAK!';
  if (count >= 12) return 'AVALANCHE!';
  if (count >= 8) return 'CASCADE!';
  if (count >= 5) return 'GREAT CHAIN';
  return null;
}

/** A score with thousands separators, the one place the game formats a number. */
export function formatScore(value) {
  return Math.round(value).toLocaleString('en-US');
}

/**
 * The stage-clear breakdown: one `{ label, value }` row per source of points, then the total and
 * the star count. The panel in overlays.js draws exactly these rows.
 */
export function summariseStage(stage, run) {
  const savedCharges = Number.isFinite(run.charges) ? Math.max(0, run.charges) : 0;
  const chargeBonus = savedCharges * SCORING.shotSaved;
  const total = run.score + SCORING.clearBonus + chargeBonus;
  return {
    rows: [
      { label: 'Orbs popped', value: formatScore(run.popped), note: `${run.chains} chains` },
      { label: 'Avalanche drops', value: formatScore(run.dropped), note: 'cut from the ceiling' },
      { label: 'Best combo', value: `x${run.bestStreak}`, note: `longest chain ${run.bestChain}` },
      { label: 'Charges saved', value: `${savedCharges}`, note: `+${formatScore(chargeBonus)}` },
      { label: 'Reactor stabilised', value: `+${formatScore(SCORING.clearBonus)}`, note: stage.name },
    ],
    total,
    stars: starsForScore(stage, total),
  };
}

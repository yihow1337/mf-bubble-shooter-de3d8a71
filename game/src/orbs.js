/**
 * What an orb is, and which orbs count as a match.
 *
 * A board cell holds one orb object: a `kind` (one of the six hues, a power orb, or inert slag) and
 * a little per-orb animation state so two neighbouring orbs never shimmer in lockstep. The match
 * rules live here too, because both the flood fill in board.js and the aim preview in aim.js have
 * to agree on exactly what "same colour" means.
 */

import { ORB_HUES, POWER_RAMPS } from './palette.js';

/** The three power orbs, in the order the HUD legend lists them. */
export const POWER_KINDS = ['fusion', 'prism', 'arc'];

/** The inert block some stages are built with: it never matches and only a blast removes it. */
export const SLAG_KIND = 'slag';

/** Every hue id, handy for stage building and the endless generator. */
export const HUE_IDS = ORB_HUES.map((hue) => hue.id);

/** A fresh orb of `kind`, with a phase that de-synchronises its idle shimmer. */
export function createOrb(kind, phase = 0) {
  return { kind, phase, flash: 0, settle: 0 };
}

/** Whether a kind is one of the six playable colours. */
export function isHue(kind) {
  return HUE_IDS.indexOf(kind) !== -1;
}

/** Whether a kind is one of the three power orbs. */
export function isPowerOrb(kind) {
  return POWER_KINDS.indexOf(kind) !== -1;
}

/** Whether a kind is inert slag, which no colour chain can clear. */
export function isSlag(kind) {
  return kind === SLAG_KIND;
}

/**
 * Whether two orbs belong to the same chain. A Prism orb resting in the lattice is a wildcard that
 * joins any colour around it; slag joins nothing, not even other slag.
 */
export function kindsChain(a, b) {
  if (a === SLAG_KIND || b === SLAG_KIND) return false;
  if (a === 'prism' || b === 'prism') return true;
  return a === b;
}

/** The human-readable name of a kind, for the HUD legend and the stage-clear breakdown. */
export function describeKind(kind) {
  if (isHue(kind)) return ORB_HUES[HUE_IDS.indexOf(kind)].label;
  return (POWER_RAMPS[kind] ?? POWER_RAMPS.slag).label;
}

/** One line of flavour per power orb, shown in the reactor log's legend. */
export const POWER_BLURBS = {
  fusion: 'Detonates a two-ring blast',
  prism: 'Becomes the colour it strikes',
  arc: 'Forks along the row it lands in',
};

/**
 * The next orb for the cannon queue. It is drawn only from hues still present in the lattice — the
 * single most important fairness rule in a bubble shooter — with a small chance of a power orb
 * instead, rising with the pressure the player is under.
 */
export function rollNextOrb(random, availableHues, powerChance) {
  const hues = availableHues.length > 0 ? availableHues : HUE_IDS;
  if (random.chance(powerChance)) {
    const roll = random.next();
    const kind = roll < 0.42 ? 'fusion' : roll < 0.74 ? 'arc' : 'prism';
    return createOrb(kind, random.next() * 6.283185307179586);
  }
  return createOrb(random.pick(hues), random.next() * 6.283185307179586);
}

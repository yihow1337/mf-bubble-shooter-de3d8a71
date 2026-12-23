/**
 * What the three power orbs do when they land. One function per power, each returning the sites it
 * clears and the effect the particle field and the synth should play for it.
 *
 * The trade-off between them is the heart of the game's depth: Fusion clears a thick blob including
 * slag but wastes itself in open space; Arc shears a whole row, which is how a slag curtain comes
 * down, but takes nothing above or below it; Prism takes the colour it strikes, so it is worth
 * saving for the one shot that turns a stranded wall into a twenty-orb avalanche.
 */

import { SCORING } from './config.js';
import { centreOf, collectChain, orbAt } from './board.js';
import { neighboursOf } from './hexgrid.js';
import { dominantNeighbourHue } from './aim.js';

/** Every site within `rings` steps of a site in the lattice graph, the centre included. */
function sitesWithinRings(board, site, rings) {
  const seen = new Map([[`${site.row},${site.column}`, { row: site.row, column: site.column, ring: 0 }]]);
  const queue = [{ row: site.row, column: site.column, ring: 0 }];
  for (let index = 0; index < queue.length; index += 1) {
    const at = queue[index];
    if (at.ring >= rings) continue;
    const around = neighboursOf(at.row, at.column, board.indent);
    for (let n = 0; n < around.length; n += 1) {
      const key = `${around[n].row},${around[n].column}`;
      if (seen.has(key)) continue;
      const next = { row: around[n].row, column: around[n].column, ring: at.ring + 1 };
      seen.set(key, next);
      queue.push(next);
    }
  }
  return [...seen.values()];
}

/** Fusion Bomb: a two-ring blast that takes everything it touches, slag included. */
export function detonateFusion(board, site) {
  const cleared = [];
  const sites = sitesWithinRings(board, site, 2);
  for (let index = 0; index < sites.length; index += 1) {
    const orb = orbAt(board, sites[index].row, sites[index].column);
    if (orb !== null) cleared.push({ row: sites[index].row, column: sites[index].column, orb });
  }
  const centre = centreOf(board, site.row, site.column);
  return {
    cleared,
    bonus: SCORING.fusionBonus,
    effect: { type: 'fusion', x: centre.x, y: centre.y, radius: 132, shake: 13 },
  };
}

/** Arc Lightning: forks the length of the row it lands in, shearing slag out of the way. */
export function detonateArc(board, site) {
  const cleared = [];
  const cells = board.rows[site.row] ?? [];
  for (let column = 0; column < cells.length; column += 1) {
    if (cells[column] !== null) cleared.push({ row: site.row, column, orb: cells[column] });
  }
  const centre = centreOf(board, site.row, site.column);
  return {
    cleared,
    bonus: SCORING.arcBonus,
    effect: { type: 'arc', x: centre.x, y: centre.y, row: site.row, shake: 9 },
  };
}

/**
 * Prism Rainbow: becomes the hue most common around where it struck, then clears that chain
 * whatever its size — a Prism never fails for want of a third orb.
 */
export function detonatePrism(board, site) {
  const adopted = dominantNeighbourHue(board, site);
  if (adopted === null) {
    const centre = centreOf(board, site.row, site.column);
    return { cleared: [], bonus: 0, adopted: null, effect: { type: 'prism', x: centre.x, y: centre.y, shake: 4 } };
  }
  const chain = collectChain(board, site.row, site.column, adopted);
  const cleared = [];
  for (let index = 0; index < chain.length; index += 1) {
    const orb = orbAt(board, chain[index].row, chain[index].column);
    if (orb !== null) cleared.push({ row: chain[index].row, column: chain[index].column, orb });
  }
  const centre = centreOf(board, site.row, site.column);
  return {
    cleared,
    bonus: SCORING.prismBonus,
    adopted,
    effect: { type: 'prism', x: centre.x, y: centre.y, shake: 6 },
  };
}

/** Route a landed power orb to its own resolver. */
export function detonatePower(board, kind, site) {
  if (kind === 'fusion') return detonateFusion(board, site);
  if (kind === 'arc') return detonateArc(board, site);
  if (kind === 'prism') return detonatePrism(board, site);
  return { cleared: [], bonus: 0, effect: null };
}

/**
 * Power orbs that a blast has engulfed, so one Fusion can set off the next. Returns the sites of
 * every power orb among `cleared`, which game.js walks as a chain of secondary detonations.
 */
export function powersAmong(cleared) {
  const found = [];
  for (let index = 0; index < cleared.length; index += 1) {
    const kind = cleared[index].orb.kind;
    if (kind === 'fusion' || kind === 'arc') found.push({ row: cleared[index].row, column: cleared[index].column, kind });
  }
  return found;
}

/**
 * The predictive bank-shot laser.
 *
 * It marches the cannon's ray through the tube with the same wall rebound and the same contact test
 * the real shot uses in projectile.js, so the dotted guide is a true simulation of the shot: where
 * the dots stop is where the orb will stop, rebounds included. It also reports the landing site and
 * whether landing there would complete a chain, which is what the renderer's target ring reacts to.
 */

import { AIM, ORB } from './config.js';
import { centreOf, collectChain, orbAt } from './board.js';
import { findContactAt, resolveCeilingSite, resolveLandingSite } from './projectile.js';
import { wallBounds } from './hexgrid.js';
import { kindsChain } from './orbs.js';

/** How far the march moves per sample: fine enough that a contact is never stepped over. */
const MARCH_STEP = 5;

/**
 * Trace where a shot fired at `angle` from `(x, y)` would go.
 *
 * Returns the polyline the laser is drawn along (`path`, with a vertex at every wall rebound), the
 * site the orb would occupy (`landing`, null if the shot finds nowhere), the orb it would strike,
 * and `chainSize`: how many orbs would pop if it landed there, counting the shot itself.
 */
export function traceAimPath(board, x, y, angle, firedKind) {
  const walls = wallBounds();
  const path = [{ x, y }];
  let px = x;
  let py = y;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  let bounces = 0;
  let travelled = 0;
  let landing = null;
  let contact = null;
  const ceiling = centreOf(board, 0, 0).y;

  while (travelled < AIM.maxPathLength) {
    px += dx * MARCH_STEP;
    py += dy * MARCH_STEP;
    travelled += MARCH_STEP;
    if (px < walls.left || px > walls.right) {
      px = px < walls.left ? walls.left + (walls.left - px) : walls.right - (px - walls.right);
      dx = -dx;
      bounces += 1;
      path.push({ x: px, y: py });
      if (bounces > AIM.maxBounces) break;
    }
    if (py <= ceiling) {
      landing = resolveCeilingSite(board, px);
      path.push({ x: px, y: py });
      break;
    }
    const hit = findContactAt(board, px, py);
    if (hit !== null) {
      contact = hit;
      landing = resolveLandingSite(board, px, py, hit);
      path.push({ x: px, y: py });
      break;
    }
    if (py > y + ORB.diameter) break;
  }
  if (landing === null && path.length < 2) path.push({ x: px, y: py });

  return { path, landing, contact, chainSize: chainSizeIfLanded(board, landing, firedKind) };
}

/**
 * How many orbs a shot of `firedKind` would clear by landing on `site`, the shot included. A Prism
 * shot is counted against the colour it would adopt, so the target ring tells the truth about it.
 */
export function chainSizeIfLanded(board, site, firedKind) {
  if (site === null) return 0;
  const anchor = firedKind === 'prism' ? dominantNeighbourHue(board, site) : firedKind;
  if (anchor === null || anchor === 'slag') return 0;
  let size = 1;
  const counted = new Set();
  const around = neighbourSites(board, site);
  for (let index = 0; index < around.length; index += 1) {
    const neighbour = orbAt(board, around[index].row, around[index].column);
    if (neighbour === null || !kindsChain(neighbour.kind, anchor)) continue;
    const chain = collectChain(board, around[index].row, around[index].column, anchor);
    for (let n = 0; n < chain.length; n += 1) {
      const key = `${chain[n].row},${chain[n].column}`;
      if (!counted.has(key)) {
        counted.add(key);
        size += 1;
      }
    }
  }
  return size;
}

/** The six sites around one site; a thin wrapper so this module reads as geometry, not indices. */
function neighbourSites(board, site) {
  const shift = (((site.row + board.indent) % 2) + 2) % 2 === 1 ? 0 : -1;
  return [
    { row: site.row, column: site.column - 1 },
    { row: site.row, column: site.column + 1 },
    { row: site.row - 1, column: site.column + shift },
    { row: site.row - 1, column: site.column + shift + 1 },
    { row: site.row + 1, column: site.column + shift },
    { row: site.row + 1, column: site.column + shift + 1 },
  ];
}

/** The hue most common around a site — the colour a Prism orb landing there would become. */
export function dominantNeighbourHue(board, site) {
  const tally = new Map();
  const around = neighbourSites(board, site);
  for (let index = 0; index < around.length; index += 1) {
    const orb = orbAt(board, around[index].row, around[index].column);
    if (orb === null || orb.kind === 'slag' || orb.kind === 'prism') continue;
    tally.set(orb.kind, (tally.get(orb.kind) ?? 0) + 1);
  }
  let best = null;
  let bestCount = 0;
  tally.forEach((count, kind) => {
    if (count > bestCount) {
      bestCount = count;
      best = kind;
    }
  });
  return best;
}

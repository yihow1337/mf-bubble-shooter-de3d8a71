/**
 * Flight physics for a fired orb: constant velocity, mirror rebounds off the glass walls, and a
 * contact test against the lattice.
 *
 * The step is substepped (FLIGHT.substeps per frame) because an orb travelling 1180 px/s covers
 * most of an orb's diameter in a single 60 Hz frame; without substeps a fast shot would tunnel
 * through a wall or through a thin row. The contact test and the landing-site rule are exported on
 * their own so aim.js can trace exactly the same path the shot will take — the predictive laser is
 * never an approximation of the physics, it *is* the physics run forward.
 */

import { ARENA, FLIGHT, ORB } from './config.js';
import { centreOf, nearestFreeSite } from './board.js';
import { cellNearPoint, columnsInRow, neighboursOf, wallBounds } from './hexgrid.js';

/** A shot in flight. `trail` keeps recent positions for the motion streak the renderer draws. */
export function createShot(x, y, angle, orb) {
  return {
    x,
    y,
    vx: Math.cos(angle) * FLIGHT.speed,
    vy: Math.sin(angle) * FLIGHT.speed,
    orb,
    angle,
    bounces: 0,
    trail: [{ x, y }],
  };
}

/** How close two orb centres must come to count as a contact. */
const CONTACT_DISTANCE = ORB.diameter - FLIGHT.contactSlack;

/**
 * The lattice orb a point is touching, or null. Only the three rows around the point are tested,
 * which keeps this cheap enough to call seven times a frame for the shot and again for the laser.
 */
export function findContactAt(board, x, y) {
  const near = cellNearPoint(x, y, board.indent, board.slide);
  const from = Math.max(0, near.row - 2);
  const to = Math.min(board.rows.length - 1, near.row + 2);
  let best = null;
  let bestDistance = CONTACT_DISTANCE * CONTACT_DISTANCE;
  for (let row = from; row <= to; row += 1) {
    const cells = board.rows[row];
    for (let column = 0; column < cells.length; column += 1) {
      if (cells[column] === null) continue;
      const centre = centreOf(board, row, column);
      const distance = (centre.x - x) ** 2 + (centre.y - y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { row, column, orb: cells[column] };
      }
    }
  }
  return best;
}

/**
 * Where a shot that touched `contact` at `(x, y)` comes to rest: the free lattice site nearest the
 * shot's centre, among the sites touching the orb it hit and the site the shot is standing on.
 */
export function resolveLandingSite(board, x, y, contact) {
  const point = { x, y };
  const candidates = contact === null ? [] : neighboursOf(contact.row, contact.column, board.indent);
  candidates.push(cellNearPoint(x, y, board.indent, board.slide));
  const site = nearestFreeSite(board, candidates, point);
  if (site !== null) return site;
  // Nothing free beside the orb it hit: widen the search one ring out, so a shot is never lost.
  const ring = [];
  for (let index = 0; index < candidates.length; index += 1) {
    const around = neighboursOf(candidates[index].row, candidates[index].column, board.indent);
    for (let n = 0; n < around.length; n += 1) ring.push(around[n]);
  }
  return nearestFreeSite(board, ring, point);
}

/** The free site in the ceiling row nearest `x`, where a shot that reaches the top sticks. */
export function resolveCeilingSite(board, x) {
  const width = columnsInRow(0, board.indent);
  const sites = [];
  for (let column = 0; column < width; column += 1) sites.push({ row: 0, column });
  return nearestFreeSite(board, sites, { x, y: centreOf(board, 0, 0).y });
}

/**
 * Advance a shot by `dt`. Returns `'flying'`, or a landing: `{ state: 'landed', row, column,
 * contact }` where `contact` is the orb it struck (null when it reached the ceiling), or
 * `{ state: 'lost' }` for the degenerate case of a shot that found nowhere at all to sit.
 */
export function advanceShot(shot, board, dt) {
  const walls = wallBounds();
  const slice = dt / FLIGHT.substeps;
  for (let step = 0; step < FLIGHT.substeps; step += 1) {
    shot.x += shot.vx * slice;
    shot.y += shot.vy * slice;
    if (shot.x < walls.left) {
      shot.x = walls.left + (walls.left - shot.x);
      shot.vx = Math.abs(shot.vx);
      shot.bounces += 1;
    } else if (shot.x > walls.right) {
      shot.x = walls.right - (shot.x - walls.right);
      shot.vx = -Math.abs(shot.vx);
      shot.bounces += 1;
    }
    const ceiling = centreOf(board, 0, 0).y;
    if (shot.y <= ceiling) {
      const site = resolveCeilingSite(board, shot.x);
      return site === null ? { state: 'lost' } : { state: 'landed', row: site.row, column: site.column, contact: null };
    }
    const contact = findContactAt(board, shot.x, shot.y);
    if (contact !== null) {
      const site = resolveLandingSite(board, shot.x, shot.y, contact);
      return site === null ? { state: 'lost' } : { state: 'landed', row: site.row, column: site.column, contact };
    }
    if (shot.y > ARENA.y + ARENA.height + ORB.diameter) return { state: 'lost' };
  }
  shot.trail.push({ x: shot.x, y: shot.y });
  if (shot.trail.length > 7) shot.trail.shift();
  return { state: 'flying' };
}

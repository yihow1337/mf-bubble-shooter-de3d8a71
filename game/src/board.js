/**
 * The lattice of orbs: storage, chain finding and ceiling connectivity.
 *
 * `rows[r][c]` is an orb or null. `indent` is the parity of the staggering, and it flips every time
 * a descent pushes a row in at the top — that keeps every orb already in the lattice on the same
 * stagger while the new ceiling row interlocks with the one below it. `slide` is the pixel offset
 * the whole lattice is drawn at while a descent eases in.
 */

import { ORB } from './config.js';
import { cellCentre, columnsInRow, isInsideLattice, neighboursOf } from './hexgrid.js';
import { isHue, isSlag } from './orbs.js';

/** An empty lattice. */
export function createBoard() {
  return { rows: [], indent: 0, slide: 0 };
}

/** Make sure `rows` reaches `row`, filling any gap with empty rows of the right width. */
export function ensureRow(board, row) {
  while (board.rows.length <= row) {
    board.rows.push(new Array(columnsInRow(board.rows.length, board.indent)).fill(null));
  }
  return board.rows[row];
}

/** The orb at a site, or null when the site is empty or outside the lattice. */
export function orbAt(board, row, column) {
  if (row < 0 || row >= board.rows.length) return null;
  const cells = board.rows[row];
  if (column < 0 || column >= cells.length) return null;
  return cells[column];
}

/** Put `orb` on a site, growing the lattice downward if the site is below every existing row. */
export function setOrb(board, row, column, orb) {
  ensureRow(board, row)[column] = orb;
}

/** Empty a site. */
export function clearCell(board, row, column) {
  if (row >= 0 && row < board.rows.length) board.rows[row][column] = null;
}

/** Call `visit(orb, row, column)` for every orb in the lattice, top row first. */
export function forEachOrb(board, visit) {
  for (let row = 0; row < board.rows.length; row += 1) {
    const cells = board.rows[row];
    for (let column = 0; column < cells.length; column += 1) {
      if (cells[column] !== null) visit(cells[column], row, column);
    }
  }
}

/** The drawn centre of a site at the lattice's current stagger and slide. */
export function centreOf(board, row, column) {
  return cellCentre(row, column, board.indent, board.slide);
}

/**
 * Every orb chained to `(row, column)` by colour, the start site included. A Prism orb in the
 * lattice joins the chain as a wildcard, but the chain's own colour is fixed by `anchorKind` so one
 * Prism can never bridge two different colours together.
 */
export function collectChain(board, row, column, anchorKind) {
  const found = [{ row, column }];
  const seen = new Set([`${row},${column}`]);
  for (let index = 0; index < found.length; index += 1) {
    const at = found[index];
    const around = neighboursOf(at.row, at.column, board.indent);
    for (let n = 0; n < around.length; n += 1) {
      const site = around[n];
      const key = `${site.row},${site.column}`;
      if (seen.has(key)) continue;
      const orb = orbAt(board, site.row, site.column);
      if (orb === null) continue;
      if (orb.kind !== anchorKind && orb.kind !== 'prism') continue;
      seen.add(key);
      found.push(site);
    }
  }
  return found;
}

/**
 * Every orb no longer hanging from the ceiling: flood the top row's orbs through their neighbours,
 * then report whatever the flood never reached. These are the avalanche drops, worth far more than
 * a plain pop, and chasing them is the depth in a bubble shooter.
 */
export function findDetachedOrbs(board) {
  const anchored = new Set();
  const queue = [];
  const topRow = board.rows[0] ?? [];
  for (let column = 0; column < topRow.length; column += 1) {
    if (topRow[column] !== null) {
      anchored.add(`0,${column}`);
      queue.push({ row: 0, column });
    }
  }
  for (let index = 0; index < queue.length; index += 1) {
    const at = queue[index];
    const around = neighboursOf(at.row, at.column, board.indent);
    for (let n = 0; n < around.length; n += 1) {
      const site = around[n];
      const key = `${site.row},${site.column}`;
      if (anchored.has(key)) continue;
      if (orbAt(board, site.row, site.column) === null) continue;
      anchored.add(key);
      queue.push(site);
    }
  }
  const detached = [];
  forEachOrb(board, (orb, row, column) => {
    if (!anchored.has(`${row},${column}`)) detached.push({ row, column, orb });
  });
  return detached;
}

/** Every hue id still somewhere in the lattice, so the cannon only ever loads a useful colour. */
export function huesPresent(board) {
  const present = [];
  forEachOrb(board, (orb) => {
    if (isHue(orb.kind) && present.indexOf(orb.kind) === -1) present.push(orb.kind);
  });
  return present;
}

/** How many orbs can still be cleared: everything but inert slag. */
export function countClearableOrbs(board) {
  let total = 0;
  forEachOrb(board, (orb) => { if (!isSlag(orb.kind)) total += 1; });
  return total;
}

/** The lowest pixel any orb reaches, used against the breach line. */
export function lowestOrbEdge(board) {
  let lowest = 0;
  forEachOrb(board, (orb, row, column) => {
    const y = centreOf(board, row, column).y + ORB.radius;
    if (y > lowest) lowest = y;
  });
  return lowest;
}

/** The deepest row index holding an orb, or -1 when the lattice is empty. */
export function deepestRow(board) {
  for (let row = board.rows.length - 1; row >= 0; row -= 1) {
    const cells = board.rows[row];
    for (let column = 0; column < cells.length; column += 1) if (cells[column] !== null) return row;
  }
  return -1;
}

/**
 * Push one new row in at the ceiling. Flipping `indent` as the rows shift down keeps every orb
 * already in the lattice on its own stagger, and `slide` is set back one row so the renderer can
 * ease the whole lattice down into place instead of snapping it.
 */
export function pushCeilingRow(board, makeOrbForColumn) {
  board.indent = (board.indent + 1) % 2;
  const width = columnsInRow(0, board.indent);
  const row = new Array(width).fill(null);
  for (let column = 0; column < width; column += 1) row[column] = makeOrbForColumn(column);
  board.rows.unshift(row);
  board.slide = -ORB.rowHeight;
}

/** Drop empty rows off the bottom so the lattice never grows without end in endless mode. */
export function trimEmptyRows(board) {
  while (board.rows.length > 0) {
    const cells = board.rows[board.rows.length - 1];
    let occupied = false;
    for (let column = 0; column < cells.length; column += 1) if (cells[column] !== null) occupied = true;
    if (occupied) break;
    board.rows.pop();
  }
}

/** Whether every orb that can be cleared is gone — the stage-clear condition. */
export function isLatticeCleared(board) {
  return countClearableOrbs(board) === 0;
}

/** The first free site among a list of candidates, nearest `point` first. */
export function nearestFreeSite(board, candidates, point) {
  let best = null;
  let bestDistance = Infinity;
  for (let index = 0; index < candidates.length; index += 1) {
    const site = candidates[index];
    if (!isInsideLattice(site.row, site.column, board.indent)) continue;
    if (orbAt(board, site.row, site.column) !== null) continue;
    const centre = centreOf(board, site.row, site.column);
    const distance = (centre.x - point.x) ** 2 + (centre.y - point.y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = site;
    }
  }
  return best;
}

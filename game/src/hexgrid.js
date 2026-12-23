/**
 * The hexagonal lattice, as pure geometry — no board state, no drawing.
 *
 * Rows alternate: an even row holds 13 orbs flush with both tube walls, an odd row is indented by
 * one radius and holds 12. `indent` flips that parity, because every ceiling descent pushes a new
 * row in at the top and the whole lattice has to re-stagger. `descent` is how far the lattice has
 * slid down since the stage began, in pixels, so the geometry and the animation share one source.
 */

import { ARENA, GRID, ORB } from './config.js';

/** Whether a row is the short, half-step-indented kind. */
export function isIndentedRow(row, indent) {
  return (((row + indent) % 2) + 2) % 2 === 1;
}

/** How many lattice sites a row has: 12 when indented, 13 when flush. */
export function columnsInRow(row, indent) {
  return isIndentedRow(row, indent) ? GRID.columns - 1 : GRID.columns;
}

/** The x centre of a lattice site. */
export function cellCentreX(row, column, indent) {
  return ARENA.x + ORB.radius + column * ORB.diameter + (isIndentedRow(row, indent) ? ORB.radius : 0);
}

/** The y centre of a lattice row, including the stage's accumulated ceiling descent. */
export function cellCentreY(row, descent) {
  return GRID.firstRowY + row * ORB.rowHeight + descent;
}

/** The centre point of a lattice site as `{x, y}`. */
export function cellCentre(row, column, indent, descent) {
  return { x: cellCentreX(row, column, indent), y: cellCentreY(row, descent) };
}

/** Whether a row/column pair names a site that exists in the lattice. */
export function isInsideLattice(row, column, indent) {
  return row >= 0 && column >= 0 && column < columnsInRow(row, indent);
}

/**
 * The six sites touching `(row, column)`. The two rows above and below shift by one depending on
 * this row's indent, which is the whole trick of an offset hex grid.
 */
export function neighboursOf(row, column, indent) {
  const shift = isIndentedRow(row, indent) ? 0 : -1;
  return [
    { row, column: column - 1 },
    { row, column: column + 1 },
    { row: row - 1, column: column + shift },
    { row: row - 1, column: column + shift + 1 },
    { row: row + 1, column: column + shift },
    { row: row + 1, column: column + shift + 1 },
  ];
}

/**
 * The lattice site nearest a point. The column may fall outside the row — callers test it with
 * `isInsideLattice` — because a shot can graze past the last site in a row.
 */
export function cellNearPoint(x, y, indent, descent) {
  const row = Math.max(0, Math.round((y - GRID.firstRowY - descent) / ORB.rowHeight));
  const inset = isIndentedRow(row, indent) ? ORB.radius : 0;
  const column = Math.round((x - ARENA.x - ORB.radius - inset) / ORB.diameter);
  return { row, column };
}

/** The x range a flying orb's centre may occupy before it rebounds off a wall. */
export function wallBounds() {
  return { left: ARENA.x + ORB.radius, right: ARENA.x + ARENA.width - ORB.radius };
}

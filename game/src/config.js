/**
 * PRISM POP: Aurora Reactor — every tuned number in one place.
 *
 * The game is composed at a fixed 1280x720 virtual resolution and letterboxed into whatever window
 * it is given, so the layout below is exact pixels: the reactor tube sits in the middle, the status
 * column on the left and the reactor log on the right. Nothing here depends on the browser.
 */

/** The virtual canvas the whole game is laid out in; main.js scales it to the window. */
export const VIEW = { width: 1280, height: 720 };

/** The glass tube the orbs live in: the shaft the shots fly up, in virtual pixels. */
export const ARENA = { x: 350, y: 46, width: 546, height: 628 };

/** The left status column and the right reactor log, the two HUD panels drawn beside the tube. */
export const PANELS = {
  status: { x: 24, y: 46, width: 302, height: 628 },
  log: { x: 920, y: 46, width: 336, height: 628 },
};

/** One orb's geometry. `rowHeight` is the hex-packed vertical pitch, radius * sqrt(3). */
export const ORB = {
  radius: 21,
  diameter: 42,
  rowHeight: 21 * Math.sqrt(3),
};

/**
 * The hex lattice. Even rows hold 13 orbs flush with the tube walls; odd rows are indented by one
 * radius and hold 12, which is what makes a bubble-shooter grid interlock.
 */
export const GRID = {
  columns: 13,
  rows: 15,
  /** The centre of the top row of orbs, before any ceiling drop is added. */
  firstRowY: ARENA.y + 21,
  /** Once an orb's belly crosses this line the reactor breaches and the run ends. */
  breachY: 562,
};

/** Where shots come from: the cannon's pivot, its reach and how far it may swing from vertical. */
export const CANNON = {
  x: ARENA.x + ARENA.width / 2,
  y: ARENA.y + ARENA.height - 46,
  length: 58,
  /** Radians either side of straight up; a shallower limit than 90 degrees keeps shots sane. */
  swingLimit: 1.3962634015954636,
};

/** Flight: fast enough to feel instant, substepped so a 1180 px/s orb can never tunnel a wall. */
export const FLIGHT = {
  speed: 1180,
  substeps: 7,
  /** Overlap allowed before two orbs count as touching; a little slack makes contacts feel solid. */
  contactSlack: 3.5,
};

/** The predictive laser: how many wall rebounds it solves for and how its dots are spaced. */
export const AIM = {
  maxBounces: 3,
  dotSpacing: 16,
  dotRadius: 2.6,
  /** The trace stops after this much path length, so a near-horizontal shot cannot loop forever. */
  maxPathLength: 2600,
};

/** How long each animated beat lasts, in seconds. */
export const TIMING = {
  popLife: 0.42,
  dropFallGravity: 1500,
  comboPopupLife: 1.25,
  bannerLife: 2.6,
  ceilingGrindLife: 0.6,
  reloadDelay: 0.14,
  chainStepDelay: 0.07,
};

/** Points. A chain multiplies: the Nth orb in one resolution is worth `orbBase * N`. */
export const SCORING = {
  orbBase: 20,
  /** An orb cut loose from the ceiling and dropped is worth far more than one simply popped. */
  dropBase: 55,
  fusionBonus: 300,
  prismBonus: 250,
  arcBonus: 220,
  clearBonus: 2500,
  /** Each unused shot left when a stage clears. */
  shotSaved: 40,
};

/** Shots fired between ceiling descents, per stage difficulty band. */
export const PRESSURE = {
  shotsPerDescent: 7,
  endlessShotsPerDescent: 5,
  /** How far the whole lattice slides down on a descent: exactly one row. */
  descentDistance: ORB.rowHeight,
};

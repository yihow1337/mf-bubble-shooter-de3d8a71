/**
 * The eight handcrafted reactor stages, plus the Overdrive endless generator.
 *
 * Each stage is drawn as ASCII art, one string per lattice row: even rows are 13 orbs wide and odd
 * rows 12, so the art reads on screen exactly as it will be built. A stage also carries its hue
 * set, its charge (shot) budget, how often its ceiling descends, and the score thresholds for one,
 * two and three stars — the tuning that makes stage 8 a different problem from stage 1.
 */

import { createBoard, setOrb } from './board.js';
import { columnsInRow } from './hexgrid.js';
import { createOrb } from './orbs.js';

/** ASCII art glyph -> orb kind. A dot is an empty site. */
export const GLYPHS = {
  R: 'rose', A: 'amber', L: 'lime', Q: 'aqua', V: 'violet', Z: 'azure',
  S: 'slag', F: 'fusion', P: 'prism', C: 'arc',
};

/** The campaign, in order. `descentShots` is how many shots pass between ceiling descents. */
export const REACTOR_STAGES = [
  {
    name: 'Dawn Lattice',
    brief: 'Warm up the coils. Three hues, no surprises.',
    hues: ['rose', 'aqua', 'amber'],
    charges: 40,
    descentShots: 10,
    stars: [1800, 3200, 4600],
    art: [
      'RRRQQQAAAQQQR',
      'RRQQQAAAQQQR',
      'QQQAAARRRAAAQ',
      'QQAAARRRAAAQ',
      'AAARRRQQQRRRA',
    ],
  },
  {
    name: 'Twin Pillars',
    brief: 'The core shaft is empty. Bank off the glass to reach the inner faces.',
    hues: ['violet', 'lime', 'azure', 'rose'],
    charges: 38,
    descentShots: 9,
    stars: [2600, 4200, 5800],
    art: [
      'VVVVV...VVVVV',
      'LLLLL..LLLLL',
      'ZZZZZ...ZZZZZ',
      'RRRRR..RRRRR',
      'VVVVV...VVVVV',
      'LLLLL..LLLLL',
    ],
  },
  {
    name: 'Prism Vault',
    brief: 'Slag walls, a soft centre, and three Prism orbs sealed inside.',
    hues: ['aqua', 'violet', 'amber'],
    charges: 34,
    descentShots: 9,
    stars: [3000, 4800, 6600],
    art: [
      'SSSSSSSSSSSSS',
      'SS.QQPPQQ.SS',
      'S..VVVPVVV..S',
      'SS.AAPPAA.SS',
      'S...........S',
    ],
  },
  {
    name: 'Fusion Core',
    brief: 'Four unstable Fusion orbs buried in a solid block. Set one off well.',
    hues: ['amber', 'rose', 'aqua', 'lime'],
    charges: 32,
    descentShots: 8,
    stars: [3600, 5600, 7800],
    art: [
      'AAAAAAAAAAAAA',
      'AAAAAFAAAAAA',
      'RRRRRRFRRRRRR',
      'LLLLLLLLLLLL',
      'QQQQQFQQQQQQQ',
      'QQQQQQFQQQQQ',
      'LLLLRRRRAAAAL',
    ],
  },
  {
    name: 'Arc Ladder',
    brief: 'Diagonal bands. Arc orbs fork along whatever row you land them in.',
    hues: ['aqua', 'azure', 'violet'],
    charges: 32,
    descentShots: 8,
    stars: [4000, 6000, 8200],
    art: [
      'QQZZVVQQZZVVQ',
      'QZZVVQQZZVVQ',
      'ZZVVQQZZVVQQZ',
      'ZVVQQZZVVQQZ',
      'VVQQZZVVQQZZV',
      'VCQQZZVVQQZC',
    ],
  },
  {
    name: 'Honeycomb',
    brief: 'Six hollow cells. Hit a wall orb and the whole ring falls away.',
    hues: ['rose', 'amber', 'lime', 'violet', 'aqua'],
    charges: 30,
    descentShots: 8,
    stars: [4200, 6400, 8800],
    art: [
      'RRR..AAA..LLL',
      'R.R.A.A.L.L.',
      'RRR..AAA..LLL',
      '..VVV..QQQ..',
      '..V.V..Q.Q...',
      '..VVV..QQQ..',
    ],
  },
  {
    name: 'Slag Curtain',
    brief: 'Two slag curtains with narrow slots. Thread them or blow them open.',
    hues: ['aqua', 'amber', 'rose', 'violet', 'lime'],
    charges: 30,
    descentShots: 7,
    stars: [4600, 7000, 9600],
    art: [
      'QQQQQQQQQQQQQ',
      'SSSS.SS.SSSS',
      'AAAAAFAAAAAAA',
      'RRRRRRRRRRRR',
      'SS.SSSSSSS.SS',
      'VVVVVCVVVVVV',
      'LLLLLLLLLLLLL',
    ],
  },
  {
    name: 'Aurora Crown',
    brief: 'The full reactor: six hues, every power orb, and a ceiling that will not wait.',
    hues: ['rose', 'amber', 'lime', 'aqua', 'violet', 'azure'],
    charges: 34,
    descentShots: 6,
    stars: [5600, 8400, 11500],
    art: [
      'RRAALLQQVVZZR',
      'RAALLQQVVZZR',
      'AALLQQVVZZRR',
      'ALLFQQVVZZRRA',
      'LLQQPPVVZZRR',
      'LQQVVCCZZRRAA',
      'QQVVZZRRAALL',
      'QVVZZRRAALLQQ',
    ],
  },
];

/** The art glyph at a site, tolerating rows written a glyph short or long. */
function glyphAt(art, row, column) {
  const line = art[row];
  if (line === undefined) return '.';
  return line[column] ?? '.';
}

/** Build a fresh lattice from a stage's ASCII art. */
export function buildStageBoard(stage, random) {
  const board = createBoard();
  for (let row = 0; row < stage.art.length; row += 1) {
    const width = columnsInRow(row, board.indent);
    for (let column = 0; column < width; column += 1) {
      const kind = GLYPHS[glyphAt(stage.art, row, column)];
      if (kind !== undefined) setOrb(board, row, column, createOrb(kind, random.next() * 6.28));
    }
  }
  return board;
}

/** The Overdrive stage: endless descending rows, no clear condition, only a high score. */
export const OVERDRIVE = {
  name: 'Overdrive',
  brief: 'No stage clear. The ceiling never stops. How deep can you hold the reactor?',
  hues: ['rose', 'amber', 'lime', 'aqua', 'violet'],
  charges: Infinity,
  descentShots: 5,
  stars: [6000, 12000, 20000],
  art: [],
};

/**
 * One generated row for Overdrive. Runs of two and three of a hue leave chains worth taking, and a
 * rising `pressure` (0 upward) thins the row's hue count and sprinkles in slag and power orbs.
 */
export function generateEndlessRow(random, pressure, width) {
  const hues = OVERDRIVE.hues.slice(0, 3 + Math.min(2, Math.floor(pressure / 4)));
  const row = new Array(width).fill(null);
  let column = 0;
  while (column < width) {
    const run = 1 + random.int(3);
    const kind = random.chance(0.05 + Math.min(0.08, pressure * 0.01)) ? 'slag' : random.pick(hues);
    for (let n = 0; n < run && column < width; n += 1, column += 1) {
      row[column] = createOrb(kind, random.next() * 6.28);
    }
  }
  if (random.chance(0.22)) row[random.int(width)] = createOrb(random.pick(['fusion', 'arc', 'prism']), random.next() * 6.28);
  return row;
}

/** The opening lattice for Overdrive: five generated rows. */
export function buildOverdriveBoard(random) {
  const board = createBoard();
  for (let row = 0; row < 5; row += 1) {
    const width = columnsInRow(row, board.indent);
    const cells = generateEndlessRow(random, 0, width);
    for (let column = 0; column < width; column += 1) if (cells[column] !== null) setOrb(board, row, column, cells[column]);
  }
  return board;
}

/** How many stars a score earns on a stage: 0 to 3. */
export function starsForScore(stage, score) {
  let stars = 0;
  for (let index = 0; index < stage.stars.length; index += 1) if (score >= stage.stars[index]) stars += 1;
  return stars;
}

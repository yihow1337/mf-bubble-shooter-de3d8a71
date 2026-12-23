/**
 * A tiny seeded pseudo-random generator (mulberry32).
 *
 * Every random choice in the game — the orb queue, endless rows, particle scatter — comes from one
 * of these, never from Math.random, so a seed replays a run exactly. That is what lets the
 * `?shot=` screenshot modes in shots.js produce the same frame on every capture.
 */

/** A generator seeded by any integer; the same seed always yields the same sequence. */
export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  /** The next float in [0, 1). */
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** An integer in [0, bound). */
    int: (bound) => Math.floor(next() * bound),
    /** A float in [low, high). */
    range: (low, high) => low + next() * (high - low),
    /** A uniformly chosen member of `list`. */
    pick: (list) => list[Math.floor(next() * list.length)],
    /** True with probability `odds`. */
    chance: (odds) => next() < odds,
    /** A float in [-spread, spread). */
    spread: (spread) => (next() * 2 - 1) * spread,
  };
}

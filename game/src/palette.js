/**
 * The art direction of PRISM POP in data form: every colour the game draws with.
 *
 * Each orb hue is a three-stop ramp — a near-white `sheen` for the glass highlight, a saturated
 * `body` and a deep `core` — plus a `glow` used for the bloom around it. Keeping the ramps here
 * means renderer.js never names a colour, and a whole re-skin is one edit to this file.
 */

/** The six playable hues of the reactor, in queue order. Ids are what board cells store. */
export const ORB_HUES = [
  { id: 'rose', label: 'Rose', sheen: '#ffd9e3', body: '#ff4d6d', core: '#86072c', glow: 'rgba(255,77,109,0.55)' },
  { id: 'amber', label: 'Amber', sheen: '#ffeec6', body: '#ffa62b', core: '#8a4400', glow: 'rgba(255,166,43,0.55)' },
  { id: 'lime', label: 'Lime', sheen: '#e6ffcd', body: '#86e23c', core: '#24600f', glow: 'rgba(134,226,60,0.5)' },
  { id: 'aqua', label: 'Aqua', sheen: '#ccfbff', body: '#24d4ef', core: '#05505f', glow: 'rgba(36,212,239,0.55)' },
  { id: 'violet', label: 'Violet', sheen: '#eeddff', body: '#a855f7', core: '#45108a', glow: 'rgba(168,85,247,0.55)' },
  { id: 'azure', label: 'Azure', sheen: '#dae7ff', body: '#3f7ef6', core: '#0d2a6b', glow: 'rgba(63,126,246,0.55)' },
];

/** The ramps for the three power orbs and the inert slag block, keyed by orb kind. */
export const POWER_RAMPS = {
  fusion: { label: 'Fusion Bomb', sheen: '#fff2cc', body: '#ff7a18', core: '#531000', glow: 'rgba(255,122,24,0.7)' },
  prism: { label: 'Prism Rainbow', sheen: '#ffffff', body: '#cfd8ff', core: '#2b2b6b', glow: 'rgba(255,255,255,0.6)' },
  arc: { label: 'Arc Lightning', sheen: '#f0fbff', body: '#5ceeff', core: '#07394f', glow: 'rgba(92,238,255,0.7)' },
  slag: { label: 'Slag', sheen: '#b9c4d6', body: '#5d6a82', core: '#1b2232', glow: 'rgba(120,140,170,0.28)' },
};

/** The wedge colours the Prism orb spins through, and the sparks a chain throws. */
export const PRISM_WEDGES = ['#ff4d6d', '#ffa62b', '#86e23c', '#24d4ef', '#a855f7', '#3f7ef6'];

/** The backdrop: a vertical night gradient with aurora ribbons layered over it. */
export const BACKDROP = {
  skyTop: '#05081c',
  skyMid: '#120f33',
  skyBottom: '#1d0a2c',
  ribbons: ['rgba(86,222,255,0.11)', 'rgba(172,92,255,0.12)', 'rgba(44,255,190,0.07)'],
  starGlint: 'rgba(214,232,255,0.85)',
};

/** The glass tube itself: its fill, its edge lights and the ceiling plate the orbs hang from. */
export const TUBE = {
  glass: 'rgba(10,16,38,0.66)',
  glassLip: 'rgba(150,200,255,0.16)',
  rail: 'rgba(130,190,255,0.5)',
  railGlow: 'rgba(100,220,255,0.28)',
  ceilingPlate: '#2b3c66',
  ceilingLight: '#7fd8ff',
  breachLine: 'rgba(255,92,120,0.55)',
};

/** HUD inks: text, panel fills and the accents the status column and reactor log share. */
export const INK = {
  bright: '#f4f8ff',
  body: '#c4d4ef',
  dim: '#8094b8',
  faint: 'rgba(140,170,215,0.35)',
  accent: '#63ecff',
  gold: '#ffd24a',
  danger: '#ff6b81',
  panelFill: 'rgba(11,17,38,0.74)',
  panelEdge: 'rgba(118,176,255,0.26)',
  panelInner: 'rgba(30,44,86,0.55)',
};

/** The hue ramp for an id, or null when the id is not a playable colour. */
export function hueById(id) {
  for (let index = 0; index < ORB_HUES.length; index += 1) {
    if (ORB_HUES[index].id === id) return ORB_HUES[index];
  }
  return null;
}

/** The ramp to shade any orb kind with: a hue, a power or the slag block. */
export function rampForKind(kind) {
  return hueById(kind) ?? POWER_RAMPS[kind] ?? POWER_RAMPS.slag;
}

/** `#rrggbb` as `rgba(r,g,b,alpha)`, so one ramp colour can be faded without a second constant. */
export function withAlpha(hex, alpha) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
}

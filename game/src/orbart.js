/**
 * How a single orb is drawn: the glass look that the whole game is built around.
 *
 * Every orb is six layers — a contact shadow, an outer bloom, a three-stop body gradient lit from
 * the upper left, a dark bottom shade, a rim light along the lower right, and a specular highlight
 * with a secondary glint. Power orbs then get a glyph drawn into the glass: a starburst for Fusion,
 * a spinning six-wedge iris for Prism, a bolt for Arc, and fracture lines for inert slag.
 */

import { PRISM_WEDGES, rampForKind, withAlpha } from './palette.js';
import { drawBloom } from './draw2d.js';

const TAU = 6.283185307179586;

/**
 * Draw an orb of `kind` centred at `(x, y)`.
 *
 * `settle` (0..1) squashes it on landing, `flash` (0..1) whites it out the instant before it pops,
 * `spin` rotates the glyph, and `alpha` fades the whole thing for ghosts and previews.
 */
export function drawOrb(ctx, x, y, radius, kind, options = {}) {
  const { settle = 0, flash = 0, spin = 0, alpha = 1, shadow = true, bloom = 1 } = options;
  const ramp = rampForKind(kind);
  const squashX = 1 + settle * 0.16;
  const squashY = 1 - settle * 0.16;

  ctx.save();
  ctx.globalAlpha *= alpha;

  if (shadow) {
    ctx.save();
    ctx.globalAlpha *= 0.4;
    ctx.fillStyle = 'rgba(2,5,16,0.75)';
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.16, y + radius * 0.3, radius * 0.92, radius * 0.86, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (bloom > 0) drawBloom(ctx, x, y, radius * 2.1, ramp.glow, 0.5 * bloom);

  ctx.translate(x, y);
  ctx.scale(squashX, squashY);

  const body = ctx.createRadialGradient(-radius * 0.34, -radius * 0.4, radius * 0.06, 0, 0, radius * 1.02);
  body.addColorStop(0, ramp.sheen);
  body.addColorStop(0.28, ramp.body);
  body.addColorStop(0.82, ramp.core);
  body.addColorStop(1, ramp.core);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fillStyle = body;
  ctx.fill();

  const shade = ctx.createRadialGradient(radius * 0.3, radius * 0.42, radius * 0.1, 0, 0, radius);
  shade.addColorStop(0, 'rgba(0,0,0,0.42)');
  shade.addColorStop(0.75, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.fill();

  ctx.lineWidth = Math.max(1.3, radius * 0.1);
  ctx.strokeStyle = withAlpha(ramp.sheen, 0.5);
  ctx.beginPath();
  ctx.arc(0, 0, radius - ctx.lineWidth * 0.5, 0.18 * Math.PI, 0.86 * Math.PI);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.5, 0, TAU);
  ctx.stroke();

  if (kind !== 'slag') drawOrbGlyph(ctx, radius, kind, spin);

  ctx.save();
  ctx.rotate(-0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.ellipse(-radius * 0.3, -radius * 0.42, radius * 0.3, radius * 0.19, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha *= 0.55;
  ctx.beginPath();
  ctx.ellipse(radius * 0.36, radius * 0.34, radius * 0.14, radius * 0.09, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  if (kind === 'slag') drawSlagFractures(ctx, radius);

  if (flash > 0) {
    ctx.globalAlpha *= flash;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** The glyph inside a power orb; plain hues get a faint inner ring instead. */
export function drawOrbGlyph(ctx, radius, kind, spin) {
  ctx.save();
  if (kind === 'fusion') {
    ctx.rotate(spin * 0.6);
    ctx.fillStyle = 'rgba(255,241,205,0.95)';
    ctx.beginPath();
    for (let index = 0; index < 16; index += 1) {
      const angle = (index / 16) * TAU;
      const r = index % 2 === 0 ? radius * 0.62 : radius * 0.26;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff8e2';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.2, 0, TAU);
    ctx.fill();
  } else if (kind === 'prism') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.74, 0, TAU);
    ctx.clip();
    ctx.rotate(spin);
    for (let index = 0; index < PRISM_WEDGES.length; index += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius * 0.8, (index / 6) * TAU, ((index + 1) / 6) * TAU);
      ctx.closePath();
      ctx.fillStyle = PRISM_WEDGES[index];
      ctx.globalAlpha = 0.88;
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.2, 0, TAU);
    ctx.fill();
  } else if (kind === 'arc') {
    ctx.fillStyle = '#f4fdff';
    ctx.shadowColor = '#7ceaff';
    ctx.shadowBlur = radius * 0.7;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.18, -radius * 0.68);
    ctx.lineTo(radius * 0.36, -radius * 0.1);
    ctx.lineTo(radius * 0.06, -radius * 0.06);
    ctx.lineTo(radius * 0.26, radius * 0.68);
    ctx.lineTo(-radius * 0.36, 0.02);
    ctx.lineTo(-radius * 0.04, -0.02);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = Math.max(1, radius * 0.07);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.56, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** The cracks across a slag block, so it reads as stone rather than glass. */
function drawSlagFractures(ctx, radius) {
  ctx.save();
  ctx.strokeStyle = 'rgba(10,16,28,0.6)';
  ctx.lineWidth = Math.max(1, radius * 0.09);
  ctx.beginPath();
  ctx.moveTo(-radius * 0.6, -radius * 0.2);
  ctx.lineTo(-radius * 0.1, radius * 0.08);
  ctx.lineTo(radius * 0.18, -radius * 0.38);
  ctx.moveTo(-radius * 0.05, radius * 0.1);
  ctx.lineTo(radius * 0.1, radius * 0.62);
  ctx.stroke();
  ctx.restore();
}

/** The translucent preview of where a shot would come to rest. */
export function drawGhostOrb(ctx, x, y, radius, kind, pulse) {
  const ramp = rampForKind(kind);
  ctx.save();
  ctx.globalAlpha = 0.3 + pulse * 0.2;
  ctx.fillStyle = withAlpha(ramp.body, 0.38);
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.86, 0, TAU);
  ctx.fill();
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ramp.sheen;
  ctx.beginPath();
  ctx.arc(x, y, radius - 1, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** A small orb for the HUD: the queue previews, the hold slot and the power legend. */
export function drawOrbChip(ctx, x, y, radius, kind, spin = 0) {
  drawOrb(ctx, x, y, radius, kind, { spin, shadow: false, bloom: 0.7 });
}

/**
 * Small Canvas 2D drawing primitives shared by the scene, the HUD and the overlays.
 *
 * These are the only place the game names a font or builds a panel, so every surface looks like it
 * came out of the same machine. Nothing here knows anything about bubbles.
 */

import { INK } from './palette.js';

/** The one font stack the game uses; no web font is loaded, so this resolves offline everywhere. */
export const FONT_STACK = 'system-ui, "Segoe UI", "DejaVu Sans", Verdana, sans-serif';

/** Resolve a palette key (`'gold'`) or a literal CSS colour (`'#fff'`) to a colour. */
export function ink(colour) {
  return INK[colour] ?? colour;
}

/**
 * Draw a line of text. `align` is a canvas textAlign, `spacing` adds letter spacing for the
 * arcade-plate look, and `glow` lays a coloured shadow under it.
 */
export function drawText(ctx, text, x, y, options = {}) {
  const { size = 16, weight = 600, colour = 'body', align = 'left', spacing = 0, glow = null, alpha = 1, baseline = 'alphabetic' } = options;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (spacing !== 0) ctx.letterSpacing = `${spacing}px`;
  if (glow !== null) {
    ctx.shadowColor = ink(glow);
    ctx.shadowBlur = size * 0.9;
  }
  ctx.fillStyle = ink(colour);
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** The width a line of text would take, measured with the same font `drawText` would use. */
export function measureText(ctx, text, size, weight = 600) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  const width = ctx.measureText(text).width;
  ctx.restore();
  return width;
}

/** Break `text` into lines that each fit `maxWidth` at the given size, for briefs and blurbs. */
export function wrapText(ctx, text, maxWidth, size, weight = 600) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (let index = 0; index < words.length; index += 1) {
    const candidate = line === '' ? words[index] : `${line} ${words[index]}`;
    if (measureText(ctx, candidate, size, weight) > maxWidth && line !== '') {
      lines.push(line);
      line = words[index];
    } else {
      line = candidate;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

/** A glass panel: translucent fill, a hairline edge and a soft inner top light. */
export function drawPanel(ctx, x, y, width, height, options = {}) {
  const { radius = 14, fill = INK.panelFill, edge = INK.panelEdge, lift = 0.07 } = options;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  const sheen = ctx.createLinearGradient(x, y, x, y + height);
  sheen.addColorStop(0, `rgba(255,255,255,${lift})`);
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.restore();
}

/** A horizontal meter: a dark track with a filled, glowing bar. */
export function drawMeter(ctx, x, y, width, height, fraction, colour, options = {}) {
  const { track = 'rgba(8,14,32,0.8)', radius = height / 2, glow = true } = options;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = track;
  ctx.fill();
  const filled = Math.max(0, Math.min(1, fraction)) * width;
  if (filled > 1) {
    ctx.beginPath();
    ctx.roundRect(x, y, filled, height, radius);
    if (glow) {
      ctx.shadowColor = ink(colour);
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = ink(colour);
    ctx.fill();
  }
  ctx.restore();
}

/** A row of segment pips, `lit` of them on: the ceiling-descent countdown uses this. */
export function drawPips(ctx, x, y, count, lit, colour, options = {}) {
  const { size = 9, gap = 6 } = options;
  for (let index = 0; index < count; index += 1) {
    const cx = x + index * (size + gap);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx, y, size, size, 2.5);
    if (index < lit) {
      ctx.shadowColor = ink(colour);
      ctx.shadowBlur = 8;
      ctx.fillStyle = ink(colour);
    } else {
      ctx.fillStyle = 'rgba(120,150,200,0.22)';
    }
    ctx.fill();
    ctx.restore();
  }
}

/** A five-pointed star, filled when earned and hollow when not: the stage rating glyph. */
export function drawStar(ctx, x, y, radius, earned) {
  ctx.save();
  ctx.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const r = index % 2 === 0 ? radius : radius * 0.45;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (earned) {
    const shine = ctx.createLinearGradient(x, y - radius, x, y + radius);
    shine.addColorStop(0, '#fff3c4');
    shine.addColorStop(0.5, INK.gold);
    shine.addColorStop(1, '#c98b12');
    ctx.shadowColor = 'rgba(255,210,74,0.8)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = shine;
    ctx.fill();
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(150,175,215,0.4)';
    ctx.stroke();
  }
  ctx.restore();
}

/** A soft radial bloom, used behind anything that should look like it is emitting light. */
export function drawBloom(ctx, x, y, radius, colour, strength = 1) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 6.283185307179586);
  ctx.fill();
  ctx.restore();
}

/** A dashed horizontal rule, for separating rows inside a panel. */
export function drawRule(ctx, x, y, width, colour = INK.faint) {
  ctx.save();
  ctx.strokeStyle = ink(colour);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(x, y + 0.5);
  ctx.lineTo(x + width, y + 0.5);
  ctx.stroke();
  ctx.restore();
}

/** A label/value pair on one line, the label left and the value right: the HUD's workhorse row. */
export function drawStatRow(ctx, x, y, width, label, value, options = {}) {
  const { labelSize = 12, valueSize = 15, labelColour = 'dim', valueColour = 'bright', valueGlow = null } = options;
  drawText(ctx, label.toUpperCase(), x, y, { size: labelSize, weight: 700, colour: labelColour, spacing: 1.2 });
  drawText(ctx, value, x + width, y, { size: valueSize, weight: 800, colour: valueColour, align: 'right', glow: valueGlow });
}

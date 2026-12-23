/**
 * The two instrument panels beside the tube: the status column on the left and the reactor log on
 * the right.
 *
 * The left column answers "how am I doing" — score, combo streak, charges left, what is loaded and
 * held, and how many shots remain before the ceiling grinds down. The right column answers "what am
 * I doing" — the stage brief, how much of the lattice is left, what each power orb does, and a
 * running log of the last few things that happened. Both are read-only views of the game state.
 */

import { PANELS, PRESSURE } from './config.js';
import { INK, withAlpha } from './palette.js';
import { drawMeter, drawPanel, drawPips, drawRule, drawStatRow, drawText, wrapText } from './draw2d.js';
import { drawOrbChip } from './orbart.js';
import { POWER_BLURBS, POWER_KINDS, describeKind } from './orbs.js';
import { comboMultiplier, formatScore } from './scoring.js';
import { dangerLevel, orbsRemaining } from './game.js';

/** Draw both HUD panels. */
export function drawHud(ctx, game) {
  drawStatusColumn(ctx, game);
  drawReactorLog(ctx, game);
}

/** The game's title lockup, at the head of the status column. */
export function drawTitleLockup(ctx, x, y, time) {
  const shimmer = 0.75 + 0.25 * Math.sin(time * 1.4);
  drawText(ctx, 'PRISM', x, y, { size: 38, weight: 900, colour: 'bright', spacing: 3, glow: 'accent', alpha: shimmer });
  drawText(ctx, 'POP', x + 128, y, { size: 38, weight: 900, colour: 'accent', spacing: 3, glow: 'accent' });
  drawText(ctx, 'AURORA REACTOR', x + 2, y + 20, { size: 11, weight: 800, colour: 'dim', spacing: 5.4 });
}

/** Score, combo, charges, the orb queue and the descent countdown. */
export function drawStatusColumn(ctx, game) {
  const panel = PANELS.status;
  drawPanel(ctx, panel.x, panel.y, panel.width, panel.height, { radius: 16 });
  const left = panel.x + 20;
  const width = panel.width - 40;
  drawTitleLockup(ctx, left, panel.y + 48, game.time);
  drawRule(ctx, left, panel.y + 76, width);

  const stageLabel = game.mode === 'overdrive' ? 'OVERDRIVE' : `STAGE ${game.stageIndex + 1} / 8`;
  drawText(ctx, stageLabel, left, panel.y + 100, { size: 12, weight: 800, colour: 'accent', spacing: 2.6 });
  drawText(ctx, game.stage.name, left, panel.y + 124, { size: 21, weight: 800, colour: 'bright' });

  drawText(ctx, 'SCORE', left, panel.y + 160, { size: 12, weight: 800, colour: 'dim', spacing: 2.6 });
  drawText(ctx, formatScore(game.run.score), left + width, panel.y + 170, {
    size: 42, weight: 900, colour: 'bright', align: 'right', glow: 'accent',
  });

  const streak = game.run.streak;
  const multiplier = comboMultiplier(streak);
  drawRule(ctx, left, panel.y + 190, width);
  drawText(ctx, 'COMBO STREAK', left, panel.y + 212, { size: 12, weight: 800, colour: 'dim', spacing: 2.6 });
  drawText(ctx, `x${multiplier.toFixed(2)}`, left + width, panel.y + 212, {
    size: 18, weight: 900, colour: streak > 1 ? 'gold' : 'faint', align: 'right', glow: streak > 1 ? 'gold' : null,
  });
  drawMeter(ctx, left, panel.y + 222, width, 9, Math.min(1, streak / 7), streak > 1 ? INK.gold : INK.accent);
  drawPips(ctx, left, panel.y + 240, 7, streak, 'gold', { size: 8, gap: 5 });

  drawRule(ctx, left, panel.y + 262, width);
  const charges = Number.isFinite(game.run.charges) ? game.run.charges : null;
  drawStatRow(ctx, left, panel.y + 288, width, 'Charges left', charges === null ? '∞' : `${charges}`, {
    valueColour: charges !== null && charges <= 5 ? 'danger' : 'bright',
    valueGlow: charges !== null && charges <= 5 ? 'danger' : null,
  });
  if (charges !== null) {
    drawMeter(ctx, left, panel.y + 298, width, 7, charges / game.stage.charges, charges <= 5 ? INK.danger : '#8ad4ff');
  }

  const interval = game.mode === 'overdrive' ? PRESSURE.endlessShotsPerDescent : game.stage.descentShots;
  const untilDescent = Math.max(0, interval - game.run.shotsSinceDescent);
  drawStatRow(ctx, left, panel.y + 334, width, 'Ceiling descends in', `${untilDescent}`, {
    valueColour: untilDescent <= 1 ? 'danger' : 'bright',
    valueGlow: untilDescent <= 1 ? 'danger' : null,
  });
  drawPips(ctx, left, panel.y + 344, interval, interval - untilDescent, untilDescent <= 1 ? 'danger' : 'accent', { size: 9, gap: 5 });

  drawRule(ctx, left, panel.y + 372, width);
  drawOrbCradle(ctx, left, panel.y + 392, 'LOADED', game.loaded, game.time, true);
  drawOrbCradle(ctx, left + 96, panel.y + 392, 'NEXT', game.queued, game.time, false);
  drawOrbCradle(ctx, left + 184, panel.y + 392, 'HOLD', game.held, game.time, false);

  drawRule(ctx, left, panel.y + 486, width);
  const hints = [
    ['MOVE', 'aim the cannon'],
    ['CLICK', 'fire'],
    ['SPACE', 'swap into hold'],
    ['R', 'restart stage'],
    ['M', game.sound !== null && game.sound.isMuted() ? 'sound off' : 'sound on'],
  ];
  for (let index = 0; index < hints.length; index += 1) {
    const y = panel.y + 512 + index * 23;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, y - 13, 56, 19, 5);
    ctx.fillStyle = 'rgba(99,236,255,0.12)';
    ctx.fill();
    ctx.restore();
    drawText(ctx, hints[index][0], left + 28, y, { size: 11, weight: 800, colour: 'accent', align: 'center', spacing: 1.2 });
    drawText(ctx, hints[index][1], left + 66, y, { size: 12, weight: 600, colour: 'dim' });
  }
}

/** One labelled cradle holding an orb preview, or an empty socket. */
export function drawOrbCradle(ctx, x, y, label, orb, time, highlight) {
  const size = 84;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, 84, size, 12);
  ctx.fillStyle = highlight ? 'rgba(99,236,255,0.1)' : 'rgba(10,16,38,0.6)';
  ctx.fill();
  ctx.strokeStyle = highlight ? withAlpha('#63ecff', 0.55) : INK.panelEdge;
  ctx.lineWidth = highlight ? 1.8 : 1;
  ctx.stroke();
  ctx.restore();
  drawText(ctx, label, x + 42, y + 16, { size: 10, weight: 800, colour: highlight ? 'accent' : 'dim', align: 'center', spacing: 1.8 });
  if (orb === null) {
    drawText(ctx, 'empty', x + 42, y + 52, { size: 12, weight: 600, colour: 'faint', align: 'center' });
    return;
  }
  drawOrbChip(ctx, x + 42, y + 48, 20, orb.kind, time * 1.2);
  drawText(ctx, describeKind(orb.kind), x + 42, y + 76, { size: 9, weight: 700, colour: 'dim', align: 'center', spacing: 0.6 });
}

/** The stage brief, the objective meter, the power legend, the event log and the danger gauge. */
export function drawReactorLog(ctx, game) {
  const panel = PANELS.log;
  drawPanel(ctx, panel.x, panel.y, panel.width, panel.height, { radius: 16 });
  const left = panel.x + 20;
  const width = panel.width - 40;

  drawText(ctx, 'REACTOR BRIEF', left, panel.y + 32, { size: 12, weight: 800, colour: 'accent', spacing: 2.6 });
  const lines = wrapText(ctx, game.stage.brief, width, 13, 600);
  for (let index = 0; index < lines.length && index < 3; index += 1) {
    drawText(ctx, lines[index], left, panel.y + 54 + index * 18, { size: 13, weight: 600, colour: 'body' });
  }

  drawRule(ctx, left, panel.y + 112, width);
  const remaining = orbsRemaining(game);
  const started = Math.max(1, game.run.startingOrbs ?? remaining);
  drawStatRow(ctx, left, panel.y + 136, width, game.mode === 'overdrive' ? 'Orbs held back' : 'Orbs remaining', `${remaining}`, {});
  drawMeter(ctx, left, panel.y + 146, width, 9, 1 - remaining / started, '#7ddf8f');
  drawText(ctx, game.mode === 'overdrive' ? 'Overdrive never clears — survive' : `${Math.round((1 - remaining / started) * 100)}% of the lattice cleared`,
    left, panel.y + 172, { size: 11, weight: 600, colour: 'dim' });

  drawRule(ctx, left, panel.y + 188, width);
  drawText(ctx, 'POWER ORBS', left, panel.y + 212, { size: 12, weight: 800, colour: 'accent', spacing: 2.6 });
  for (let index = 0; index < POWER_KINDS.length; index += 1) {
    const kind = POWER_KINDS[index];
    const y = panel.y + 240 + index * 44;
    drawOrbChip(ctx, left + 17, y + 6, 15, kind, game.time * 1.4 + index);
    drawText(ctx, describeKind(kind).toUpperCase(), left + 42, y + 2, { size: 12, weight: 800, colour: 'bright', spacing: 1.2 });
    drawText(ctx, POWER_BLURBS[kind], left + 42, y + 20, { size: 11, weight: 600, colour: 'dim' });
  }

  drawRule(ctx, left, panel.y + 384, width);
  drawText(ctx, 'EVENT LOG', left, panel.y + 408, { size: 12, weight: 800, colour: 'accent', spacing: 2.6 });
  for (let index = 0; index < game.log.length && index < 6; index += 1) {
    const entry = game.log[index];
    const y = panel.y + 432 + index * 22;
    ctx.save();
    ctx.globalAlpha = Math.max(0.3, 1 - index * 0.14);
    ctx.fillStyle = withAlpha(INK[entry.colour] ?? INK.body, 0.9);
    ctx.beginPath();
    ctx.arc(left + 4, y - 4, 3, 0, 6.283185307179586);
    ctx.fill();
    ctx.restore();
    drawText(ctx, entry.text, left + 16, y, { size: 12, weight: 600, colour: entry.colour, alpha: Math.max(0.35, 1 - index * 0.14) });
  }

  const danger = dangerLevel(game);
  drawRule(ctx, left, panel.y + 566, width);
  drawStatRow(ctx, left, panel.y + 592, width, 'Breach pressure', `${Math.round(danger * 100)}%`, {
    valueColour: danger > 0.7 ? 'danger' : 'bright',
    valueGlow: danger > 0.7 ? 'danger' : null,
  });
  drawMeter(ctx, left, panel.y + 602, width, 11, danger, danger > 0.7 ? INK.danger : danger > 0.4 ? INK.gold : '#7ddf8f');
}

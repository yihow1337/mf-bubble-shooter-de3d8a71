/**
 * The full-screen panels: stage select, stage clear and reactor breach.
 *
 * Each one is drawn over the live arena rather than replacing it, so the lattice keeps shimmering
 * and the aurora keeps drifting behind the menu. `stageSelectLayout` is shared with input.js, so the
 * cards a player clicks are exactly the cards that were drawn — there is no second copy of the
 * layout to drift out of step.
 */

import { ORB, VIEW } from './config.js';
import { INK, ORB_HUES, hueById, withAlpha } from './palette.js';
import { drawPanel, drawStar, drawText, drawRule, wrapText } from './draw2d.js';
import { drawOrbChip } from './orbart.js';
import { formatScore } from './scoring.js';
import { OVERDRIVE, REACTOR_STAGES } from './levels.js';
import { PHASE, starsOnStage } from './game.js';

/** The stage-select panel's frame. */
const SELECT_PANEL = { x: 198, y: 48, width: 884, height: 624 };

/**
 * Where every stage-select card sits: eight stage cards in a 4x2 grid and the Overdrive card
 * across the bottom. Returned as plain rectangles so input.js can hit-test the same geometry.
 */
export function stageSelectLayout() {
  const cards = [];
  const left = SELECT_PANEL.x + 30;
  const cardWidth = 194;
  const cardHeight = 116;
  for (let index = 0; index < REACTOR_STAGES.length; index += 1) {
    const column = index % 4;
    const row = Math.floor(index / 4);
    cards.push({
      index,
      kind: 'stage',
      x: left + column * (cardWidth + 16),
      y: SELECT_PANEL.y + 230 + row * (cardHeight + 14),
      width: cardWidth,
      height: cardHeight,
    });
  }
  cards.push({
    index: REACTOR_STAGES.length,
    kind: 'overdrive',
    x: left,
    y: SELECT_PANEL.y + 492,
    width: cardWidth * 4 + 48,
    height: 74,
  });
  return cards;
}

/** Dim the scene behind an overlay without hiding it. */
function drawScrim(ctx, strength) {
  ctx.save();
  ctx.fillStyle = `rgba(4,7,20,${strength})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.restore();
}

/** Draw whichever overlay the current phase calls for. */
export function drawOverlays(ctx, game) {
  if (game.phase === PHASE.title) drawStageSelect(ctx, game);
  else if (game.phase === PHASE.cleared) drawStageClear(ctx, game);
  else if (game.phase === PHASE.breached) drawBreach(ctx, game);
  else if (game.phase === PHASE.paused) drawPaused(ctx, game);
}

/** The title and stage-select screen. */
export function drawStageSelect(ctx, game) {
  drawScrim(ctx, 0.46);
  drawPanel(ctx, SELECT_PANEL.x, SELECT_PANEL.y, SELECT_PANEL.width, SELECT_PANEL.height, { radius: 22, fill: 'rgba(8,12,30,0.8)' });
  const centre = SELECT_PANEL.x + SELECT_PANEL.width / 2;

  const shimmer = 0.8 + 0.2 * Math.sin(game.time * 1.6);
  drawText(ctx, 'PRISM POP', centre, SELECT_PANEL.y + 96, {
    size: 70, weight: 900, colour: 'bright', align: 'center', spacing: 7, glow: 'accent', alpha: shimmer,
  });
  drawText(ctx, 'A U R O R A   R E A C T O R', centre, SELECT_PANEL.y + 128, {
    size: 15, weight: 800, colour: 'accent', align: 'center', spacing: 6,
  });
  drawText(ctx, 'Bank glass orbs off the reactor walls · match three · cut the lattice loose before it breaches',
    centre, SELECT_PANEL.y + 160, { size: 14, weight: 600, colour: 'body', align: 'center' });

  for (let index = 0; index < ORB_HUES.length; index += 1) {
    drawOrbChip(ctx, centre - 100 + index * 40, SELECT_PANEL.y + 192, 13, ORB_HUES[index].id, game.time + index);
  }

  const cards = stageSelectLayout();
  for (let index = 0; index < cards.length; index += 1) {
    const card = cards[index];
    const selected = game.selection === card.index;
    if (card.kind === 'stage') drawStageCard(ctx, game, card, REACTOR_STAGES[card.index], selected);
    else drawOverdriveCard(ctx, game, card, selected);
  }

  drawText(ctx, 'CLICK A STAGE TO BEGIN   ·   MOVE TO AIM   ·   CLICK TO FIRE   ·   SPACE TO HOLD AN ORB',
    centre, SELECT_PANEL.y + 596, { size: 12, weight: 800, colour: 'dim', align: 'center', spacing: 2.2 });
}

/** One campaign stage card: its number, name, star rating and best score. */
function drawStageCard(ctx, game, card, stage, selected) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(card.x, card.y, card.width, card.height, 13);
  ctx.fillStyle = selected ? 'rgba(99,236,255,0.14)' : 'rgba(14,22,48,0.9)';
  ctx.fill();
  ctx.lineWidth = selected ? 2.2 : 1;
  ctx.strokeStyle = selected ? withAlpha('#63ecff', 0.85) : INK.panelEdge;
  ctx.stroke();
  ctx.restore();

  const number = `${card.index + 1}`.padStart(2, '0');
  drawText(ctx, number, card.x + 14, card.y + 32, { size: 26, weight: 900, colour: selected ? 'accent' : 'faint' });
  drawText(ctx, stage.name.toUpperCase(), card.x + 50, card.y + 30, {
    size: 12.5, weight: 800, colour: 'bright', spacing: 0.6,
  });

  const stars = starsOnStage(game, card.index);
  for (let index = 0; index < 3; index += 1) {
    drawStar(ctx, card.x + 62 + index * 24, card.y + 56, 9, index < stars);
  }

  for (let index = 0; index < stage.hues.length && index < 6; index += 1) {
    const hue = hueById(stage.hues[index]);
    if (hue === null) continue;
    ctx.save();
    ctx.fillStyle = hue.body;
    ctx.beginPath();
    ctx.arc(card.x + 18 + index * 15, card.y + 86, 5, 0, 6.283185307179586);
    ctx.fill();
    ctx.restore();
  }
  const best = game.progress[card.index].best;
  drawText(ctx, best > 0 ? formatScore(best) : '—', card.x + card.width - 14, card.y + 92, {
    size: 15, weight: 800, colour: best > 0 ? 'gold' : 'faint', align: 'right',
  });
  drawText(ctx, `${stage.art.length} ROWS · ${stage.hues.length} HUES`, card.x + 18, card.y + 106, {
    size: 9.5, weight: 700, colour: 'faint', spacing: 0.8,
  });
}

/** The endless mode card. */
function drawOverdriveCard(ctx, game, card, selected) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(card.x, card.y, card.width, card.height, 13);
  const wash = ctx.createLinearGradient(card.x, card.y, card.x + card.width, card.y);
  wash.addColorStop(0, selected ? 'rgba(255,210,74,0.2)' : 'rgba(26,18,44,0.92)');
  wash.addColorStop(1, selected ? 'rgba(168,85,247,0.22)' : 'rgba(16,22,48,0.92)');
  ctx.fillStyle = wash;
  ctx.fill();
  ctx.lineWidth = selected ? 2.2 : 1;
  ctx.strokeStyle = selected ? INK.gold : INK.panelEdge;
  ctx.stroke();
  ctx.restore();

  drawText(ctx, 'OVERDRIVE', card.x + 20, card.y + 32, { size: 22, weight: 900, colour: 'gold', spacing: 3, glow: 'gold' });
  drawText(ctx, OVERDRIVE.brief, card.x + 20, card.y + 56, { size: 12, weight: 600, colour: 'body' });
  drawText(ctx, 'ENDLESS', card.x + card.width - 20, card.y + 30, { size: 11, weight: 800, colour: 'dim', align: 'right', spacing: 2.4 });
  drawText(ctx, game.overdriveBest > 0 ? `BEST ${formatScore(game.overdriveBest)}` : 'NO RECORD YET',
    card.x + card.width - 20, card.y + 56, { size: 14, weight: 800, colour: game.overdriveBest > 0 ? 'gold' : 'faint', align: 'right' });
}

/** The stage-clear celebration: stars, a score breakdown and the total. */
export function drawStageClear(ctx, game) {
  const summary = game.summary;
  if (summary === null) return;
  drawScrim(ctx, 0.5);
  const panel = { x: 350, y: 70, width: 580, height: 568 };
  drawPanel(ctx, panel.x, panel.y, panel.width, panel.height, { radius: 20, fill: 'rgba(8,13,32,0.9)', edge: withAlpha('#63ecff', 0.5) });
  const centre = panel.x + panel.width / 2;

  const pop = Math.min(1, (game.time % 1000) * 0 + 1);
  drawText(ctx, 'STAGE CLEAR', centre, panel.y + 74, {
    size: 50, weight: 900, colour: 'accent', align: 'center', spacing: 5, glow: 'accent', alpha: pop,
  });
  drawText(ctx, `${game.stage.name.toUpperCase()}  ·  REACTOR STABILISED`, centre, panel.y + 102, {
    size: 13, weight: 800, colour: 'body', align: 'center', spacing: 2.6,
  });

  for (let index = 0; index < 3; index += 1) {
    const earned = index < summary.stars;
    const bounce = earned ? Math.sin(game.time * 3 + index) * 3 : 0;
    drawStar(ctx, centre - 86 + index * 86, panel.y + 168 + bounce, earned ? 36 : 30, earned);
  }

  drawRule(ctx, panel.x + 40, panel.y + 222, panel.width - 80);
  for (let index = 0; index < summary.rows.length; index += 1) {
    const row = summary.rows[index];
    const y = panel.y + 254 + index * 38;
    drawText(ctx, row.label.toUpperCase(), panel.x + 44, y, { size: 12, weight: 800, colour: 'dim', spacing: 1.6 });
    drawText(ctx, row.note, panel.x + 44, y + 16, { size: 11, weight: 600, colour: 'faint' });
    drawText(ctx, `${row.value}`, panel.x + panel.width - 44, y + 4, {
      size: 21, weight: 900, colour: 'bright', align: 'right',
    });
  }

  drawRule(ctx, panel.x + 40, panel.y + 452, panel.width - 80);
  drawText(ctx, 'TOTAL SCORE', panel.x + 44, panel.y + 486, { size: 13, weight: 800, colour: 'accent', spacing: 2.4 });
  drawText(ctx, formatScore(summary.total), panel.x + panel.width - 44, panel.y + 496, {
    size: 44, weight: 900, colour: 'gold', align: 'right', glow: 'gold',
  });
  drawText(ctx, game.stageIndex + 1 < REACTOR_STAGES.length ? 'CLICK OR PRESS ENTER FOR THE NEXT STAGE  ·  ESC FOR STAGE SELECT' : 'ALL STAGES CLEAR  ·  CLICK FOR STAGE SELECT',
    centre, panel.y + 538, { size: 12, weight: 800, colour: 'dim', align: 'center', spacing: 2 });
}

/** The losing screen. */
export function drawBreach(ctx, game) {
  drawScrim(ctx, 0.56);
  const panel = { x: 400, y: 160, width: 480, height: 380 };
  drawPanel(ctx, panel.x, panel.y, panel.width, panel.height, { radius: 20, fill: 'rgba(26,8,18,0.9)', edge: withAlpha('#ff6b81', 0.55) });
  const centre = panel.x + panel.width / 2;
  drawText(ctx, 'REACTOR BREACH', centre, panel.y + 74, {
    size: 40, weight: 900, colour: 'danger', align: 'center', spacing: 3.4, glow: 'danger',
  });
  const reason = wrapText(ctx, game.breachReason, panel.width - 80, 14, 600);
  for (let index = 0; index < reason.length; index += 1) {
    drawText(ctx, reason[index], centre, panel.y + 108 + index * 20, { size: 14, weight: 600, colour: 'body', align: 'center' });
  }
  drawText(ctx, 'SCORE', centre, panel.y + 178, { size: 12, weight: 800, colour: 'dim', align: 'center', spacing: 2.6 });
  drawText(ctx, formatScore(game.run.score), centre, panel.y + 228, {
    size: 52, weight: 900, colour: 'bright', align: 'center', glow: 'danger',
  });
  drawText(ctx, `${game.run.popped} orbs popped  ·  ${game.run.dropped} dropped  ·  best combo x${game.run.bestStreak}`,
    centre, panel.y + 262, { size: 13, weight: 700, colour: 'body', align: 'center' });
  drawOrbChip(ctx, centre - 60, panel.y + 304, 16, 'fusion', game.time);
  drawOrbChip(ctx, centre, panel.y + 304, 16, 'prism', game.time * 1.3);
  drawOrbChip(ctx, centre + 60, panel.y + 304, 16, 'arc', game.time * 0.8);
  drawText(ctx, 'CLICK OR PRESS R TO RETRY  ·  ESC FOR STAGE SELECT', centre, panel.y + 346, {
    size: 12, weight: 800, colour: 'dim', align: 'center', spacing: 2,
  });
}

/** The pause card. */
export function drawPaused(ctx, game) {
  drawScrim(ctx, 0.5);
  drawText(ctx, 'PAUSED', VIEW.width / 2, 330, { size: 56, weight: 900, colour: 'bright', align: 'center', spacing: 8, glow: 'accent' });
  drawText(ctx, 'PRESS P TO RESUME', VIEW.width / 2, 372, { size: 14, weight: 800, colour: 'dim', align: 'center', spacing: 3 });
  drawOrbChip(ctx, VIEW.width / 2, 430, ORB.radius, game.loaded.kind, game.time);
}

/**
 * The scene: everything inside the reactor tube, drawn from the game state.
 *
 * `drawFrame` is the single entry point for a frame — backdrop, glass tube, lattice, predictive
 * laser, shot in flight, cannon, effects, then the HUD panels and any overlay. The draw order is
 * deliberate: light-emitting things go over the glass, the laser goes under the orbs so it never
 * hides the lattice, and the whole tube is translated by the shake offset while the HUD is not, so
 * a Fusion blast rattles the reactor and leaves the instruments steady.
 */

import { ARENA, CANNON, GRID, ORB, VIEW } from './config.js';
import { BACKDROP, INK, TUBE, rampForKind, withAlpha } from './palette.js';
import { drawBloom, drawText } from './draw2d.js';
import { drawGhostOrb, drawOrb } from './orbart.js';
import { centreOf, forEachOrb } from './board.js';
import { shakeOffset } from './particles.js';
import { dangerLevel, PHASE } from './game.js';
import { drawHud } from './hud.js';
import { drawOverlays } from './overlays.js';
import { createSeededRandom } from './random.js';

const TAU = 6.283185307179586;

/** The starfield, generated once from a fixed seed so it never flickers between frames. */
const STARS = (() => {
  const random = createSeededRandom(0xa5731);
  const stars = [];
  for (let index = 0; index < 150; index += 1) {
    stars.push({
      x: random.range(0, VIEW.width),
      y: random.range(0, VIEW.height),
      radius: random.range(0.5, 1.7),
      twinkle: random.range(0, TAU),
      alpha: random.range(0.25, 0.9),
    });
  }
  return stars;
})();

/** Draw one whole frame of the game. */
export function drawFrame(ctx, game) {
  drawBackdrop(ctx, game.time);
  const shake = shakeOffset(game.particles);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawTube(ctx, game);
  drawBreachLine(ctx, game);
  const aiming = game.phase === PHASE.aiming && game.aim.trace !== null;
  if (aiming) drawAimPath(ctx, game);
  drawLattice(ctx, game);
  // The landing preview goes over the lattice and over the dust: it is the one thing a player must
  // never lose sight of, however much is exploding in front of it.
  if (aiming) drawAimTarget(ctx, game);
  drawFallingOrbs(ctx, game);
  drawShotInFlight(ctx, game);
  drawCannon(ctx, game);
  drawEffects(ctx, game);
  ctx.restore();
  drawPopups(ctx, game);
  drawBanner(ctx, game);
  drawHud(ctx, game);
  drawOverlays(ctx, game);
}

/** The night sky, its aurora ribbons and the vignette that frames the whole screen. */
export function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, BACKDROP.skyTop);
  sky.addColorStop(0.55, BACKDROP.skyMid);
  sky.addColorStop(1, BACKDROP.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  for (let index = 0; index < STARS.length; index += 1) {
    const star = STARS[index];
    const flicker = 0.6 + 0.4 * Math.sin(time * 1.6 + star.twinkle);
    ctx.globalAlpha = star.alpha * flicker;
    ctx.fillStyle = BACKDROP.starGlint;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let band = 0; band < BACKDROP.ribbons.length; band += 1) {
    const drift = time * (0.12 + band * 0.05);
    const base = 150 + band * 170;
    ctx.beginPath();
    ctx.moveTo(-40, base);
    for (let x = -40; x <= VIEW.width + 40; x += 40) {
      const y = base + Math.sin(x * 0.0042 + drift + band) * 54 + Math.sin(x * 0.0121 + drift * 1.7) * 18;
      ctx.lineTo(x, y);
    }
    for (let x = VIEW.width + 40; x >= -40; x -= 40) {
      const y = base + 118 + Math.sin(x * 0.0051 + drift * 1.3 + band) * 46;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const wash = ctx.createLinearGradient(0, base - 60, 0, base + 180);
    wash.addColorStop(0, 'rgba(0,0,0,0)');
    wash.addColorStop(0.5, BACKDROP.ribbons[band]);
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wash;
    ctx.fill();
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** The glass tube: its body, its lit rails and the ceiling plate the lattice hangs from. */
export function drawTube(ctx, game) {
  const danger = dangerLevel(game);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ARENA.x - 10, ARENA.y - 10, ARENA.width + 20, ARENA.height + 20, 18);
  ctx.fillStyle = TUBE.glass;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = TUBE.glassLip;
  ctx.stroke();

  const inner = ctx.createLinearGradient(ARENA.x, 0, ARENA.x + ARENA.width, 0);
  inner.addColorStop(0, 'rgba(120,180,255,0.14)');
  inner.addColorStop(0.1, 'rgba(10,16,38,0)');
  inner.addColorStop(0.9, 'rgba(10,16,38,0)');
  inner.addColorStop(1, 'rgba(120,180,255,0.14)');
  ctx.fillStyle = inner;
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.width, ARENA.height);

  for (const side of [ARENA.x - 4, ARENA.x + ARENA.width + 4]) {
    const rail = ctx.createLinearGradient(0, ARENA.y, 0, ARENA.y + ARENA.height);
    rail.addColorStop(0, withAlpha('#7fd8ff', 0.75));
    rail.addColorStop(0.5, withAlpha('#7fd8ff', 0.3));
    rail.addColorStop(1, danger > 0.6 ? 'rgba(255,107,129,0.8)' : withAlpha('#7fd8ff', 0.55));
    ctx.fillStyle = rail;
    ctx.fillRect(side - 1.5, ARENA.y - 6, 3, ARENA.height + 12);
    drawBloom(ctx, side, ARENA.y + ARENA.height * 0.5, 60, TUBE.railGlow, 0.5);
  }

  const plate = ctx.createLinearGradient(0, ARENA.y - 18, 0, ARENA.y + 8);
  plate.addColorStop(0, '#0d1836');
  plate.addColorStop(1, TUBE.ceilingPlate);
  ctx.fillStyle = plate;
  ctx.beginPath();
  ctx.roundRect(ARENA.x - 12, ARENA.y - 20, ARENA.width + 24, 24, 8);
  ctx.fill();
  for (let index = 0; index < 11; index += 1) {
    const x = ARENA.x + 18 + index * ((ARENA.width - 36) / 10);
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(game.time * 2 + index * 0.6));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = TUBE.ceilingLight;
    ctx.beginPath();
    ctx.roundRect(x - 9, ARENA.y - 13, 18, 4, 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** The line the lattice must not cross, pulsing red as the orbs close on it. */
export function drawBreachLine(ctx, game) {
  const danger = dangerLevel(game);
  const pulse = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 3.4));
  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.35 + danger * 0.6 * pulse;
  ctx.strokeStyle = TUBE.breachLine;
  ctx.beginPath();
  ctx.moveTo(ARENA.x + 2, GRID.breachY);
  ctx.lineTo(ARENA.x + ARENA.width - 2, GRID.breachY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.55 + danger * 0.45;
  drawText(ctx, 'BREACH LINE', ARENA.x + ARENA.width - 6, GRID.breachY - 8, {
    size: 10, weight: 800, colour: 'danger', align: 'right', spacing: 2.4,
  });
  ctx.restore();
}

/** Every orb in the lattice, with a slow idle shimmer and the landing squash. */
export function drawLattice(ctx, game) {
  const board = game.board;
  forEachOrb(board, (orb, row, column) => {
    const centre = centreOf(board, row, column);
    const bob = Math.sin(game.time * 1.7 + orb.phase) * 0.8;
    if (orb.settle > 0) orb.settle = Math.max(0, orb.settle - 0.045);
    drawOrb(ctx, centre.x, centre.y + bob, ORB.radius, orb.kind, {
      settle: orb.settle,
      spin: game.time * 0.9 + orb.phase,
      bloom: orb.kind === 'slag' ? 0.2 : 0.75,
    });
  });
}

/**
 * The predictive laser itself: dots along the traced path with a diamond at each wall rebound.
 * Drawn under the lattice, so a long bank shot never paints over the orbs it is aimed at.
 */
export function drawAimPath(ctx, game) {
  const trace = game.aim.trace;
  const ramp = rampForKind(game.loaded.kind);
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 7);
  ctx.save();
  let carried = 0;
  for (let index = 1; index < trace.path.length; index += 1) {
    const from = trace.path[index - 1];
    const to = trace.path[index];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const stepX = dx / length;
    const stepY = dy / length;
    for (let along = carried; along < length; along += 16) {
      const t = along / length;
      const fade = Math.max(0.12, 1 - (index - 1) * 0.28 - t * 0.35);
      const dotX = from.x + stepX * along;
      const dotY = from.y + stepY * along;
      ctx.globalAlpha = fade * (0.55 + pulse * 0.45);
      ctx.shadowColor = ramp.glow;
      ctx.shadowBlur = 9;
      ctx.fillStyle = ramp.body;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3.1 + fade * 1.2, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = fade;
      ctx.fillStyle = ramp.sheen;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 1.4 + fade * 0.5, 0, TAU);
      ctx.fill();
      carried = along + 16 - length;
    }
    if (index < trace.path.length - 1) {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = ramp.body;
      ctx.save();
      ctx.translate(to.x, to.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.restore();
      drawBloom(ctx, to.x, to.y, 26, ramp.glow, 0.8);
    }
  }
  ctx.restore();
}

/**
 * The landing preview: a ghost orb in the site the shot will occupy, ringed in gold with the chain
 * size when landing there would clear three or more. This is the read a player makes in the half
 * second before firing, so it is drawn last and never occluded.
 */
export function drawAimTarget(ctx, game) {
  const trace = game.aim.trace;
  if (trace.landing === null) return;
  const ramp = rampForKind(game.loaded.kind);
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 7);
  const centre = centreOf(game.board, trace.landing.row, trace.landing.column);
  const willPop = trace.chainSize >= 3;
  ctx.save();
  if (willPop) drawBloom(ctx, centre.x, centre.y, 62, 'rgba(255,210,74,0.45)', 0.9);
  drawGhostOrb(ctx, centre.x, centre.y, ORB.radius, game.loaded.kind, pulse);
  ctx.globalAlpha = 0.6 + pulse * 0.4;
  ctx.lineWidth = willPop ? 3.2 : 1.6;
  ctx.strokeStyle = willPop ? INK.gold : withAlpha(ramp.sheen, 0.6);
  ctx.setLineDash(willPop ? [] : [4, 5]);
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, ORB.radius + 7 + pulse * 2, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  if (willPop) {
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.roundRect(centre.x - 25, centre.y - ORB.radius - 33, 50, 22, 6);
    ctx.fillStyle = 'rgba(10,14,32,0.85)';
    ctx.fill();
    ctx.strokeStyle = withAlpha('#ffd24a', 0.8);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawText(ctx, `POP x${trace.chainSize}`, centre.x, centre.y - ORB.radius - 18, {
      size: 12, weight: 900, colour: 'gold', align: 'center', glow: 'gold',
    });
  }
  ctx.restore();
}

/** The shot in flight, with a tapering motion streak behind it. */
export function drawShotInFlight(ctx, game) {
  const shot = game.shot;
  if (shot === null) return;
  const ramp = rampForKind(shot.orb.kind);
  ctx.save();
  for (let index = 0; index < shot.trail.length; index += 1) {
    const point = shot.trail[index];
    const fade = (index + 1) / shot.trail.length;
    ctx.globalAlpha = fade * 0.4;
    ctx.fillStyle = ramp.body;
    ctx.beginPath();
    ctx.arc(point.x, point.y, ORB.radius * (0.3 + fade * 0.55), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  drawOrb(ctx, shot.x, shot.y, ORB.radius, shot.orb.kind, { spin: game.time * 4, bloom: 1.2 });
}

/** The cannon: a lit turret, a barrel that recoils, and the loaded orb sitting in its cradle. */
export function drawCannon(ctx, game) {
  const recoil = game.cannon.recoil;
  const angle = game.cannon.angle;
  const baseX = CANNON.x;
  const baseY = CANNON.y;
  const kick = recoil * 9;

  ctx.save();
  drawBloom(ctx, baseX, baseY, 96, 'rgba(90,200,255,0.3)', 0.9);
  ctx.translate(baseX, baseY);
  ctx.save();
  ctx.rotate(angle + Math.PI / 2);
  ctx.translate(0, kick);
  const barrel = ctx.createLinearGradient(-14, 0, 14, 0);
  barrel.addColorStop(0, '#1b2850');
  barrel.addColorStop(0.35, '#5d7bb8');
  barrel.addColorStop(0.6, '#2c3f6e');
  barrel.addColorStop(1, '#101a36');
  ctx.fillStyle = barrel;
  ctx.beginPath();
  ctx.roundRect(-15, -CANNON.length, 30, CANNON.length + 10, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,210,255,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const ramp = rampForKind(game.loaded.kind);
  ctx.fillStyle = withAlpha(ramp.body, 0.85);
  ctx.beginPath();
  ctx.roundRect(-6, -CANNON.length + 4, 12, 22, 5);
  ctx.fill();
  ctx.restore();

  const hub = ctx.createRadialGradient(-8, -10, 4, 0, 0, 34);
  hub.addColorStop(0, '#4a6ba8');
  hub.addColorStop(0.6, '#1b2a52');
  hub.addColorStop(1, '#0a1128');
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, TAU);
  ctx.fillStyle = hub;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(130,200,255,0.55)';
  ctx.stroke();
  const spin = game.time * 1.1;
  ctx.strokeStyle = withAlpha(ramp.sheen, 0.8);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 25, spin, spin + 1.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 25, spin + Math.PI, spin + Math.PI + 1.6);
  ctx.stroke();
  ctx.restore();

  if (game.phase !== PHASE.title) {
    drawOrb(ctx, baseX, baseY, ORB.radius, game.loaded.kind, {
      spin: game.time * 1.6,
      bloom: 1.1,
      settle: recoil * 0.4,
    });
  }
}

/** Orbs tumbling out of the tube after being cut loose from the ceiling. */
export function drawFallingOrbs(ctx, game) {
  const fallers = game.particles.fallers;
  for (let index = 0; index < fallers.length; index += 1) {
    const faller = fallers[index];
    const ramp = rampForKind(faller.kind);
    const fade = Math.max(0, Math.min(1, faller.life));
    // A streak drawn back up the orb's velocity: the read that these orbs are falling, not resting.
    const streak = Math.min(52, Math.abs(faller.vy) * 0.08);
    if (streak > 6) {
      ctx.save();
      ctx.globalAlpha = fade * 0.3;
      ctx.fillStyle = ramp.body;
      ctx.beginPath();
      ctx.ellipse(faller.x - faller.vx * 0.03, faller.y - streak * 0.5, ORB.radius * 0.55, streak * 0.6, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(faller.x, faller.y);
    ctx.rotate(faller.rot);
    drawOrb(ctx, 0, 0, ORB.radius * 0.94, faller.kind, { shadow: false, bloom: 0.8 });
    ctx.restore();
  }
}

/** Shards, shockwave rings and lightning forks. */
export function drawEffects(ctx, game) {
  const field = game.particles;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let index = 0; index < field.rings.length; index += 1) {
    const ring = field.rings[index];
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.9;
    ctx.strokeStyle = ring.colour;
    ctx.lineWidth = ring.width * (ring.life / ring.maxLife);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, TAU);
    ctx.stroke();
  }
  for (let index = 0; index < field.bolts.length; index += 1) {
    const bolt = field.bolts[index];
    const fade = bolt.life / bolt.maxLife;
    ctx.globalAlpha = fade;
    ctx.strokeStyle = bolt.colour;
    ctx.shadowColor = bolt.colour;
    ctx.shadowBlur = 18;
    ctx.lineWidth = 2 + fade * 3.5;
    ctx.beginPath();
    for (let n = 0; n < bolt.points.length; n += 1) {
      const point = bolt.points[n];
      if (n === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  for (let index = 0; index < field.shards.length; index += 1) {
    const shard = field.shards[index];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, shard.life / shard.maxLife * 1.4));
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.rot);
    ctx.fillStyle = shard.colour;
    ctx.shadowColor = shard.colour;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, -shard.size);
    ctx.lineTo(shard.size * 0.72, shard.size * 0.6);
    ctx.lineTo(-shard.size * 0.72, shard.size * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Floating score and combo text. */
export function drawPopups(ctx, game) {
  const popups = game.particles.popups;
  for (let index = 0; index < popups.length; index += 1) {
    const popup = popups[index];
    const fade = Math.min(1, popup.life / popup.maxLife * 1.8);
    const grow = 1 + (1 - popup.life / popup.maxLife) * 0.18;
    // Held inside the tube: a score that rose off the top of the glass would be clipped in half.
    const y = Math.max(ARENA.y + 34, popup.y);
    ctx.save();
    ctx.globalAlpha = fade;
    drawText(ctx, popup.text, popup.x, y, {
      size: popup.size * grow, weight: 900, colour: popup.colour, align: 'center', glow: popup.colour,
    });
    if (popup.sub !== '') {
      drawText(ctx, popup.sub, popup.x, y + 20, {
        size: 14, weight: 800, colour: 'accent', align: 'center', spacing: 1.6, glow: 'accent',
      });
    }
    ctx.restore();
  }
}

/** The centre-stage banner for a big chain, an avalanche or a breach. */
export function drawBanner(ctx, game) {
  const banners = game.particles.banners;
  if (banners.length === 0) return;
  const banner = banners[0];
  const age = 1 - banner.life / banner.maxLife;
  const fade = Math.min(1, banner.life / 0.4);
  const rise = (1 - Math.min(1, age * 5)) * 18;
  // Low in the tube, under the lattice: a banner that covered the orbs would hide the very thing
  // the player is reading when a huge chain goes off.
  const y = GRID.breachY - 74 - rise;
  ctx.save();
  ctx.globalAlpha = fade;
  const width = 420;
  ctx.beginPath();
  ctx.roundRect(ARENA.x + ARENA.width / 2 - width / 2, y - 40, width, 72, 14);
  ctx.fillStyle = 'rgba(8,12,30,0.72)';
  ctx.fill();
  ctx.strokeStyle = withAlpha(banner.colour === 'gold' ? '#ffd24a' : banner.colour === 'danger' ? '#ff6b81' : '#63ecff', 0.6);
  ctx.lineWidth = 2;
  ctx.stroke();
  drawText(ctx, banner.title, ARENA.x + ARENA.width / 2, y - 4, {
    size: 34, weight: 900, colour: banner.colour, align: 'center', spacing: 3, glow: banner.colour,
  });
  drawText(ctx, banner.sub, ARENA.x + ARENA.width / 2, y + 22, {
    size: 14, weight: 700, colour: 'body', align: 'center', spacing: 1.4,
  });
  ctx.restore();
}

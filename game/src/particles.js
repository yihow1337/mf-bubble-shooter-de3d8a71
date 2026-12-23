/**
 * The juice layer: glass shards, shockwave rings, lightning forks, tumbling avalanche orbs,
 * floating score popups, banner text and screen shake.
 *
 * Everything here is pure simulation over plain arrays — nothing draws. The renderer reads these
 * arrays back, which keeps the effects replayable: a seeded field plus a fixed number of update
 * steps always produces the same frame, which is how the `?shot=` captures stay identical.
 */

import { TIMING } from './config.js';
import { rampForKind } from './palette.js';

/** A fresh effect field. `random` seeds every scatter so a replay matches frame for frame. */
export function createParticleField(random) {
  return { random, shards: [], rings: [], bolts: [], fallers: [], popups: [], banners: [], shake: 0, shakeAngle: 0, shakePhase: 0 };
}

/**
 * The glass-shard burst of one orb popping: a ring of wedge fragments thrown outward with a few
 * bright sparks, tinted from that orb's own colour ramp.
 */
export function burstOrb(field, x, y, kind, strength = 1) {
  const ramp = rampForKind(kind);
  const count = Math.round(9 + strength * 5);
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * 6.283185307179586 + field.random.spread(0.35);
    const speed = field.random.range(90, 260) * strength;
    field.shards.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      size: field.random.range(2.4, 6.2),
      rot: field.random.range(0, 6.28),
      spin: field.random.spread(9),
      life: field.random.range(0.32, 0.72),
      maxLife: 0.72,
      colour: field.random.chance(0.4) ? ramp.sheen : ramp.body,
      gravity: 620,
    });
  }
  field.rings.push({ x, y, radius: 6, maxRadius: 34 + 16 * strength, life: 0.34, maxLife: 0.34, colour: ramp.glow, width: 3 });
}

/** The expanding shockwave of a Fusion blast, with a hot inner flash. */
export function emitShockwave(field, x, y, radius, colour) {
  field.rings.push({ x, y, radius: 10, maxRadius: radius, life: 0.5, maxLife: 0.5, colour, width: 7 });
  field.rings.push({ x, y, radius: 4, maxRadius: radius * 0.6, life: 0.3, maxLife: 0.3, colour: '#fff3d0', width: 12 });
}

/** A jagged fork of lightning between two points, as Arc Lightning shears a row. */
export function emitArcBolt(field, fromX, fromY, toX, toY, colour) {
  const points = [{ x: fromX, y: fromY }];
  const steps = 9;
  for (let index = 1; index < steps; index += 1) {
    const t = index / steps;
    points.push({
      x: fromX + (toX - fromX) * t + field.random.spread(13),
      y: fromY + (toY - fromY) * t + field.random.spread(15),
    });
  }
  points.push({ x: toX, y: toY });
  field.bolts.push({ points, life: 0.34, maxLife: 0.34, colour });
}

/**
 * An orb cut loose from the ceiling, tumbling out of the tube under gravity. These are drawn as
 * real orbs, not shards, because watching a slab of the lattice fall away is the payoff of the
 * whole game.
 */
export function dropOrb(field, x, y, kind, sidewaysBias = 0) {
  field.fallers.push({
    x, y, kind,
    vx: field.random.spread(55) + sidewaysBias,
    vy: field.random.range(-70, 40),
    rot: field.random.range(0, 6.28),
    spin: field.random.spread(5),
    life: 1.6,
    squash: 0,
  });
}

/**
 * A floating score or label that rises and fades, e.g. `+840` or `CHAIN x4`. A new popup is nudged
 * clear of any popup still on screen near it, so two big scores in quick succession stay readable
 * instead of printing on top of each other.
 */
export function spawnPopup(field, x, y, text, colour, sub = '', size = 30) {
  let placedY = y;
  for (let pass = 0; pass < 4; pass += 1) {
    let clashed = false;
    for (let index = 0; index < field.popups.length; index += 1) {
      const other = field.popups[index];
      if (Math.abs(other.x - x) < 170 && Math.abs(other.y - placedY) < 46) {
        placedY = other.y + 52;
        clashed = true;
      }
    }
    if (!clashed) break;
  }
  field.popups.push({ x, y: placedY, text, sub, colour, size, life: TIMING.comboPopupLife, maxLife: TIMING.comboPopupLife, rise: 54 });
}

/** A centre-stage banner, e.g. `AVALANCHE!` — one at a time, the newest replacing the last. */
export function spawnBanner(field, title, sub, colour) {
  field.banners.length = 0;
  field.banners.push({ title, sub, colour, life: TIMING.bannerLife, maxLife: TIMING.bannerLife });
}

/** Kick the screen shake; the strongest kick in flight wins rather than summing into chaos. */
export function addShake(field, magnitude) {
  field.shake = Math.max(field.shake, magnitude);
  field.shakeAngle = field.random.range(0, 6.283185307179586);
}

/** Step every effect forward by `dt` seconds and retire whatever has expired. */
export function updateParticles(field, dt) {
  for (let index = field.shards.length - 1; index >= 0; index -= 1) {
    const shard = field.shards[index];
    shard.life -= dt;
    if (shard.life <= 0) {
      field.shards.splice(index, 1);
      continue;
    }
    shard.vy += shard.gravity * dt;
    shard.x += shard.vx * dt;
    shard.y += shard.vy * dt;
    shard.rot += shard.spin * dt;
  }
  for (let index = field.rings.length - 1; index >= 0; index -= 1) {
    const ring = field.rings[index];
    ring.life -= dt;
    if (ring.life <= 0) {
      field.rings.splice(index, 1);
      continue;
    }
    const progress = 1 - ring.life / ring.maxLife;
    ring.radius = 6 + (ring.maxRadius - 6) * (1 - (1 - progress) ** 3);
  }
  for (let index = field.bolts.length - 1; index >= 0; index -= 1) {
    field.bolts[index].life -= dt;
    if (field.bolts[index].life <= 0) field.bolts.splice(index, 1);
  }
  for (let index = field.fallers.length - 1; index >= 0; index -= 1) {
    const faller = field.fallers[index];
    faller.life -= dt;
    if (faller.life <= 0 || faller.y > 820) {
      field.fallers.splice(index, 1);
      continue;
    }
    faller.vy += TIMING.dropFallGravity * dt;
    faller.x += faller.vx * dt;
    faller.y += faller.vy * dt;
    faller.rot += faller.spin * dt;
  }
  for (let index = field.popups.length - 1; index >= 0; index -= 1) {
    const popup = field.popups[index];
    popup.life -= dt;
    if (popup.life <= 0) {
      field.popups.splice(index, 1);
      continue;
    }
    popup.y -= popup.rise * dt;
  }
  for (let index = field.banners.length - 1; index >= 0; index -= 1) {
    field.banners[index].life -= dt;
    if (field.banners[index].life <= 0) field.banners.splice(index, 1);
  }
  field.shakePhase += dt;
  field.shake = Math.max(0, field.shake - dt * 42);
}

/**
 * The current shake offset, as `{x, y}`. It oscillates on `shakePhase` rather than sitting at a
 * fixed displacement, so a blast rattles the tube instead of simply shoving it sideways.
 */
export function shakeOffset(field) {
  if (field.shake <= 0) return { x: 0, y: 0 };
  return {
    x: Math.cos(field.shakeAngle + field.shakePhase * 47) * field.shake,
    y: Math.sin(field.shakeAngle + field.shakePhase * 39) * field.shake * 0.62,
  };
}

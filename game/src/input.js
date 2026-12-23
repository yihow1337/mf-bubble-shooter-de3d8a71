/**
 * Mouse and keyboard, translated into game intents.
 *
 * The canvas is letterboxed, so every pointer event is mapped back into the game's fixed 1280x720
 * space by the `toVirtual` function main.js supplies — aiming is therefore pixel-exact whatever the
 * window size. This module never touches the lattice itself: it only calls the intents game.js
 * exports, which keeps the rules testable and replayable without a browser.
 */

import { stageSelectLayout } from './overlays.js';
import { REACTOR_STAGES } from './levels.js';
import {
  advanceAfterClear, aimCannon, fireCannon, PHASE, refreshAimTrace, retryStage,
  returnToTitle, startOverdrive, startStage, swapHeldOrb,
} from './game.js';

/** Which stage-select card a virtual point is over, or null. */
function cardAtPoint(x, y) {
  const cards = stageSelectLayout();
  for (let index = 0; index < cards.length; index += 1) {
    const card = cards[index];
    if (x >= card.x && x <= card.x + card.width && y >= card.y && y <= card.y + card.height) return card;
  }
  return null;
}

/** Act on a click, whatever phase the game is in. */
function handleClick(game, x, y) {
  game.sound?.unlock();
  if (game.phase === PHASE.title) {
    const card = cardAtPoint(x, y);
    if (card === null) return;
    game.sound?.playUiBlip(true);
    if (card.kind === 'overdrive') startOverdrive(game);
    else startStage(game, card.index);
    return;
  }
  if (game.phase === PHASE.cleared) {
    game.sound?.playUiBlip(true);
    advanceAfterClear(game);
    return;
  }
  if (game.phase === PHASE.breached) {
    game.sound?.playUiBlip(false);
    retryStage(game);
    return;
  }
  if (game.phase === PHASE.aiming) {
    aimCannon(game, x, y);
    fireCannon(game);
  }
}

/** Act on a key press. */
function handleKey(game, key) {
  game.sound?.unlock();
  if (key === 'm' || key === 'M') {
    game.sound?.setMuted(!game.sound.isMuted());
    return;
  }
  if (key === 'p' || key === 'P') {
    if (game.phase === PHASE.aiming) game.phase = PHASE.paused;
    else if (game.phase === PHASE.paused) game.phase = PHASE.aiming;
    return;
  }
  if (key === 'Escape') {
    if (game.phase !== PHASE.title) returnToTitle(game);
    return;
  }
  if (key === 'r' || key === 'R') {
    if (game.phase !== PHASE.title) retryStage(game);
    return;
  }
  if (key === ' ' || key === 'Spacebar') {
    swapHeldOrb(game);
    return;
  }
  if (key === 'Enter') {
    if (game.phase === PHASE.title) {
      const selection = Math.min(game.selection, REACTOR_STAGES.length);
      if (selection >= REACTOR_STAGES.length) startOverdrive(game);
      else startStage(game, selection);
    } else if (game.phase === PHASE.cleared) advanceAfterClear(game);
    else if (game.phase === PHASE.breached) retryStage(game);
    else if (game.phase === PHASE.aiming) fireCannon(game);
    return;
  }
  if (game.phase === PHASE.title && (key === 'ArrowRight' || key === 'ArrowLeft' || key === 'ArrowUp' || key === 'ArrowDown')) {
    const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : key === 'ArrowDown' ? 4 : -4;
    game.selection = Math.max(0, Math.min(REACTOR_STAGES.length, game.selection + step));
    game.sound?.playUiBlip(step > 0);
    return;
  }
  if (game.phase === PHASE.aiming && (key === 'ArrowLeft' || key === 'ArrowRight')) {
    const nudge = key === 'ArrowLeft' ? -0.035 : 0.035;
    aimCannon(game, game.aim.x, game.aim.y);
    game.cannon.angle += nudge;
    refreshAimTrace(game);
  }
}

/**
 * Wire a canvas and the window to a game. `toVirtual(clientX, clientY)` maps a browser coordinate
 * into the game's own 1280x720 space. Returns a function that removes every listener again.
 */
export function attachInput(canvas, game, toVirtual) {
  const onMove = (event) => {
    const point = toVirtual(event.clientX, event.clientY);
    if (game.phase === PHASE.aiming) {
      aimCannon(game, point.x, point.y);
    } else if (game.phase === PHASE.title) {
      const card = cardAtPoint(point.x, point.y);
      if (card !== null && card.index !== game.selection) {
        game.selection = card.index;
        game.sound?.playUiBlip(true);
      }
    }
  };
  const onDown = (event) => {
    event.preventDefault();
    const point = toVirtual(event.clientX, event.clientY);
    handleClick(game, point.x, point.y);
  };
  const onKey = (event) => {
    if (event.key === ' ' || event.key.startsWith('Arrow')) event.preventDefault();
    handleKey(game, event.key);
  };
  const onBlur = () => {
    if (game.phase === PHASE.aiming) game.phase = PHASE.paused;
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('keydown', onKey);
  window.addEventListener('blur', onBlur);
  return () => {
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', onBlur);
  };
}

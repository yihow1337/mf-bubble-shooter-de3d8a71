/**
 * Bootstrap: canvas, scaling, the frame loop and the capture modes.
 *
 * The game composes at a fixed 1280x720 and is letterboxed into the window, so one transform scales
 * the whole scene and the same transform run backwards turns a mouse position into a game
 * coordinate. `?shot=<scene>` hands over to shots.js instead of the live loop: it builds a scene by
 * playing the real game forward, draws exactly one frozen frame, and sets `window.prismPopReady`
 * so a headless capture knows the frame is on the glass.
 */

import { VIEW } from './config.js';
import { createGame, updateGame, PHASE } from './game.js';
import { createAuroraSynth } from './audio.js';
import { attachInput } from './input.js';
import { drawFrame } from './renderer.js';
import { buildShotScene, SHOT_BLURBS } from './shots.js';

const canvas = document.getElementById('reactor');
const context = canvas.getContext('2d', { alpha: false });
const status = document.getElementById('status');

/** The current letterbox: the scale the 1280x720 scene is drawn at and where it sits. */
const viewport = { scale: 1, offsetX: 0, offsetY: 0, ratio: 1 };

/** Resize the backing store to the window and recompute the letterbox. */
function resizeCanvas() {
  const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
  const width = Math.max(320, globalThis.innerWidth);
  const height = Math.max(240, globalThis.innerHeight);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  viewport.ratio = ratio;
  viewport.scale = Math.min(width / VIEW.width, height / VIEW.height);
  viewport.offsetX = (width - VIEW.width * viewport.scale) / 2;
  viewport.offsetY = (height - VIEW.height * viewport.scale) / 2;
}

/** Turn a browser coordinate into a coordinate inside the 1280x720 scene. */
function toVirtual(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - viewport.offsetX) / viewport.scale,
    y: (clientY - rect.top - viewport.offsetY) / viewport.scale,
  };
}

/** Clear the letterbox and draw one frame of `game` through the view transform. */
function renderGame(game) {
  context.setTransform(viewport.ratio, 0, 0, viewport.ratio, 0, 0);
  context.fillStyle = '#04060f';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(
    viewport.scale * viewport.ratio, 0, 0, viewport.scale * viewport.ratio,
    viewport.offsetX * viewport.ratio, viewport.offsetY * viewport.ratio,
  );
  context.save();
  context.beginPath();
  context.rect(0, 0, VIEW.width, VIEW.height);
  context.clip();
  drawFrame(context, game);
  context.restore();
}

/** Keep the screen-reader status line in step with the phase, for players who cannot see the tube. */
function describeState(game) {
  if (game.phase === PHASE.title) return 'Stage select. Click a stage to begin.';
  if (game.phase === PHASE.cleared) return `Stage clear. ${game.summary === null ? '' : `${game.summary.stars} stars.`}`;
  if (game.phase === PHASE.breached) return `Reactor breach. Final score ${game.run.score}.`;
  return `Stage ${game.stage.name}. Score ${game.run.score}. ${game.run.streak > 1 ? `Combo ${game.run.streak}.` : ''}`;
}

/** The live game: input, audio and a clamped variable-step loop. */
function startLiveGame() {
  const game = createGame((Date.now() & 0xffff) || 7);
  game.sound = createAuroraSynth();
  attachInput(canvas, game, toVirtual);
  let last = performance.now();
  let announced = '';
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (game.phase !== PHASE.paused) updateGame(game, dt);
    renderGame(game);
    const line = describeState(game);
    if (line !== announced) {
      announced = line;
      status.textContent = line;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return game;
}

/** A frozen capture frame for `?shot=<scene>`. */
function startCaptureFrame(sceneName) {
  const query = new URLSearchParams(globalThis.location.search);
  const seed = Number.parseInt(query.get('seed') ?? '2026', 10);
  const game = buildShotScene(sceneName, Number.isFinite(seed) ? seed : 2026);
  renderGame(game);
  requestAnimationFrame(() => {
    renderGame(game);
    globalThis.prismPopReady = true;
  });
  status.textContent = `Capture: ${SHOT_BLURBS[sceneName] ?? sceneName}`;
  return game;
}

resizeCanvas();
globalThis.addEventListener('resize', () => {
  resizeCanvas();
  if (globalThis.prismPopGame !== undefined && globalThis.prismPopReady === true) renderGame(globalThis.prismPopGame);
});

const requestedShot = new URLSearchParams(globalThis.location.search).get('shot');
globalThis.prismPopGame = requestedShot === null ? startLiveGame() : startCaptureFrame(requestedShot);

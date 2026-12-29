// WEB-AC entry point. Integration team (B10) wires the full Game here.
import { Game } from './core/game.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
const boot = document.getElementById('boot');

try {
  const game = new Game(canvas, uiRoot);
  window.__webac = game;
  await game.start();
  boot?.remove();
} catch (err) {
  console.error(err);
  if (boot) {
    boot.querySelector('.sub').textContent = 'Failed to start — see console';
  }
}

/**
 * Filament Heliostat - Entry Point
 */
import { UIManager } from './ui.js';
import { Game, GAME_STATES } from './game.js';
import { LEVELS } from './levels.js';

export const GAME_VERSION = '0.12.0';
export const GAME_TITLE = 'Filament Heliostat';

export function initApp() {
  const ui = new UIManager();
  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas, ui);

  ui.renderLevelGrid(null, LEVELS);
  ui.showScreen('menu');
  game.startLoop();

  ui.on('startGame', () => {
    game.loadLevel(1, false);
    ui.showScreen('game');
    game.setState(GAME_STATES.PLAYING);
    game.renderFrame();
  });

  ui.on('openLevels', () => {
    ui.renderLevelGrid(null, LEVELS);
    ui.showScreen('levels');
    game.setState(GAME_STATES.LEVEL_SELECT);
  });

  ui.on('selectLevel', (levelId) => {
    game.loadLevel(levelId, false);
    ui.showScreen('game');
    game.setState(GAME_STATES.PLAYING);
    game.renderFrame();
    ui.showToast(`Level ${levelId}: ${game.currentLevel.name}`, 'info', 1800);
  });

  ui.on('mainMenu', () => {
    ui.showScreen('menu');
    game.setState(GAME_STATES.MENU);
  });

  const bindBtn = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };
  bindBtn('btn-restart', () => game.restartLevel());
  bindBtn('btn-clear-trace', () => game.clearTrace());
  bindBtn('btn-pause', () => game.togglePause());

  return { title: GAME_TITLE, version: GAME_VERSION, ui, game };
}

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

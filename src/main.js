/**
 * Filament Heliostat - Entry Point
 */
import { UIManager } from './ui.js';
import { Game, GAME_STATES } from './game.js';

export const GAME_VERSION = '0.3.0';
export const GAME_TITLE = 'Filament Heliostat';

export function initApp() {
  const ui = new UIManager();
  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas, ui);

  ui.renderLevelGrid();
  ui.showScreen('menu');
  game.startLoop();

  ui.on('startGame', () => {
    ui.showScreen('game');
    game.setState(GAME_STATES.PLAYING);
    game.renderFrame();
  });

  ui.on('openLevels', () => {
    ui.renderLevelGrid();
    ui.showScreen('levels');
    game.setState(GAME_STATES.LEVEL_SELECT);
  });

  ui.on('selectLevel', (levelId) => {
    ui.showScreen('game');
    game.setState(GAME_STATES.PLAYING);
    ui.showToast(`Vault Level ${levelId} loaded`, 'info');
  });

  ui.on('mainMenu', () => {
    ui.showScreen('menu');
    game.setState(GAME_STATES.MENU);
  });

  return { title: GAME_TITLE, version: GAME_VERSION, ui, game };
}

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

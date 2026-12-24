/**
 * Filament Heliostat - Entry Point
 */
import { UIManager } from './ui.js';

export const GAME_VERSION = '0.2.0';
export const GAME_TITLE = 'Filament Heliostat';

export function initApp() {
  const ui = new UIManager();
  ui.renderLevelGrid();
  ui.showScreen('menu');

  ui.on('startGame', () => {
    ui.showScreen('game');
    ui.showToast('Cryogenic arena initializing...', 'info');
  });

  ui.on('openLevels', () => {
    ui.renderLevelGrid();
    ui.showScreen('levels');
  });

  ui.on('selectLevel', (levelId) => {
    ui.showScreen('game');
    ui.showToast(`Selected Level ${levelId}`, 'info');
  });

  ui.on('mainMenu', () => {
    ui.showScreen('menu');
  });

  return { title: GAME_TITLE, version: GAME_VERSION, ui };
}

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

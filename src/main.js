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
  const goToMenu = () => {
    ui.hideAllModals();
    ui.showScreen('menu');
    game.setState(GAME_STATES.MENU);
  };
  const goToLevels = () => {
    ui.hideAllModals();
    ui.renderLevelGrid(null, LEVELS);
    ui.showScreen('levels');
    game.setState(GAME_STATES.LEVEL_SELECT);
  };

  bindBtn('btn-restart', () => game.restartLevel());
  bindBtn('btn-clear-trace', () => game.clearTrace());
  bindBtn('btn-pause', () => game.togglePause());
  bindBtn('btn-resume-game', () => game.togglePause());
  bindBtn('btn-pause-restart', () => game.restartLevel());
  bindBtn('btn-pause-levels', goToLevels);
  bindBtn('btn-pause-menu', goToMenu);
  bindBtn('btn-next-level', () => {
    ui.hideAllModals();
    const nextId = Math.min(6, game.currentLevelId + 1);
    game.loadLevel(nextId, false);
    game.setState(GAME_STATES.PLAYING);
  });
  bindBtn('btn-complete-replay', () => game.restartLevel());
  bindBtn('btn-complete-levels', goToLevels);
  bindBtn('btn-gameover-retry', () => game.restartLevel());
  bindBtn('btn-gameover-levels', goToLevels);
  bindBtn('btn-gameover-menu', goToMenu);
  bindBtn('btn-victory-replay', () => {
    ui.hideAllModals();
    game.totalScore = 0;
    game.totalEnergyUsed = 0;
    game.loadLevel(1, false);
    game.setState(GAME_STATES.PLAYING);
  });
  bindBtn('btn-victory-levels', goToLevels);
  bindBtn('btn-victory-menu', goToMenu);

  const soundBtn = document.getElementById('btn-sound-toggle');
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      const next = !game.audio.enabled;
      game.audio.setEnabled(next);
      soundBtn.textContent = `Sound: ${next ? 'ON' : 'OFF'}`;
    });
  }

  return { title: GAME_TITLE, version: GAME_VERSION, ui, game };
}

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

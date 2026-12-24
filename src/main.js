/**
 * Filament Heliostat - Entry Point
 */
import { UIManager } from './ui.js';
import { Game, GAME_STATES } from './game.js';
import { LEVELS } from './levels.js';
import { StorageManager } from './storage.js';

export const GAME_VERSION = '0.18.0';
export const GAME_TITLE = 'Filament Heliostat';

export function initApp() {
  const storage = new StorageManager();
  const ui = new UIManager();
  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas, ui);

  const applySettings = (settings) => {
    game.audio.setEnabled(settings.sound);
    game.renderer.setAnimationsEnabled(settings.animations);
    const soundBtn = document.getElementById('btn-sound-toggle');
    if (soundBtn) soundBtn.textContent = `Sound: ${settings.sound ? 'ON' : 'OFF'}`;
    const touchEl = document.getElementById('touch-controls');
    if (touchEl) touchEl.classList.toggle('hidden', !settings.showTouchControls);
    const sSound = document.getElementById('setting-sound');
    const sAnim = document.getElementById('setting-animations');
    const sTouch = document.getElementById('setting-touch');
    if (sSound) sSound.checked = Boolean(settings.sound);
    if (sAnim) sAnim.checked = Boolean(settings.animations);
    if (sTouch) sTouch.checked = Boolean(settings.showTouchControls);
  };

  applySettings(storage.data.settings);
  game.totalScore = storage.getTotalScore();
  const hudScoreEl = document.getElementById('hud-score');
  if (hudScoreEl) hudScoreEl.textContent = game.totalScore.toLocaleString();

  game.onProgressCallback = (payload) => {
    storage.recordLevelCompletion(payload);
    ui.renderLevelGrid(storage.data, LEVELS);
  };
  game.getTotalStarsCallback = () => storage.getTotalStars();

  ui.renderLevelGrid(storage.data, LEVELS);
  ui.showScreen('menu');
  game.startLoop();

  ui.on('startGame', () => {
    game.audio.unlock();
    if (storage.data.settings.sound) game.audio.startAmbient();
    const startId = Math.min(6, storage.data.unlockedLevel || 1);
    game.loadLevel(startId, false);
    ui.showScreen('game');
    game.setState(GAME_STATES.PLAYING);
    game.renderFrame();
  });

  ui.on('openLevels', () => {
    ui.renderLevelGrid(storage.data, LEVELS);
    ui.showScreen('levels');
    game.setState(GAME_STATES.LEVEL_SELECT);
  });

  ui.on('selectLevel', (levelId) => {
    game.audio.unlock();
    if (storage.data.settings.sound) game.audio.startAmbient();
    game.loadLevel(levelId, false);
    ui.showScreen('game');
    game.setState(GAME_STATES.PLAYING);
    game.renderFrame();
    ui.showToast(`Level ${levelId}: ${game.currentLevel.name}`, 'info', 1800);
  });

  ui.on('mainMenu', () => {
    ui.hideAllModals();
    ui.renderLevelGrid(storage.data, LEVELS);
    ui.showScreen('menu');
    game.setState(GAME_STATES.MENU);
  });

  const bindBtn = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };
  const goToMenu = () => {
    ui.hideAllModals();
    ui.renderLevelGrid(storage.data, LEVELS);
    ui.showScreen('menu');
    game.setState(GAME_STATES.MENU);
  };
  const goToLevels = () => {
    ui.hideAllModals();
    ui.renderLevelGrid(storage.data, LEVELS);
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
    game.loadLevel(1, false);
    game.setState(GAME_STATES.PLAYING);
  });
  bindBtn('btn-victory-levels', goToLevels);
  bindBtn('btn-victory-menu', goToMenu);

  const soundBtn = document.getElementById('btn-sound-toggle');
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      game.audio.unlock();
      const next = !storage.data.settings.sound;
      const updated = storage.updateSettings({ sound: next });
      applySettings(updated);
    });
  }

  const sSound = document.getElementById('setting-sound');
  if (sSound) {
    sSound.addEventListener('change', () => applySettings(storage.updateSettings({ sound: sSound.checked })));
  }
  const sAnim = document.getElementById('setting-animations');
  if (sAnim) {
    sAnim.addEventListener('change', () => applySettings(storage.updateSettings({ animations: sAnim.checked })));
  }
  const sTouch = document.getElementById('setting-touch');
  if (sTouch) {
    sTouch.addEventListener('change', () => applySettings(storage.updateSettings({ showTouchControls: sTouch.checked })));
  }

  const resetBtn = document.getElementById('btn-reset-progress');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      const ok = window.confirm('Reset all unlocked levels, best scores, and star ratings? This cannot be undone.');
      if (!ok) return;
      storage.resetProgress();
      game.totalScore = 0;
      game.totalEnergyUsed = 0;
      if (hudScoreEl) hudScoreEl.textContent = '0';
      ui.renderLevelGrid(storage.data, LEVELS);
      ui.showToast('Saved progress reset.', 'info', 2000);
    });
  }

  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = btn.dataset.dir;
      if (dir === 'up') game.attemptMove(0, -1);
      else if (dir === 'down') game.attemptMove(0, 1);
      else if (dir === 'left') game.attemptMove(-1, 0);
      else if (dir === 'right') game.attemptMove(1, 0);
    });
  });
  bindBtn('btn-touch-switch', () => game.interactNearbySwitch());
  bindBtn('btn-touch-anchor', () => game.toggleAnchor());

  return { title: GAME_TITLE, version: GAME_VERSION, ui, game, storage };
}

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

/**
 * Filament Heliostat - Entry Point
 * Initializes the cryogenic puzzle application.
 */

export const GAME_VERSION = '0.1.0';
export const GAME_TITLE = 'Filament Heliostat';

export function initApp() {
  const appRoot = document.getElementById('app');
  if (!appRoot) {
    throw new Error('Application root element #app not found.');
  }
  appRoot.dataset.game = GAME_TITLE;
  appRoot.dataset.version = GAME_VERSION;
  return { title: GAME_TITLE, version: GAME_VERSION };
}

window.addEventListener('DOMContentLoaded', () => {
  initApp();
});

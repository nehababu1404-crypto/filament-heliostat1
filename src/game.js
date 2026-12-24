/**
 * Core Game Loop and State Controller for Filament Heliostat.
 */
import { Renderer } from './renderer.js';

export const GAME_STATES = {
  MENU: 'menu',
  LEVEL_SELECT: 'levels',
  PLAYING: 'playing',
  PAUSED: 'paused',
  LEVEL_COMPLETE: 'level_complete',
  GAME_OVER: 'game_over',
  VICTORY: 'victory',
};

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.renderer = new Renderer(canvas);
    this.state = GAME_STATES.MENU;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.gridWidth = 6;
    this.gridHeight = 6;

    this.boundLoop = (ts) => this.loop(ts);
    window.addEventListener('resize', () => {
      if (this.state === GAME_STATES.PLAYING || this.state === GAME_STATES.PAUSED) {
        this.renderFrame();
      }
    });
  }

  startLoop() {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.boundLoop);
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  loop(timestamp) {
    const rawDt = (timestamp - this.lastFrameTime) / 1000;
    this.lastFrameTime = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    this.update(dt);
    this.renderFrame();

    this.rafId = requestAnimationFrame(this.boundLoop);
  }

  update(dt) {
    this.renderer.updateEffects(dt);
  }

  renderFrame() {
    this.renderer.render((ctx, renderer) => {
      // Placeholder preview grid lines until GridEngine is wired in Commit 04
      const { originX, originY, cellSize, gridWidth, gridHeight } = renderer.layout;
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 229, 255, 0.24)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= gridWidth; x++) {
        ctx.beginPath();
        ctx.moveTo(originX + x * cellSize, originY);
        ctx.lineTo(originX + x * cellSize, originY + gridHeight * cellSize);
        ctx.stroke();
      }
      for (let y = 0; y <= gridHeight; y++) {
        ctx.beginPath();
        ctx.moveTo(originX, originY + y * cellSize);
        ctx.lineTo(originX + gridWidth * cellSize, originY + y * cellSize);
        ctx.stroke();
      }
      ctx.restore();
    }, this.gridWidth, this.gridHeight);
  }

  setState(nextState) {
    this.state = nextState;
  }
}

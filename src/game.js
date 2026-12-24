/**
 * Core Game Loop and State Controller for Filament Heliostat.
 */
import { Renderer } from './renderer.js';
import { GridEngine } from './grid.js';
import { CollisionSystem } from './collision.js';
import { PlayerWheel } from './player.js';
import { BoundaryTracer, TerritoryManager, computeEnclosedTerritory } from './territory.js';
import { ValveNetwork, FractureSystem } from './obstacles.js';
import { SwitchSystem } from './switches.js';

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
    this.grid = new GridEngine(6, 6, {
      blockedCells: [
        { cx: 5, cy: 0 },
        { cx: 0, cy: 5 },
      ],
    });
    this.collision = new CollisionSystem(this.grid);
    this.switches = new SwitchSystem([], []);
    this.collision.setDynamicBarrierCheck((ax, ay, bx, by) =>
      this.switches.isBarrierEdgeBlocked(ax, ay, bx, by)
    );
    this.player = new PlayerWheel(1, 1);
    this.tracer = new BoundaryTracer();
    this.tracer.startAt(1, 1);
    this.territory = new TerritoryManager([{ id: 'A', label: 'Primary Core', targetArea: 9, requiredValves: 1 }]);
    this.valves = new ValveNetwork([{ id: 'V1', cx: 2, cy: 2 }]);
    this.fractures = new FractureSystem([]);
    this.collision.setFractureCheck((x, y) => this.fractures.isFracture(x, y));
    this.fracturePenaltyCost = 5;
    this.fractureHits = 0;
    this.energy = 28;
    this.maxEnergy = 28;
    this.inputLocked = false;
    this.lastMoveTime = 0;

    this.boundLoop = (ts) => this.loop(ts);
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    window.addEventListener('keydown', this.boundKeyDown);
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
    if (this.state === GAME_STATES.PLAYING) {
      if (this.player) this.player.update(dt);
      if (this.territory) this.territory.update(dt);
      if (this.valves) this.valves.update(dt);
      if (this.switches) this.switches.update(dt);
      if (this.fractures) this.fractures.update(dt);
    }
  }

  handleKeyDown(e) {
    if (this.state !== GAME_STATES.PLAYING) return;
    if (e.repeat) return;

    const dirMap = {
      ArrowUp: [0, -1],
      KeyW: [0, -1],
      ArrowDown: [0, 1],
      KeyS: [0, 1],
      ArrowLeft: [-1, 0],
      KeyA: [-1, 0],
      ArrowRight: [1, 0],
      KeyD: [1, 0],
    };

    const delta = dirMap[e.code];
    if (delta) {
      e.preventDefault();
      this.attemptMove(delta[0], delta[1]);
      return;
    }

    if (e.code === 'KeyE') {
      e.preventDefault();
      this.interactNearbySwitch();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      const sw = this.switches ? this.switches.findNearbySwitch(this.player.x, this.player.y, 0) : null;
      if (sw) {
        this.interactSwitch(sw.id);
      } else {
        this.toggleAnchor();
      }
    }
  }

  interactNearbySwitch() {
    if (!this.switches || this.state !== GAME_STATES.PLAYING) return false;
    const sw = this.switches.findNearbySwitch(this.player.x, this.player.y, 1);
    if (!sw) {
      if (this.ui) this.ui.showToast('Move next to a switch to toggle it.', 'info', 1400);
      return false;
    }
    return this.interactSwitch(sw.id);
  }

  interactSwitch(switchId) {
    if (!this.switches || this.state !== GAME_STATES.PLAYING) return false;
    const res = this.switches.toggleSwitch(switchId);
    if (!res.ok) {
      this.player.triggerInvalidFeedback();
      if (this.ui) this.ui.showToast(res.reason, res.locked ? 'warning' : 'error', 1800);
      return false;
    }
    const sp = this.renderer.vertexToScreen(res.switchObj.x, res.switchObj.y);
    this.renderer.spawnBurst(sp.x, sp.y, res.switchObj.active ? '#34f5b5' : '#ffbe4f', 12);
    if (this.ui) {
      this.ui.showToast(
        `Switch ${res.switchObj.id} ${res.switchObj.active ? 'ENGAGED — barrier opened' : 'RESET — barrier closed'}`,
        'info',
        1600
      );
    }
    return true;
  }

  toggleAnchor() {
    if (this.player.tracing) {
      this.player.tracing = false;
      this.tracer.clear();
      if (this.ui) this.ui.showToast('Reposition Mode — move freely, press Space to trace', 'info', 1800);
    } else {
      this.player.tracing = true;
      this.tracer.startAt(this.player.x, this.player.y);
      if (this.ui) this.ui.showToast('Anchor dropped — trace a closed loop!', 'info', 1600);
    }
  }

  clearTrace() {
    if (this.player.tracing) {
      this.tracer.startAt(this.player.x, this.player.y);
      if (this.ui) this.ui.showToast('Active trace cleared', 'info', 1200);
    }
  }

  attemptMove(dx, dy) {
    if (this.state !== GAME_STATES.PLAYING || this.inputLocked) return false;
    const now = performance.now();
    if (now - this.lastMoveTime < 75) return false;
    this.lastMoveTime = now;

    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    const check = this.collision.validateMove(this.player.x, this.player.y, nx, ny);
    if (!check.valid) {
      this.player.triggerInvalidFeedback();
      if (this.ui) this.ui.showToast(check.reason || 'Invalid move', 'error', 1400);
      return false;
    }

    if (check.isFracture) {
      this.fractures.triggerAt(nx, ny);
      this.fractureHits += 1;
      this.energy = Math.max(0, this.energy - this.fracturePenaltyCost);
      this.player.triggerInvalidFeedback();
      this.renderer.triggerFlash('rgba(255, 79, 115, 0.35)', 0.5);
      const fp = this.renderer.vertexToScreen(nx, ny);
      this.renderer.spawnBurst(fp.x, fp.y, '#ff4f73', 18);
      if (this.player.tracing) {
        this.tracer.startAt(this.player.x, this.player.y);
      }
      if (this.ui) {
        this.ui.showToast(`FRACTURE HAZARD! -${this.fracturePenaltyCost} energy & trace reset`, 'error', 2200);
      }
      this.syncHudEnergy();
      return false;
    }

    if (this.player.tracing) {
      const traceResult = this.tracer.stepTo(nx, ny);
      if (traceResult.status === 'invalid') {
        this.player.triggerInvalidFeedback();
        if (this.ui) this.ui.showToast(traceResult.reason, 'error', 1400);
        return false;
      }
      this.player.moveTo(nx, ny);
      if (traceResult.status === 'closed') {
        this.onLoopClosed(traceResult.loop);
      }
      return true;
    }

    this.player.moveTo(nx, ny);
    return true;
  }

  onLoopClosed(loop) {
    const enclosed = computeEnclosedTerritory(loop, this.grid.width, this.grid.height);
    const matchingValves = this.valves ? this.valves.getValvesInCells(enclosed.cellKeys) : [];
    const evalRes = this.territory.evaluateLoop(loop, this.grid, matchingValves.length);
    if (evalRes.ok) {
      const activated = this.valves ? this.valves.activateInCells(evalRes.cellKeys) : [];
      for (const v of activated) {
        const vp = this.renderer.cellCenterToScreen(v.cx, v.cy);
        this.renderer.spawnBurst(vp.x, vp.y, '#34f5b5', 16);
      }
      if (this.ui) {
        this.ui.showToast(
          `Territory locked: ${evalRes.area} cells (+${activated.length} valve${activated.length === 1 ? '' : 's'})!`,
          'success',
          2200
        );
      }
      const p = this.renderer.vertexToScreen(this.player.x, this.player.y);
      this.renderer.spawnBurst(p.x, p.y, '#48e5ff', 18);
    } else {
      this.player.triggerInvalidFeedback();
      if (this.ui) this.ui.showToast(evalRes.reason, 'error', 2200);
    }
    this.syncHudArea();
    this.tracer.startAt(this.player.x, this.player.y);
  }

  syncHudArea() {
    const targetEl = document.getElementById('side-target-area');
    const curEl = document.getElementById('side-current-area');
    const valveEl = document.getElementById('side-valves');
    if (targetEl && this.territory) {
      const rem = this.territory.getRemainingTargets();
      targetEl.textContent = rem.length > 0 ? rem.map((t) => `${t.targetArea}`).join(' / ') + ' cells' : 'DONE';
    }
    if (curEl && this.territory) {
      curEl.textContent = `${this.territory.lastArea} cells`;
    }
    if (valveEl && this.valves) {
      valveEl.textContent = `${this.valves.getActivatedCount()} / ${this.valves.getTotalCount()}`;
    }
  }

  syncHudEnergy() {
    const el = document.getElementById('hud-energy');
    if (el) {
      el.textContent = String(this.energy);
    }
  }

  renderFrame() {
    this.renderer.render((ctx, renderer) => {
      if (this.grid) {
        this.grid.render(ctx, renderer);
      }
      if (this.territory) {
        this.territory.render(ctx, renderer);
      }
      if (this.valves) {
        this.valves.render(ctx, renderer);
      }
      if (this.fractures) {
        this.fractures.render(ctx, renderer);
      }
      if (this.switches) {
        this.switches.render(ctx, renderer);
      }
      if (this.tracer) {
        this.tracer.render(ctx, renderer);
      }
      if (this.player) {
        this.player.render(ctx, renderer);
      }
    }, this.grid.width, this.grid.height);
  }

  setState(nextState) {
    this.state = nextState;
  }
}

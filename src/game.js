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
import { EMPSystem } from './emp.js';
import { getLevelById } from './levels.js';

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
    this.emp = new EMPSystem(null);
    this.fracturePenaltyCost = 5;
    this.fractureHits = 0;
    this.energy = 28;
    this.maxEnergy = 28;
    this.inputLocked = false;
    this.lastMoveTime = 0;

    this.currentLevel = null;
    this.currentLevelId = 1;
    this.restartsInLevel = 0;
    this.loadLevel(1, false);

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
      if (this.emp && this.emp.enabled) {
        const events = this.emp.update(dt, this.switches);
        this.handleEmpEvents(events);
        this.syncHudEmp();
      }
      this.syncHudSwitches();
    }
  }

  handleEmpEvents(events) {
    for (const ev of events) {
      if (ev.type === 'warning') {
        const msg = ev.switchId
          ? `EMP WARNING! ${ev.switchId} will lock soon.`
          : 'EMP WARNING! Pulse incoming.';
        if (this.ui) this.ui.showToast(msg, 'warning', 2000);
      } else if (ev.type === 'pulse') {
        this.renderer.triggerFlash('rgba(157, 107, 255, 0.35)', 0.45);
        const msg = ev.switchId
          ? `EMP PULSE! Switch ${ev.switchId} locked for ${ev.duration}s.`
          : 'EMP PULSE! No switch engaged.';
        if (this.ui) this.ui.showToast(msg, 'warning', 2400);
      } else if (ev.type === 'unlock') {
        if (this.ui) this.ui.showToast(`Switch ${ev.switchId} restored!`, 'success', 1600);
      }
    }
  }

  syncHudEmp() {
    const card = document.getElementById('side-emp-card');
    if (!card || !this.emp) return;
    const snap = this.emp.getHudSnapshot();
    card.classList.toggle('hidden', !snap.enabled);
    if (!snap.enabled) return;
    card.classList.toggle('warning', snap.mode === 'warning');
    card.classList.toggle('locked', snap.mode === 'locked');
    const timerEl = document.getElementById('side-emp-timer');
    const fillEl = document.getElementById('side-emp-fill');
    const statusEl = document.getElementById('side-emp-status');
    if (timerEl) timerEl.textContent = snap.text;
    if (fillEl) fillEl.style.width = `${Math.max(0, Math.min(100, snap.progress))}%`;
    if (statusEl) statusEl.textContent = snap.status;
  }

  syncHudSwitches() {
    const card = document.getElementById('side-switches-card');
    const list = document.getElementById('side-switches-list');
    if (!card || !list || !this.switches) return;
    const summaries = this.switches.getSwitchSummaries();
    card.classList.toggle('hidden', summaries.length === 0);
    if (summaries.length === 0) return;

    const sig = summaries
      .map((s) => `${s.id}:${s.locked ? Math.ceil(s.lockTimer) : s.active ? 'O' : 'C'}`)
      .join('|');
    if (this._lastSwitchSig === sig) return;
    this._lastSwitchSig = sig;

    list.innerHTML = summaries
      .map((s) => {
        const stateLabel = s.locked ? `LOCK ${Math.ceil(s.lockTimer)}s` : s.active ? 'OPEN' : 'CLOSED';
        const cls = s.locked ? 'sw-locked' : s.active ? 'sw-active' : 'sw-idle';
        return `<span class="sw-pill ${cls}">${s.id}: ${stateLabel}</span>`;
      })
      .join('');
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

    if (e.code === 'KeyR') {
      e.preventDefault();
      this.restartLevel();
      return;
    }

    if (e.code === 'Escape') {
      e.preventDefault();
      this.togglePause();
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
    this.consumeEnergy(1);
    const sp = this.renderer.vertexToScreen(res.switchObj.x, res.switchObj.y);
    this.renderer.spawnBurst(sp.x, sp.y, res.switchObj.active ? '#34f5b5' : '#ffbe4f', 12);
    if (this.ui) {
      this.ui.showToast(
        `Switch ${res.switchObj.id} ${res.switchObj.active ? 'ENGAGED — barrier opened' : 'RESET — barrier closed'}`,
        'info',
        1600
      );
    }
    this.checkEnergyDepletion();
    return true;
  }

  togglePause() {
    if (this.state === GAME_STATES.PLAYING) {
      this.setState(GAME_STATES.PAUSED);
      if (this.ui) this.ui.showToast('PAUSED — press Esc or Resume to continue', 'info', 2500);
    } else if (this.state === GAME_STATES.PAUSED) {
      this.setState(GAME_STATES.PLAYING);
      if (this.ui) this.ui.showToast('Resumed', 'info', 1000);
    }
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) {
      pauseBtn.textContent = this.state === GAME_STATES.PAUSED ? 'Resume (Esc)' : 'Pause (Esc)';
    }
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
    const modeEl = document.getElementById('side-mode');
    if (modeEl) modeEl.textContent = this.player.tracing ? 'Tracing' : 'Reposition';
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
      let msg = check.reason || 'Invalid move';
      if (this.switches) {
        const ctrl = this.switches.getControllingSwitchForEdge(this.player.x, this.player.y, nx, ny);
        if (ctrl) {
          msg = ctrl.locked
            ? `Barrier locked! Wait for ${ctrl.id} EMP recovery (${ctrl.lockTimer.toFixed(1)}s).`
            : `Barrier closed! Toggle Switch ${ctrl.id} first.`;
        }
      }
      if (this.ui) this.ui.showToast(msg, 'error', 1800);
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
      this.checkEnergyDepletion();
      return false;
    }

    if (this.energy <= 0) {
      this.triggerGameOver('Energy depleted! Restart to try a more efficient route.');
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
      if (traceResult.status !== 'undone') {
        this.consumeEnergy(1);
      }
      this.updateTutorialHint();
      if (traceResult.status === 'closed') {
        this.onLoopClosed(traceResult.loop);
      } else {
        this.checkEnergyDepletion();
      }
      return true;
    }

    this.player.moveTo(nx, ny);
    this.consumeEnergy(1);
    this.checkEnergyDepletion();
    return true;
  }

  consumeEnergy(amount) {
    this.energy = Math.max(0, this.energy - amount);
    this.syncHudEnergy();
  }

  checkEnergyDepletion() {
    if (this.energy <= 0 && !this.isLevelObjectiveComplete()) {
      this.triggerGameOver('Energy exhausted! Plan a shorter boundary route.');
    }
  }

  isLevelObjectiveComplete() {
    const regionsDone = this.territory.allCompleted();
    const valvesDone = this.valves.allActivated();
    return regionsDone && valvesDone;
  }

  triggerGameOver(message) {
    this.setState(GAME_STATES.GAME_OVER);
    this.renderer.triggerFlash('rgba(255, 79, 115, 0.35)', 0.45);
    if (this.ui) this.ui.showToast(message, 'error', 3600);
  }

  updateTutorialHint() {
    const lvl = this.currentLevel;
    if (!lvl || !Array.isArray(lvl.tutorialSteps)) return;
    const hintEl = document.getElementById('side-hint-text');
    if (!hintEl) return;
    const len = this.tracer.getLength();
    if (len <= 1) hintEl.textContent = lvl.tutorialSteps[0];
    else if (len <= 5) hintEl.textContent = lvl.tutorialSteps[1];
    else if (len <= 10) hintEl.textContent = lvl.tutorialSteps[2];
    else hintEl.textContent = lvl.tutorialSteps[4];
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
          `Region ${evalRes.target.id} locked: ${evalRes.area} cells (+${activated.length} valve${activated.length === 1 ? '' : 's'})!`,
          'success',
          2200
        );
      }
      const p = this.renderer.vertexToScreen(this.player.x, this.player.y);
      this.renderer.spawnBurst(p.x, p.y, '#48e5ff', 18);
      this.syncHudArea();
      this.tracer.startAt(this.player.x, this.player.y);
      if (this.isLevelObjectiveComplete()) {
        this.onLevelCompleted();
      }
      return;
    } else {
      this.player.triggerInvalidFeedback();
      if (this.ui) this.ui.showToast(evalRes.reason, 'error', 2200);
    }
    this.syncHudArea();
    this.tracer.startAt(this.player.x, this.player.y);
  }

  onLevelCompleted() {
    this.setState(GAME_STATES.LEVEL_COMPLETE);
    this.renderer.triggerFlash('rgba(52, 245, 181, 0.35)', 0.4);
    if (this.ui) {
      this.ui.showToast(`LEVEL ${this.currentLevelId} COMPLETE!`, 'success', 3200);
    }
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

  renderGuideOverlay(ctx, renderer) {
    const guide = this.currentLevel?.guideRect;
    if (!guide || this.territory.allCompleted()) return;
    const { originX, originY, cellSize } = renderer.layout;
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 245, 181, 0.45)';
    ctx.fillStyle = 'rgba(52, 245, 181, 0.06)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    const gx = originX + guide.x * cellSize;
    const gy = originY + guide.y * cellSize;
    const gw = guide.w * cellSize;
    const gh = guide.h * cellSize;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);
    ctx.setLineDash([]);
    ctx.font = `700 ${Math.max(10, Math.floor(cellSize * 0.2))}px monospace`;
    ctx.fillStyle = 'rgba(130, 255, 212, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(guide.label, gx + gw / 2, gy - 8);
    ctx.restore();
  }

  renderFrame() {
    this.renderer.render((ctx, renderer) => {
      if (this.grid) {
        this.grid.render(ctx, renderer);
      }
      this.renderGuideOverlay(ctx, renderer);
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
      if (this.emp) {
        this.emp.renderOverlay(ctx, renderer);
      }
    }, this.grid.width, this.grid.height);
  }

  loadLevel(levelId, isRestart = false) {
    const level = getLevelById(levelId);
    if (!level) return false;

    this.currentLevel = level;
    this.currentLevelId = level.id;
    this.gridWidth = level.gridSize;
    this.gridHeight = level.gridSize;

    this.grid = new GridEngine(level.gridSize, level.gridSize, {
      blockedCells: level.blockedCells,
      staticBarriers: level.staticBarriers,
    });
    this.collision.setGrid(this.grid);
    this.switches.reset(level.switches, level.barriers);
    this.valves.reset(level.valves);
    this.fractures.reset(level.fractures);
    this.territory.reset(level.targets);
    this.emp.configure(level.emp);

    this.player.reset(level.start.x, level.start.y, true);
    this.tracer.startAt(level.start.x, level.start.y);

    this.maxEnergy = level.energy;
    this.energy = level.energy;
    this.fracturePenaltyCost = level.fracturePenalty ?? 5;
    this.fractureHits = 0;
    if (!isRestart) this.restartsInLevel = 0;

    this.syncAllHud();
    return true;
  }

  restartLevel() {
    this.restartsInLevel += 1;
    this.loadLevel(this.currentLevelId, true);
    this.setState(GAME_STATES.PLAYING);
    if (this.ui) this.ui.showToast(`Level ${this.currentLevelId} restarted`, 'info', 1400);
  }

  syncAllHud() {
    const lvl = this.currentLevel;
    const badge = document.getElementById('hud-level-badge');
    const objEl = document.getElementById('side-objective');
    const hintEl = document.getElementById('side-hint-text');
    const modeEl = document.getElementById('side-mode');
    if (badge && lvl) badge.textContent = `L${lvl.id} · ${lvl.name}`;
    if (objEl && lvl) objEl.textContent = lvl.objectiveText;
    if (hintEl && lvl) hintEl.textContent = lvl.hint;
    if (modeEl && this.player) modeEl.textContent = this.player.tracing ? 'Tracing' : 'Reposition';
    this.syncHudEnergy();
    this.syncHudArea();
    this.syncHudEmp();
    this._lastSwitchSig = '';
    this.syncHudSwitches();
  }

  setState(nextState) {
    this.state = nextState;
  }
}

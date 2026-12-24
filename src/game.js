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
import { calculateLevelScore, getOverallRating } from './scoring.js';
import { AudioEngine } from './audio.js';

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
    this.audio = new AudioEngine();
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
    this.totalScore = 0;
    this.totalEnergyUsed = 0;
    this.onProgressCallback = null;
    this.getTotalStarsCallback = null;
    this.loadLevel(1, false);

    this.boundLoop = (ts) => this.loop(ts);
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundCanvasClick = (e) => this.handleCanvasPointer(e);
    window.addEventListener('keydown', this.boundKeyDown);
    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', this.boundCanvasClick);
    }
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
        this.audio.playEmpWarning();
        const msg = ev.switchId
          ? `EMP WARNING! ${ev.switchId} will lock soon.`
          : 'EMP WARNING! Pulse incoming.';
        if (this.ui) this.ui.showToast(msg, 'warning', 2000);
      } else if (ev.type === 'pulse') {
        this.audio.playEmpPulse();
        this.renderer.triggerFlash('rgba(157, 107, 255, 0.35)', 0.45);
        const msg = ev.switchId
          ? `EMP PULSE! Switch ${ev.switchId} locked for ${ev.duration}s.`
          : 'EMP PULSE! No switch engaged.';
        if (this.ui) this.ui.showToast(msg, 'warning', 2400);
      } else if (ev.type === 'unlock') {
        this.audio.playSwitch(true);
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

  handleCanvasPointer(e) {
    if (this.state !== GAME_STATES.PLAYING || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const vertex = this.renderer.screenToNearestVertex(px, py, 0.48);
    if (!vertex) return;

    // Tapping a switch directly toggles it if player is standing on or adjacent to it
    if (this.switches) {
      const sw = this.switches.switches.find((s) => s.x === vertex.x && s.y === vertex.y);
      if (sw && Math.abs(sw.x - this.player.x) + Math.abs(sw.y - this.player.y) <= 1) {
        this.interactSwitch(sw.id);
        return;
      }
    }

    const dx = vertex.x - this.player.x;
    const dy = vertex.y - this.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      this.attemptMove(dx, dy);
    }
  }

  handleKeyDown(e) {
    if (e.repeat) return;

    // Allow Escape to resume while paused and R to restart from paused/game-over states
    if (e.code === 'Escape' && (this.state === GAME_STATES.PLAYING || this.state === GAME_STATES.PAUSED)) {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (
      e.code === 'KeyR' &&
      (this.state === GAME_STATES.PLAYING ||
        this.state === GAME_STATES.PAUSED ||
        this.state === GAME_STATES.GAME_OVER)
    ) {
      e.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.state !== GAME_STATES.PLAYING) return;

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
      this.audio.playInvalid();
      this.player.triggerInvalidFeedback();
      if (this.ui) this.ui.showToast(res.reason, res.locked ? 'warning' : 'error', 1800);
      return false;
    }
    this.audio.playSwitch(res.switchObj.active);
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
      if (this.ui) this.ui.showPauseModal(true);
    } else if (this.state === GAME_STATES.PAUSED) {
      this.setState(GAME_STATES.PLAYING);
      if (this.ui) this.ui.showPauseModal(false);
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
      this.audio.playInvalid();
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
      this.audio.playFracture();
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
        this.audio.playInvalid();
        this.player.triggerInvalidFeedback();
        if (this.ui) this.ui.showToast(traceResult.reason, 'error', 1400);
        return false;
      }
      this.player.moveTo(nx, ny);
      if (traceResult.status === 'undone') {
        this.audio.playUndo();
      } else {
        this.audio.playMove();
        this.consumeEnergy(1);
      }
      this.updateTutorialHint();
      if (traceResult.status === 'closed') {
        this.onLoopClosed(traceResult.loop);
      } else {
        this.checkCoreNodeState();
        this.checkEnergyDepletion();
      }
      return true;
    }

    this.player.moveTo(nx, ny);
    this.audio.playMove();
    this.consumeEnergy(1);
    this.checkCoreNodeState();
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
    if (!regionsDone || !valvesDone) return false;
    if (this.currentLevel && this.currentLevel.coreNode) {
      return this.coreReached;
    }
    return true;
  }

  checkCoreNodeState() {
    const core = this.currentLevel?.coreNode;
    if (!core) return;
    const ready = this.territory.allCompleted() && this.valves.allActivated();
    if (ready && !this.coreUnlocked) {
      this.coreUnlocked = true;
      this.player.tracing = false;
      this.tracer.clear();
      const cp = this.renderer.vertexToScreen(core.x, core.y);
      this.renderer.spawnBurst(cp.x, cp.y, '#ffbe4f', 26);
      if (this.ui) {
        this.ui.showToast('HELIOSTAT CORE UNLOCKED! Move to the glowing Core (6,6)!', 'success', 3200);
      }
      const modeEl = document.getElementById('side-mode');
      if (modeEl) modeEl.textContent = 'Reach Core';
    }
    if (this.coreUnlocked && this.player.x === core.x && this.player.y === core.y) {
      this.coreReached = true;
      this.onLevelCompleted();
    }
  }

  triggerGameOver(message) {
    this.setState(GAME_STATES.GAME_OVER);
    this.renderer.triggerFlash('rgba(255, 79, 115, 0.35)', 0.45);
    if (this.ui) {
      this.ui.showGameOverModal(message);
    }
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
      this.audio.playTerritoryComplete();
      const activated = this.valves ? this.valves.activateInCells(evalRes.cellKeys) : [];
      if (activated.length > 0) this.audio.playValveActivate();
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
      this.checkCoreNodeState();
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
    const scoreRes = calculateLevelScore({
      regionsCompleted: this.territory.targets.length,
      valvesActivated: this.valves.getActivatedCount(),
      energyRemaining: this.energy,
      maxEnergy: this.maxEnergy,
      fractureHits: this.fractureHits,
      restarts: this.restartsInLevel,
    });

    const energyUsed = Math.max(0, this.maxEnergy - this.energy);
    this.totalEnergyUsed += energyUsed;
    this.totalScore += scoreRes.total;

    const scoreEl = document.getElementById('hud-score');
    if (scoreEl) scoreEl.textContent = this.totalScore.toLocaleString();

    const totalArea = this.territory.targets.reduce((sum, t) => sum + (t.completed ? t.targetArea : 0), 0);

    if (typeof this.onProgressCallback === 'function') {
      this.onProgressCallback({
        levelId: this.currentLevelId,
        score: scoreRes.total,
        stars: scoreRes.stars,
        energyUsed,
      });
    }

    if (this.currentLevel && this.currentLevel.id === 6 && this.currentLevel.coreNode) {
      this.audio.playVictory();
      this.setState(GAME_STATES.VICTORY);
      this.renderer.triggerFlash('rgba(52, 245, 181, 0.45)', 0.55);
      const totalStars =
        typeof this.getTotalStarsCallback === 'function'
          ? this.getTotalStarsCallback()
          : scoreRes.stars;
      if (this.ui) {
        this.ui.showVictoryModal({
          totalScore: this.totalScore,
          levelsCompleted: 6,
          totalEnergyUsed: this.totalEnergyUsed,
          finalStars: scoreRes.stars,
          rating: getOverallRating(totalStars, 18),
        });
      }
      return;
    }

    this.audio.playLevelComplete();
    this.setState(GAME_STATES.LEVEL_COMPLETE);
    this.renderer.triggerFlash('rgba(52, 245, 181, 0.35)', 0.4);
    if (this.ui) {
      this.ui.showLevelCompleteModal({
        levelId: this.currentLevelId,
        levelName: this.currentLevel.name,
        stars: scoreRes.stars,
        totalArea,
        valvesActivated: this.valves.getActivatedCount(),
        totalValves: this.valves.getTotalCount(),
        energyRemaining: this.energy,
        maxEnergy: this.maxEnergy,
        fractureHits: this.fractureHits,
        score: scoreRes.total,
      });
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

  renderCoreNode(ctx, renderer) {
    const core = this.currentLevel?.coreNode;
    if (!core) return;
    const p = renderer.vertexToScreen(core.x, core.y);
    const r = Math.max(12, Math.min(22, renderer.layout.cellSize * 0.34));
    const pulse = 1 + Math.sin(renderer.time * (this.coreUnlocked ? 6 : 2.2)) * 0.14;

    ctx.save();
    ctx.translate(p.x, p.y);

    if (this.coreUnlocked) {
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.8);
      glow.addColorStop(0, 'rgba(255, 224, 130, 0.78)');
      glow.addColorStop(0.5, 'rgba(52, 245, 181, 0.35)');
      glow.addColorStop(1, 'rgba(52, 245, 181, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(renderer.time * (this.coreUnlocked ? 1.8 : 0.45));
    ctx.strokeStyle = this.coreUnlocked ? '#ffdf7e' : 'rgba(130, 175, 225, 0.5)';
    ctx.fillStyle = this.coreUnlocked ? '#2b2408' : '#0f2038';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      const rad = i % 2 === 0 ? r * pulse : r * 0.65 * pulse;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.coreUnlocked ? '#ffffff' : '#6f99c7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.font = `700 ${Math.max(9, Math.floor(renderer.layout.cellSize * 0.18))}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = this.coreUnlocked ? '#ffe596' : '#8cb1d8';
    ctx.fillText(this.coreUnlocked ? 'CORE READY' : 'CORE SEALED', p.x, p.y - r - 8);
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
      this.renderCoreNode(ctx, renderer);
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
    this.coreUnlocked = false;
    this.coreReached = false;

    this.maxEnergy = level.energy;
    this.energy = level.energy;
    this.fracturePenaltyCost = level.fracturePenalty ?? 5;
    this.fractureHits = 0;
    if (!isRestart) this.restartsInLevel = 0;

    this.renderer.triggerLevelTransition();
    this.syncAllHud();
    return true;
  }

  restartLevel() {
    this.restartsInLevel += 1;
    if (this.ui) this.ui.hideAllModals();
    this.loadLevel(this.currentLevelId, true);
    this.setState(GAME_STATES.PLAYING);
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.textContent = 'Pause (Esc)';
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

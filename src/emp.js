/**
 * Timed EMP Pulse System for Filament Heliostat.
 * Driven strictly by the main game loop delta-time (pauses cleanly when game pauses).
 * Periodically warns the player, then temporarily locks the most recently used switch.
 */

export class EMPSystem {
  constructor(config = null) {
    this.configure(config);
  }

  configure(config = null) {
    if (!config || !config.enabled) {
      this.enabled = false;
      this.interval = 0;
      this.warningWindow = 0;
      this.lockDuration = 0;
      this.timeRemaining = 0;
      this.activeLockTimer = 0;
      this.lockedSwitchId = null;
      this.warningTriggered = false;
      this.shockwaveProgress = -1;
      return;
    }

    this.enabled = true;
    this.interval = config.interval ?? 14;
    this.warningWindow = config.warningWindow ?? 4;
    this.lockDuration = config.lockDuration ?? 5;
    this.timeRemaining = this.interval;
    this.activeLockTimer = 0;
    this.lockedSwitchId = null;
    this.warningTriggered = false;
    this.shockwaveProgress = -1;
  }

  isWarningActive() {
    return this.enabled && this.timeRemaining <= this.warningWindow && this.timeRemaining > 0;
  }

  isLockActive() {
    return this.enabled && this.activeLockTimer > 0 && this.lockedSwitchId !== null;
  }

  /**
   * Advances EMP state by dt seconds.
   * Returns events array: [{ type: 'warning' | 'pulse' | 'unlock', switchId? }]
   */
  update(dt, switchSystem) {
    const events = [];
    if (!this.enabled) return events;

    if (this.shockwaveProgress >= 0) {
      this.shockwaveProgress += dt * 1.4;
      if (this.shockwaveProgress > 1) {
        this.shockwaveProgress = -1;
      }
    }

    // Track active switch lock recovery
    if (this.activeLockTimer > 0) {
      this.activeLockTimer = Math.max(0, this.activeLockTimer - dt);
      if (this.activeLockTimer === 0 && this.lockedSwitchId) {
        const unlockedId = this.lockedSwitchId;
        if (switchSystem) switchSystem.unlockSwitch(unlockedId);
        this.lockedSwitchId = null;
        events.push({ type: 'unlock', switchId: unlockedId });
      }
    }

    // Advance countdown to next EMP pulse
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.isWarningActive() && !this.warningTriggered) {
      this.warningTriggered = true;
      const target = switchSystem ? switchSystem.getLastUsedSwitch() : null;
      events.push({ type: 'warning', switchId: target ? target.id : null });
    }

    if (this.timeRemaining <= 0) {
      this.timeRemaining = this.interval;
      this.warningTriggered = false;
      this.shockwaveProgress = 0;

      const lastUsed = switchSystem ? switchSystem.getLastUsedSwitch() : null;
      if (lastUsed) {
        this.lockedSwitchId = lastUsed.id;
        this.activeLockTimer = this.lockDuration;
        switchSystem.lockSwitch(lastUsed.id, this.lockDuration);
        events.push({ type: 'pulse', switchId: lastUsed.id, duration: this.lockDuration });
      } else {
        events.push({ type: 'pulse', switchId: null, duration: 0 });
      }
    }

    return events;
  }

  getHudSnapshot() {
    if (!this.enabled) {
      return { enabled: false, text: 'OFF', progress: 0, status: 'Disabled', mode: 'idle' };
    }
    if (this.isLockActive()) {
      return {
        enabled: true,
        text: `${this.timeRemaining.toFixed(1)}s`,
        progress: (1 - this.timeRemaining / this.interval) * 100,
        status: `${this.lockedSwitchId} LOCKED (${this.activeLockTimer.toFixed(1)}s)`,
        mode: 'locked',
      };
    }
    if (this.isWarningActive()) {
      return {
        enabled: true,
        text: `${this.timeRemaining.toFixed(1)}s`,
        progress: (1 - this.timeRemaining / this.interval) * 100,
        status: 'WARNING: EMP IMMINENT',
        mode: 'warning',
      };
    }
    return {
      enabled: true,
      text: `${this.timeRemaining.toFixed(1)}s`,
      progress: (1 - this.timeRemaining / this.interval) * 100,
      status: 'Nominal — Monitoring',
      mode: 'idle',
    };
  }

  renderOverlay(ctx, renderer) {
    if (!this.enabled) return;
    const { originX, originY, boardPxW, boardPxH } = renderer.layout;
    const cx = originX + boardPxW / 2;
    const cy = originY + boardPxH / 2;
    const maxR = Math.hypot(boardPxW, boardPxH) * 0.65;

    // Warning border shimmer
    if (this.isWarningActive()) {
      const pulse = 0.25 + Math.abs(Math.sin(renderer.time * 8)) * 0.45;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 190, 79, ${pulse})`;
      ctx.lineWidth = 4;
      renderer.roundRect(ctx, originX - 14, originY - 14, boardPxW + 28, boardPxH + 28, 14);
      ctx.stroke();
      ctx.restore();
    }

    // Expanding electromagnetic shockwave ring
    if (this.shockwaveProgress >= 0 && this.shockwaveProgress <= 1) {
      const r = maxR * this.shockwaveProgress;
      const alpha = (1 - this.shockwaveProgress) * 0.85;
      ctx.save();
      ctx.strokeStyle = `rgba(157, 107, 255, ${alpha})`;
      ctx.lineWidth = 10 * (1 - this.shockwaveProgress) + 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(72, 229, 255, ${alpha * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, r - 10), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * Procedural Web Audio API Sound Engine for Filament Heliostat.
 * Generates cryogenic ambient atmosphere and crisp SFX with zero external
 * asset dependencies and graceful error handling.
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.unlocked = false;
    this.ambientNodes = null;
    this.masterGain = null;
  }

  unlock() {
    this.unlocked = true;
    if (this.enabled) {
      this.ensureContext();
    }
  }

  ensureContext() {
    if (!this.enabled || !this.unlocked) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.28;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stopAmbient();
    } else if (this.unlocked) {
      this.startAmbient();
    }
  }

  startAmbient() {
    if (!this.enabled || this.ambientNodes) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc1.type = 'sine';
      osc1.frequency.value = 55;
      osc2.type = 'triangle';
      osc2.frequency.value = 82.4;

      filter.type = 'lowpass';
      filter.frequency.value = 180;
      gain.gain.value = 0.08;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start();
      osc2.start();
      this.ambientNodes = { osc1, osc2, gain };
    } catch {
      // Ignore audio initialization failures
    }
  }

  stopAmbient() {
    if (!this.ambientNodes) return;
    try {
      this.ambientNodes.osc1.stop();
      this.ambientNodes.osc2.stop();
    } catch {
      // Already stopped
    }
    this.ambientNodes = null;
  }

  playTone(freq, duration = 0.12, type = 'sine', volume = 0.2, slideTo = null) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore transient playback errors
    }
  }

  playMove() {
    this.playTone(420, 0.06, 'sine', 0.12, 560);
  }

  playUndo() {
    this.playTone(360, 0.06, 'sine', 0.1, 240);
  }

  playInvalid() {
    this.playTone(150, 0.16, 'sawtooth', 0.14, 95);
  }

  playSwitch(active) {
    this.playTone(active ? 520 : 320, 0.1, 'triangle', 0.2, active ? 760 : 210);
  }

  playFracture() {
    this.playTone(220, 0.24, 'sawtooth', 0.22, 65);
    setTimeout(() => this.playTone(130, 0.22, 'square', 0.14, 52), 70);
  }

  playEmpWarning() {
    this.playTone(680, 0.11, 'triangle', 0.15, 620);
    setTimeout(() => this.playTone(680, 0.11, 'triangle', 0.15, 620), 180);
  }

  playEmpPulse() {
    this.playTone(380, 0.42, 'sawtooth', 0.2, 48);
  }

  playTerritoryComplete() {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.24, 'triangle', 0.18), idx * 55);
    });
  }

  playValveActivate() {
    this.playTone(880, 0.22, 'sine', 0.18, 1320);
    setTimeout(() => this.playTone(1174.66, 0.26, 'sine', 0.15), 80);
  }

  playLevelComplete() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.34, 'triangle', 0.2), idx * 100);
    });
  }

  playVictory() {
    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
    chord.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.5, 'triangle', 0.22), idx * 95);
    });
  }
}

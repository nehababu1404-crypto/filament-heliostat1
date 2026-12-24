/**
 * Cryogenic Obstacles & Planimeter Nodes for Filament Heliostat.
 * Commit 08: Frost-Valve Planimeter Arrays.
 */
import { cellKey, vertexKey } from './grid.js';

export class ValveNetwork {
  constructor(valves = []) {
    this.reset(valves);
  }

  reset(valves = []) {
    this.valves = valves.map((v, idx) => ({
      id: v.id || `V${idx + 1}`,
      cx: v.cx,
      cy: v.cy,
      active: false,
      pulsePhase: idx * 0.9,
      activateAnim: 0,
    }));
  }

  getValvesInCells(cellKeysSet) {
    return this.valves.filter((v) => !v.active && cellKeysSet.has(cellKey(v.cx, v.cy)));
  }

  activateInCells(cellKeysSet) {
    const activated = [];
    for (const v of this.valves) {
      if (!v.active && cellKeysSet.has(cellKey(v.cx, v.cy))) {
        v.active = true;
        v.activateAnim = 1;
        activated.push(v);
      }
    }
    return activated;
  }

  getActivatedCount() {
    return this.valves.filter((v) => v.active).length;
  }

  getTotalCount() {
    return this.valves.length;
  }

  allActivated() {
    return this.valves.length === 0 || this.valves.every((v) => v.active);
  }

  update(dt) {
    for (const v of this.valves) {
      v.pulsePhase += dt * 3.2;
      if (v.activateAnim > 0) {
        v.activateAnim = Math.max(0, v.activateAnim - dt * 1.4);
      }
    }
  }

  render(ctx, renderer) {
    const { cellSize } = renderer.layout;
    const baseR = Math.max(9, Math.min(18, cellSize * 0.27));

    for (const v of this.valves) {
      const center = renderer.cellCenterToScreen(v.cx, v.cy);
      const pulse = 1 + Math.sin(v.pulsePhase) * 0.1;

      ctx.save();
      ctx.translate(center.x, center.y);

      if (v.active) {
        // Activated glowing cyan/emerald frost valve
        const glow = ctx.createRadialGradient(0, 0, baseR * 0.2, 0, 0, baseR * 2.1);
        glow.addColorStop(0, 'rgba(52, 245, 181, 0.58)');
        glow.addColorStop(0.55, 'rgba(72, 229, 255, 0.25)');
        glow.addColorStop(1, 'rgba(52, 245, 181, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, baseR * 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (v.activateAnim > 0) {
          ctx.strokeStyle = `rgba(52, 245, 181, ${v.activateAnim})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, baseR * (1 + (1 - v.activateAnim) * 1.8), 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = '#0b2d2f';
        ctx.strokeStyle = '#34f5b5';
        ctx.lineWidth = 2.6;
        this.drawHexagon(ctx, baseR * pulse);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#d6fff0';
        ctx.beginPath();
        ctx.arc(0, 0, baseR * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Inactive distinguishable cryo-valve
        ctx.fillStyle = 'rgba(18, 42, 74, 0.9)';
        ctx.strokeStyle = '#70b8ff';
        ctx.lineWidth = 2;
        this.drawHexagon(ctx, baseR);
        ctx.fill();
        ctx.stroke();

        // Cross valve spokes
        ctx.strokeStyle = 'rgba(180, 225, 255, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-baseR * 0.48, 0);
        ctx.lineTo(baseR * 0.48, 0);
        ctx.moveTo(0, -baseR * 0.48);
        ctx.lineTo(0, baseR * 0.48);
        ctx.stroke();

        ctx.fillStyle = '#091b34';
        ctx.beginPath();
        ctx.arc(0, 0, baseR * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Label
      ctx.font = `700 ${Math.max(8, Math.floor(cellSize * 0.16))}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = v.active ? '#8effd5' : '#9cc8f5';
      ctx.fillText(v.id, 0, baseR + Math.max(9, cellSize * 0.19));
      ctx.restore();
    }
  }

  drawHexagon(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const hx = Math.cos(a) * r;
      const hy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  }
}

/**
 * Brittle Frost Fracture hazard junctions on the grid lattice.
 * Entering a fracture triggers an energy penalty and resets the current trace.
 */
export class FractureSystem {
  constructor(fractures = []) {
    this.reset(fractures);
  }

  reset(fractures = []) {
    this.fractures = fractures.map((f) => ({ x: f.x, y: f.y, flash: 0 }));
    this.fractureSet = new Set(this.fractures.map((f) => vertexKey(f.x, f.y)));
    this.time = 0;
  }

  isFracture(x, y) {
    return this.fractureSet.has(vertexKey(x, y));
  }

  triggerAt(x, y) {
    const f = this.fractures.find((item) => item.x === x && item.y === y);
    if (f) f.flash = 1.0;
  }

  update(dt) {
    this.time += dt;
    for (const f of this.fractures) {
      if (f.flash > 0) {
        f.flash = Math.max(0, f.flash - dt * 1.8);
      }
    }
  }

  render(ctx, renderer) {
    const r = Math.max(9, Math.min(16, renderer.layout.cellSize * 0.23));
    const warnPulse = 0.55 + Math.sin(this.time * 4.2) * 0.3;

    for (const f of this.fractures) {
      const p = renderer.vertexToScreen(f.x, f.y);
      ctx.save();
      ctx.translate(p.x, p.y);

      // Danger glow ring
      const glowR = r * (1.5 + f.flash * 0.9);
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, glowR);
      glow.addColorStop(0, `rgba(255, 79, 115, ${0.42 + f.flash * 0.45})`);
      glow.addColorStop(1, 'rgba(255, 79, 115, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing outer warning halo
      ctx.strokeStyle = `rgba(255, 110, 140, ${warnPulse * 0.7})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      ctx.stroke();

      // Jagged cracked-ice rays
      ctx.strokeStyle = f.flash > 0.1 ? '#fff0f3' : '#ff5f82';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      const rays = 6;
      for (let i = 0; i < rays; i++) {
        const a = (Math.PI * 2 * i) / rays + 0.25;
        const midX = Math.cos(a + 0.18) * (r * 0.55);
        const midY = Math.sin(a + 0.18) * (r * 0.55);
        const endX = Math.cos(a) * (r * 1.05);
        const endY = Math.sin(a) * (r * 1.05);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(midX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }

      // Dark unstable core
      ctx.fillStyle = '#330b19';
      ctx.strokeStyle = '#ff9bb0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }
}

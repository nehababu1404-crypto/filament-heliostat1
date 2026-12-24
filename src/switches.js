/**
 * Interactive Switch & Dynamic Barrier System for Filament Heliostat.
 * Tracks active, inactive, and EMP-locked states and links switches to
 * controllable grid barrier edges with glowing conduit tethers.
 */
import { edgeKey } from './grid.js';

export class SwitchSystem {
  constructor(switches = [], barriers = []) {
    this.reset(switches, barriers);
  }

  reset(switches = [], barriers = []) {
    this.switches = switches.map((s, idx) => ({
      id: s.id || `S${idx + 1}`,
      x: s.x,
      y: s.y,
      active: Boolean(s.initialActive),
      locked: false,
      lockTimer: 0,
      linkedBarriers: Array.isArray(s.barriers) ? [...s.barriers] : [],
      pulsePhase: idx * 1.1,
    }));

    this.barriers = barriers.map((b, idx) => ({
      id: b.id || `B${idx + 1}`,
      ax: b.ax,
      ay: b.ay,
      bx: b.bx,
      by: b.by,
      edgeKey: edgeKey(b.ax, b.ay, b.bx, b.by),
      initialClosed: b.initialClosed !== false,
      closed: b.initialClosed !== false,
    }));

    this.lastUsedSwitchId = null;
  }

  getSwitchById(id) {
    return this.switches.find((s) => s.id === id) || null;
  }

  getLastUsedSwitch() {
    if (!this.lastUsedSwitchId) return null;
    return this.getSwitchById(this.lastUsedSwitchId);
  }

  findNearbySwitch(px, py, maxManhattan = 1) {
    // Prefer exact vertex match first
    const exact = this.switches.find((s) => s.x === px && s.y === py);
    if (exact) return exact;
    return this.switches.find((s) => Math.abs(s.x - px) + Math.abs(s.y - py) <= maxManhattan) || null;
  }

  isBarrierEdgeBlocked(ax, ay, bx, by) {
    const k = edgeKey(ax, ay, bx, by);
    return this.barriers.some((b) => b.edgeKey === k && b.closed);
  }

  getControllingSwitchForEdge(ax, ay, bx, by) {
    const k = edgeKey(ax, ay, bx, by);
    const barrier = this.barriers.find((b) => b.edgeKey === k && b.closed);
    if (!barrier) return null;
    return this.switches.find((s) => s.linkedBarriers.includes(barrier.id)) || null;
  }

  getSwitchSummaries() {
    return this.switches.map((s) => ({
      id: s.id,
      active: s.active,
      locked: s.locked,
      lockTimer: s.lockTimer,
      isLastUsed: s.id === this.lastUsedSwitchId,
    }));
  }

  toggleSwitch(switchId) {
    const sw = this.getSwitchById(switchId);
    if (!sw) return { ok: false, reason: 'Switch not found.' };
    if (sw.locked) {
      return { ok: false, reason: `Switch ${sw.id} is EMP-LOCKED (${sw.lockTimer.toFixed(1)}s)!`, locked: true };
    }

    sw.active = !sw.active;
    this.lastUsedSwitchId = sw.id;

    // Flip all barriers controlled by this switch
    const affected = [];
    for (const bId of sw.linkedBarriers) {
      const barrier = this.barriers.find((b) => b.id === bId);
      if (barrier) {
        barrier.closed = barrier.initialClosed ? !sw.active : sw.active;
        affected.push(barrier);
      }
    }

    return { ok: true, switchObj: sw, affected };
  }

  lockSwitch(switchId, durationSec) {
    const sw = this.getSwitchById(switchId);
    if (!sw) return null;
    sw.locked = true;
    sw.lockTimer = durationSec;
    return sw;
  }

  unlockSwitch(switchId) {
    const sw = this.getSwitchById(switchId);
    if (!sw) return null;
    sw.locked = false;
    sw.lockTimer = 0;
    return sw;
  }

  unlockAll() {
    for (const sw of this.switches) {
      sw.locked = false;
      sw.lockTimer = 0;
    }
  }

  update(dt) {
    for (const sw of this.switches) {
      sw.pulsePhase += dt * 3.5;
      if (sw.locked) {
        sw.lockTimer = Math.max(0, sw.lockTimer - dt);
        if (sw.lockTimer <= 0) {
          sw.locked = false;
        }
      }
    }
  }

  render(ctx, renderer) {
    // 1. Tether lines connecting switches to controlled barriers
    ctx.save();
    for (const sw of this.switches) {
      const sp = renderer.vertexToScreen(sw.x, sw.y);
      for (const bId of sw.linkedBarriers) {
        const b = this.barriers.find((item) => item.id === bId);
        if (!b) continue;
        const p1 = renderer.vertexToScreen(b.ax, b.ay);
        const p2 = renderer.vertexToScreen(b.bx, b.by);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;

        ctx.strokeStyle = sw.locked
          ? 'rgba(157, 107, 255, 0.55)'
          : sw.active
          ? 'rgba(52, 245, 181, 0.45)'
          : 'rgba(255, 190, 79, 0.35)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -renderer.time * 18;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(midX, midY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    // 2. Dynamic barrier segments
    ctx.save();
    for (const b of this.barriers) {
      const p1 = renderer.vertexToScreen(b.ax, b.ay);
      const p2 = renderer.vertexToScreen(b.bx, b.by);
      if (b.closed) {
        ctx.strokeStyle = 'rgba(255, 190, 79, 0.38)';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffbe4f';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.strokeStyle = '#fff1cf';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Open barrier indicator (subtle green dashed rail)
        ctx.strokeStyle = 'rgba(52, 245, 181, 0.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    // 3. Interactive switch pads
    const r = Math.max(8, Math.min(13, renderer.layout.cellSize * 0.2));
    for (const sw of this.switches) {
      const p = renderer.vertexToScreen(sw.x, sw.y);
      ctx.save();
      ctx.translate(p.x, p.y);

      const fill = sw.locked ? '#241447' : sw.active ? '#0d362d' : '#3a2b10';
      const stroke = sw.locked ? '#b78aff' : sw.active ? '#34f5b5' : '#ffbe4f';

      if (sw.locked) {
        const ringPulse = 1 + Math.sin(sw.pulsePhase * 2) * 0.14;
        ctx.strokeStyle = 'rgba(157, 107, 255, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.55 * ringPulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Diamond switch body
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 ${Math.max(8, Math.floor(renderer.layout.cellSize * 0.16))}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = stroke;
      ctx.fillText(sw.locked ? 'LOCK' : sw.id, 0, -r - 5);
      ctx.restore();
    }
  }
}

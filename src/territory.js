/**
 * Boundary Tracing & Territory System for Filament Heliostat.
 * Commit 06: Connected path tracing, undo, self-intersection checks, and loop closure detection.
 */
import { areAdjacentVertices, edgeKey, vertexKey } from './grid.js';

export class BoundaryTracer {
  constructor() {
    this.path = [];
    this.vertexSet = new Set();
    this.active = false;
  }

  startAt(x, y) {
    this.path = [{ x, y }];
    this.vertexSet = new Set([vertexKey(x, y)]);
    this.active = true;
  }

  clear() {
    this.path = [];
    this.vertexSet.clear();
    this.active = false;
  }

  getLength() {
    return this.path.length;
  }

  getAnchor() {
    return this.path.length > 0 ? this.path[0] : null;
  }

  getHead() {
    return this.path.length > 0 ? this.path[this.path.length - 1] : null;
  }

  getEdges() {
    const edges = new Set();
    for (let i = 0; i < this.path.length - 1; i++) {
      const a = this.path[i];
      const b = this.path[i + 1];
      edges.add(edgeKey(a.x, a.y, b.x, b.y));
    }
    return edges;
  }

  /**
   * Attempts to extend the traced path to vertex (nx, ny).
   * Returns:
   *  - { status: 'started' }
   *  - { status: 'extended' }
   *  - { status: 'undone' }
   *  - { status: 'closed', loop: Array<{x,y}> }
   *  - { status: 'invalid', reason: string }
   */
  stepTo(nx, ny) {
    if (!this.active || this.path.length === 0) {
      this.startAt(nx, ny);
      return { status: 'started' };
    }

    const head = this.getHead();
    if (!areAdjacentVertices(head.x, head.y, nx, ny)) {
      return { status: 'invalid', reason: 'Path must stay connected.' };
    }

    // Step back onto previous vertex = clean undo
    if (this.path.length >= 2) {
      const prev = this.path[this.path.length - 2];
      if (prev.x === nx && prev.y === ny) {
        const removed = this.path.pop();
        this.vertexSet.delete(vertexKey(removed.x, removed.y));
        return { status: 'undone' };
      }
    }

    // Returning to anchor with >= 4 vertices closes the loop!
    const anchor = this.path[0];
    if (anchor.x === nx && anchor.y === ny && this.path.length >= 4) {
      const loop = [...this.path, { x: nx, y: ny }];
      return { status: 'closed', loop };
    }

    const key = vertexKey(nx, ny);
    if (this.vertexSet.has(key)) {
      return { status: 'invalid', reason: 'Cannot cross your own active filament.' };
    }

    this.path.push({ x: nx, y: ny });
    this.vertexSet.add(key);
    return { status: 'extended' };
  }

  render(ctx, renderer) {
    if (!this.active || this.path.length === 0) return;

    ctx.save();
    // Glowing outer filament stroke
    if (this.path.length >= 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = 'rgba(72, 229, 255, 0.35)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      this.path.forEach((v, idx) => {
        const p = renderer.vertexToScreen(v.x, v.y);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      ctx.strokeStyle = '#6cf0ff';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Animated dashed pulse moving along the filament
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 12]);
      ctx.lineDashOffset = -renderer.time * 42;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Anchor node beacon
    const anchor = this.path[0];
    const ap = renderer.vertexToScreen(anchor.x, anchor.y);
    const pulse = 1 + Math.sin(renderer.time * 4.5) * 0.18;
    ctx.strokeStyle = this.path.length >= 4 ? '#34f5b5' : '#48e5ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ap.x, ap.y, 11 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = this.path.length >= 4 ? '#34f5b5' : '#48e5ff';
    ctx.beginPath();
    ctx.arc(ap.x, ap.y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Intermediate trace dots
    ctx.fillStyle = '#c8f8ff';
    for (let i = 1; i < this.path.length; i++) {
      const vp = renderer.vertexToScreen(this.path[i].x, this.path[i].y);
      ctx.beginPath();
      ctx.arc(vp.x, vp.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Boundary Tracing & Exact Territory Enclosure System for Filament Heliostat.
 * Uses a BFS exterior flood-fill across un-walled lattice edges to determine
 * the exact set of grid cells enclosed by any simple closed boundary loop.
 */
import { areAdjacentVertices, cellKey, edgeKey, vertexKey } from './grid.js';

/**
 * Extracts canonical edge keys from a closed or open loop of vertices.
 */
export function buildEdgeSetFromPath(path) {
  const edges = new Set();
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    edges.add(edgeKey(a.x, a.y, b.x, b.y));
  }
  return edges;
}

/**
 * Returns the canonical edge separating two orthogonally adjacent cells.
 */
function sharedEdgeBetweenCells(ax, ay, bx, by) {
  if (bx === ax + 1 && by === ay) {
    return edgeKey(bx, ay, bx, ay + 1);
  }
  if (bx === ax - 1 && by === ay) {
    return edgeKey(ax, ay, ax, ay + 1);
  }
  if (by === ay + 1 && bx === ax) {
    return edgeKey(ax, by, ax + 1, by);
  }
  if (by === ay - 1 && bx === ax) {
    return edgeKey(ax, ay, ax + 1, ay);
  }
  return null;
}

/**
 * Computes exact enclosed cells using exterior BFS flood-fill.
 * Starts from a 1-cell exterior halo (-1..width, -1..height) so loops
 * touching the outer vault border are handled 100% accurately.
 *
 * @param {Array<{x:number, y:number}>} loop - Closed vertex list (first === last)
 * @param {number} gridWidth
 * @param {number} gridHeight
 * @returns {{ cells: Array<{cx:number, cy:number}>, cellKeys: Set<string>, area: number, validClosed: boolean }}
 */
export function computeEnclosedTerritory(loop, gridWidth, gridHeight) {
  if (!Array.isArray(loop) || loop.length < 5) {
    return { cells: [], cellKeys: new Set(), area: 0, validClosed: false };
  }
  const first = loop[0];
  const last = loop[loop.length - 1];
  if (first.x !== last.x || first.y !== last.y) {
    return { cells: [], cellKeys: new Set(), area: 0, validClosed: false };
  }

  // Validate connectivity
  for (let i = 0; i < loop.length - 1; i++) {
    if (!areAdjacentVertices(loop[i].x, loop[i].y, loop[i + 1].x, loop[i + 1].y)) {
      return { cells: [], cellKeys: new Set(), area: 0, validClosed: false };
    }
  }

  const wallEdges = buildEdgeSetFromPath(loop);
  const visitedExterior = new Set();
  const queue = [];

  const minX = -1;
  const maxX = gridWidth;
  const minY = -1;
  const maxY = gridHeight;

  const pushIfNew = (cx, cy) => {
    const k = cellKey(cx, cy);
    if (!visitedExterior.has(k)) {
      visitedExterior.add(k);
      queue.push({ cx, cy });
    }
  };

  // Seed flood-fill from exterior corner (-1, -1)
  pushIfNew(-1, -1);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const [dx, dy] of dirs) {
      const nx = cur.cx + dx;
      const ny = cur.cy + dy;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
      const edge = sharedEdgeBetweenCells(cur.cx, cur.cy, nx, ny);
      if (edge && wallEdges.has(edge)) continue;
      pushIfNew(nx, ny);
    }
  }

  const enclosedCells = [];
  const enclosedKeys = new Set();
  for (let cy = 0; cy < gridHeight; cy++) {
    for (let cx = 0; cx < gridWidth; cx++) {
      const k = cellKey(cx, cy);
      if (!visitedExterior.has(k)) {
        enclosedCells.push({ cx, cy });
        enclosedKeys.add(k);
      }
    }
  }

  return {
    cells: enclosedCells,
    cellKeys: enclosedKeys,
    area: enclosedCells.length,
    validClosed: enclosedCells.length > 0,
  };
}

/**
 * Shoelace polygon area helper for mathematical cross-verification.
 */
export function computeShoelaceArea(loop) {
  if (!Array.isArray(loop) || loop.length < 4) return 0;
  let sum = 0;
  for (let i = 0; i < loop.length - 1; i++) {
    sum += loop[i].x * loop[i + 1].y - loop[i + 1].x * loop[i].y;
  }
  return Math.abs(sum) / 2;
}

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
    return buildEdgeSetFromPath(this.path);
  }

  stepTo(nx, ny) {
    if (!this.active || this.path.length === 0) {
      this.startAt(nx, ny);
      return { status: 'started' };
    }

    const head = this.getHead();
    if (!areAdjacentVertices(head.x, head.y, nx, ny)) {
      return { status: 'invalid', reason: 'Path must stay connected.' };
    }

    // Undo previous segment when stepping backward
    if (this.path.length >= 2) {
      const prev = this.path[this.path.length - 2];
      if (prev.x === nx && prev.y === ny) {
        const removed = this.path.pop();
        this.vertexSet.delete(vertexKey(removed.x, removed.y));
        return { status: 'undone' };
      }
    }

    // Return to anchor with >= 4 vertices to close the loop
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

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 12]);
      ctx.lineDashOffset = -renderer.time * 42;
      ctx.stroke();
      ctx.setLineDash([]);
    }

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

export class TerritoryManager {
  constructor(targets = []) {
    this.reset(targets);
  }

  reset(targets = []) {
    this.targets = targets.map((t, idx) => ({
      id: t.id || String.fromCharCode(65 + idx),
      label: t.label || `Region ${String.fromCharCode(65 + idx)}`,
      targetArea: t.targetArea,
      requiredValves: t.requiredValves ?? 0,
      completed: false,
      cells: [],
      loop: [],
      animProgress: 0,
    }));
    this.occupiedKeys = new Set();
    this.rejectedFlash = null;
    this.lastArea = 0;
  }

  getRemainingTargets() {
    return this.targets.filter((t) => !t.completed);
  }

  allCompleted() {
    return this.targets.length > 0 && this.targets.every((t) => t.completed);
  }

  getNextTargetArea() {
    const rem = this.getRemainingTargets();
    return rem.length > 0 ? rem[0].targetArea : 0;
  }

  evaluateLoop(loop, grid, valvesInRegionCount = 0) {
    const result = computeEnclosedTerritory(loop, grid.width, grid.height);
    this.lastArea = result.area;

    if (!result.validClosed) {
      this.flashRejected(loop, result.cells);
      return { ok: false, area: result.area, reason: 'Boundary is not a valid closed loop.' };
    }

    // Cannot enclose blocked cryo-pillar cells
    for (const c of result.cells) {
      if (grid.isCellBlocked(c.cx, c.cy)) {
        this.flashRejected(loop, result.cells);
        return { ok: false, area: result.area, reason: 'Cannot enclose frozen cryo-pillar cells.' };
      }
      if (this.occupiedKeys.has(cellKey(c.cx, c.cy))) {
        this.flashRejected(loop, result.cells);
        return { ok: false, area: result.area, reason: 'Territory overlaps an already locked region.' };
      }
    }

    // Find matching incomplete target region
    const remaining = this.getRemainingTargets();
    const match = remaining.find((t) => t.targetArea === result.area);
    if (!match) {
      const needed = remaining.map((t) => t.targetArea).join(' or ');
      this.flashRejected(loop, result.cells);
      return {
        ok: false,
        area: result.area,
        reason: `Enclosed ${result.area} cells — need ${needed}.`,
      };
    }

    if (match.requiredValves > 0 && valvesInRegionCount < match.requiredValves) {
      this.flashRejected(loop, result.cells);
      return {
        ok: false,
        area: result.area,
        reason: `Area ${result.area} matched, but encloses ${valvesInRegionCount}/${match.requiredValves} required valves!`,
      };
    }

    match.completed = true;
    match.cells = result.cells;
    match.loop = loop;
    match.animProgress = 0;
    for (const k of result.cellKeys) {
      this.occupiedKeys.add(k);
    }

    return {
      ok: true,
      target: match,
      area: result.area,
      cells: result.cells,
      cellKeys: result.cellKeys,
    };
  }

  flashRejected(loop, cells) {
    this.rejectedFlash = { loop, cells, timer: 0.65 };
  }

  update(dt) {
    for (const t of this.targets) {
      if (t.completed && t.animProgress < 1) {
        t.animProgress = Math.min(1, t.animProgress + dt * 2.2);
      }
    }
    if (this.rejectedFlash) {
      this.rejectedFlash.timer -= dt;
      if (this.rejectedFlash.timer <= 0) {
        this.rejectedFlash = null;
      }
    }
  }

  render(ctx, renderer) {
    const { originX, originY, cellSize } = renderer.layout;

    // Render locked completed territories
    for (const t of this.targets) {
      if (!t.completed) continue;
      const alpha = 0.16 + t.animProgress * 0.16;

      ctx.save();
      ctx.fillStyle = `rgba(52, 245, 181, ${alpha})`;
      for (const c of t.cells) {
        ctx.fillRect(
          originX + c.cx * cellSize + 1,
          originY + c.cy * cellSize + 1,
          cellSize - 2,
          cellSize - 2
        );
      }

      if (t.loop.length >= 2) {
        ctx.strokeStyle = '#34f5b5';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(52, 245, 181, 0.7)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        t.loop.forEach((v, idx) => {
          const p = renderer.vertexToScreen(v.x, v.y);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    // Render rejected region warning flash
    if (this.rejectedFlash) {
      const a = Math.max(0, this.rejectedFlash.timer / 0.65);
      ctx.save();
      ctx.fillStyle = `rgba(255, 79, 115, ${a * 0.28})`;
      for (const c of this.rejectedFlash.cells) {
        ctx.fillRect(
          originX + c.cx * cellSize + 1,
          originY + c.cy * cellSize + 1,
          cellSize - 2,
          cellSize - 2
        );
      }
      if (this.rejectedFlash.loop.length >= 2) {
        ctx.strokeStyle = `rgba(255, 79, 115, ${a})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        this.rejectedFlash.loop.forEach((v, idx) => {
          const p = renderer.vertexToScreen(v.x, v.y);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

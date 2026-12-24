/**
 * Reusable Grid Engine for Filament Heliostat.
 * Models a width x height grid of cells surrounded by a
 * (width + 1) x (height + 1) lattice of vertices and edges.
 */

export function vertexKey(x, y) {
  return `${x},${y}`;
}

export function parseVertexKey(key) {
  const [x, y] = key.split(',').map(Number);
  return { x, y };
}

export function cellKey(cx, cy) {
  return `${cx},${cy}`;
}

/**
 * Canonical undirected edge key between two orthogonally adjacent vertices.
 */
export function edgeKey(ax, ay, bx, by) {
  if (ax < bx || (ax === bx && ay <= by)) {
    return `${ax},${ay}|${bx},${by}`;
  }
  return `${bx},${by}|${ax},${ay}`;
}

export function areAdjacentVertices(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
}

export class GridEngine {
  constructor(width = 6, height = 6, options = {}) {
    this.width = width;
    this.height = height;
    this.blockedCells = new Set();
    this.staticBarriers = new Set();

    if (Array.isArray(options.blockedCells)) {
      for (const c of options.blockedCells) {
        this.addBlockedCell(c.cx, c.cy);
      }
    }
    if (Array.isArray(options.staticBarriers)) {
      for (const b of options.staticBarriers) {
        this.addStaticBarrier(b.ax, b.ay, b.bx, b.by);
      }
    }
  }

  isValidVertex(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x <= this.width && y >= 0 && y <= this.height;
  }

  isValidCell(cx, cy) {
    return Number.isInteger(cx) && Number.isInteger(cy) && cx >= 0 && cx < this.width && cy >= 0 && cy < this.height;
  }

  addBlockedCell(cx, cy) {
    if (this.isValidCell(cx, cy)) {
      this.blockedCells.add(cellKey(cx, cy));
    }
  }

  isCellBlocked(cx, cy) {
    return this.blockedCells.has(cellKey(cx, cy));
  }

  addStaticBarrier(ax, ay, bx, by) {
    if (this.isValidVertex(ax, ay) && this.isValidVertex(bx, by) && areAdjacentVertices(ax, ay, bx, by)) {
      this.staticBarriers.add(edgeKey(ax, ay, bx, by));
    }
  }

  isStaticBarrier(ax, ay, bx, by) {
    return this.staticBarriers.has(edgeKey(ax, ay, bx, by));
  }

  getNeighbors(x, y) {
    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
    ];
    const result = [];
    for (const d of dirs) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (this.isValidVertex(nx, ny)) {
        result.push({ x: nx, y: ny });
      }
    }
    return result;
  }

  /**
   * Returns the two cell coordinates adjacent to a given lattice edge (may include out-of-bounds).
   */
  getCellsAdjacentToEdge(ax, ay, bx, by) {
    if (ay === by) {
      // Horizontal edge
      const minX = Math.min(ax, bx);
      return [
        { cx: minX, cy: ay - 1 },
        { cx: minX, cy: ay },
      ];
    }
    // Vertical edge
    const minY = Math.min(ay, by);
    return [
      { cx: ax - 1, cy: minY },
      { cx: ax, cy: minY },
    ];
  }

  render(ctx, renderer) {
    const { originX, originY, cellSize } = renderer.layout;

    // 1. Cryogenic grid cells
    for (let cy = 0; cy < this.height; cy++) {
      for (let cx = 0; cx < this.width; cx++) {
        const px = originX + cx * cellSize;
        const py = originY + cy * cellSize;
        const isBlocked = this.isCellBlocked(cx, cy);

        if (isBlocked) {
          // Frozen solid cryo-pillar tile
          const grad = ctx.createLinearGradient(px, py, px + cellSize, py + cellSize);
          grad.addColorStop(0, '#1c3557');
          grad.addColorStop(1, '#0c1a30');
          ctx.fillStyle = grad;
          ctx.fillRect(px + 2, py + 2, cellSize - 4, cellSize - 4);

          ctx.strokeStyle = 'rgba(130, 195, 255, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px + 3, py + 3, cellSize - 6, cellSize - 6);

          // Diagonal ice hatch
          ctx.strokeStyle = 'rgba(120, 190, 255, 0.24)';
          ctx.beginPath();
          ctx.moveTo(px + 8, py + 8);
          ctx.lineTo(px + cellSize - 8, py + cellSize - 8);
          ctx.moveTo(px + cellSize - 8, py + 8);
          ctx.lineTo(px + 8, py + cellSize - 8);
          ctx.stroke();
        } else {
          ctx.fillStyle = (cx + cy) % 2 === 0 ? 'rgba(12, 34, 66, 0.56)' : 'rgba(9, 27, 54, 0.56)';
          ctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
        }
      }
    }

    // 2. Lattice lines
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 229, 255, 0.22)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= this.width; x++) {
      ctx.beginPath();
      ctx.moveTo(originX + x * cellSize, originY);
      ctx.lineTo(originX + x * cellSize, originY + this.height * cellSize);
      ctx.stroke();
    }
    for (let y = 0; y <= this.height; y++) {
      ctx.beginPath();
      ctx.moveTo(originX, originY + y * cellSize);
      ctx.lineTo(originX + this.width * cellSize, originY + y * cellSize);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Static impassable barriers
    ctx.save();
    for (const key of this.staticBarriers) {
      const [aStr, bStr] = key.split('|');
      const a = parseVertexKey(aStr);
      const b = parseVertexKey(bStr);
      const p1 = renderer.vertexToScreen(a.x, a.y);
      const p2 = renderer.vertexToScreen(b.x, b.y);
      ctx.strokeStyle = '#ff6b8b';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffd5df';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Vertex junction nodes
    ctx.save();
    for (let y = 0; y <= this.height; y++) {
      for (let x = 0; x <= this.width; x++) {
        const p = renderer.vertexToScreen(x, y);
        ctx.fillStyle = 'rgba(130, 224, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

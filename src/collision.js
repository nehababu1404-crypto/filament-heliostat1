/**
 * Collision & Movement Validation Engine for Filament Heliostat.
 */
import { areAdjacentVertices } from './grid.js';

export class CollisionSystem {
  constructor(grid, options = {}) {
    this.grid = grid;
    this.dynamicBarrierCheck = options.isDynamicBarrierBlocked || (() => false);
    this.fractureCheck = options.isFractureVertex || (() => false);
  }

  setGrid(grid) {
    this.grid = grid;
  }

  setDynamicBarrierCheck(fn) {
    this.dynamicBarrierCheck = fn;
  }

  setFractureCheck(fn) {
    this.fractureCheck = fn;
  }

  /**
   * Validates moving the boundary wheel from (ax, ay) to (bx, by).
   * Returns { valid: boolean, reason: string | null, isFracture: boolean }.
   */
  validateMove(ax, ay, bx, by) {
    if (!this.grid) {
      return { valid: false, reason: 'No active grid.', isFracture: false };
    }
    if (!this.grid.isValidVertex(bx, by)) {
      return { valid: false, reason: 'Out of vault bounds.', isFracture: false };
    }
    if (!areAdjacentVertices(ax, ay, bx, by)) {
      return { valid: false, reason: 'Must move along connected grid edge.', isFracture: false };
    }
    if (this.grid.isStaticBarrier(ax, ay, bx, by)) {
      return { valid: false, reason: 'Blocked by frozen barrier.', isFracture: false };
    }
    if (this.dynamicBarrierCheck(ax, ay, bx, by)) {
      return { valid: false, reason: 'Dynamic barrier locked. Toggle switch!', isFracture: false };
    }
    if (this.fractureCheck(bx, by)) {
      return { valid: true, reason: 'Frost fracture triggered!', isFracture: true };
    }
    return { valid: true, reason: null, isFracture: false };
  }
}

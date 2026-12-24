import { GridEngine, edgeKey, areAdjacentVertices } from '../src/grid.js';

export function runGridTests(assert) {
  const g = new GridEngine(6, 6, {
    blockedCells: [{ cx: 5, cy: 0 }],
    staticBarriers: [{ ax: 1, ay: 1, bx: 2, by: 1 }],
  });

  assert(g.isValidVertex(0, 0), 'Origin vertex (0,0) should be valid');
  assert(g.isValidVertex(6, 6), 'Max corner vertex (6,6) should be valid');
  assert(!g.isValidVertex(7, 0), 'Vertex (7,0) should be out of bounds on 6x6 grid');
  assert(!g.isValidVertex(-1, 2), 'Negative vertex should be invalid');
  assert(g.isValidCell(5, 5), 'Cell (5,5) should be valid on 6x6 grid');
  assert(!g.isValidCell(6, 0), 'Cell (6,0) should be out of bounds');
  assert(g.isCellBlocked(5, 0), 'Cell (5,0) should be blocked');
  assert(!g.isCellBlocked(2, 2), 'Cell (2,2) should be open');
  assert(g.isStaticBarrier(1, 1, 2, 1), 'Static barrier should match forward direction');
  assert(g.isStaticBarrier(2, 1, 1, 1), 'Static barrier should match reverse direction');
  assert(edgeKey(2, 1, 1, 1) === edgeKey(1, 1, 2, 1), 'edgeKey must be order-invariant');
  assert(areAdjacentVertices(2, 2, 2, 3), 'Vertical orthogonal step should be adjacent');
  assert(!areAdjacentVertices(2, 2, 3, 3), 'Diagonal step should not be adjacent');
  assert(g.getNeighbors(0, 0).length === 2, 'Corner vertex should have 2 neighbors');
  assert(g.getNeighbors(3, 3).length === 4, 'Interior vertex should have 4 neighbors');
}

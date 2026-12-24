import { computeEnclosedTerritory, computeShoelaceArea, BoundaryTracer, TerritoryManager } from '../src/territory.js';
import { GridEngine } from '../src/grid.js';

function rectLoop(x0, y0, w, h) {
  const pts = [];
  for (let x = x0; x <= x0 + w; x++) pts.push({ x, y: y0 });
  for (let y = y0 + 1; y <= y0 + h; y++) pts.push({ x: x0 + w, y });
  for (let x = x0 + w - 1; x >= x0; x--) pts.push({ x, y: y0 + h });
  for (let y = y0 + h - 1; y >= y0; y--) pts.push({ x: x0, y });
  return pts;
}

export function runTerritoryTests(assert) {
  // 1. Level 1: 3x3 square = 9 cells
  const sq3 = rectLoop(1, 1, 3, 3);
  const res3 = computeEnclosedTerritory(sq3, 6, 6);
  assert(res3.validClosed, '3x3 loop should be valid closed');
  assert(res3.area === 9, `Expected 9 cells, got ${res3.area}`);
  assert(computeShoelaceArea(sq3) === 9, 'Shoelace cross-check should equal 9');

  // 2. Border-touching loop (x=0, y=0)
  const borderLoop = rectLoop(0, 0, 4, 2);
  const resB = computeEnclosedTerritory(borderLoop, 7, 7);
  assert(resB.area === 8, `Border-touching 4x2 loop should equal 8, got ${resB.area}`);

  // 3. Level 3 plus-shape (12 cells)
  const crossLoop = [
    { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 },
    { x: 5, y: 3 }, { x: 6, y: 3 }, { x: 6, y: 4 }, { x: 6, y: 5 },
    { x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 3, y: 6 },
    { x: 3, y: 5 }, { x: 2, y: 5 }, { x: 2, y: 4 }, { x: 2, y: 3 },
    { x: 3, y: 3 }, { x: 3, y: 2 },
  ];
  const crossRes = computeEnclosedTerritory(crossLoop, 8, 8);
  assert(crossRes.area === 12, `Level 3 cross loop should enclose 12 cells, got ${crossRes.area}`);
  assert(computeShoelaceArea(crossLoop) === 12, 'Shoelace cross-check for Level 3 should equal 12');

  // 4. Open path must NOT be valid closed
  const openRes = computeEnclosedTerritory([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], 6, 6);
  assert(!openRes.validClosed && openRes.area === 0, 'Open path must return invalid/0 area');

  // 5. BoundaryTracer undo & self-intersection rejection
  const tracer = new BoundaryTracer();
  tracer.startAt(1, 1);
  assert(tracer.stepTo(2, 1).status === 'extended', 'Step right extends');
  assert(tracer.stepTo(2, 2).status === 'extended', 'Step down extends');
  assert(tracer.stepTo(2, 1).status === 'undone', 'Stepping back undoes last segment');
  tracer.stepTo(2, 2);
  tracer.stepTo(1, 2);
  const closeRes = tracer.stepTo(1, 1);
  assert(closeRes.status === 'closed', 'Returning to anchor with 4 segments closes loop');

  // 6. TerritoryManager blocks wrong area and blocked cell enclosure
  const grid = new GridEngine(6, 6, { blockedCells: [{ cx: 2, cy: 2 }] });
  const tm = new TerritoryManager([{ id: 'A', targetArea: 9, requiredValves: 1 }]);
  assert(!tm.evaluateLoop(sq3, grid, 1).ok, 'Must reject loop enclosing a blocked cell');
  const gridOpen = new GridEngine(6, 6, {});
  assert(!tm.evaluateLoop(rectLoop(1, 1, 2, 2), gridOpen, 1).ok, 'Must reject wrong area (4 != 9)');
  assert(!tm.evaluateLoop(sq3, gridOpen, 0).ok, 'Must reject missing required valves');
  assert(tm.evaluateLoop(sq3, gridOpen, 1).ok, 'Valid area + valve must succeed');
}

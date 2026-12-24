import { LEVELS } from '../src/levels.js';
import { computeEnclosedTerritory } from '../src/territory.js';
import { calculateLevelScore, getOverallRating } from '../src/scoring.js';
import { StorageManager } from '../src/storage.js';
import { cellKey, vertexKey } from '../src/grid.js';

function rectLoop(x0, y0, w, h) {
  const pts = [];
  for (let x = x0; x <= x0 + w; x++) pts.push({ x, y: y0 });
  for (let y = y0 + 1; y <= y0 + h; y++) pts.push({ x: x0 + w, y });
  for (let x = x0 + w - 1; x >= x0; x--) pts.push({ x, y: y0 + h });
  for (let y = y0 + h - 1; y >= y0; y--) pts.push({ x: x0, y });
  return pts;
}

export function runLevelsTests(assert) {
  assert(LEVELS.length === 6, `Expected 6 levels, got ${LEVELS.length}`);
  const expectedSizes = [6, 7, 8, 9, 10, 12];
  LEVELS.forEach((lvl, i) => {
    assert(lvl.gridSize === expectedSizes[i], `Level ${lvl.id} gridSize expected ${expectedSizes[i]}`);
    const blockedSet = new Set(lvl.blockedCells.map((c) => cellKey(c.cx, c.cy)));
    const fracSet = new Set(lvl.fractures.map((f) => vertexKey(f.x, f.y)));
    assert(!fracSet.has(vertexKey(lvl.start.x, lvl.start.y)), `Level ${lvl.id} start must not be on a fracture`);
    for (const v of lvl.valves) {
      assert(!blockedSet.has(cellKey(v.cx, v.cy)), `Level ${lvl.id} valve ${v.id} must not be on blocked cell`);
    }
    for (const s of lvl.switches) {
      assert(!fracSet.has(vertexKey(s.x, s.y)), `Level ${lvl.id} switch ${s.id} must not be on fracture`);
      for (const bId of s.barriers) {
        assert(lvl.barriers.some((b) => b.id === bId), `Level ${lvl.id} switch ${s.id} references missing barrier ${bId}`);
      }
    }
  });

  // Verify intended geometric solution regions for every single level!
  const verifyRegion = (lvlId, loop, expectedArea, expectedValves) => {
    const lvl = LEVELS.find((l) => l.id === lvlId);
    const res = computeEnclosedTerritory(loop, lvl.gridSize, lvl.gridSize);
    assert(res.area === expectedArea, `L${lvlId} region area expected ${expectedArea}, got ${res.area}`);
    const blockedSet = new Set(lvl.blockedCells.map((c) => cellKey(c.cx, c.cy)));
    for (const c of res.cells) {
      assert(!blockedSet.has(cellKey(c.cx, c.cy)), `L${lvlId} solution must not enclose blocked cell (${c.cx},${c.cy})`);
    }
    const fracSet = new Set(lvl.fractures.map((f) => vertexKey(f.x, f.y)));
    for (const p of loop) {
      assert(!fracSet.has(vertexKey(p.x, p.y)), `L${lvlId} solution path must not cross fracture (${p.x},${p.y})`);
    }
    const enclosedValves = lvl.valves.filter((v) => res.cellKeys.has(cellKey(v.cx, v.cy)));
    assert(enclosedValves.length === expectedValves, `L${lvlId} solution expected ${expectedValves} valves, got ${enclosedValves.length}`);
  };

  // Level 1: 3x3 = 9
  verifyRegion(1, rectLoop(1, 1, 3, 3), 9, 1);
  // Level 2: A=8 (4x2), B=10 (5x2)
  verifyRegion(2, rectLoop(1, 0, 4, 2), 8, 1);
  verifyRegion(2, rectLoop(1, 4, 5, 2), 10, 1);
  // Level 3: Cross = 12, 3 valves
  verifyRegion(3, [
    { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 },
    { x: 5, y: 3 }, { x: 6, y: 3 }, { x: 6, y: 4 }, { x: 6, y: 5 },
    { x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 3, y: 6 },
    { x: 3, y: 5 }, { x: 2, y: 5 }, { x: 2, y: 4 }, { x: 2, y: 3 },
    { x: 3, y: 3 }, { x: 3, y: 2 },
  ], 12, 3);
  // Level 4: 4x4 = 16, 4 valves
  verifyRegion(4, rectLoop(2, 2, 4, 4), 16, 4);
  // Level 5: A=20 (5x4), B=12 (4x3)
  verifyRegion(5, rectLoop(1, 1, 5, 4), 20, 3);
  verifyRegion(5, rectLoop(5, 6, 4, 3), 12, 2);
  // Level 6: A=24 (6x4), B=16 (4x4)
  verifyRegion(6, rectLoop(1, 1, 6, 4), 24, 3);
  verifyRegion(6, rectLoop(7, 7, 4, 4), 16, 3);

  // Scoring sanity check
  const perfect = calculateLevelScore({
    regionsCompleted: 1, valvesActivated: 1, energyRemaining: 16, maxEnergy: 28, fractureHits: 0, restarts: 0,
  });
  assert(perfect.stars === 3, `Expected 3 stars for efficient flawless Level 1, got ${perfect.stars}`);
  assert(perfect.total > 1000, 'Perfect Level 1 score should exceed 1000');
  assert(getOverallRating(18, 18).includes('APEX'), '18/18 stars should yield Apex rating');

  // Verify LocalStorage save/load, unlock progression, and corruption safety
  const testStore = new StorageManager('__fh_unit_test__');
  testStore.resetProgress();
  testStore.recordLevelCompletion({ levelId: 1, score: 1250, stars: 3, energyUsed: 12 });
  assert(testStore.data.unlockedLevel === 2, 'Completing Level 1 must unlock Level 2');
  assert(testStore.getTotalStars() === 3, 'Total stars must persist as 3');
  const reloaded = new StorageManager('__fh_unit_test__');
  assert(reloaded.data.bestScores[1] === 1250, 'Reloaded best score must equal 1250');
  window.localStorage.setItem('__fh_unit_test__', '{corrupted json');
  const recovered = new StorageManager('__fh_unit_test__');
  assert(recovered.data.unlockedLevel === 1, 'Corrupted storage must recover safely to defaults');
  window.localStorage.removeItem('__fh_unit_test__');

  // Verify Level 6 core node is not blocked or fractured
  const l6 = LEVELS.find((l) => l.id === 6);
  const l6Fracs = new Set(l6.fractures.map((f) => vertexKey(f.x, f.y)));
  assert(l6.coreNode && !l6Fracs.has(vertexKey(l6.coreNode.x, l6.coreNode.y)), 'Level 6 core node must be safe');
}

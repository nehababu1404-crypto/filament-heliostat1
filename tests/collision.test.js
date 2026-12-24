import { GridEngine } from '../src/grid.js';
import { CollisionSystem } from '../src/collision.js';
import { SwitchSystem } from '../src/switches.js';
import { FractureSystem } from '../src/obstacles.js';
import { EMPSystem } from '../src/emp.js';

export function runCollisionTests(assert) {
  const grid = new GridEngine(8, 8, {
    staticBarriers: [{ ax: 2, ay: 2, bx: 3, by: 2 }],
  });
  const switches = new SwitchSystem(
    [{ id: 'S1', x: 1, y: 2, barriers: ['B1'], initialActive: false }],
    [{ id: 'B1', ax: 4, ay: 2, bx: 5, by: 2, initialClosed: true }]
  );
  const fractures = new FractureSystem([{ x: 3, y: 3 }]);
  const col = new CollisionSystem(grid, {
    isDynamicBarrierBlocked: (ax, ay, bx, by) => switches.isBarrierEdgeBlocked(ax, ay, bx, by),
    isFractureVertex: (x, y) => fractures.isFracture(x, y),
  });

  assert(!col.validateMove(2, 2, 3, 2).valid, 'Static barrier must block move');
  assert(!col.validateMove(0, 0, -1, 0).valid, 'Out-of-bounds move must be blocked');
  assert(!col.validateMove(4, 2, 5, 2).valid, 'Closed dynamic barrier must block move');

  // Toggle S1 to open B1
  assert(switches.toggleSwitch('S1').ok, 'Toggling unlocked S1 must succeed');
  assert(col.validateMove(4, 2, 5, 2).valid, 'Opened dynamic barrier must allow move');

  // Fracture detection
  const fRes = col.validateMove(3, 2, 3, 3);
  assert(fRes.isFracture, 'Moving onto fracture vertex must flag isFracture');

  // EMP locks most recently used switch (S1) and restores it after duration
  const emp = new EMPSystem({ enabled: true, interval: 5, warningWindow: 2, lockDuration: 3 });
  const warnEvents = emp.update(3.5, switches);
  assert(warnEvents.some((e) => e.type === 'warning'), 'EMP warning must fire in warning window');
  const pulseEvents = emp.update(2.0, switches);
  assert(pulseEvents.some((e) => e.type === 'pulse' && e.switchId === 'S1'), 'EMP must lock most recently used switch S1');
  assert(!switches.toggleSwitch('S1').ok, 'Locked switch must reject toggle');
  const unlockEvents = emp.update(3.2, switches);
  assert(unlockEvents.some((e) => e.type === 'unlock' && e.switchId === 'S1'), 'EMP must unlock S1 after lockDuration');
  assert(switches.toggleSwitch('S1').ok, 'Unlocked switch must toggle again');
}

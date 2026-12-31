import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import {
  explainDecisions,
  robustness,
  robustnessFitSamples,
} from '../../src/engineering/index';

test('true 3-way interaction and counterexample defeating naive additive scoring', () => {
  // delay+repair+treated at baseline initialFit=2/3 (affordable: cost=50 <= 65)
  const winRun = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  assert.equal(winRun.saved, true);
  assert.equal(winRun.estimate.cost, 50);

  const lab = explainDecisions(winRun);
  assert.equal(lab.changes.length, 3);
  assert.ok(lab.containsTick !== null && lab.containsTick >= 800 && lab.containsTick <= LAST_TICK);
  assert.ok(lab.reserve > 0, `expected positive reserve on win, got ${lab.reserve}`);

  // Every single decision is necessary: removing ANY one loses saved=true!
  for (const ch of lab.changes) {
    assert.equal(ch.necessary, true, `${ch.key} must be necessary`);
    assert.equal(ch.savedWithout, false, `removing ${ch.key} must lose saved`);
    assert.equal(ch.physicallyNull, false);
  }
  assert.deepEqual(lab.minimal, [['work', 'care', 'fabric']]);

  // Explicit counterexample against naive additive scoring:
  // Every single lever alone AND every 2-lever subset fails (saved=false).
  const subsets = [
    { work: 'delay' as const, care: 'inspect' as const, fabric: 'ordinary' as const },
    { work: 'accept' as const, care: 'repair' as const, fabric: 'ordinary' as const },
    { work: 'accept' as const, care: 'inspect' as const, fabric: 'treated' as const },
    { work: 'delay' as const, care: 'repair' as const, fabric: 'ordinary' as const },
    { work: 'delay' as const, care: 'inspect' as const, fabric: 'treated' as const },
    { work: 'accept' as const, care: 'repair' as const, fabric: 'treated' as const },
  ];
  for (const sub of subsets) {
    assert.equal(simulate({ ...BASELINE, ...sub }).saved, false);
  }
});

test('unaffordable win, no-op redundant lever at initialFit=1, and pure baseline', () => {
  // Unaffordable win (hire+repair+treated at 2/3, cost=80 > 65)
  const priceyWin = simulate({ ...BASELINE, work: 'hire', care: 'repair', fabric: 'treated' });
  assert.equal(priceyWin.saved, true);
  assert.equal(priceyWin.estimate.cost, 80);
  const labPricey = explainDecisions(priceyWin);
  assert.deepEqual(labPricey.minimal, [['work', 'care', 'fabric']]);
  assert.equal(labPricey.changes.find((c) => c.key === 'work')?.costDelta, 30);

  // Redundant no-op lever at initialFit=1.0: hiring adds +18 coins with zero physical effect
  const redundantWin = simulate({
    ...BASELINE,
    initialFit: 1.0,
    work: 'hire',
    care: 'repair',
    fabric: 'treated',
  });
  assert.equal(redundantWin.saved, true);
  const labRed = explainDecisions(redundantWin);
  const workCh = labRed.changes.find((c) => c.key === 'work')!;
  assert.equal(workCh.physicallyNull, true);
  assert.equal(workCh.necessary, false);
  assert.equal(workCh.savedWithout, true);
  assert.equal(workCh.costDelta, 18);
  assert.equal(workCh.firstTick, null);
  assert.deepEqual(labRed.minimal, [['care', 'fabric']]);

  // Pure baseline has zero changes, empty minimal, negative reserve
  const baseRun = simulate({ ...BASELINE });
  const labBase = explainDecisions(baseRun);
  assert.deepEqual(labBase.changes, []);
  assert.deepEqual(labBase.minimal, []);
  assert.equal(labBase.containsTick, null);
  assert.equal(labBase.weakest, 'stage');
  assert.ok(labBase.reserve < 0);
});

test('null-time subtraction guard, caching identity, and order invariance', () => {
  const winRun = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  // winRun.smokeTick is null at 12.6 m; deltaBoxTicks must be null (never subtracted as 0!)
  assert.equal(winRun.smokeTick, null);
  const lab1 = explainDecisions(winRun);
  for (const ch of lab1.changes) {
    assert.equal(ch.deltaBoxTicks, null, `${ch.key}: must not subtract null smokeTick as zero`);
  }

  // Caching returns identical frozen object by Run identity
  assert.equal(explainDecisions(winRun), lab1);
  assert.equal(robustness(winRun), robustness(winRun));

  // Order invariance: canonical key ordering ['work','care','fabric'] regardless of property order
  const reordered = simulate({
    seed: BASELINE.seed,
    portalWidth: BASELINE.portalWidth,
    initialFit: BASELINE.initialFit,
    fabric: 'treated',
    care: 'repair',
    work: 'delay',
  });
  assert.deepEqual(explainDecisions(reordered), lab1);
});

test('robustness grid covers widths × clamped fit offsets and deduplicates edges', () => {
  // Interior initialFit=2/3 -> 3 fits × 3 widths = 9 cells
  const mixedRun = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  const robMixed = robustness(mixedRun);
  assert.equal(robMixed.total, 9);
  assert.ok(robMixed.saved > 0 && robMixed.saved < 9, `expected mixed result, got ${robMixed.saved}/9`);

  // Higher initialFit=0.75 -> 9/9 invariant win
  const invWinRun = simulate({ ...BASELINE, initialFit: 0.75, work: 'delay', care: 'repair', fabric: 'treated' });
  const robWin = robustness(invWinRun);
  assert.equal(robWin.total, 9);
  assert.equal(robWin.saved, 9);

  // Edge deduplication at initialFit=1.0 and 0.0 -> 2 unique fits × 3 widths = 6 cells
  assert.deepEqual([...robustnessFitSamples(1.0)], [0.92, 1.0]);
  assert.deepEqual([...robustnessFitSamples(0.0)], [0.0, 0.08]);

  // With work='hire' at initialFit=1.0, both 0.92+1/3 and 1.0+1/3 clamp to 1.0 => 6/6 saved!
  const edgeHire = simulate({ ...BASELINE, initialFit: 1.0, work: 'hire', care: 'repair', fabric: 'treated' });
  const robEdgeHire = robustness(edgeHire);
  assert.equal(robEdgeHire.total, 6);
  assert.equal(robEdgeHire.saved, 6);

  // With work='accept' at initialFit=1.0, 0.92 jams (not saved) while 1.0 seals (saved) => 3/6 saved!
  const edgeAccept = simulate({ ...BASELINE, initialFit: 1.0, work: 'accept', care: 'repair', fabric: 'treated' });
  const robEdgeAccept = robustness(edgeAccept);
  assert.equal(robEdgeAccept.total, 6);
  assert.equal(robEdgeAccept.saved, 3);
});

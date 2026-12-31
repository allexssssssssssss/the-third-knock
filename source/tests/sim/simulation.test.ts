import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, SITE, ZONES } from '../../src/contracts/index';
import { scenarios } from '../../src/contracts/fixtures';
import {
  HIRE_MOBILIZATION_COST,
  PORTAL_HEIGHT_M,
  simulate,
  describeEstimateModel,
} from '../../src/sim/index';

function assertFramesEqual(
  a: ReturnType<ReturnType<typeof simulate>['at']>,
  b: ReturnType<ReturnType<typeof simulate>['at']>,
  label: string,
) {
  assert.equal(a.tick, b.tick, `${label}: tick`);
  assert.equal(a.closure, b.closure, `${label}: closure`);
  assert.equal(a.gapM, b.gapM, `${label}: gapM`);
  assert.equal(a.openM2, b.openM2, `${label}: openM2`);
  assert.equal(a.jammed, b.jammed, `${label}: jammed`);
  assert.equal(a.contained, b.contained, `${label}: contained`);
  assert.deepEqual(a.balance, b.balance, `${label}: balance`);
  for (const z of ZONES) {
    assert.deepEqual(a.zones[z], b.zones[z], `${label}: zone ${z}`);
  }
}

test('determinism: identical inputs produce bit-identical runs', () => {
  const r1 = simulate(scenarios.original!);
  const r2 = simulate({ ...scenarios.original! });

  assert.deepEqual(r1.estimate, r2.estimate);
  assert.deepEqual(r1.events, r2.events);
  assert.equal(r1.markTick, r2.markTick);
  assert.equal(r1.smokeTick, r2.smokeTick);
  assert.equal(r1.saved, r2.saved);

  for (let t = 0; t <= LAST_TICK; t += 15) {
    assertFramesEqual(r1.at(t), r2.at(t), `tick ${t}`);
  }
  assertFramesEqual(r1.at(LAST_TICK), r2.at(LAST_TICK), 'LAST_TICK');
});

test('cost-only null result: redundant hiring charges mobilization fee with zero physical change', () => {
  const complete = simulate(scenarios.complete!);
  const redundant = simulate(scenarios.redundant!);

  assert.equal(complete.estimate.builtFit, 1);
  assert.equal(redundant.estimate.builtFit, 1);
  assert.equal(complete.estimate.finalFit, redundant.estimate.finalFit);
  assert.equal(redundant.estimate.cost - complete.estimate.cost, HIRE_MOBILIZATION_COST);
  assert.ok(HIRE_MOBILIZATION_COST > 0);
  assert.equal(redundant.estimate.delayDays, complete.estimate.delayDays);

  assert.deepEqual(complete.events, redundant.events);
  assert.equal(complete.markTick, redundant.markTick);
  assert.equal(complete.smokeTick, redundant.smokeTick);
  assert.equal(complete.saved, redundant.saved);
  for (let t = 0; t <= LAST_TICK; t += 10) {
    assertFramesEqual(complete.at(t), redundant.at(t), `complete vs redundant tick ${t}`);
  }
});

test('hiring vs delaying: substitutes schedule days for labour coins with identical physics', () => {
  const hired = simulate(scenarios.extra!);
  const delayed = simulate(scenarios.delayed!);

  assert.equal(hired.estimate.finalFit, delayed.estimate.finalFit);
  assert.ok(hired.estimate.cost > delayed.estimate.cost);
  assert.equal(hired.estimate.delayDays, 0);
  assert.ok(delayed.estimate.delayDays > 0);

  assert.deepEqual(hired.events, delayed.events);
  assert.equal(hired.markTick, delayed.markTick);
  assert.equal(hired.smokeTick, delayed.smokeTick);
  assert.equal(hired.saved, delayed.saved);
  for (let t = 0; t <= LAST_TICK; t++) {
    assertFramesEqual(hired.at(t), delayed.at(t), `hire vs delay tick ${t}`);
  }
});

test('same finalFit via different work/care/initialFit paths produces identical physics', () => {
  // Path A: baseline (initialFit=2/3) + hire + inspect => builtFit=1, finalFit=0.92
  const pathA = simulate(scenarios.extra!);
  // Path B: initialFit=0.92 + accept + repair => builtFit=0.92, finalFit=0.92
  const pathB = simulate({
    ...BASELINE,
    work: 'accept',
    care: 'repair',
    initialFit: 0.92,
  });

  assert.equal(pathA.estimate.finalFit, 0.92);
  assert.equal(pathB.estimate.finalFit, 0.92);
  assert.notEqual(pathA.input.work, pathB.input.work);
  assert.notEqual(pathA.input.care, pathB.input.care);

  assert.deepEqual(pathA.events, pathB.events);
  for (let t = 0; t <= LAST_TICK; t += 15) {
    assertFramesEqual(pathA.at(t), pathB.at(t), `same finalFit tick ${t}`);
  }
});

test('intermediate fit and jam: sits strictly between original and extra, locked after jam', () => {
  const orig = simulate(scenarios.original!);
  const mid = simulate(scenarios.intermediate!);
  const extra = simulate(scenarios.extra!);

  assert.ok(orig.estimate.finalFit < mid.estimate.finalFit);
  assert.ok(mid.estimate.finalFit < extra.estimate.finalFit);

  const origEnd = orig.at(LAST_TICK);
  const midEnd = mid.at(LAST_TICK);
  const extraEnd = extra.at(LAST_TICK);

  assert.equal(origEnd.jammed, true);
  assert.equal(midEnd.jammed, true);
  assert.equal(extraEnd.jammed, true);

  assert.ok(origEnd.closure < midEnd.closure && midEnd.closure < extraEnd.closure);
  assert.ok(origEnd.gapM > midEnd.gapM && midEnd.gapM > extraEnd.gapM);

  const jamEv = mid.events.find((e) => e.kind === 'jam');
  assert.ok(jamEv, 'intermediate must emit jam event');
  const atJam = mid.at(jamEv.tick);
  for (let t = jamEv.tick; t <= LAST_TICK; t += 30) {
    const f = mid.at(t);
    assert.equal(f.jammed, true);
    assert.equal(f.closure, atJam.closure);
    assert.equal(f.gapM, atJam.gapM);
    assert.equal(f.openM2, atJam.openM2);
  }
});

test('bounded positions and exact gapM / openM2 derivation across normal and extreme inputs', () => {
  const edgeInputs = [
    scenarios.original!,
    { ...BASELINE, initialFit: -10, care: 'neglect' as const },
    { ...BASELINE, initialFit: 5, care: 'repair' as const, work: 'hire' as const },
    { ...BASELINE, initialFit: Number.NaN, portalWidth: 13.2 },
  ];

  for (const inp of edgeInputs) {
    const run = simulate(inp);
    for (let t = 0; t <= LAST_TICK; t += 5) {
      const f = run.at(t);
      assert.ok(f.closure >= 0 && f.closure <= 1, `closure out of bounds at tick ${t}`);
      assert.ok(f.gapM >= 0 && f.gapM <= PORTAL_HEIGHT_M + 1e-12, `gapM out of bounds at tick ${t}`);

      const expectedGap = PORTAL_HEIGHT_M * (1 - f.closure);
      assert.ok(Math.abs(f.gapM - expectedGap) < 1e-9, `gapM mismatch at tick ${t}`);
      const expectedArea = expectedGap * run.input.portalWidth;
      assert.ok(Math.abs(f.openM2 - expectedArea) < 1e-9, `openM2 mismatch at tick ${t}`);

      for (const z of ZONES) {
        assert.ok(f.zones[z].smoke >= 0 && f.zones[z].smoke <= 1);
        assert.ok(f.zones[z].heat >= 0 && f.zones[z].heat <= 1);
        assert.ok(Number.isFinite(f.zones[z].dose) && f.zones[z].dose >= 0);
      }
    }
  }
  assert.equal(simulate(edgeInputs[3]!).input.portalWidth, 13.2);
  assert.equal(simulate({ ...BASELINE, portalWidth: -5 }).input.portalWidth, SITE.portalWidth);
});

test('time travel scrubbing 0->600->90->240->0->600 matches fresh trajectories and clamps fractions', () => {
  const fresh = simulate(scenarios.intermediate!);
  const scrubbed = simulate(scenarios.intermediate!);

  const sequence = [0, 600, 90, 240, 0, 600];
  for (const tick of sequence) {
    assertFramesEqual(scrubbed.at(tick), fresh.at(tick), `scrub tick ${tick}`);
  }

  // Fractional rounding and limit clamping
  assertFramesEqual(scrubbed.at(239.6), fresh.at(240), 'round up');
  assertFramesEqual(scrubbed.at(240.4), fresh.at(240), 'round down');
  assertFramesEqual(scrubbed.at(-50), fresh.at(0), 'clamp low');
  assertFramesEqual(scrubbed.at(9999), fresh.at(LAST_TICK), 'clamp high');
  assertFramesEqual(scrubbed.at(Number.NaN), fresh.at(0), 'NaN -> 0');

  // Verify estimate documentation helper is usable and pure
  const doc = describeEstimateModel();
  assert.ok(doc.workFitGain > 0 && doc.hireMobilizationCost > 0);
});

test('seed independence: interleaving another branch does not alter results', () => {
  const baselineA = simulate({ ...BASELINE, seed: 1873 });
  const altSeed = simulate({ ...BASELINE, seed: 9999 });
  const baselineB = simulate({ ...BASELINE, seed: 1873 });

  assert.equal(baselineA.at(600).closure, baselineB.at(600).closure);
  assert.equal(baselineA.at(LAST_TICK).balance.emitted, baselineB.at(LAST_TICK).balance.emitted);
  // Different seeds remain close but deterministically distinct
  assert.notEqual(baselineA.at(300).balance.emitted, altSeed.at(300).balance.emitted);
  assert.equal(baselineA.estimate.finalFit, altSeed.estimate.finalFit);
});

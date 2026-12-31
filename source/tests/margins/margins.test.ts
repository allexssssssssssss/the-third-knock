import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE,
  LAST_TICK,
  NIGHT,
  type Inputs,
  type Protection,
} from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import {
  FIRST_KIND_ORDER,
  MARGIN_DIFF_THRESHOLD,
  marginal,
  type FirstDiffKind,
  type Margin,
  type Sample,
  type Trace,
} from '../../src/margins/index';

function assertAllFiniteSample(s: Sample, label: string) {
  for (const [k, v] of Object.entries(s)) {
    assert.ok(typeof v === 'number' && Number.isFinite(v), `${label}.${k} not finite: ${v}`);
  }
}

test('marginal computes exact counterfactuals for store, water, and attic against independent reruns', () => {
  const combinedInput: Inputs = {
    ...NIGHT,
    store: 'depot',
    water: 'pump',
    attic: 'partition',
  };
  const beforeSnap = structuredClone(combinedInput);
  const run = simulate(combinedInput);
  const runInputSnap = structuredClone(run.input);

  const expectedCost: Record<Protection, number> = { store: 8, water: 12, attic: 15 };
  const sampleTicks = [0, 1, 83, 252, 253, 500, 813, 814, 1200, 1800];

  for (const key of ['store', 'water', 'attic'] as const) {
    const m: Margin | null = marginal(run, key);
    assert.ok(m !== null, `expected non-null margin for ${key}`);
    assert.equal(m.key, key);
    assert.equal(m.cost, expectedCost[key]);
    assert.ok(m.firstTick !== null && m.firstKind !== null, `expected physical effect for ${key}`);
    assert.ok(FIRST_KIND_ORDER.includes(m.firstKind as FirstDiffKind));

    // Independent rerun with key strictly deleted from input
    const manualWithout: Inputs = { ...run.input };
    delete manualWithout[key];
    assert.equal(key in manualWithout, false);
    assert.equal(manualWithout.period, '1873');
    const indep = simulate(manualWithout);

    assert.equal(m.withoutWork.smokeTick, indep.smokeTick);
    assert.equal(m.withoutWork.markTick, indep.markTick);
    assert.equal(m.withoutWork.contained, indep.at(LAST_TICK).contained);
    assert.equal(m.withoutWork.saved, indep.saved);

    for (const t of sampleTicks) {
      const pair = m.at(t);
      assertAllFiniteSample(pair.withWork, `${key}@${t}.with`);
      assertAllFiniteSample(pair.withoutWork, `${key}@${t}.without`);
      assert.equal(pair.withoutWork.stageHeat, indep.at(t).zones.stage.heat);
      assert.equal(pair.withoutWork.roofHeat, indep.at(t).zones.roof.heat);
      assert.equal(pair.withoutWork.hallSmoke, indep.at(t).zones.hall.smoke);
      if (key === 'water') {
        assert.equal(pair.withoutWork.reserve, 0);
        assert.equal(pair.withoutWork.delivery, 0);
      }
    }
  }

  // Causal ordering checks
  const waterM = marginal(run, 'water')!;
  const atticM = marginal(run, 'attic')!;
  assert.ok(waterM.firstTick! > 252, `water cannot act before t=8.4s (tick 252), got ${waterM.firstTick}`);
  assert.equal(atticM.firstKind, 'heat');

  // Verify input immutability
  assert.deepEqual(combinedInput, beforeSnap);
  assert.deepEqual(run.input, runInputSnap);
});

test('unsupported, unselected, and invalid/prototype keys return null', () => {
  const baseRun = simulate(BASELINE);
  const nightEmpty = simulate(NIGHT);
  const waterOnly = simulate({ ...NIGHT, water: 'pump' });

  for (const key of ['store', 'water', 'attic'] as const) {
    assert.equal(marginal(baseRun, key), null);
    assert.equal(marginal(nightEmpty, key), null);
  }
  assert.equal(marginal(waterOnly, 'store'), null);
  assert.equal(marginal(waterOnly, 'attic'), null);
  assert.ok(marginal(waterOnly, 'water') !== null);

  for (const bad of ['toString', 'constructor', '__proto__', 'valueOf', undefined, null, ['water']]) {
    assert.equal(marginal(waterOnly, bad as unknown as Protection), null);
  }
});

test('zero physical effect when fuel difference does not change physics (price/fuel alone ignored)', () => {
  // delay + repair + treated starves fire well before fuel hits 0.084
  const starvedWithStore = simulate({
    ...NIGHT,
    work: 'delay',
    care: 'repair',
    fabric: 'treated',
    store: 'depot',
  });
  const m = marginal(starvedWithStore, 'store');
  assert.ok(m !== null);
  assert.equal(m.cost, 8);
  assert.equal(m.firstTick, null);
  assert.equal(m.firstKind, null);
  assert.equal(m.withWork.saved, true);
  assert.equal(m.withoutWork.saved, true);
  // Prove fuel differs even though physical effect is null
  assert.notEqual(m.at(0).withWork.fuel, m.at(0).withoutWork.fuel);
});

test('final status flip (saved: true vs false) when water pump is removed', () => {
  const r = simulate({
    ...NIGHT,
    work: 'hire',
    care: 'neglect',
    fabric: 'treated',
    water: 'pump',
    initialFit: 2 / 3,
    portalWidth: 12,
  });
  const m = marginal(r, 'water');
  assert.ok(m !== null);
  assert.equal(m.cost, 12);
  assert.equal(m.withWork.saved, true);
  assert.equal(m.withoutWork.saved, false);
  assert.ok(m.withWork.peakFire < m.withoutWork.peakFire);
  assert.ok(m.withWork.peakRoof < m.withoutWork.peakRoof);
});

test('WeakMap caching, repeat calls, A->B->A reversibility, and tick clamping/rounding', () => {
  const runA = simulate({ ...NIGHT, water: 'pump', attic: 'partition' });
  const runB = simulate({ ...NIGHT, store: 'depot', water: 'pump' });

  const mA1 = marginal(runA, 'water')!;
  const mA1Again = marginal(runA, 'water')!;
  assert.equal(mA1, mA1Again, 'must return identical cached Margin object');

  const s900Before = mA1.at(900);
  const mB = marginal(runB, 'store')!;
  mB.at(1800);
  mA1.at(0);
  const s900After = mA1.at(900);
  assert.deepEqual(s900After, s900Before);

  // Fractional, negative, overflow, NaN, and Infinity clamping matches run.at()
  assert.deepEqual(mA1.at(-50), mA1.at(0));
  assert.deepEqual(mA1.at(-0.4), mA1.at(0));
  assert.deepEqual(mA1.at(0.4), mA1.at(0));
  assert.deepEqual(mA1.at(0.6), mA1.at(1));
  assert.deepEqual(mA1.at(900.49), mA1.at(900));
  assert.deepEqual(mA1.at(900.51), mA1.at(901));
  assert.deepEqual(mA1.at(2500), mA1.at(LAST_TICK));
  // Matches src/sim/index.ts clampTick(): non-finite queries return tick 0.
  assert.deepEqual(mA1.at(Number.NaN), mA1.at(0));
  assert.deepEqual(mA1.at(Number.POSITIVE_INFINITY), mA1.at(0));
  assert.deepEqual(mA1.at(Number.NEGATIVE_INFINITY), mA1.at(0));

  // Verify exported threshold and exact Trace keys
  assert.equal(MARGIN_DIFF_THRESHOLD, 1e-5);
  const tr: Trace = mA1.withWork;
  assert.deepEqual(
    Object.keys(tr).sort(),
    ['contained', 'hallLoss', 'markTick', 'peakFire', 'peakRoof', 'roofLoss', 'saved', 'smokeTick', 'stageLoss'],
  );
});

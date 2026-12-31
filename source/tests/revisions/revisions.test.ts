import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, NIGHT, type Inputs } from '../../src/contracts/index';
import { computeEstimate, simulate } from '../../src/sim/index';
import { encodeReceipt } from '../../src/engineering/receipt';
import {
  REVISION_BUDGET_LIMIT,
  createRevisionSearch,
  type RevisionOptions,
} from '../../src/revisions/index';

function runAll(input: Readonly<Inputs>, options?: RevisionOptions, chunk = 50) {
  const s = createRevisionSearch(input, options);
  while (!s.step(chunk)) {
    // advance
  }
  return s.result();
}

test('unsupported inputs return status=unsupported with zero simulations', () => {
  const badCases: [unknown, RevisionOptions?][] = [
    [BASELINE], // missing period: '1873'
    [{ ...NIGHT, legacyRoof: true }], // ttk3
    [{ ...NIGHT, seating: 'cane', aisles: 'side' }], // ttk2
    [{ ...NIGHT, drape: 'short' }], // ttk2
    [{ ...NIGHT, work: 'hire', care: 'repair', fabric: 'treated' }], // cost 80 > 65
    [{ ...NIGHT, initialFit: Number.NaN }],
    [{ ...NIGHT, initialFit: 1.2 }],
    [{ ...NIGHT, portalWidth: 2 }],
    [{ ...NIGHT, seed: -1 }],
    [{ ...NIGHT, work: 'invalid' }],
    [{ ...NIGHT, store: 'unknown' }],
    [NIGHT, { lock: 'portalWidth' as unknown as 'work' }],
    [NIGHT, { keepDate: 'yes' as unknown as boolean }],
    [null],
  ];

  for (const [inp, opts] of badCases) {
    const s = createRevisionSearch(inp as Inputs, opts);
    assert.equal(s.done, true);
    assert.equal(s.simulationsRun, 0);
    assert.equal(s.step(5), true);
    const r = s.result();
    assert.equal(r.status, 'unsupported');
    assert.equal(r.revisedInput, null);
    assert.equal(s.hint(), null);
  }
});

test('step(limit) validates argument and limit=0 runs zero simulations', () => {
  const s = createRevisionSearch(NIGHT);
  assert.equal(s.step(0), false);
  assert.equal(s.simulationsRun, 0);
  assert.equal(s.result().status, 'pending');

  for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => s.step(bad), RangeError);
  }
});

test('already saved input stops after exactly 1 simulation with early stop', () => {
  const saved: Inputs = { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' };
  const s = createRevisionSearch(saved);
  assert.equal(s.step(1), true);
  const r = s.result();
  assert.equal(r.status, 'saved');
  assert.equal(r.simulationsRun, 1);
  assert.equal(r.evaluatedCandidates, 0);
  assert.equal(r.skippedByEarlyStop, r.totalCandidates);
  assert.deepEqual(r.changedKeys, []);
  assert.equal(s.hint(), null);
  assert.equal(r.costBefore, 50);
  assert.equal(r.costAfter, 50);
  assert.equal(r.daysBefore, 21);
  assert.equal(r.daysAfter, 21);
});

test('exact minimal revisions for 1, 2, 3, and 4 edits across initialFit values', () => {
  // 1 edit: NIGHT + treated -> add delay (cost 32, days 21)
  const one = runAll({ ...NIGHT, fabric: 'treated' });
  assert.equal(one.status, 'found');
  assert.deepEqual(one.changedKeys, ['work']);
  assert.equal(one.costAfter, 32);
  assert.equal(one.daysAfter, 21);
  assert.equal(one.hintKey, 'work');

  // 2 edits: NIGHT -> delay + treated (cost 32, days 21)
  const two = runAll(NIGHT);
  assert.equal(two.status, 'found');
  assert.deepEqual(two.changedKeys, ['work', 'fabric']);
  assert.equal(two.costAfter, 32);
  assert.equal(two.daysAfter, 21);
  assert.equal(two.hintKey, 'fabric');

  // 3 edits: accept + neglect + ordinary + depot + partition -> delay + inspect + treated (cost 55, days 21; cheaper than pump=57)
  const three = runAll({
    period: '1873',
    work: 'accept',
    care: 'neglect',
    fabric: 'ordinary',
    store: 'depot',
    attic: 'partition',
    initialFit: 2 / 3,
    portalWidth: 12.6,
    seed: 1873,
  });
  assert.equal(three.status, 'found');
  assert.deepEqual(three.changedKeys, ['work', 'care', 'fabric']);
  assert.equal(three.costAfter, 55);
  assert.equal(three.daysAfter, 21);

  // 4 edits: fit=0.5 accept + neglect + ordinary -> delay + inspect + treated + pump (cost 44, days 21)
  const four = runAll({
    period: '1873',
    work: 'accept',
    care: 'neglect',
    fabric: 'ordinary',
    initialFit: 0.5,
    portalWidth: 12.6,
    seed: 1873,
  });
  assert.equal(four.status, 'found');
  assert.deepEqual(four.changedKeys, ['work', 'care', 'fabric', 'water']);
  assert.equal(four.costAfter, 44);
  assert.equal(four.daysAfter, 21);

  // Verify every revisedInput really saves in simulate(), respects budget, preserves seed/fit/width, and encodes cleanly
  for (const res of [one, two, three, four]) {
    const rev = res.revisedInput!;
    assert.equal(rev.initialFit, res.baseInput.initialFit);
    assert.equal(rev.portalWidth, res.baseInput.portalWidth);
    assert.equal(rev.seed, res.baseInput.seed);
    assert.equal(rev.period, '1873');
    assert.ok(computeEstimate(rev).cost <= REVISION_BUDGET_LIMIT);
    assert.equal(simulate(rev).saved, true);
    assert.ok(encodeReceipt({ input: rev, tick: 900, angle: 'house', guess: 'mark-first', split: 0.5 }));
    assert.ok(res.skippedByEarlyStop > 0);
  }
});

test('constraints keepDate and lock, plus exact none cases', () => {
  // NIGHT with keepDate: true cannot use delay -> must hire + treated (cost 62, days 0)
  const keep = runAll(NIGHT, { keepDate: true });
  assert.equal(keep.status, 'found');
  assert.deepEqual(keep.changedKeys, ['work', 'fabric']);
  assert.equal(keep.revisedInput!.work, 'hire');
  assert.equal(keep.costAfter, 62);
  assert.equal(keep.daysAfter, 0);

  // NIGHT with lock: 'fabric' or lock: 'work' -> impossible
  assert.equal(runAll(NIGHT, { lock: 'fabric' }).status, 'none');
  assert.equal(runAll(NIGHT, { lock: 'work' }).status, 'none');

  // NIGHT with neglect, lock: 'care' -> delay + treated + pump (cost 34, days 21)
  const lockCare = runAll({ ...NIGHT, care: 'neglect' }, { lock: 'care' });
  assert.equal(lockCare.status, 'found');
  assert.deepEqual(lockCare.changedKeys, ['work', 'fabric', 'water']);
  assert.equal(lockCare.costAfter, 34);
  assert.equal(lockCare.daysAfter, 21);

  // fit=0.5 accept+neglect+ordinary with keepDate or lock: 'water' -> impossible
  const fitHalf: Inputs = {
    period: '1873',
    work: 'accept',
    care: 'neglect',
    fabric: 'ordinary',
    initialFit: 0.5,
    portalWidth: 12.6,
    seed: 1873,
  };
  assert.equal(runAll(fitHalf, { keepDate: true }).status, 'none');
  assert.equal(runAll(fitHalf, { lock: 'water' }).status, 'none');
});

test('chunk-size invariance, interleaved searches, cancel(), and zero input mutation', () => {
  const inputCopy = structuredClone(NIGHT);
  const r1 = runAll(NIGHT, undefined, 1);
  const r3 = runAll(NIGHT, undefined, 3);
  const r10 = runAll(NIGHT, undefined, 10);
  const r500 = runAll(NIGHT, undefined, 500);
  assert.deepEqual(r3, r1);
  assert.deepEqual(r10, r1);
  assert.deepEqual(r500, r1);
  assert.deepEqual(NIGHT, inputCopy);

  // Interleave two independent searches
  const sA = createRevisionSearch(NIGHT);
  const sB = createRevisionSearch({ ...NIGHT, fabric: 'treated' });
  while (!sA.done || !sB.done) {
    if (!sA.done) sA.step(1);
    if (!sB.done) sB.step(1);
  }
  assert.deepEqual(sA.result(), r1);
  assert.equal(sB.result().status, 'found');
  assert.deepEqual(sB.result().changedKeys, ['work']);

  // Cancel releases queue and halts further simulations
  const c = createRevisionSearch(NIGHT, { lock: 'fabric' });
  assert.equal(c.step(2), false);
  const runsBefore = c.simulationsRun;
  c.cancel();
  assert.equal(c.done, true);
  assert.equal(c.step(10), true);
  assert.equal(c.simulationsRun, runsBefore);
  assert.equal(c.result().status, 'none');
  assert.equal(c.result().reason, 'cancelled');
  assert.equal(c.hint(), null);
});

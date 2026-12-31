import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT, type Inputs } from '../../src/contracts/index';
import { computeEstimate, simulate } from '../../src/sim/index';
import { change } from '../../src/app/studio';
import { openingResult } from '../../src/app/premiere';
import {
  REVISION_BUDGET_LIMIT,
  createRevisionSearch,
  type RevisionOptions,
  type RevisionResult,
} from '../../src/revisions/index';

function runAll(input: Readonly<Inputs>, options?: RevisionOptions, chunk = 50) {
  const s = createRevisionSearch(input, options);
  while (!s.step(chunk)) {
    // advance
  }
  return s.result();
}

function replayStudioPath(base: Readonly<Inputs>, res: RevisionResult): Inputs {
  assert.equal(res.status, 'found');
  assert.ok(res.revisedInput !== null);
  assert.equal(res.path.length, res.changedKeys.length);
  assert.ok(res.daysBefore !== null && res.daysAfter !== null);
  const maxDays = Math.max(res.daysBefore, res.daysAfter);
  const seenKeys = new Set<string>();

  let cur: Inputs = structuredClone(base);
  for (const step of res.path) {
    assert.ok(Object.isFrozen(step));
    assert.ok(!seenKeys.has(step.key), `duplicate step key: ${step.key}`);
    seenKeys.add(step.key);
    assert.ok(res.changedKeys.includes(step.key), `extra edit outside changedKeys: ${step.key}`);
    const parts = step.command.split(':');
    assert.equal(parts.length, 2, `invalid command format: ${step.command}`);
    const [cmdKey, cmdVal] = parts;
    assert.equal(cmdKey, step.key);

    const next = change(cur, cmdKey!, cmdVal!);
    assert.ok(next !== null, `studio change() rejected ${step.command}`);
    assert.equal(next.period, '1873');
    assert.equal(next.seed, base.seed);
    assert.equal(next.portalWidth, base.portalWidth);
    assert.equal(next.initialFit, base.initialFit);

    const est = computeEstimate(next);
    assert.equal(est.cost, step.cost, `step cost mismatch on ${step.command}`);
    assert.equal(est.delayDays, step.days, `step days mismatch on ${step.command}`);
    assert.ok(est.cost <= REVISION_BUDGET_LIMIT, `intermediate cost ${est.cost} > ${REVISION_BUDGET_LIMIT} on ${step.command}`);
    assert.ok(est.delayDays <= maxDays, `intermediate days ${est.delayDays} > ${maxDays} on ${step.command}`);
    assert.ok(step.reason === 'date' || step.reason === 'budget' || step.reason === 'work');
    cur = next;
  }

  assert.equal(seenKeys.size, res.changedKeys.length);
  assert.deepEqual(cur, res.revisedInput);
  return cur;
}

const ant111: Inputs = {
  period: '1873',
  work: 'accept',
  care: 'neglect',
  fabric: 'treated',
  store: 'depot',
  water: 'pump',
  attic: 'partition',
  initialFit: 2 / 3,
  portalWidth: 12.6,
  seed: 1873,
};

const hit000: Inputs = {
  period: '1873',
  work: 'hire',
  care: 'inspect',
  fabric: 'treated',
  initialFit: 2 / 3,
  portalWidth: 12.6,
  seed: 1873,
};

const hnt010: Inputs = {
  period: '1873',
  work: 'hire',
  care: 'neglect',
  fabric: 'treated',
  water: 'pump',
  initialFit: 2 / 3,
  portalWidth: 12.6,
  seed: 1873,
};

test('onTime validation and empty path for non-found statuses', () => {
  const bad = createRevisionSearch(NIGHT, { onTime: 'yes' as unknown as boolean });
  assert.equal(bad.done, true);
  assert.equal(bad.simulationsRun, 0);
  const badRes = bad.result();
  assert.equal(badRes.status, 'unsupported');
  assert.deepEqual(badRes.path, []);
  assert.equal(badRes.options.onTime, false);

  const legacy = createRevisionSearch({ ...NIGHT, legacyRoof: true }, { onTime: true });
  assert.equal(legacy.result().status, 'unsupported');
  assert.deepEqual(legacy.result().path, []);
  assert.equal(legacy.result().options.onTime, true);

  const pending = createRevisionSearch(NIGHT, { onTime: true });
  assert.equal(pending.result().status, 'pending');
  assert.deepEqual(pending.result().path, []);

  const deadEnd = runAll(NIGHT, { onTime: true, lock: 'fabric' });
  assert.equal(deadEnd.status, 'none');
  assert.deepEqual(deadEnd.path, []);

  const saved = runAll(hit000, { onTime: true });
  assert.equal(saved.status, 'saved');
  assert.deepEqual(saved.path, []);
});

test('initially won Play starts stop at saved in 1 simulation with onTime=true', () => {
  for (const start of [hit000, hnt010]) {
    const baseRun = simulate(start);
    assert.equal(openingResult(baseRun).won, true);

    const s = createRevisionSearch(start, { onTime: true });
    assert.equal(s.step(1), true);
    const r = s.result();
    assert.equal(r.status, 'saved');
    assert.equal(r.simulationsRun, 1);
    assert.equal(r.evaluatedCandidates, 0);
    assert.equal(r.skippedByEarlyStop, r.totalCandidates);
    assert.deepEqual(r.path, []);
    assert.deepEqual(r.changedKeys, []);
    assert.equal(r.daysBefore, 0);
    assert.equal(r.daysAfter, 0);
    assert.equal(s.hint(), null);
  }
});

test('late-but-saved Play starts are not accepted as saved when onTime=true', () => {
  const lateSavedStarts: Inputs[] = [
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' }, // drt-000
    { ...NIGHT, work: 'delay', care: 'inspect', fabric: 'treated' }, // dit-000
    { ...NIGHT, work: 'delay', care: 'neglect', fabric: 'treated', water: 'pump' }, // dnt-010
    {
      period: '1873',
      work: 'delay',
      care: 'neglect',
      fabric: 'treated',
      store: 'depot',
      water: 'pump',
      attic: 'partition',
      initialFit: 2 / 3,
      portalWidth: 12.6,
      seed: 1873,
    }, // dnt-111
  ];

  for (const start of lateSavedStarts) {
    const baseRun = simulate(start);
    assert.equal(baseRun.saved, true);
    assert.ok(baseRun.estimate.delayDays > 0);
    assert.equal(openingResult(baseRun).won, false);

    // Without onTime (P16 behavior preserved): stops immediately as saved
    const free = runAll(start);
    assert.equal(free.status, 'saved');
    assert.equal(free.simulationsRun, 1);
    assert.deepEqual(free.path, []);

    // With onTime: true: honestly searches for delayDays === 0 win
    const onTime = runAll(start, { onTime: true });
    assert.equal(onTime.status, 'found');
    assert.equal(onTime.daysAfter, 0);
    assert.ok(onTime.simulationsRun > 1);
    const rev = replayStudioPath(start, onTime);
    const revRun = simulate(rev);
    assert.equal(openingResult(revRun).won, true);
  }
});

test('factory-parameter ant111 frees budget before hire (never hits 87 coins)', () => {
  const baseEst = computeEstimate(ant111);
  assert.equal(baseEst.cost, 57);
  assert.equal(baseEst.delayDays, 0);

  // Verify naive work:hire directly exceeds budget at 87 coins
  const naiveHire = change(ant111, 'work', 'hire');
  assert.ok(naiveHire !== null);
  assert.equal(computeEstimate(naiveHire).cost, 87);
  assert.ok(computeEstimate(naiveHire).cost > REVISION_BUDGET_LIMIT);

  const res = runAll(ant111, { onTime: true });
  assert.equal(res.status, 'found');
  assert.deepEqual(res.revisedInput, hnt010);
  assert.deepEqual(res.changedKeys, ['work', 'store', 'attic']);
  assert.equal(res.hintKey, 'work');
  assert.equal(res.costBefore, 57);
  assert.equal(res.costAfter, 64);
  assert.equal(res.daysBefore, 0);
  assert.equal(res.daysAfter, 0);
  assert.deepEqual(
    res.path.map((s) => ({ key: s.key, command: s.command, cost: s.cost, days: s.days, reason: s.reason })),
    [
      { key: 'attic', command: 'attic:keep', cost: 42, days: 0, reason: 'budget' },
      { key: 'store', command: 'store:keep', cost: 34, days: 0, reason: 'budget' },
      { key: 'work', command: 'work:hire', cost: 64, days: 0, reason: 'work' },
    ],
  );

  const replayed = replayStudioPath(ant111, res);
  assert.equal(openingResult(simulate(replayed)).won, true);
});

test('meaningful ordering: schedule first when affordable, budget first when blocked, keep removals', () => {
  // dnt-000 -> hnt-010 (cost 22 -> 64, days 21 -> 0): removing delay first hits cost 52 <= 65, so reason='date' first
  const dnt000: Inputs = {
    period: '1873',
    work: 'delay',
    care: 'neglect',
    fabric: 'treated',
    initialFit: 2 / 3,
    portalWidth: 12.6,
    seed: 1873,
  };
  const r1 = runAll(dnt000, { onTime: true });
  assert.equal(r1.status, 'found');
  assert.equal(r1.path[0]!.key, 'work');
  assert.equal(r1.path[0]!.command, 'work:hire');
  assert.equal(r1.path[0]!.reason, 'date');
  assert.ok(r1.path[0]!.cost <= REVISION_BUDGET_LIMIT);
  replayStudioPath(dnt000, r1);

  // drt-000 -> hit-000 (cost 50 -> 62, days 21 -> 0): direct hire is 80 > 65, so repair->inspect ('budget') comes before work:hire ('date')
  const drt000: Inputs = {
    period: '1873',
    work: 'delay',
    care: 'repair',
    fabric: 'treated',
    initialFit: 2 / 3,
    portalWidth: 12.6,
    seed: 1873,
  };
  const r2 = runAll(drt000, { onTime: true });
  assert.equal(r2.status, 'found');
  assert.equal(r2.path[0]!.key, 'care');
  assert.equal(r2.path[0]!.command, 'care:inspect');
  assert.equal(r2.path[0]!.reason, 'budget');
  assert.equal(r2.path[1]!.key, 'work');
  assert.equal(r2.path[1]!.command, 'work:hire');
  assert.equal(r2.path[1]!.reason, 'date');
  replayStudioPath(drt000, r2);

  // water:keep removal: aot-010 -> hnt-010? check dnt-010 -> hit-000 when lock='care' is impossible, use ant-111 with keepDate=true or check water:keep directly
  // In fit=1, onTime=true on accept+neglect+ordinary+water:pump -> verify path replay and keep commands work cleanly
  const fit1Water: Inputs = {
    period: '1873',
    work: 'delay',
    care: 'inspect',
    fabric: 'ordinary',
    water: 'pump',
    initialFit: 1,
    portalWidth: 12.6,
    seed: 1873,
  };
  const r3 = runAll(fit1Water, { onTime: true });
  assert.equal(r3.status, 'found');
  assert.equal(r3.daysAfter, 0);
  replayStudioPath(fit1Water, r3);
});

test('onTime combines with lock and keepDate and works across initialFit presets', () => {
  // fit=0.5 has zero on-time winning plans
  const fitHalf: Inputs = { ...NIGHT, initialFit: 0.5 };
  assert.equal(runAll(fitHalf, { onTime: true }).status, 'none');

  // fit=1 supports on-time wins without hiring (e.g. lock='work' on accept+neglect+ordinary)
  const fitOne: Inputs = {
    period: '1873',
    work: 'accept',
    care: 'neglect',
    fabric: 'ordinary',
    initialFit: 1,
    portalWidth: 12.6,
    seed: 1873,
  };
  const rFitOne = runAll(fitOne, { onTime: true, lock: 'work' });
  assert.equal(rFitOne.status, 'found');
  assert.equal(rFitOne.daysAfter, 0);
  assert.equal(rFitOne.revisedInput!.work, 'accept');
  replayStudioPath(fitOne, rFitOne);

  // Late start with onTime: true and lock: 'work' -> impossible
  const drt000: Inputs = { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' };
  assert.equal(runAll(drt000, { onTime: true, lock: 'work' }).status, 'none');

  // Combine onTime + keepDate on late start
  const rBoth = runAll(drt000, { onTime: true, keepDate: true });
  assert.equal(rBoth.status, 'found');
  assert.equal(rBoth.daysAfter, 0);
  assert.equal(openingResult(simulate(replayStudioPath(drt000, rBoth))).won, true);

  // Combine onTime + lock: 'attic' on ant111 (cannot remove attic -> cannot free enough coins -> none)
  assert.equal(runAll(ant111, { onTime: true, lock: 'attic' }).status, 'none');
});

test('chunk-size invariance, cancel(), repeatability, and zero mutation with onTime=true', () => {
  const snapshot = structuredClone(ant111);
  const r1 = runAll(ant111, { onTime: true }, 1);
  const r2 = runAll(ant111, { onTime: true }, 2);
  const r500 = runAll(ant111, { onTime: true }, 500);
  assert.deepEqual(r2, r1);
  assert.deepEqual(r500, r1);
  assert.deepEqual(runAll(ant111, { onTime: true }, 1), r1);
  assert.deepEqual(ant111, snapshot);

  const c = createRevisionSearch(NIGHT, { onTime: true, lock: 'fabric' });
  assert.equal(c.step(3), false);
  const beforeRuns = c.simulationsRun;
  c.cancel();
  assert.equal(c.done, true);
  assert.equal(c.step(20), true);
  assert.equal(c.simulationsRun, beforeRuns);
  assert.equal(c.result().status, 'none');
  assert.equal(c.result().reason, 'cancelled');
  assert.deepEqual(c.result().path, []);
  assert.equal(c.hint(), null);
});

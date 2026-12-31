import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERSION } from '../../src/contracts/index';
import { runParameterSweep } from '../../src/engineering/index';

test('parameter sweep covers 18 decision runs, boundaries, and seed uncertainty compactly', () => {
  const sweep = runParameterSweep();
  const json = JSON.stringify(sweep);

  assert.equal(sweep.contractVersion, VERSION);
  assert.equal(sweep.milestone, 'P2');
  assert.ok(json.length < 40_000, `sweep JSON too large: ${json.length} bytes`);

  // Under P4's conservative rule (qFire <= 0.05 sustained >= 2 s), persistent-gap inspect+treated no longer wins.
  assert.equal(sweep.decisionGrid.length, 18);
  assert.equal(sweep.decisionSummary.totalRuns, 18);
  assert.equal(sweep.decisionSummary.savedCount, 2);
  assert.deepEqual([...sweep.decisionSummary.savedCombos].sort(), [
    'delay+repair+treated',
    'hire+repair+treated',
  ]);
  assert.equal(sweep.decisionSummary.partialHallRepairableCount, 9);
  assert.equal(sweep.decisionSummary.allLostCount, 7);
  assert.equal(sweep.decisionSummary.hireDelayEquivalencePairs, 6);
  assert.equal(sweep.decisionSummary.hireDelayAllPhysicallyEquivalent, true);

  // Confirm 0.95 jam boundary across portal widths
  const at92 = sweep.boundaryGrid.filter((r) => r.initialFit === 0.92);
  const at95 = sweep.boundaryGrid.filter((r) => r.initialFit === 0.95);
  assert.ok(at92.every((r) => r.jammed === true));
  assert.ok(at95.every((r) => r.jammed === false));

  // Confirm width-driven outcome transition at tieCase (0.95)
  const outcomes95 = at95
    .sort((a, b) => a.portalWidth - b.portalWidth)
    .map((r) => r.predictionOutcome);
  assert.deepEqual(outcomes95, ['mark-first', 'tie', 'smoke-first']);

  // Seed uncertainty preserves qualitative outcome invariants
  assert.equal(sweep.seedUncertainty.length, 5);
  for (const row of sweep.seedUncertainty) {
    assert.equal(row.savedInvariant, true, `${row.scenario}: saved must be seed-invariant`);
    assert.equal(row.damageInvariant, true, `${row.scenario}: damage must be seed-invariant`);
  }
});

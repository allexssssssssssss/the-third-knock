import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERSION, type Run } from '../../src/contracts/index';
import { MASS_BALANCE_TOLERANCE, simulate } from '../../src/sim/index';
import {
  PORTAL_WIDTH_SAMPLES,
  REPRESENTATIVE_SCENARIOS,
  buildRepresentativeFixture,
  compareRuns,
  evaluatePrediction,
  sampleTrace,
  summarizeSensitivity,
  traceDiff,
} from '../../src/engineering/index';

test('compareRuns detects cost-only null result, identical runs, and material divergence', () => {
  const complete = simulate(REPRESENTATIVE_SCENARIOS.complete!);
  const redundant = simulate(REPRESENTATIVE_SCENARIOS.redundant!);
  const nullCmp = compareRuns(complete, redundant);

  assert.equal(nullCmp.isPhysicallyIdentical, true);
  assert.equal(nullCmp.costOnlyNullResult, true);
  assert.equal(nullCmp.firstPhysicalDivergence, null);
  assert.equal(nullCmp.firstMaterialConsequence, null);
  assert.ok(nullCmp.estimateDelta.cost > 0);
  assert.equal(nullCmp.estimateDelta.finalFit, 0);

  const selfCmp = compareRuns(complete, complete);
  assert.equal(selfCmp.isPhysicallyIdentical, true);
  assert.equal(selfCmp.costOnlyNullResult, false);

  const ord = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const trt = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const matCmp = compareRuns(ord, trt);
  assert.equal(matCmp.isPhysicallyIdentical, false);
  assert.equal(matCmp.costOnlyNullResult, false);
  assert.ok(matCmp.firstPhysicalDivergence !== null);
  assert.ok(matCmp.firstMaterialConsequence !== null);
  assert.ok(
    matCmp.firstPhysicalDivergence.tick <= matCmp.firstMaterialConsequence.tick,
    'first physical divergence must not occur after first material consequence',
  );
  assert.equal(matCmp.milestones.base.saved, false);
  assert.equal(matCmp.milestones.alt.saved, true);
});

test('evaluatePrediction reports all four outcome categories', () => {
  assert.equal(
    evaluatePrediction(simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!)).outcome,
    'mark-first',
  );
  assert.equal(
    evaluatePrediction(simulate(REPRESENTATIVE_SCENARIOS.preservedHire!)).outcome,
    'mark-first',
  );
  assert.equal(
    evaluatePrediction(simulate(REPRESENTATIVE_SCENARIOS.smokeBeforeMark!)).outcome,
    'smoke-first',
  );
  assert.equal(
    evaluatePrediction(simulate(REPRESENTATIVE_SCENARIOS.tieCase!)).outcome,
    'tie',
  );

  // Synthetic stub to verify 'neither' handling when both milestones are unreachable
  const baseRun = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const neitherStub: Run = { ...baseRun, markTick: null, smokeTick: null };
  assert.equal(evaluatePrediction(neitherStub).outcome, 'neither');
});

test('sampleTrace and traceDiff compute compact grids and accurate errors', () => {
  const orig = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const extra = simulate(REPRESENTATIVE_SCENARIOS.extra!);

  const trace = sampleTrace(orig, { stepTicks: 300, includeEventTicks: true });
  assert.ok(trace.samples.length >= 7);
  assert.equal(trace.samples[0]!.tick, 0);
  assert.equal(trace.samples[trace.samples.length - 1]!.tick, 1800);
  assert.ok(trace.maxMassBalanceError <= MASS_BALANCE_TOLERANCE);
  assert.equal(trace.zones.hall.finalDamage, 'lost');

  const diffs = traceDiff(orig, extra, 300);
  assert.equal(diffs.length, 7);
  assert.equal(diffs[0]!.closureDelta, 0);
  assert.ok(diffs[diffs.length - 1]!.closureDelta > 0);
  assert.ok(diffs[diffs.length - 1]!.doseDelta.hall < 0);
});

test('summarizeSensitivity covers 12 / 12.6 / 13.2 m and discloses assumptions', () => {
  assert.deepEqual([...PORTAL_WIDTH_SAMPLES], [12.0, 12.6, 13.2]);

  const sensPreserved = summarizeSensitivity(REPRESENTATIVE_SCENARIOS.preservedHire!);
  assert.equal(sensPreserved.contractVersion, VERSION);
  assert.equal(sensPreserved.rows.length, 3);
  assert.ok(sensPreserved.assumptions.length >= 3);
  assert.equal(sensPreserved.invariance.savedInvariant, true);
  assert.equal(sensPreserved.invariance.containedInvariant, true);

  // Tie case spans mark-first (12.0), tie (12.6), and smoke-first (13.2)
  const sensTie = summarizeSensitivity(REPRESENTATIVE_SCENARIOS.tieCase!);
  assert.deepEqual(
    sensTie.rows.map((r) => r.predictionOutcome),
    ['mark-first', 'tie', 'smoke-first'],
  );
  assert.equal(sensTie.invariance.outcomeInvariant, false);
});

test('buildRepresentativeFixture produces compact valid JSON under 50 KB', () => {
  const fixture = buildRepresentativeFixture();
  const json = JSON.stringify(fixture);
  assert.equal(fixture.contractVersion, VERSION);
  assert.ok(json.length < 50_000, `fixture too large: ${json.length} bytes`);
  assert.ok('original' in fixture.scenarios);
  assert.ok('preservedHire' in fixture.scenarios);
  assert.ok('tieCase' in fixture.scenarios);
  assert.equal(fixture.pairedComparisons.completeVsRedundant.costOnlyNullResult, true);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, type Run } from '../../src/contracts/index';
import { BOX_SMOKE_THRESHOLD, PORTAL_HEIGHT_M, simulate } from '../../src/sim/index';
import {
  REPRESENTATIVE_SCENARIOS,
  drawSection,
  instrument,
  runIntegrityAudit,
  sectionReadout,
} from '../../src/engineering/index';

function makeRecorder() {
  const texts: string[] = [];
  let saveDepth = 0;
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '10px serif',
    textAlign: 'left',
    textBaseline: 'top',
    save() { saveDepth++; },
    restore() { saveDepth--; },
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    clip() {},
    rect() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    measureText(t: string) { return { width: t.length * 5 }; },
    fillText(t: string) { texts.push(t); },
    strokeText(t: string) { texts.push(t); },
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    texts,
    getSaveDepth: () => saveDepth,
  };
}

test('instrument returns exact keys, aligned first-crossing equality, and bounded values', () => {
  const allCases = Object.entries(REPRESENTATIVE_SCENARIOS);
  for (const [name, inp] of allCases) {
    const run = simulate(inp);
    const s0 = instrument(run, 0);
    assert.deepEqual(
      Object.keys(s0).sort(),
      ['box', 'breach', 'coveredM2', 'detect', 'effectiveM2', 'fire', 'stageFabric'],
      `${name}: exact keys`,
    );
    assert.equal(s0.detect, BOX_SMOKE_THRESHOLD);

    // Exact first-crossing equality with run.smokeTick across every integer tick
    for (let t = 0; t <= LAST_TICK; t++) {
      const inst = instrument(run, t);
      assert.ok(inst.breach >= 0 && inst.breach <= 1);
      assert.ok(inst.fire >= 0 && inst.fire <= 1);
      assert.ok(inst.stageFabric >= 0 && inst.stageFabric <= 1);
      assert.ok(inst.box >= 0 && Number.isFinite(inst.box));

      if (run.smokeTick !== null && t < run.smokeTick) {
        assert.ok(inst.box < inst.detect, `${name} tick ${t}: box ${inst.box} must be < detect before smokeTick ${run.smokeTick}`);
      } else if (run.smokeTick !== null && t === run.smokeTick) {
        assert.ok(inst.box >= inst.detect, `${name} tick ${t}: box ${inst.box} must be >= detect at smokeTick ${run.smokeTick}`);
      } else if (run.smokeTick === null) {
        assert.ok(inst.box < inst.detect, `${name} tick ${t}: box must remain < detect when smokeTick is null`);
      }
    }
  }
});

test('effectiveM2 conservation and fabric breach vs intact treated screen', () => {
  const breached = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const intact = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);

  const portalArea = PORTAL_HEIGHT_M * breached.input.portalWidth;
  for (const t of [0, 347, 600, 900, 1800]) {
    const fb = breached.at(t);
    const ib = instrument(breached, t);
    assert.ok(Math.abs(ib.coveredM2 + fb.openM2 - portalArea) < 1e-6);
    assert.ok(ib.effectiveM2 >= fb.openM2 - 1e-9);
    assert.ok(ib.effectiveM2 <= portalArea + 1e-9);
  }

  const endB = instrument(breached, LAST_TICK);
  const endI = instrument(intact, LAST_TICK);
  assert.equal(breached.at(LAST_TICK).openM2, 0);
  assert.ok(endB.breach > 0.2, `ordinary screen must breach, got ${endB.breach}`);
  assert.ok(endB.effectiveM2 > 40, `breached effectiveM2 should exceed 40 m^2, got ${endB.effectiveM2}`);
  assert.equal(endB.stageFabric, 1);

  assert.equal(endI.breach, 0);
  assert.equal(endI.effectiveM2, 0);
  assert.equal(endI.stageFabric, 0);
});

test('instrument seek clamping, zero-resimulation speed, and synthetic stub fallback', () => {
  const run = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  assert.deepEqual(instrument(run, 599.6), instrument(run, 600));
  assert.deepEqual(instrument(run, -100), instrument(run, 0));
  assert.deepEqual(instrument(run, 9999), instrument(run, LAST_TICK));
  assert.deepEqual(instrument(run, Number.NaN), instrument(run, 0));

  // Zero resimulation check: 10,000 calls complete rapidly
  const t0 = performance.now();
  let sum = 0;
  for (let i = 0; i < 10_000; i++) {
    sum += instrument(run, i % (LAST_TICK + 1)).box;
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(Number.isFinite(sum) && elapsedMs < 250, `expected fast O(1) lookup, took ${elapsedMs.toFixed(1)} ms`);

  // Synthetic stub not produced by simulate() degrades safely without throwing
  const stub: Run = { ...run };
  const stubSample = instrument(stub, 600);
  assert.equal(stubSample.box, 0);
  assert.equal(stubSample.breach, 0);
  assert.equal(stubSample.detect, BOX_SMOKE_THRESHOLD);
});

test('upgraded P2 section displays breach label/gauge only when breached and clarifies screen cloth', () => {
  const breached = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const intact = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);

  const recB = makeRecorder();
  drawSection(recB.ctx, 620, 300, breached, 900, 'en');
  assert.equal(recB.getSaveDepth(), 0);
  assert.ok(recB.texts.some((t) => /breach/i.test(t)), 'breached desktop section must label effective breach area');
  assert.ok(recB.texts.some((t) => /\/0\.25$/.test(t)), 'desktop section must display actual box/detect gauge readout');

  const recI = makeRecorder();
  drawSection(recI.ctx, 620, 300, intact, 900, 'en');
  assert.equal(recI.getSaveDepth(), 0);
  assert.ok(!recI.texts.some((t) => /breach/i.test(t)), 'intact treated section must not show breach label');
  assert.ok(recI.texts.some((t) => /\/0\.25$/.test(t)), 'intact desktop section still displays box/detect gauge');

  const roRu = sectionReadout(breached, 900, 'ru');
  const roEn = sectionReadout(breached, 900, 'en');
  assert.match(roRu, /полотно преграды/i);
  assert.match(roRu, /прогар полотна/i);
  assert.match(roEn, /protective screen cloth/i);
  assert.match(roEn, /screen breach/i);
});

test('runIntegrityAudit returns compact report confirming latch stability and key counterexamples', () => {
  const audit = runIntegrityAudit();
  const json = JSON.stringify(audit);
  assert.ok(json.length < 35_000, `audit JSON too large: ${json.length} bytes`);
  // Under P4's conservative rule, persistent 1.52 m smouldering gaps are no longer classified as saved.
  assert.equal(audit.gridSummary.totalCases, 162);
  assert.equal(audit.gridSummary.latchedBreaks, 0);
  assert.equal(audit.gridSummary.persistentGapSaves, 0);
  assert.equal(audit.gridSummary.savedTotal, 15);
  assert.equal(audit.gridSummary.savedAffordable, 9);
  assert.equal(audit.gridSummary.hireDelayAllEquivalent, true);
  assert.equal(audit.monotonicity.stageDoseMonotonic, false);
  assert.equal(audit.monotonicity.hallDoseMonotonic, true);
  assert.equal(audit.boundaryAndShift.fit0949Jammed, true);
  assert.equal(audit.boundaryAndShift.fit0950Jammed, false);
  assert.ok(audit.counterexamples.length >= 5);
  assert.ok(audit.proposals.length >= 2);
  assert.ok(audit.timeStepConvergence.length === 9);
  assert.ok(BASELINE.portalWidth === 12.6);
});

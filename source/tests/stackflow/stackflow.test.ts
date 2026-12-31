import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, NIGHT, type Inputs, type Run } from '../../src/contracts/index';
import { openStageFire, simulate } from '../../src/sim/index';
import { encodeReceipt } from '../../src/engineering/receipt';
import {
  DEFAULT_STACK_PARAMS,
  STACK_ARRIVAL_THRESHOLD,
  sampleStack,
  simulateStackSource,
  stackAt,
  stackDiagnostics,
  stackLevels,
} from '../../src/stackflow/index';

test('stackLevels spans G9 shaft height in strictly ascending order with >= 6 layers', () => {
  assert.ok(stackLevels.length >= 6);
  for (let i = 1; i < stackLevels.length; i++) {
    assert.ok(stackLevels[i]! > stackLevels[i - 1]!);
  }
  assert.ok(stackLevels[0]! > 0 && stackLevels[0]! < 1.61);
  assert.ok(stackLevels[stackLevels.length - 1]! > 10.5 && stackLevels[stackLevels.length - 1]! <= 12.0);
});

test('zero / clean-air source produces strictly zero smoke, heat, soot, upward, arrival, and residual', () => {
  const h = simulateStackSource(() => ({
    vestibuleSmoke: 0,
    vestibuleHeat: 0,
    foyerSmoke: 0,
    foyerHeat: 0,
  }));

  for (const t of [0, 1, 60, 450, 900, 1800]) {
    for (const y of stackLevels) {
      const r = h.at(t, y);
      assert.equal(r.smoke, 0);
      assert.equal(r.heat, 0);
      assert.equal(r.soot, 0);
      assert.equal(r.upward, 0);
      assert.equal(r.arrival, null);
    }
    const bal = h.balanceAt(t);
    assert.equal(bal.totalStored, 0);
    assert.equal(bal.cumInflow, 0);
    assert.equal(bal.totalResidual, 0);
  }
});

test('impulse source: no instant teleportation, ascending arrival, clearance, monotonic soot, exact conservation', () => {
  const h = simulateStackSource((t) => ({
    vestibuleSmoke: t >= 1 && t <= 60 ? 0.9 : 0,
    vestibuleHeat: t >= 1 && t <= 60 ? 0.85 : 0,
    foyerSmoke: 0,
    foyerHeat: 0,
  }));

  // At tick 1, distant layers (>= 2) must be strictly zero (no teleportation).
  for (let i = 2; i < stackLevels.length; i++) {
    assert.equal(h.at(1, stackLevels[i]!).smoke, 0);
  }

  const end = h.at(LAST_TICK, stackLevels[0]!);
  assert.ok(end.smoke < 0.01, `expected clearance, got ${end.smoke}`);
  assert.ok(end.heat < 0.01, `expected cooling, got ${end.heat}`);

  const a0 = h.at(LAST_TICK, 0.75).arrival;
  const aMid = h.at(LAST_TICK, 3.75).arrival;
  const aHi = h.at(LAST_TICK, 5.25).arrival;
  assert.ok(a0 !== null && aMid !== null && aHi !== null);
  assert.ok(a0 < aMid && aMid < aHi, `expected sequential rise: ${a0} < ${aMid} < ${aHi}`);

  let prevSoot = 0;
  let maxLayerRes = 0;
  let maxTotalRes = 0;
  for (let t = 0; t <= LAST_TICK; t++) {
    const r = h.at(t, 2.25);
    assert.ok(r.soot >= prevSoot, `soot decreased at t=${t}`);
    prevSoot = r.soot;

    const bal = h.balanceAt(t);
    maxTotalRes = Math.max(maxTotalRes, Math.abs(bal.totalResidual));
    for (const lr of bal.layerResidual) {
      maxLayerRes = Math.max(maxLayerRes, Math.abs(lr));
    }
    for (const c of bal.stored) {
      assert.ok(c >= 0 && Number.isFinite(c));
    }
  }
  assert.ok(maxLayerRes < 1e-12, `maxLayerRes=${maxLayerRes}`);
  assert.ok(maxTotalRes < 1e-12, `maxTotalRes=${maxTotalRes}`);
});

test('lower-only vs upper-only sources: upward rise, descending boundary, and no fabricated hot downdraft', () => {
  const lower = simulateStackSource(() => ({
    vestibuleSmoke: 0.75,
    vestibuleHeat: 0.70,
    foyerSmoke: 0,
    foyerHeat: 0,
  }));
  const upper = simulateStackSource(() => ({
    vestibuleSmoke: 0,
    vestibuleHeat: 0,
    foyerSmoke: 0.85,
    foyerHeat: 0.80,
  }));

  // Lower source drives strictly positive upward flux
  const lMid = lower.at(400, 4.81);
  assert.ok(lMid.upward > 0, `expected upward > 0, got ${lMid.upward}`);

  // Upper source: smoke descends sequentially below the foyer (upward < 0 below upper portal)
  const uBelow = upper.at(300, 3.75);
  assert.ok(uBelow.upward < 0, `expected downward diffusive flux below foyer, got ${uBelow.upward}`);
  const arr8 = upper.at(LAST_TICK, 8.25).arrival;
  const arr5 = upper.at(LAST_TICK, 5.25).arrival;
  const arr3 = upper.at(LAST_TICK, 3.75).arrival;
  assert.ok(arr8 !== null && arr5 !== null && arr3 !== null);
  assert.ok(arr8 < arr5 && arr5 < arr3, `expected descending boundary: ${arr8} < ${arr5} < ${arr3}`);

  // Upper gas stays hotter than lower landing (no fabricated constant hot downdraft)
  assert.ok(upper.at(900, 11.25).heat > upper.at(900, 0.75).heat * 3);
});

test('source shutoff triggers smooth residual cooling and decay without negative values', () => {
  const h = simulateStackSource((t) => ({
    vestibuleSmoke: t <= 400 ? 0.7 : 0,
    vestibuleHeat: t <= 400 ? 0.65 : 0,
    foyerSmoke: t <= 400 ? 0.8 : 0,
    foyerHeat: t <= 400 ? 0.75 : 0,
  }));

  const sPeak = h.at(400, 8.01);
  const sMid = h.at(800, 8.01);
  const sEnd = h.at(1800, 8.01);
  assert.ok(sMid.smoke < sPeak.smoke && sEnd.smoke < sMid.smoke);
  assert.ok(sMid.heat < sPeak.heat && sEnd.heat < sMid.heat);
  assert.ok(sEnd.soot >= sMid.soot && sMid.soot >= sPeak.soot);
});

test('symmetric input stays finite, bounded, smooth, and exactly conserved', () => {
  const h = simulateStackSource(() => ({
    vestibuleSmoke: 0.55,
    vestibuleHeat: 0.55,
    foyerSmoke: 0.55,
    foyerHeat: 0.55,
  }));
  for (let i = 0; i < stackLevels.length; i++) {
    const r = h.at(900, stackLevels[i]!);
    assert.ok(Number.isFinite(r.smoke) && r.smoke >= 0 && r.smoke <= 1);
    assert.ok(Number.isFinite(r.heat) && r.heat >= 0 && r.heat <= 1);
    assert.ok(Number.isFinite(r.soot) && r.soot >= 0 && r.soot <= 1);
    assert.ok(Number.isFinite(r.upward) && r.upward >= -1 && r.upward <= 1);
  }
  assert.ok(Math.abs(h.balanceAt(900).totalResidual) < 1e-12);
});

test('parameter sensitivity: buoyancy, lanternVent, and diffBase produce directional responses', () => {
  const lowSrc = () => ({ vestibuleSmoke: 0.7, vestibuleHeat: 0.75, foyerSmoke: 0, foyerHeat: 0 });
  const bLow = simulateStackSource(lowSrc, { buoyancy: 0.15 });
  const bHigh = simulateStackSource(lowSrc, { buoyancy: 1.1 });
  const bLowArr = bLow.at(1800, 9.75).arrival;
  const bHighArr = bHigh.at(1800, 9.75).arrival;
  assert.ok(bHighArr !== null && (bLowArr === null || bHighArr < bLowArr));
  assert.ok(bHigh.at(900, 9.75).smoke > bLow.at(900, 9.75).smoke);

  const vLow = simulateStackSource(lowSrc, { lanternVent: 0.04 });
  const vHigh = simulateStackSource(lowSrc, { lanternVent: 0.55 });
  assert.ok(vHigh.at(900, 11.25).smoke < vLow.at(900, 11.25).smoke);

  const upSrc = () => ({ vestibuleSmoke: 0, vestibuleHeat: 0, foyerSmoke: 0.85, foyerHeat: 0.5 });
  const dLow = simulateStackSource(upSrc, { diffBase: 0.08 });
  const dHigh = simulateStackSource(upSrc, { diffBase: 0.45 });
  assert.ok(dHigh.at(1800, 3.75).arrival! < dLow.at(1800, 3.75).arrival!);
});

test('no future peeking, clamping, A->B->A reversibility, side swap, and zero impact on Run/receipts', () => {
  const runA = simulate(NIGHT);
  const runB = simulate({ ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' });

  const frameBefore = structuredClone(runA.at(900));
  const eventsBefore = structuredClone(runA.events);
  const codeBefore = encodeReceipt({ input: NIGHT, tick: 900, guess: 'mark-first', split: 0.5, angle: 'house' });

  // Jump straight to end first, then rewind to before arrival
  const endA = stackAt(runA, LAST_TICK, 8.01);
  assert.ok(endA.arrival !== null && endA.arrival > 0);
  const beforeArr = stackAt(runA, endA.arrival - 1, 8.01);
  assert.equal(beforeArr.arrival, null, 'must never leak future arrival after jumping to end');

  // Rewind A -> B -> A and side-swap invariance
  const a1 = stackAt(runA, 1100, 4.81);
  stackAt(runB, 1400, 8.01);
  stackAt(runA, 120, 1.61);
  const a2 = stackAt(runA, 1100, 4.81);
  assert.deepEqual(a2, a1);

  // Clamping / fractional / non-finite handling
  assert.deepEqual(stackAt(runA, -50, -5), stackAt(runA, 0, stackLevels[0]!));
  assert.deepEqual(stackAt(runA, 900.49, 100), stackAt(runA, 900, stackLevels[stackLevels.length - 1]!));
  assert.deepEqual(stackAt(runA, 900.51, Number.NaN), stackAt(runA, 901, stackLevels[0]!));
  assert.deepEqual(stackAt(runA, Number.NaN, 4.81), stackAt(runA, 0, 4.81));

  // Verify Run and receipts untouched
  assert.deepEqual(runA.at(900), frameBefore);
  assert.deepEqual(runA.events, eventsBefore);
  assert.equal(
    encodeReceipt({ input: NIGHT, tick: 900, guess: 'mark-first', split: 0.5, angle: 'house' }),
    codeBefore,
  );
  assert.equal(STACK_ARRIVAL_THRESHOLD, DEFAULT_STACK_PARAMS.arrivalThreshold);

  // Synthetic stub Run without telemetry returns safe zero reading
  const stub: Run = {
    input: BASELINE,
    estimate: runA.estimate,
    events: [],
    at: (t) => runA.at(t),
    markTick: null,
    smokeTick: null,
    saved: true,
  };
  assert.equal(stackAt(stub, 900, 4.81).smoke, 0);
  assert.equal(stackDiagnostics(stub, 900).totalResidual, 0);
});

test('real runs conservation across NIGHT, alternative seeds, openStageFire(), and legacyRoof', () => {
  const inputs: Inputs[] = [
    NIGHT,
    { ...NIGHT, water: 'pump' },
    { ...NIGHT, attic: 'partition' },
    { ...NIGHT, seed: 1821 },
    { ...NIGHT, seed: 2026 },
    { ...NIGHT, legacyRoof: true, work: 'accept', care: 'neglect', fabric: 'ordinary', portalWidth: 12 },
    { ...NIGHT, work: 'accept', care: 'neglect', fabric: 'ordinary', portalWidth: 12 },
  ];
  const runs = [...inputs.map((i) => simulate(i)), openStageFire()];

  for (const run of runs) {
    let maxRes = 0;
    for (let t = 0; t <= LAST_TICK; t += 15) {
      const bal = stackDiagnostics(run, t);
      maxRes = Math.max(maxRes, Math.abs(bal.totalResidual));
      for (const lr of bal.layerResidual) maxRes = Math.max(maxRes, Math.abs(lr));
    }
    assert.ok(maxRes < 1e-12, `conservation residual too high: ${maxRes}`);
  }
});

test('P11 regression: simulateStackSource strictly validates all parameters, source, and maxTick', () => {
  const zero = () => ({ vestibuleSmoke: 0, vestibuleHeat: 0, foyerSmoke: 0, foyerHeat: 0 });
  const full = () => ({ vestibuleSmoke: 1, vestibuleHeat: 1, foyerSmoke: 1, foyerHeat: 1 });

  // Strictly positive params
  for (const bad of [0, -0.06, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(() => simulateStackSource(full, { layerHeightM: bad }), RangeError);
    assert.throws(() => simulateStackSource(full, { fluxScale: bad }), RangeError);
    assert.throws(() => simulateStackSource(zero, { arrivalThreshold: bad }), RangeError);
  }
  assert.throws(() => simulateStackSource(zero, { arrivalThreshold: 1.01 }), RangeError);

  // Non-negative params
  for (const key of ['buoyancy', 'unstabBuoyancy', 'diffBase', 'diffThermal', 'thermalDiffRatio', 'portalLower', 'portalUpper', 'lanternVent', 'leakVent', 'clearVent', 'deposition', 'wallCooling', 'lanternCooling', 'clearCooling', 'sootDepGain', 'sootHeatGain', 'sootHeatOnset'] as const) {
    assert.throws(() => simulateStackSource(full, { [key]: -0.001 }), RangeError, `negative ${key}`);
    assert.throws(() => simulateStackSource(full, { [key]: Number.NaN }), RangeError, `NaN ${key}`);
    assert.throws(() => simulateStackSource(full, { [key]: undefined }), RangeError, `undefined ${key}`);
  }

  // Non-function source, invalid maxTick, unknown key, non-object params
  assert.throws(() => simulateStackSource(null as unknown as typeof zero), TypeError);
  for (const badTick of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, LAST_TICK * 10 + 1]) {
    assert.throws(() => simulateStackSource(zero, {}, badTick), RangeError);
  }
  assert.throws(() => simulateStackSource(zero, { unknownKey: 1 } as unknown as Record<string, number>), RangeError);
  assert.throws(() => simulateStackSource(zero, [] as unknown as Record<string, number>), RangeError);

  // Valid isolated zero-exchange & high-stress configurations still work cleanly
  const isolated = simulateStackSource(full, { portalLower: 0, portalUpper: 0 });
  assert.equal(isolated.balanceAt(LAST_TICK).totalStored, 0);

  const staticMix = simulateStackSource(full, { buoyancy: 0, diffBase: 0 });
  assert.ok(staticMix.balanceAt(LAST_TICK).totalResidual < 1e-12);

  const strong = simulateStackSource(full, { buoyancy: 90, diffBase: 40, layerHeightM: 0.6 });
  assert.ok(Math.abs(strong.balanceAt(LAST_TICK).totalResidual) < 1e-11);
});

test('P11 regression: sampleStack contract, guard before write, Math.fround equality, rewind & isolation', () => {
  const runA = simulate(NIGHT);
  const runB = simulate({ ...NIGHT, store: 'depot', water: 'pump' });

  // Short buffer throws RangeError BEFORE writing anything
  const shortBuf = new Float32Array(31).fill(7.5);
  assert.throws(() => sampleStack(runA, 900, shortBuf), RangeError);
  for (let i = 0; i < shortBuf.length; i++) assert.equal(shortBuf[i], 7.5);

  // Non-Float32Array throws RangeError
  assert.throws(() => sampleStack(runA, 900, new Array(32).fill(0) as unknown as Float32Array), RangeError);

  // Oversized buffer returns exact `out` reference and never touches indices >= 32
  const bigBuf = new Float32Array(40).fill(99.25);
  const ret = sampleStack(runA, 900, bigBuf);
  assert.equal(ret, bigBuf);
  for (let i = 32; i < 40; i++) assert.equal(bigBuf[i], 99.25);

  // Exact Math.fround(stackAt(...)) equivalence across ticks, mixed order, fractional/NaN/overflow
  const bufA = new Float32Array(32);
  const bufB = new Float32Array(32);
  for (const t of [0, 288, 494, 556, 900.49, 900.51, 1438, 1800, -10, 9999, Number.NaN]) {
    sampleStack(runA, t, bufA);
    sampleStack(runB, LAST_TICK - (Number.isFinite(t) ? t : 0), bufB);
    for (let i = 0; i < stackLevels.length; i++) {
      const r = stackAt(runA, t, stackLevels[i]!);
      assert.equal(bufA[i * 4], Math.fround(r.smoke));
      assert.equal(bufA[i * 4 + 1], Math.fround(r.heat));
      assert.equal(bufA[i * 4 + 2], Math.fround(r.soot));
      assert.equal(bufA[i * 4 + 3], Math.fround(r.upward));
    }
  }

  // Stub Run zeros out[0..31]
  const stub: Run = {
    input: BASELINE,
    estimate: runA.estimate,
    events: [],
    at: (t) => runA.at(t),
    markTick: null,
    smokeTick: null,
    saved: true,
  };
  bufA.fill(5);
  assert.equal(sampleStack(stub, 900, bufA), bufA);
  for (let i = 0; i < 32; i++) assert.equal(bufA[i], 0);
});

test('P11 regression: call-order independence between stackAt, sampleStack, and stackDiagnostics', () => {
  const r1 = simulate({ ...NIGHT, seed: 1873 });
  const r2 = simulate({ ...NIGHT, seed: 1873 });
  const r3 = simulate({ ...NIGHT, seed: 1873 });

  const b = new Float32Array(32);
  // Order 1: stackAt -> stackDiagnostics
  const a1 = stackAt(r1, 1438, 11.25);
  const d1 = stackDiagnostics(r1, 1438);
  // Order 2: stackDiagnostics -> stackAt
  const d2 = stackDiagnostics(r2, 1438);
  const a2 = stackAt(r2, 1438, 11.25);
  // Order 3: sampleStack -> stackAt -> stackDiagnostics
  sampleStack(r3, 1438, b);
  const a3 = stackAt(r3, 1438, 11.25);
  const d3 = stackDiagnostics(r3, 1438);

  assert.deepEqual(a2, a1);
  assert.deepEqual(a3, a1);
  assert.deepEqual(d2, d1);
  assert.deepEqual(d3, d1);
});

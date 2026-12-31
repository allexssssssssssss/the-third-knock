import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, NIGHT, type Inputs, type Run } from '../../src/contracts/index';
import { openStageFire, simulate } from '../../src/sim/index';
import { decodeReceipt, encodeReceipt } from '../../src/engineering/receipt';
import {
  DEFAULT_PASSAGE_PARAMS,
  PASSAGE_COUNT,
  PASSAGE_GEOMETRY,
  PASSAGE_MAX_Z,
  PASSAGE_MIN_Z,
  passageCellZ,
  passageDiagnostics,
  samplePassage,
  simulatePassageSource,
  type PassageParams,
} from '../../src/passageair/index';

const FLOATS = 48;

test('contract constants, geometry folding, guard before write, tail preservation, and missing Run fallback', () => {
  assert.equal(PASSAGE_COUNT, 12);
  assert.equal(PASSAGE_MIN_Z, 1.62);
  assert.equal(PASSAGE_MAX_Z, 16.18);

  const g = PASSAGE_GEOMETRY;
  const fullVol = g.width * g.length * g.height;
  const summedVol = PASSAGE_COUNT * (g.cellVolUpper + g.cellVolLower);
  assert.ok(Math.abs(summedVol - fullVol) < 1e-12, `volume mismatch: ${summedVol} vs ${fullVol}`);

  const wSum = g.doorWeights.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(wSum - 1) < 1e-12, `doorWeights sum=${wSum}`);
  for (let j = 0; j < PASSAGE_COUNT; j++) {
    if (j === 2 || j === 3) assert.ok(g.doorWeights[j]! > 0.45);
    else assert.equal(g.doorWeights[j], 0);
  }
  assert.ok(passageCellZ(0) > PASSAGE_MIN_Z && passageCellZ(11) < PASSAGE_MAX_Z);

  const run = simulate(NIGHT);

  // samplePassage returns void (undefined)
  const buf = new Float32Array(60).fill(-99.5);
  const ret = samplePassage(run, 600, buf);
  assert.equal(ret, undefined);
  for (let k = 0; k < FLOATS; k++) {
    assert.ok(Number.isFinite(buf[k]!) && buf[k]! >= 0 && buf[k]! <= 1);
  }
  for (let k = FLOATS; k < 60; k++) assert.equal(buf[k], -99.5);

  // Short / wrong buffers throw RangeError BEFORE writing
  const shortBuf = new Float32Array(47).fill(7.5);
  assert.throws(() => samplePassage(run, 600, shortBuf), RangeError);
  assert.ok(shortBuf.every((v) => v === 7.5));

  for (const bad of [new Float64Array(48).fill(3), new Uint8Array(48).fill(5), new Array(48).fill(7)]) {
    assert.throws(() => samplePassage(run, 600, bad as unknown as Float32Array), RangeError);
    assert.equal(
      (bad as ArrayLike<number>)[0],
      bad instanceof Float64Array ? 3 : bad instanceof Uint8Array ? 5 : 7,
    );
  }

  // Missing / non-simulated Run zeros [0..47] without touching tail
  const stubBuf = new Float32Array(54).fill(11);
  samplePassage({} as Run, 500, stubBuf);
  for (let k = 0; k < FLOATS; k++) assert.equal(stubBuf[k], 0);
  for (let k = FLOATS; k < 54; k++) assert.equal(stubBuf[k], 11);
});

test('synthetic zero, impulse, step, and cooling probes with independent flow residual verification', () => {
  const buf = new Float32Array(FLOATS);

  // 1. Zero source
  const zero = simulatePassageSource(() => ({ lintelSmoke: 0, eyeSmoke: 0, heat: 0 }), undefined, 200);
  zero.sample(200, buf);
  assert.ok(buf.every((x) => x === 0));
  const zb = zero.balanceAt(200);
  assert.equal(zb.massResidual, 0);
  assert.equal(zb.heatResidual, 0);

  // 2. Impulse source (ticks 1..240): no teleportation, bidirectional spread, ceiling before eye, independent residual
  const imp = simulatePassageSource(
    (t) => ({
      lintelSmoke: t >= 1 && t <= 240 ? 0.9 : 0,
      eyeSmoke: t >= 1 && t <= 240 ? 0.35 : 0,
      heat: t >= 1 && t <= 240 ? 0.85 : 0,
    }),
    undefined,
    900,
  );
  imp.sample(1, buf);
  assert.equal(buf[0], 0, 'no instant teleportation to near dead-end j=0 at tick 1');
  assert.equal(buf[11 * 4], 0, 'no instant teleportation to far dead-end j=11 at tick 1');
  assert.ok(buf[2 * 4]! > 0 && buf[3 * 4]! > 0, 'door cells receive smoke immediately');

  // Verify independent per-cell flow residual across ticks 1..900
  let prevM = new Float64Array(24);
  let prevSoot = new Float32Array(PASSAGE_COUNT);
  let maxCellRes = 0;
  let maxTotMassRes = 0;
  let maxTotHeatRes = 0;
  let tUpFar: number | null = null;
  let tEyeFar: number | null = null;
  let tUpNear: number | null = null;
  let tUpDoor: number | null = null;

  for (let t = 1; t <= 900; t++) {
    imp.sample(t, buf);
    const b = imp.balanceAt(t);
    for (let j = 0; j < PASSAGE_COUNT; j++) {
      const fInU = j > 0 ? b.horizUpperFlux[j - 1]! : 0;
      const fOutU = j < 11 ? b.horizUpperFlux[j]! : 0;
      const fInL = j > 0 ? b.horizLowerFlux[j - 1]! : 0;
      const fOutL = j < 11 ? b.horizLowerFlux[j]! : 0;
      const dMU = b.upperInflow[j]! + (fInU - fOutU) - b.vertFlux[j]! - b.upperReturn[j]! - b.upperLeak[j]! - b.upperDep[j]!;
      const dML = b.lowerInflow[j]! + (fInL - fOutL) + b.vertFlux[j]! - b.lowerReturn[j]! - b.lowerLeak[j]! - b.lowerDep[j]!;
      maxCellRes = Math.max(maxCellRes, Math.abs(b.upperMass[j]! - prevM[j]! - dMU));
      maxCellRes = Math.max(maxCellRes, Math.abs(b.lowerMass[j]! - prevM[12 + j]! - dML));
      prevM[j] = b.upperMass[j]!;
      prevM[12 + j] = b.lowerMass[j]!;
      assert.ok(buf[j * 4 + 3]! >= prevSoot[j]!, `soot decreased at t=${t}, j=${j}`);
      prevSoot[j] = buf[j * 4 + 3]!;
    }
    maxTotMassRes = Math.max(maxTotMassRes, Math.abs(b.massResidual));
    maxTotHeatRes = Math.max(maxTotHeatRes, Math.abs(b.heatResidual));
    if (tUpDoor === null && buf[2 * 4]! >= 0.05) tUpDoor = t;
    if (tUpNear === null && buf[0]! >= 0.02) tUpNear = t;
    if (tUpFar === null && buf[11 * 4]! >= 0.002) tUpFar = t;
    if (tEyeFar === null && buf[11 * 4 + 1]! >= 0.002) tEyeFar = t;
  }
  assert.ok(maxCellRes < 1e-12, `maxCellRes=${maxCellRes}`);
  assert.ok(maxTotMassRes < 1e-12, `maxTotMassRes=${maxTotMassRes}`);
  assert.ok(maxTotHeatRes < 1e-12, `maxTotHeatRes=${maxTotHeatRes}`);
  assert.ok(tUpDoor !== null && tUpNear !== null && tUpDoor < tUpNear);
  assert.ok(tUpFar !== null && tUpDoor < tUpFar);
  assert.ok(tEyeFar === null || tUpFar < tEyeFar, `ceiling arrives before eye at far end: ${tUpFar} < ${tEyeFar}`);

  // Cooling: smoke & heat decay cleanly while soot stays preserved
  imp.sample(240, buf);
  const doorAt240 = buf[2 * 4]!;
  const sootAt240 = buf[2 * 4 + 3]!;
  imp.sample(900, buf);
  assert.ok(buf[2 * 4]! < doorAt240 * 0.25, 'expected strong clearance after shutoff');
  assert.ok(buf[2 * 4 + 3]! >= sootAt240, 'soot must persist after clearance');

  // 3. Step source: peak at door, strictly lower at both dead ends (no dead-end sources)
  const step = simulatePassageSource(() => ({ lintelSmoke: 0.75, eyeSmoke: 0.30, heat: 0.65 }), undefined, 600);
  step.sample(600, buf);
  assert.ok(buf[2 * 4]! > buf[0]! && buf[3 * 4]! > buf[11 * 4]!);
});

test('parameter validation: prototype/class getter, non-enumerable, single read, and RangeError on extremes', () => {
  const src = () => ({ lintelSmoke: 0.8, eyeSmoke: 0.2, heat: 0.6 });
  const expected = simulatePassageSource(src, { doorDischarge: 0.25 }, 5).balanceAt(1).upperInflow[2]!;

  class ClassParams {
    get doorDischarge(): number {
      return 0.25;
    }
  }
  assert.equal(
    simulatePassageSource(src, new ClassParams() as Partial<PassageParams>, 5).balanceAt(1).upperInflow[2],
    expected,
  );
  assert.equal(
    simulatePassageSource(
      src,
      Object.defineProperty({}, 'doorDischarge', { value: 0.25, enumerable: false }) as Partial<PassageParams>,
      5,
    ).balanceAt(1).upperInflow[2],
    expected,
  );

  let reads = 0;
  const once = {
    get doorDischarge() {
      return ++reads === 1 ? 0.25 : 0.99;
    },
  };
  assert.equal(simulatePassageSource(src, once, 5).balanceAt(1).upperInflow[2], expected);
  assert.equal(reads, 1);

  for (const bad of [
    { maxSpeed: 0 },
    { maxSpeed: -1 },
    { maxSpeed: 1e6 },
    { descentOnset: 1.5 },
    { doorDischarge: -0.1 },
    { diffHorizUpper: Number.NaN },
    { leakage: undefined as unknown as number },
    { unknownField: 1 } as unknown as Partial<PassageParams>,
  ]) {
    assert.throws(() => simulatePassageSource(src, bad, 10), RangeError);
  }
  assert.equal(DEFAULT_PASSAGE_PARAMS.doorDischarge, 0.62);
});

test('reversal, pause stability, A->B->A byte equality, legacy receipts, tick clamping, and zero Run mutation', () => {
  const nightRun = simulate(NIGHT);
  const depotRun = simulate({ ...NIGHT, store: 'depot' });
  const openRun = openStageFire();

  const frameBefore = structuredClone(nightRun.at(900));
  const eventsBefore = structuredClone(nightRun.events);
  const estimateBefore = structuredClone(nightRun.estimate);
  const savedBefore = nightRun.saved;

  const a = new Float32Array(FLOATS);
  const b = new Float32Array(FLOATS);
  const aBytes = new Uint8Array(a.buffer);
  const bBytes = new Uint8Array(b.buffer);
  const snaps = new Map<number, Uint8Array>();

  // Forward pass
  for (const t of [0, 120, 300, 500, 900, 1200, 1500, 1800]) {
    samplePassage(nightRun, t, a);
    snaps.set(t, aBytes.slice());
    // Exact stop repeatability (pause)
    samplePassage(nightRun, t, b);
    assert.deepEqual(bBytes, snaps.get(t));
  }

  // Backward interleaved A -> B -> A
  for (const t of [1800, 1500, 1200, 900, 500, 300, 120, 0]) {
    samplePassage(depotRun, LAST_TICK - t, b);
    samplePassage(openRun, t, b);
    samplePassage(nightRun, t, a);
    assert.deepEqual(aBytes, snaps.get(t), `byte mismatch after reversal at t=${t}`);
  }

  // Tick clamping/rounding matches run.at(tick)
  for (const t of [Number.NaN, Number.NEGATIVE_INFINITY, -20, 0.49, 0.51, 900.49, 900.51, 99999]) {
    samplePassage(nightRun, t, a);
    samplePassage(nightRun, nightRun.at(t).tick, b);
    assert.deepEqual(aBytes, bBytes);
  }

  // Legacy receipt round-trip yields identical bytes
  for (const input of [
    NIGHT,
    { ...NIGHT, care: 'neglect', portalWidth: 12, legacyRoof: true },
    BASELINE,
    { ...BASELINE, seating: 'cane', aisles: 'side' },
  ] as Inputs[]) {
    const code = encodeReceipt({ input, tick: 976, angle: 'house', guess: 'mark-first', split: 0.5 });
    const decoded = decodeReceipt(code);
    assert.ok(decoded);
    const r1 = simulate(input);
    const r2 = simulate(decoded.input);
    for (const t of [1800, 0, 600, 1200]) {
      samplePassage(r1, t, a);
      samplePassage(r2, t, b);
      assert.deepEqual(bBytes, aBytes);
    }
  }

  // Run & diagnostics remain untouched and conserved
  assert.deepEqual(nightRun.at(900), frameBefore);
  assert.deepEqual(nightRun.events, eventsBefore);
  assert.deepEqual(nightRun.estimate, estimateBefore);
  assert.equal(nightRun.saved, savedBefore);
  const diag = passageDiagnostics(nightRun, 1200);
  assert.ok(Math.abs(diag.massResidual) < 1e-12);
  assert.ok(Math.abs(diag.heatResidual) < 1e-12);
});

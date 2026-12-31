import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE,
  LAST_TICK,
  NIGHT,
  type Frame,
  type Inputs,
  type Run,
} from '../../src/contracts/index';
import { openStageFire, simulate } from '../../src/sim/index';
import { decodeReceipt, encodeReceipt } from '../../src/engineering/receipt';
import {
  LINE_CELLS,
  LINE_FAR,
  LINE_NEAR,
  LINE_X_LEFT,
  LINE_X_RIGHT,
  lineCellZ,
  sampleFireline,
} from '../../src/fireline/index';

const FLOATS = 128;

function makeSmokeOnlyStub(template: Run): Run {
  const frameAt = (tick: number): Frame => {
    const t = Number.isFinite(tick) ? Math.max(0, Math.min(LAST_TICK, Math.round(tick))) : 0;
    return Object.freeze({
      tick: t,
      closure: 0,
      gapM: 13.8,
      openM2: 12.6 * 13.8,
      jammed: false,
      contained: false,
      zones: Object.freeze({
        stage: Object.freeze({ smoke: 1, heat: 0, dose: 0, damage: 'intact' }),
        hall: Object.freeze({ smoke: 1, heat: 0, dose: 0, damage: 'intact' }),
        roof: Object.freeze({ smoke: 1, heat: 0, dose: 0, damage: 'intact' }),
      }),
      balance: Object.freeze({ emitted: 1, inside: 1, removed: 0 }),
    });
  };
  return {
    input: template.input,
    estimate: template.estimate,
    events: [],
    at: frameAt,
    markTick: null,
    smokeTick: 1,
    saved: true,
  };
}

function firstTickAbove(run: Run, side: 0 | 1, cell: number, threshold: number): number | null {
  const buf = new Float32Array(FLOATS);
  const offset = (side * LINE_CELLS + cell) * 4;
  for (let t = 0; t <= LAST_TICK; t++) {
    sampleFireline(run, t, buf);
    if (buf[offset]! >= threshold) return t;
  }
  return null;
}

test('fireline contract constants, cell centres, guard before write, and tail preservation', () => {
  assert.equal(LINE_CELLS, 16);
  assert.equal(LINE_NEAR, 1.695);
  assert.equal(LINE_FAR, 15.525);
  assert.equal(LINE_X_LEFT, -6.12);
  assert.equal(LINE_X_RIGHT, 6.12);

  for (let j = 0; j < LINE_CELLS; j++) {
    const expected = LINE_NEAR + ((j + 0.5) * (LINE_FAR - LINE_NEAR)) / 16;
    assert.ok(Math.abs(lineCellZ(j) - expected) < 1e-12);
  }
  assert.ok(lineCellZ(0) > LINE_NEAR && lineCellZ(15) < LINE_FAR);

  const run = simulate(NIGHT);

  // Short buffer must throw RangeError BEFORE writing any byte
  const shortBuf = new Float32Array(127).fill(7.25);
  assert.throws(() => sampleFireline(run, 600, shortBuf), RangeError);
  assert.ok(shortBuf.every((v) => v === 7.25));

  // Wrong array types must throw RangeError BEFORE writing
  for (const bad of [
    new Float64Array(128).fill(3),
    new Uint8Array(128).fill(5),
    new Array<number>(128).fill(9),
  ]) {
    assert.throws(() => sampleFireline(run, 600, bad as unknown as Float32Array), RangeError);
    assert.ok((bad as ArrayLike<number>)[0] === (bad instanceof Float64Array ? 3 : bad instanceof Uint8Array ? 5 : 9));
  }

  // Oversized buffer returns exact `out` reference and leaves indices >= 128 untouched
  const bigBuf = new Float32Array(144).fill(-55.5);
  const ret = sampleFireline(run, 750, bigBuf);
  assert.equal(ret, bigBuf);
  for (let k = 128; k < 144; k++) {
    assert.equal(bigBuf[k], -55.5);
  }
  for (let k = 0; k < FLOATS; k++) {
    assert.ok(Number.isFinite(bigBuf[k]!) && bigBuf[k]! >= 0 && bigBuf[k]! <= 1);
  }

  // Invalid / stub-less Run zeros [0..127] without touching tail
  const stubBuf = new Float32Array(132).fill(11);
  assert.equal(sampleFireline({} as Run, 500, stubBuf), stubBuf);
  for (let k = 0; k < FLOATS; k++) assert.equal(stubBuf[k], 0);
  for (let k = FLOATS; k < 132; k++) assert.equal(stubBuf[k], 11);
});

test('tick clamping and rounding matches run.at(tick) semantics', () => {
  const run = simulate(NIGHT);
  const a = new Float32Array(FLOATS);
  const b = new Float32Array(FLOATS);

  const ticks = [
    Number.NEGATIVE_INFINITY,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    -50,
    -0.5,
    0,
    0.49,
    0.51,
    900.49,
    900.51,
    1799.5,
    1800,
    99999,
  ];
  for (const t of ticks) {
    const clamped = run.at(t).tick;
    sampleFireline(run, t, a);
    sampleFireline(run, clamped, b);
    assert.deepEqual(a, b, `mismatch for tick=${String(t)} -> ${clamped}`);
  }
});

test('rewind both directions, A->B->A interleaving, legacy receipts, and zero mutation of Run', () => {
  const variants: Inputs[] = [
    NIGHT,
    { ...NIGHT, store: 'depot' },
    { ...NIGHT, water: 'pump' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' },
    { ...NIGHT, care: 'neglect', portalWidth: 12, legacyRoof: true },
    { ...NIGHT, care: 'neglect', portalWidth: 12 },
    BASELINE,
    { ...BASELINE, seating: 'cane', aisles: 'side' },
  ];

  const nightRun = simulate(NIGHT);
  const frameSnap = structuredClone(nightRun.at(900));
  const eventsSnap = structuredClone(nightRun.events);
  const estimateSnap = structuredClone(nightRun.estimate);
  const receiptBefore = encodeReceipt({
    input: NIGHT,
    tick: 900,
    angle: 'house',
    guess: 'mark-first',
    split: 0.5,
  });

  const openRun = openStageFire();
  const fwd = new Float32Array(FLOATS);
  const rev = new Float32Array(FLOATS);
  const scratch = new Float32Array(FLOATS);
  const snapshots = new Map<number, Float32Array>();

  // Forward pass on nightRun
  for (const t of [0, 120, 321, 529, 851, 1235, 1450, 1800]) {
    sampleFireline(nightRun, t, fwd);
    snapshots.set(t, fwd.slice());
  }

  // Backward pass interleaved with openRun and alternate runs
  for (const t of [1800, 1450, 1235, 851, 529, 321, 120, 0]) {
    sampleFireline(openRun, LAST_TICK - t, scratch);
    sampleFireline(nightRun, t, rev);
    assert.deepEqual(rev, snapshots.get(t), `rewind mismatch at t=${t}`);
  }

  // Decoded receipt round-trip yields bit-identical fireline across all variants
  for (const input of variants) {
    const code = encodeReceipt({ input, tick: 976, angle: 'house', guess: 'mark-first', split: 0.5 });
    const decoded = decodeReceipt(code);
    assert.ok(decoded);
    const orig = simulate(input);
    const restored = simulate(decoded.input);
    for (const t of [1800, 0, 700, 1100, 420]) {
      sampleFireline(orig, t, fwd);
      sampleFireline(restored, t, rev);
      assert.deepEqual(rev, fwd, `receipt round-trip mismatch at t=${t}`);
    }
  }

  // Original Run and receipt are completely unmodified
  assert.deepEqual(nightRun.at(900), frameSnap);
  assert.deepEqual(nightRun.events, eventsSnap);
  assert.deepEqual(nightRun.estimate, estimateSnap);
  assert.equal(
    encodeReceipt({ input: NIGHT, tick: 900, angle: 'house', guess: 'mark-first', split: 0.5 }),
    receiptBefore,
  );
});

test('zero fire on clean saved runs and smoke-only non-ignition', () => {
  const savedInputs: Inputs[] = [
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', portalWidth: 12 },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', portalWidth: 13.2 },
    { ...NIGHT, initialFit: 1, care: 'repair', fabric: 'treated' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', water: 'pump' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', store: 'depot' },
    { ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' },
  ];

  const buf = new Float32Array(FLOATS);
  for (const input of savedInputs) {
    const run = simulate(input);
    assert.equal(run.saved, true);
    for (let t = 0; t <= LAST_TICK; t += 5) {
      sampleFireline(run, t, buf);
      for (let idx = 0; idx < 32; idx++) {
        const o = idx * 4;
        assert.equal(buf[o], 0, `expected zero flame in saved run at t=${t}, idx=${idx}`);
        assert.equal(buf[o + 1], 0, `expected zero glow in saved run at t=${t}, idx=${idx}`);
        assert.equal(buf[o + 2], 0, `expected zero char in saved run at t=${t}, idx=${idx}`);
      }
    }
  }

  // Smoke-only stub (smoke = 1, heat = 0, dose = 0) produces strictly all zeros
  const smokeOnly = makeSmokeOnlyStub(simulate(NIGHT));
  for (const t of [0, 1, 150, 600, 1200, 1800]) {
    sampleFireline(smokeOnly, t, buf);
    for (let k = 0; k < FLOATS; k++) {
      assert.equal(buf[k], 0, `smoke alone must not heat or ignite (t=${t}, k=${k})`);
    }
  }
});

test('spatial asymmetry (-X earlier than +X), stage-to-rear Z delay, and non-constant profile', () => {
  for (const run of [simulate(NIGHT), openStageFire()]) {
    const tL0 = firstTickAbove(run, 0, 0, 0.01);
    const tR0 = firstTickAbove(run, 1, 0, 0.01);
    const tL7 = firstTickAbove(run, 0, 7, 0.01);
    const tL15 = firstTickAbove(run, 0, 15, 0.01);

    assert.ok(tL0 !== null && tR0 !== null && tL7 !== null && tL15 !== null);
    assert.ok(tL0 < tR0, `expected -X earlier than +X: ${tL0} < ${tR0}`);
    assert.ok(tL0 < tL7 && tL7 < tL15, `expected progressive Z spread: ${tL0} < ${tL7} < ${tL15}`);

    // Profile along Z at mid-propagation must be spatially non-constant
    const buf = new Float32Array(FLOATS);
    sampleFireline(run, Math.floor((tL0 + tL15) / 2), buf);
    let minF = 1;
    let maxF = 0;
    for (let j = 0; j < LINE_CELLS; j++) {
      const f = buf[j * 4]!;
      minF = Math.min(minF, f);
      maxF = Math.max(maxF, f);
    }
    assert.ok(maxF - minF > 0.1, `expected non-constant Z flame profile, spread=${maxF - minF}`);
  }
});

test('monotonic irreversible char, smouldering tail, extinction, and protection coverage reduction', () => {
  const nightRun = simulate(NIGHT);
  const depotRun = simulate({ ...NIGHT, store: 'depot' });
  const allRun = simulate({ ...NIGHT, store: 'depot', water: 'pump', attic: 'partition' });
  const buf = new Float32Array(FLOATS);

  for (const run of [nightRun, depotRun, allRun, openStageFire(), simulate(BASELINE)]) {
    const prevChar = new Float32Array(32);
    const prevFlame = new Float32Array(32);
    const extinguished = new Uint8Array(32);
    let peakFlameTick = 0;
    let peakFlame = 0;
    let peakGlowTick = 0;
    let peakGlow = 0;

    for (let t = 0; t <= LAST_TICK; t++) {
      sampleFireline(run, t, buf);
      const hHall = run.at(t).zones.hall.heat;
      for (let idx = 0; idx < 32; idx++) {
        const r = buf[idx * 4]!;
        const g = buf[idx * 4 + 1]!;
        const b = buf[idx * 4 + 2]!;
        assert.ok(b >= prevChar[idx]!, `char decreased at t=${t}, idx=${idx}`);
        if (r > 0.01 && extinguished[idx] && hHall <= 0.238) {
          assert.fail(`cell ${idx} re-ignited without hall energy at t=${t}`);
        }
        if (prevFlame[idx]! > 0 && r === 0) extinguished[idx] = 1;
        if (r > peakFlame) {
          peakFlame = r;
          peakFlameTick = t;
        }
        if (g > peakGlow) {
          peakGlow = g;
          peakGlowTick = t;
        }
        prevChar[idx] = b;
        prevFlame[idx] = r;
      }
    }
    assert.ok(peakGlowTick > peakFlameTick, `expected glow peak (${peakGlowTick}) after flame peak (${peakFlameTick})`);
  }

  // Night extinguishes cleanly by tick 1800 while preserving irreversible char trace
  sampleFireline(nightRun, LAST_TICK, buf);
  let endFlameMax = 0;
  let endGlowMax = 0;
  let endCharMax = 0;
  for (let idx = 0; idx < 32; idx++) {
    endFlameMax = Math.max(endFlameMax, buf[idx * 4]!);
    endGlowMax = Math.max(endGlowMax, buf[idx * 4 + 1]!);
    endCharMax = Math.max(endCharMax, buf[idx * 4 + 2]!);
  }
  assert.equal(endFlameMax, 0);
  assert.ok(endGlowMax < 0.05);
  assert.ok(endCharMax > 0.8);

  // Added protections strictly shrink max char vs unprotected NIGHT
  sampleFireline(depotRun, LAST_TICK, buf);
  let depotCharMax = 0;
  for (let idx = 0; idx < 32; idx++) depotCharMax = Math.max(depotCharMax, buf[idx * 4 + 2]!);
  sampleFireline(allRun, LAST_TICK, buf);
  let allCharMax = 0;
  for (let idx = 0; idx < 32; idx++) allCharMax = Math.max(allCharMax, buf[idx * 4 + 2]!);

  assert.ok(allCharMax < depotCharMax && depotCharMax < endCharMax);
});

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
import { LINE_CELLS, sampleFireline } from '../../src/fireline/index';
import { TIER_COUNT, TIER_HEIGHTS, sampleTierHeat } from '../../src/tierheat/index';

const P12_FLOATS = 128;
const TIER_FLOATS = 640;

const idxOf = (side: 0 | 1, tier: number, j: number) => 4 * ((side * TIER_COUNT + tier) * LINE_CELLS + j);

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

function firstTickAbove(
  run: Run,
  side: 0 | 1,
  tier: number,
  j: number,
  channel: 0 | 1 | 2 | 3,
  threshold: number,
): number | null {
  const out = new Float32Array(TIER_FLOATS);
  const off = idxOf(side, tier, j) + channel;
  for (let t = 0; t <= LAST_TICK; t++) {
    sampleTierHeat(run, t, out);
    if (out[off]! >= threshold) return t;
  }
  return null;
}

test('tierheat contract constants, guard before write, tail preservation, and missing Run fallback', () => {
  assert.equal(TIER_COUNT, 5);
  assert.deepEqual([...TIER_HEIGHTS], [0.9, 4.05, 7.15, 10.25, 13.3]);

  const run = simulate(NIGHT);

  // Short Float32Array throws RangeError BEFORE writing anything
  const shortBuf = new Float32Array(639).fill(9.25);
  assert.throws(() => sampleTierHeat(run, 900, shortBuf), RangeError);
  assert.ok(shortBuf.every((v) => v === 9.25));

  // Wrong array types throw RangeError BEFORE writing anything
  for (const bad of [
    new Float64Array(640).fill(3),
    new Uint8Array(640).fill(5),
    new Array<number>(640).fill(7),
  ]) {
    assert.throws(() => sampleTierHeat(run, 900, bad as unknown as Float32Array), RangeError);
    assert.equal(
      (bad as ArrayLike<number>)[0],
      bad instanceof Float64Array ? 3 : bad instanceof Uint8Array ? 5 : 7,
    );
  }

  // Oversized buffer returns exact `out` reference and leaves tail >= 640 untouched
  const bigBuf = new Float32Array(664).fill(-88.5);
  const ret = sampleTierHeat(run, 1004, bigBuf);
  assert.equal(ret, bigBuf);
  for (let k = 640; k < 664; k++) assert.equal(bigBuf[k], -88.5);
  for (let k = 0; k < TIER_FLOATS; k++) {
    assert.ok(Number.isFinite(bigBuf[k]!) && bigBuf[k]! >= 0 && bigBuf[k]! <= 1);
  }

  // Missing / invalid Run zeros [0..639] without touching tail
  const stubBuf = new Float32Array(650).fill(11);
  assert.equal(sampleTierHeat({} as Run, 500, stubBuf), stubBuf);
  for (let k = 0; k < TIER_FLOATS; k++) assert.equal(stubBuf[k], 0);
  for (let k = TIER_FLOATS; k < 650; k++) assert.equal(stubBuf[k], 11);
});

test('tick clamping and rounding matches run.at(tick) semantics', () => {
  const run = simulate(NIGHT);
  const a = new Float32Array(TIER_FLOATS);
  const b = new Float32Array(TIER_FLOATS);

  for (const t of [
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
  ]) {
    const clamped = run.at(t).tick;
    sampleTierHeat(run, t, a);
    sampleTierHeat(run, clamped, b);
    assert.deepEqual(a, b, `mismatch for tick=${String(t)} -> ${clamped}`);
  }
});

test('strict P12 coupling: R=0 when P12.r=0, G=0 when P12.g=0, zero fire on saved & smoke-only runs', () => {
  const p12 = new Float32Array(P12_FLOATS);
  const out = new Float32Array(TIER_FLOATS);

  for (const input of [
    NIGHT,
    { ...NIGHT, store: 'depot' },
    { ...NIGHT, store: 'depot', water: 'pump', attic: 'partition' },
  ] as Inputs[]) {
    const run = simulate(input);
    for (let t = 0; t <= LAST_TICK; t += 3) {
      sampleFireline(run, t, p12);
      sampleTierHeat(run, t, out);
      for (let s = 0 as 0 | 1; s < 2; s = (s + 1) as 0 | 1) {
        for (let j = 0; j < LINE_CELLS; j++) {
          const pIdx = (s * LINE_CELLS + j) * 4;
          const p12R = p12[pIdx]!;
          const p12G = p12[pIdx + 1]!;
          for (let k = 0; k < TIER_COUNT; k++) {
            const o = idxOf(s, k, j);
            if (p12R === 0) assert.equal(out[o], 0, `R nonzero when P12.r=0 at t=${t}, s=${s}, k=${k}, j=${j}`);
            if (p12G === 0) assert.equal(out[o + 1], 0, `G nonzero when P12.g=0 at t=${t}, s=${s}, k=${k}, j=${j}`);
          }
        }
      }
    }
  }

  // Clean saved runs: strictly zero flame share, ember share, and char across all ticks/tiers
  for (const input of [
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', portalWidth: 12 },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', portalWidth: 13.2 },
    { ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' },
  ] as Inputs[]) {
    const run = simulate(input);
    assert.equal(run.saved, true);
    for (let t = 0; t <= LAST_TICK; t += 5) {
      sampleTierHeat(run, t, out);
      for (let s = 0 as 0 | 1; s < 2; s = (s + 1) as 0 | 1) {
        for (let k = 0; k < TIER_COUNT; k++) {
          for (let j = 0; j < LINE_CELLS; j++) {
            const o = idxOf(s, k, j);
            assert.equal(out[o], 0);
            assert.equal(out[o + 1], 0);
            assert.equal(out[o + 2], 0);
          }
        }
      }
    }
  }

  // Smoke-only zero-heat stub: all 640 floats strictly 0
  const smokeOnly = makeSmokeOnlyStub(simulate(NIGHT));
  for (const t of [0, 1, 200, 900, 1800]) {
    sampleTierHeat(smokeOnly, t, out);
    for (let i = 0; i < TIER_FLOATS; i++) assert.equal(out[i], 0);
  }
});

test('causal vertical spread: onset near P12 start, upper preheat, non-shift rear order, contrast & weak visibility', () => {
  const nightRun = simulate(NIGHT);
  const openRun = openStageFire();
  const p12 = new Float32Array(P12_FLOATS);
  const out = new Float32Array(TIER_FLOATS);

  for (const run of [nightRun, openRun]) {
    // First P12 flame on left & right sides
    let firstP12L: number | null = null;
    let firstP12R: number | null = null;
    for (let t = 0; t <= LAST_TICK; t++) {
      sampleFireline(run, t, p12);
      if (firstP12L === null && p12[0]! > 0.01) firstP12L = t;
      if (firstP12R === null && p12[LINE_CELLS * 4]! > 0.01) firstP12R = t;
      if (firstP12L !== null && firstP12R !== null) break;
    }
    assert.ok(firstP12L !== null && firstP12R !== null);

    // At least one tier activates closely when P12 begins, while another lags substantially
    const tL0 = [0, 1, 2, 3, 4].map((k) => firstTickAbove(run, 0, k, 0, 0, 0.05));
    const tR0 = [0, 1, 2, 3, 4].map((k) => firstTickAbove(run, 1, k, 0, 0, 0.05));
    const minL = Math.min(...tL0.filter((x): x is number => x !== null));
    const minR = Math.min(...tR0.filter((x): x is number => x !== null));
    assert.ok(minL - firstP12L <= 25, `left onset too slow: ${minL} vs ${firstP12L}`);
    assert.ok(minR - firstP12R <= 25, `right onset too slow: ${minR} vs ${firstP12R}`);

    const maxL = Math.max(...tL0.filter((x): x is number => x !== null));
    assert.ok(maxL - minL > 40, `tiers started simultaneously at j=0: ${tL0.join(',')}`);

    // Upper tier 4 receives thermal response A >= 0.12 strictly BEFORE its own flame R >= 0.05
    const tA4 = firstTickAbove(run, 0, 4, 7, 3, 0.12);
    const tR4 = firstTickAbove(run, 0, 4, 7, 0, 0.05);
    assert.ok(tA4 !== null && tR4 !== null && tA4 < tR4, `expected upper preheat before flame: A@${tA4} < R@${tR4}`);

    // NOT 5 shifted copies: at j=0, tier 1 leads; at rear j=15, upper tier 4 leads tier 1
    const tL15T1 = firstTickAbove(run, 0, 1, 15, 0, 0.05);
    const tL15T4 = firstTickAbove(run, 0, 4, 15, 0, 0.05);
    assert.ok(tL0[1]! < tL0[4]!, `expected T1 before T4 at j=0: ${tL0[1]} < ${tL0[4]}`);
    assert.ok(tL15T4 !== null && tL15T1 !== null && tL15T4 < tL15T1, `expected T4 before T1 at rear j=15: ${tL15T4} < ${tL15T1}`);
  }

  // Developed fire (NIGHT at t=1004): strong vertical/spatial contrast, not flat 1.0
  sampleTierHeat(nightRun, 1004, out);
  let minR = 1;
  let maxR = 0;
  let midCount = 0;
  for (let i = 0; i < 160; i++) {
    const r = out[i * 4]!;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (r > 0.05 && r < 0.95) midCount++;
  }
  assert.ok(maxR - minR > 0.5 && midCount > 10, `expected graded hot zones at t=1004, spread=${maxR - minR}, mid=${midCount}`);

  // Weak fire (all-protections): active tier stays clearly observable (peak R >= 0.50)
  const weakRun = simulate({ ...NIGHT, store: 'depot', water: 'pump', attic: 'partition' });
  let weakPeakR = 0;
  for (let t = 0; t <= LAST_TICK; t += 2) {
    sampleTierHeat(weakRun, t, out);
    for (let i = 0; i < 160; i++) {
      if (out[i * 4]! > weakPeakR) weakPeakR = out[i * 4]!;
    }
  }
  assert.ok(weakPeakR >= 0.5, `expected weak source to remain observable, peakR=${weakPeakR}`);
});

test('no collapse-triggered flash between ttk3 legacyRoof and ttk4 current roof', () => {
  const cur = simulate({ ...NIGHT, care: 'neglect', portalWidth: 12 });
  const leg = simulate({ ...NIGHT, care: 'neglect', portalWidth: 12, legacyRoof: true });
  const loss = cur.events.find((e) => e.kind === 'lost' && e.zone === 'roof');
  assert.ok(loss, 'expected roof loss event');

  const a = new Float32Array(TIER_FLOATS);
  const b = new Float32Array(TIER_FLOATS);
  // Before roof loss tick, profiles must be bit-identical
  sampleTierHeat(cur, loss.tick, a);
  sampleTierHeat(leg, loss.tick, b);
  assert.deepEqual(a, b);

  // Immediately after roof loss, extra roof cooling must not cause a spurious heat spike
  for (let t = loss.tick + 1; t <= Math.min(LAST_TICK, loss.tick + 60); t++) {
    sampleTierHeat(cur, t, a);
    sampleTierHeat(leg, t, b);
    for (let i = 0; i < 160; i++) {
      assert.ok(a[i * 4 + 3]! <= b[i * 4 + 3]! + 1e-3, `unexpected heat spike after collapse at t=${t}, node=${i}`);
    }
  }
});

test('monotonic irreversible char, reversibility, scrambled Run switching, receipts, and zero mutation of P12/Run', () => {
  const nightRun = simulate(NIGHT);
  const depotRun = simulate({ ...NIGHT, store: 'depot' });
  const pumpRun = simulate({ ...NIGHT, water: 'pump' });
  const openRun = openStageFire();

  const p12Before = new Float32Array(P12_FLOATS);
  sampleFireline(nightRun, 1004, p12Before);
  const eventsBefore = structuredClone(nightRun.events);
  const estimateBefore = structuredClone(nightRun.estimate);
  const frameBefore = structuredClone(nightRun.at(1004));

  const buf = new Float32Array(TIER_FLOATS);
  const other = new Float32Array(TIER_FLOATS);
  const prevChar = new Float32Array(160);
  const snaps = new Map<number, Float32Array>();

  // Forward pass + strict char monotonicity check on every tick
  for (let t = 0; t <= LAST_TICK; t++) {
    sampleTierHeat(nightRun, t, buf);
    for (let i = 0; i < 160; i++) {
      const ch = buf[i * 4 + 2]!;
      assert.ok(ch >= prevChar[i]!, `char decreased at t=${t}, node=${i}`);
      prevChar[i] = ch;
    }
    if (t === 0 || t === 283 || t === 576 || t === 928 || t === 1004 || t === 1450 || t === 1800) {
      snaps.set(t, buf.slice());
    }
  }
  // At end of NIGHT, flame share is 0 while char trace remains preserved
  const endSnap = snaps.get(1800)!;
  let endMaxR = 0;
  let endMaxB = 0;
  for (let i = 0; i < 160; i++) {
    endMaxR = Math.max(endMaxR, endSnap[i * 4]!);
    endMaxB = Math.max(endMaxB, endSnap[i * 4 + 2]!);
  }
  assert.equal(endMaxR, 0);
  assert.ok(endMaxB > 0.85);

  // Scrambled rewind interleaved across multiple Runs
  for (const t of [1800, 283, 1450, 0, 1004, 576, 928]) {
    sampleTierHeat(depotRun, LAST_TICK - t, other);
    sampleTierHeat(openRun, (t * 3) % (LAST_TICK + 1), other);
    sampleTierHeat(pumpRun, t, other);
    sampleTierHeat(nightRun, t, buf);
    assert.deepEqual(buf, snaps.get(t), `rewind mismatch at t=${t}`);
  }

  // Legacy receipt round-trip yields bit-identical tierheat profile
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
    for (const t of [1800, 0, 650, 1004]) {
      sampleTierHeat(r1, t, buf);
      sampleTierHeat(r2, t, other);
      assert.deepEqual(other, buf);
    }
  }

  // P12 and Run remain 100% unchanged
  const p12After = new Float32Array(P12_FLOATS);
  sampleFireline(nightRun, 1004, p12After);
  assert.deepEqual(p12After, p12Before);
  assert.deepEqual(nightRun.events, eventsBefore);
  assert.deepEqual(nightRun.estimate, estimateBefore);
  assert.deepEqual(nightRun.at(1004), frameBefore);
});

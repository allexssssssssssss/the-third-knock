// node --import tsx --test tests/benchheat/benchheat.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import {
  BASELINE,
  FPS,
  LAST_TICK,
  NIGHT,
  SITE,
  type Frame,
  type Run,
  type Zone,
} from '../../src/contracts/index';
import * as benchMod from '../../src/benchheat/index';
import { primeBenchHeat, sampleBenchHeat } from '../../src/benchheat/index';
import {
  CELL_COUNT,
  ORCHESTRA_CROSS_EDGES,
  SAMPLE_FLOATS,
  STATIC_LAYOUT_BYTES,
} from '../../src/benchheat/layout';
import { BenchHeatSeries, CP_STRIDE, MACRO_STEP } from '../../src/benchheat/model';
import { rows, seats } from '../../src/finish/survey';
import { computeEstimate, openStageFire, simulate } from '../../src/sim/index';

function cloneBuf(a: Float32Array): Float32Array {
  return new Float32Array(a);
}

function assertBitEqual(a: Float32Array, b: Float32Array, label: string): void {
  assert.equal(a.length, b.length, `${label}: length mismatch`);
  const av = new Uint32Array(a.buffer, a.byteOffset, a.length);
  const bv = new Uint32Array(b.buffer, b.byteOffset, b.length);
  for (let i = 0; i < av.length; i++) {
    if (av[i] !== bv[i]) {
      assert.fail(`${label}: bit mismatch at float[${i}] (${a[i]} !== ${b[i]})`);
    }
  }
}

function makeSmokeOnlyRun(): Run {
  const mk = (): ReturnType<Run['at']>['zones']['stage'] =>
    Object.freeze({ smoke: 1, heat: 0, dose: 0, damage: 'intact' as const });
  return Object.freeze({
    input: { ...NIGHT },
    estimate: computeEstimate(NIGHT),
    events: Object.freeze([]),
    markTick: null,
    smokeTick: 1,
    saved: false,
    at(tick: number): Frame {
      const t = Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)));
      return Object.freeze({
        tick: t,
        closure: 0,
        gapM: SITE.portalHeight,
        openM2: SITE.portalWidth * SITE.portalHeight,
        jammed: false,
        contained: false,
        zones: Object.freeze({ stage: mk(), hall: mk(), roof: mk() }),
        balance: Object.freeze({ emitted: 1, inside: 1, removed: 0 }),
      });
    },
  });
}

function makeFinitePulseRun(): Run {
  const frames: Frame[] = [];
  let doseS = 0, doseH = 0, doseR = 0;
  for (let t = 0; t <= LAST_TICK; t++) {
    const active = t >= 60 && t <= 720;
    const hStage = active ? 0.85 : t > 720 ? 0.85 * Math.exp(-(t - 720) / 40) : 0;
    const hHall = active ? 0.72 : t > 720 ? 0.72 * Math.exp(-(t - 720) / 45) : 0;
    const hRoof = active ? 0.55 : t > 720 ? 0.55 * Math.exp(-(t - 720) / 50) : 0;
    if (hStage > 0.18) doseS += (hStage - 0.18) / FPS;
    if (hHall > 0.14) doseH += (hHall - 0.14) / FPS;
    if (hRoof > 0.16) doseR += (hRoof - 0.16) / FPS;
    const z = (heat: number, dose: number, _zone: Zone) =>
      Object.freeze({ smoke: 0.4, heat, dose, damage: 'intact' as const });
    frames.push(
      Object.freeze({
        tick: t,
        closure: 0,
        gapM: SITE.portalHeight,
        openM2: SITE.portalWidth * SITE.portalHeight,
        jammed: false,
        contained: false,
        zones: Object.freeze({
          stage: z(hStage, doseS, 'stage'),
          hall: z(hHall, doseH, 'hall'),
          roof: z(hRoof, doseR, 'roof'),
        }),
        balance: Object.freeze({ emitted: 0, inside: 0, removed: 0 }),
      }),
    );
  }
  return Object.freeze({
    input: { ...NIGHT },
    estimate: computeEstimate(NIGHT),
    events: Object.freeze([]),
    markTick: null,
    smokeTick: null,
    saved: false,
    at(tick: number): Frame {
      const t = Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)));
      return frames[t]!;
    },
  });
}

function makeSplicedRun(head: Run, tail: Run, cutTick: number): Run {
  return Object.freeze({
    input: { ...head.input },
    estimate: head.estimate,
    events: head.events,
    markTick: head.markTick,
    smokeTick: head.smokeTick,
    saved: head.saved,
    at(tick: number): Frame {
      const t = Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)));
      return t <= cutTick ? head.at(t) : tail.at(t);
    },
  });
}

test('API surface, buffer validation, tail preservation, tick clamping, and pure imports', () => {
  assert.deepEqual(Object.keys(benchMod).sort(), ['primeBenchHeat', 'sampleBenchHeat']);
  assert.equal(SAMPLE_FLOATS, seats.length * 4);
  assert.equal(ORCHESTRA_CROSS_EDGES, 0);

  for (const file of ['layout.ts', 'model.ts', 'index.ts']) {
    const raw = readFileSync(resolve('src/benchheat', file), 'utf8');
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /from\s+['"]three['"]|document\.|window\.|Math\.random|Date\.now|performance\.now|setTimeout|setInterval/);
  }

  const run = simulate(NIGHT);
  const shortBuf = new Float32Array(SAMPLE_FLOATS - 1);
  shortBuf.fill(7.25);
  assert.throws(() => sampleBenchHeat(run, 500, shortBuf), RangeError);
  assert.equal(shortBuf[0], 7.25);
  assert.equal(shortBuf[shortBuf.length - 1], 7.25);
  assert.throws(() => sampleBenchHeat(run, 0, new Float64Array(SAMPLE_FLOATS) as unknown as Float32Array), RangeError);

  const out = new Float32Array(SAMPLE_FLOATS + 16);
  out.fill(NaN);
  const sentinel = 42.5;
  for (let i = SAMPLE_FLOATS; i < out.length; i++) out[i] = sentinel;

  const ret = sampleBenchHeat(run, 960, out);
  assert.equal(ret, out);
  for (let i = 0; i < SAMPLE_FLOATS; i++) {
    assert.ok(Number.isFinite(out[i]!) && out[i]! >= 0 && out[i]! <= 1, `bad value at ${i}: ${out[i]}`);
  }
  for (let i = SAMPLE_FLOATS; i < out.length; i++) {
    assert.equal(out[i], sentinel, `tail element ${i} was modified`);
  }

  // Tick clamping/rounding matches Run.at
  const a = new Float32Array(SAMPLE_FLOATS);
  const b = new Float32Array(SAMPLE_FLOATS);
  sampleBenchHeat(run, 0, a);
  sampleBenchHeat(run, NaN, b); assertBitEqual(a, b, 'NaN -> 0');
  sampleBenchHeat(run, -Infinity, b); assertBitEqual(a, b, '-Inf -> 0');
  sampleBenchHeat(run, -100, b); assertBitEqual(a, b, '-100 -> 0');
  assert.equal(run.at(Infinity).tick, 0);
  sampleBenchHeat(run, Infinity, b); assertBitEqual(a, b, '+Inf -> 0 (matches Run.at)');
  sampleBenchHeat(run, LAST_TICK, a);
  sampleBenchHeat(run, 9999, b); assertBitEqual(a, b, '9999 -> LAST_TICK');
  sampleBenchHeat(run, 500, a);
  sampleBenchHeat(run, 499.6, b); assertBitEqual(a, b, '499.6 -> 500');
  sampleBenchHeat(run, 500.4, b); assertBitEqual(a, b, '500.4 -> 500');

  // Immutability snapshot of survey rows & seats
  const rowsSnap = JSON.stringify(rows);
  const seatsSnap = JSON.stringify(seats);
  const inputSnap = JSON.stringify(run.input);
  sampleBenchHeat(run, 1200, a);
  assert.equal(JSON.stringify(rows), rowsSnap);
  assert.equal(JSON.stringify(seats), seatsSnap);
  assert.equal(JSON.stringify(run.input), inputSnap);
});

test('bit-for-bit determinism across rewind, random seek, fresh Run, and dual-Run interleaving', () => {
  const nightA = simulate(NIGHT);
  const nightB = simulate(NIGHT);
  const openA = openStageFire();
  const buf = new Float32Array(SAMPLE_FLOATS);

  const probeTicks = [0, 1, 9, 10, 39, 40, 41, 273, 480, 627, 960, 1303, 1380, 1495, 1799, 1800];
  const ref = new Map<number, Float32Array>();
  for (let t = 0; t <= LAST_TICK; t++) {
    sampleBenchHeat(nightA, t, buf);
    if (probeTicks.includes(t)) ref.set(t, cloneBuf(buf));
  }

  // Rewind & random seek interleaved with openStageFire and fresh nightB
  const rev = [...probeTicks].reverse();
  for (const t of rev) {
    sampleBenchHeat(openA, (t * 7) % (LAST_TICK + 1), buf);
    sampleBenchHeat(nightA, t, buf);
    assertBitEqual(buf, ref.get(t)!, `rewind nightA@${t}`);
    sampleBenchHeat(nightB, t, buf);
    assertBitEqual(buf, ref.get(t)!, `fresh nightB@${t}`);
  }
});

test('zero future leaks via tracking proxy and spliced Runs', () => {
  const night = simulate(NIGHT);
  const open = openStageFire();
  const bufA = new Float32Array(SAMPLE_FLOATS);
  const bufB = new Float32Array(SAMPLE_FLOATS);

  // Tracking proxy: assert `at(k)` is never called for `k > requestedTick`.
  let maxSeen = -1;
  const tracked: Run = Object.freeze({
    input: { ...night.input },
    estimate: night.estimate,
    events: night.events,
    markTick: night.markTick,
    smokeTick: night.smokeTick,
    saved: night.saved,
    at(tick: number): Frame {
      const t = Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)));
      if (t > maxSeen) maxSeen = t;
      return night.at(t);
    },
  });
  for (const tk of [0, 17, 39, 40, 41, 137, 500, 913, 1800]) {
    maxSeen = -1;
    sampleBenchHeat(tracked, tk, bufA);
    assert.ok(maxSeen <= tk, `future read at ${maxSeen} while querying tick ${tk}`);
  }

  // Spliced Runs: compare two synthetic Runs identical on [0..cut] with opposite futures
  // (both have no WeakMap telemetry, isolating future-frame dependence strictly).
  // Cut at exact checkpoint boundary (600) and fractional macro boundary (627).
  const cold = makeSmokeOnlyRun();
  for (const cut of [600, 627]) {
    const splicedHot = makeSplicedRun(night, open, cut);
    const splicedCold = makeSplicedRun(night, cold, cut);
    for (const tk of [0, 40, 360, 599, 600, cut - 1, cut]) {
      if (tk > cut) continue;
      sampleBenchHeat(splicedHot, tk, bufA);
      sampleBenchHeat(splicedCold, tk, bufB);
      assertBitEqual(bufA, bufB, `spliced(cut=${cut})@${tk}`);
    }
  }
});

test('strict B monotonicity across all 484 cells and all 1801 ticks', () => {
  const runs: Array<[string, Run]> = [
    ['NIGHT', simulate(NIGHT)],
    ['openStageFire', openStageFire()],
    ['BASELINE', simulate(BASELINE)],
    ['NIGHT+store', simulate({ ...NIGHT, store: 'depot' })],
    ['NIGHT+water', simulate({ ...NIGHT, water: 'pump' })],
    ['synthetic_pulse', makeFinitePulseRun()],
  ];
  const buf = new Float32Array(SAMPLE_FLOATS);
  const prevB = new Float32Array(CELL_COUNT);

  for (const [label, run] of runs) {
    prevB.fill(0);
    for (let t = 0; t <= LAST_TICK; t++) {
      sampleBenchHeat(run, t, buf);
      for (const c of seats) {
        const b = buf[c.id * 4 + 2]!;
        assert.ok(b >= prevB[c.id]!, `${label} cell ${c.id} B regressed at t=${t}: ${prevB[c.id]} -> ${b}`);
        prevB[c.id] = b;
      }
    }
  }
});

test('spatial locality, side asymmetry, and real outcome coverage', () => {
  const night = simulate(NIGHT);
  const open = openStageFire();
  const base = simulate(BASELINE);
  const store = simulate({ ...NIGHT, store: 'depot' });
  const water = simulate({ ...NIGHT, water: 'pump' });
  const attic = simulate({ ...NIGHT, attic: 'partition' });
  const storeWater = simulate({ ...NIGHT, store: 'depot', water: 'pump' });
  const curtain = simulate({ ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' });
  const saved1 = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  const saved2 = simulate({ ...NIGHT, work: 'hire', care: 'neglect', fabric: 'treated', water: 'pump' });

  const buf = new Float32Array(SAMPLE_FLOATS);
  const measureEnd = (run: Run) => {
    sampleBenchHeat(run, LAST_TICK, buf);
    let bL = 0, nL = 0, bR = 0, nR = 0, bFront = 0, nFront = 0, bFlank = 0, nFlank = 0, bCenter = 0, nCenter = 0, bAmphi = 0, nAmphi = 0;
    let maxR = 0, maxG = 0, maxB = 0, sumB = 0;
    for (const c of seats) {
      const o = c.id * 4;
      const r = buf[o]!, g = buf[o + 1]!, b = buf[o + 2]!;
      maxR = Math.max(maxR, r); maxG = Math.max(maxG, g); maxB = Math.max(maxB, b); sumB += b;
      if (c.x < 0) { bL += b; nL++; } else { bR += b; nR++; }
      if (c.row.kind === 'wing' || c.row.kind === 'stalls') { bFront += b; nFront++; }
      if (c.row.kind === 'pit' && Math.abs(c.x) >= 4.5) { bFlank += b; nFlank++; }
      if (c.row.kind === 'pit' && Math.abs(c.x) <= 1.8) { bCenter += b; nCenter++; }
      if (c.row.kind === 'amphitheatre') { bAmphi += b; nAmphi++; }
    }
    return {
      maxR, maxG, maxB,
      meanB: sumB / CELL_COUNT,
      meanBL: bL / nL, meanBR: bR / nR,
      meanFront: bFront / nFront,
      meanFlank: bFlank / nFlank,
      meanCenter: bCenter / nCenter,
      meanAmphi: bAmphi / nAmphi,
    };
  };

  const mNight = measureEnd(night);
  const mOpen = measureEnd(open);
  const mBase = measureEnd(base);
  const mStore = measureEnd(store);
  const mWater = measureEnd(water);
  const mAttic = measureEnd(attic);
  const mSW = measureEnd(storeWater);

  // Asymmetry & curved-arc locality
  assert.ok(mNight.meanBL > mNight.meanBR + 0.05, `expected left > right on NIGHT (${mNight.meanBL} vs ${mNight.meanBR})`);
  assert.ok(mNight.meanFront > mNight.meanAmphi + 0.3, `expected front > amphi on NIGHT`);
  assert.ok(mNight.meanFlank > mNight.meanCenter + 0.08, `expected outer flanks > center on NIGHT`);
  assert.ok(mOpen.meanB > mNight.meanB, 'openStageFire must char more than NIGHT');
  assert.ok(mBase.maxR > 0.1, 'BASELINE stays hot/burning at tick 1800');
  assert.ok(mNight.maxR === 0 && mNight.maxG === 0, 'NIGHT cools cleanly by tick 1800');

  // Monotone protection ordering
  assert.ok(mStore.meanB < mNight.meanB, 'store reduces char');
  assert.ok(mWater.meanB < mNight.meanB, 'water reduces char');
  assert.ok(mAttic.meanB < mNight.meanB, 'attic reduces char');
  assert.ok(mSW.meanB < mWater.meanB && mSW.meanB < mStore.meanB, 'store+water reduces char further');

  // Both on-time saved plans and working curtain remain strictly cold/unburned across all ticks
  for (const [label, run] of [
    ['curtain', curtain],
    ['saved1_hire_inspect_treated', saved1],
    ['saved2_hire_neglect_treated_water', saved2],
  ] as const) {
    assert.equal(run.saved, true, `${label} should be saved`);
    for (let t = 0; t <= LAST_TICK; t += 15) {
      sampleBenchHeat(run, t, buf);
      for (let i = 0; i < CELL_COUNT; i++) {
        const o = i * 4;
        assert.equal(buf[o], 0, `${label} R nonzero at t=${t}, cell=${i}`);
        assert.equal(buf[o + 1], 0, `${label} G nonzero at t=${t}, cell=${i}`);
        assert.equal(buf[o + 2], 0, `${label} B nonzero at t=${t}, cell=${i}`);
      }
    }
  }
});

test('cold unpowered embers continue fading across the last two checkpoint boundaries', () => {
  const run = simulate(NIGHT), previous = new Float32Array(SAMPLE_FLOATS), current = new Float32Array(SAMPLE_FLOATS);
  const start = LAST_TICK - 2 * CP_STRIDE + 1;
  sampleBenchHeat(run, start, previous);
  let active = 0;
  for (let t = start + 1; t <= LAST_TICK; t++) {
    sampleBenchHeat(run, t, current);
    for (let i = 0; i < SAMPLE_FLOATS; i += 4) {
      if (run.at(t).zones.hall.heat >= 0.22 || current[i] || previous[i]) continue;
      if (previous[i+1]) active++;
      assert.ok(current[i+1]! <= previous[i+1]!, 'unpowered ember gained heat at '+t+', seat '+i/4);
      assert.ok(current[i+2]! >= previous[i+2]!, 'cooling erased char');
    }
    previous.set(current);
  }
  assert.ok(active > 0);
});

test('synthetic smoke-only stays zero and finite heat pulse chars then quenches cleanly', () => {
  const smokeOnly = makeSmokeOnlyRun();
  const pulse = makeFinitePulseRun();
  const buf = new Float32Array(SAMPLE_FLOATS);

  for (let t = 0; t <= LAST_TICK; t += 20) {
    sampleBenchHeat(smokeOnly, t, buf);
    for (let i = 0; i < SAMPLE_FLOATS; i++) {
      assert.equal(buf[i], 0, `smoke-only produced nonzero at t=${t}, idx=${i}: ${buf[i]}`);
    }
  }

  let peakR = 0, peakG = 0, peakB = 0;
  for (let t = 0; t <= LAST_TICK; t += 10) {
    sampleBenchHeat(pulse, t, buf);
    for (let i = 0; i < CELL_COUNT; i++) {
      peakR = Math.max(peakR, buf[i * 4]!);
      peakG = Math.max(peakG, buf[i * 4 + 1]!);
      peakB = Math.max(peakB, buf[i * 4 + 2]!);
    }
  }
  assert.ok(peakR > 0.3 && peakG > 0.2 && peakB > 0.2, `pulse should ignite/ember/char: ${peakR}/${peakG}/${peakB}`);
  sampleBenchHeat(pulse, LAST_TICK, buf);
  let maxEndR = 0, maxEndG = 0, maxEndA = 0, maxEndB = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    maxEndR = Math.max(maxEndR, buf[i * 4]!);
    maxEndG = Math.max(maxEndG, buf[i * 4 + 1]!);
    maxEndB = Math.max(maxEndB, buf[i * 4 + 2]!);
    maxEndA = Math.max(maxEndA, buf[i * 4 + 3]!);
  }
  assert.equal(maxEndR, 0, 'pulse flame must extinguish');
  assert.equal(maxEndG, 0, 'pulse ember must cool');
  assert.ok(maxEndA < 0.01, `pulse temperature must cool, got ${maxEndA}`);
  assert.ok(maxEndB > 0.2, 'permanent char must remain on cold wood');
});

test('per-Run memory budget <= 256 KiB and warm sequential sampling < 0.35 ms avg', () => {
  const run = simulate(NIGHT);
  const series = new BenchHeatSeries(run);
  assert.ok(series.ownBytes <= 262144, `ownBytes ${series.ownBytes} exceeds 256 KiB`);
  assert.ok(STATIC_LAYOUT_BYTES < 128000, `static layout unexpectedly large: ${STATIC_LAYOUT_BYTES}`);
  assert.equal(CP_STRIDE % MACRO_STEP, 0);

  const buf = new Float32Array(SAMPLE_FLOATS);
  // Warm up checkpoints
  sampleBenchHeat(run, LAST_TICK, buf);
  const t0 = performance.now();
  for (let t = 0; t <= LAST_TICK; t++) {
    sampleBenchHeat(run, t, buf);
  }
  const meanMs = (performance.now() - t0) / (LAST_TICK + 1);
  assert.ok(meanMs < 0.35, `warm sequential mean ${meanMs.toFixed(4)} ms >= 0.35 ms`);
});

test('P23 continuity: NIGHT+store 1317..1342, other store variants, and honest cell contrast', () => {
  const night = simulate(NIGHT);
  const cases: Array<[string, Run]> = [
    ['NIGHT', night],
    ['openStageFire', openStageFire()],
    ['BASELINE', simulate(BASELINE)],
    ['store(accept/inspect/ordinary/S)', simulate({ ...NIGHT, store: 'depot' })],
    ['accept/repair/treated/S', simulate({ ...NIGHT, care: 'repair', fabric: 'treated', store: 'depot' })],
    ['accept/inspect/ordinary/SA', simulate({ ...NIGHT, store: 'depot', attic: 'partition' })],
  ];
  const cur = new Float32Array(SAMPLE_FLOATS);
  const prv = new Float32Array(SAMPLE_FLOATS);

  for (const [label, run] of cases) {
    sampleBenchHeat(run, 0, prv);
    let worstDrop = 0, worstRise = 0, worstTick = -1, worstCell = -1;
    for (let t = 1; t <= LAST_TICK; t++) {
      sampleBenchHeat(run, t, cur);
      for (let i = 0; i < SAMPLE_FLOATS; i += 4) {
        const dr = cur[i]! - prv[i]!;
        if (dr < worstDrop) { worstDrop = dr; worstTick = t; worstCell = i >> 2; }
        if (dr > worstRise) worstRise = dr;
      }
      prv.set(cur);
    }
    assert.ok(
      worstDrop >= -0.02,
      `${label}: sudden drop ${worstDrop.toFixed(5)} at t=${worstTick}, cell=${worstCell}`,
    );
    assert.ok(worstRise <= 0.02, `${label}: sudden rise ${worstRise.toFixed(5)}`);
  }

  // Honest NIGHT vs store contrast at C41 camera cells 95 (@1420) and 247 (@1482)
  const store = cases[3]![1];
  sampleBenchHeat(night, 1420, cur);
  sampleBenchHeat(store, 1420, prv);
  assert.ok(cur[95 * 4]! > prv[95 * 4]! + 0.3, `cell 95@1420 R contrast too small: ${cur[95 * 4]} vs ${prv[95 * 4]}`);
  sampleBenchHeat(night, 1482, cur);
  sampleBenchHeat(store, 1482, prv);
  assert.ok(cur[247 * 4 + 2]! > prv[247 * 4 + 2]! + 0.3, `cell 247@1482 B contrast too small: ${cur[247 * 4 + 2]} vs ${prv[247 * 4 + 2]}`);
});

test('P23 false signals: cold old dose, hot stage/cold hall, near-threshold ramp, cutoff, diff past', () => {
  const mkZ = (smoke: number, heat: number, dose: number, damage: Frame['zones']['stage']['damage'] = 'intact') =>
    Object.freeze({ smoke, heat, dose, damage });
  const mkRun = (fn: (t: number) => Frame): Run => {
    const frames = Array.from({ length: LAST_TICK + 1 }, (_, t) => fn(t));
    return Object.freeze({
      input: { ...NIGHT },
      estimate: computeEstimate(NIGHT),
      events: Object.freeze([]),
      markTick: null,
      smokeTick: null,
      saved: false,
      at: (tick: number) => frames[Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)))]!,
    });
  };
  const mkF = (t: number, s: ReturnType<typeof mkZ>, h: ReturnType<typeof mkZ>, r: ReturnType<typeof mkZ>, gapM: number = SITE.portalHeight): Frame =>
    Object.freeze({
      tick: t, closure: gapM <= 0 ? 1 : 0, gapM, openM2: Math.max(0, gapM) * SITE.portalWidth,
      jammed: false, contained: false,
      zones: Object.freeze({ stage: s, hall: h, roof: r }),
      balance: Object.freeze({ emitted: 0, inside: 0, removed: 0 }),
    });

  const buf = new Float32Array(SAMPLE_FLOATS);
  const prv = new Float32Array(SAMPLE_FLOATS);

  // 1. Cold old dose (damage='lost', dose=25, heat=0)
  const coldDose = mkRun((t) => mkF(t, mkZ(1, 0, 25, 'lost'), mkZ(1, 0, 25, 'lost'), mkZ(1, 0, 25, 'lost')));
  for (let t = 0; t <= LAST_TICK; t += 30) {
    sampleBenchHeat(coldDose, t, buf);
    for (let i = 0; i < SAMPLE_FLOATS; i++) assert.equal(buf[i], 0);
  }

  // 2. Hot stage with cold hall -> warming A may rise slightly, RGB strictly 0
  const hotStage = mkRun((t) => mkF(t, mkZ(0.4, 0.9, t * 0.02), mkZ(0.4, 0, 0), mkZ(0.4, 0, 0), 2.0));
  let maxA = 0;
  for (let t = 0; t <= LAST_TICK; t += 20) {
    sampleBenchHeat(hotStage, t, buf);
    for (let i = 0; i < CELL_COUNT; i++) {
      assert.equal(buf[i * 4], 0);
      assert.equal(buf[i * 4 + 1], 0);
      assert.equal(buf[i * 4 + 2], 0);
      maxA = Math.max(maxA, buf[i * 4 + 3]!);
    }
  }
  assert.ok(maxA > 0.01, `expected warming A > 0.01 from hot stage, got ${maxA}`);

  // 3. Just below hall threshold (0.370) -> RGB strictly 0; crossing ramp -> max |dR| <= 0.02
  const near = mkRun((t) => mkF(t, mkZ(0.3, 0.5, 2), mkZ(0.3, 0.37, 3.5), mkZ(0.3, 0.3, 2), 0));
  for (let t = 0; t <= LAST_TICK; t += 30) {
    sampleBenchHeat(near, t, buf);
    for (let i = 0; i < CELL_COUNT; i++) {
      assert.equal(buf[i * 4], 0);
      assert.equal(buf[i * 4 + 1], 0);
      assert.equal(buf[i * 4 + 2], 0);
    }
  }
  const ramp = mkRun((t) => {
    const h = t < 200 ? 0.37 : t < 600 ? 0.37 + 0.09 * ((t - 200) / 400) : 0.46;
    return mkF(t, mkZ(0.3, 0.7, 3), mkZ(0.3, h, 3.5), mkZ(0.3, 0.35, 2), 0);
  });
  sampleBenchHeat(ramp, 0, prv);
  for (let t = 1; t <= LAST_TICK; t++) {
    sampleBenchHeat(ramp, t, buf);
    for (let i = 0; i < SAMPLE_FLOATS; i += 4) {
      assert.ok(Math.abs(buf[i]! - prv[i]!) <= 0.02, `ramp |dR| > 0.02 at t=${t}`);
    }
    prv.set(buf);
  }

  // 4. Sudden external heat cutoff at fractional tick 727 -> cools cleanly, keeps permanent B
  const cutoff = mkRun((t) => {
    const on = t >= 60 && t <= 727;
    const d = Math.min(t, 727) > 60 ? (Math.min(t, 727) - 60) * 0.02 : 0;
    return mkF(t, mkZ(0.5, on ? 0.85 : 0, d), mkZ(0.5, on ? 0.72 : 0, d), mkZ(0.5, on ? 0.5 : 0, d * 0.5));
  });
  sampleBenchHeat(cutoff, LAST_TICK, buf);
  let maxEndR = 0, maxEndG = 0, maxEndA = 0, maxEndB = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    maxEndR = Math.max(maxEndR, buf[i * 4]!);
    maxEndG = Math.max(maxEndG, buf[i * 4 + 1]!);
    maxEndB = Math.max(maxEndB, buf[i * 4 + 2]!);
    maxEndA = Math.max(maxEndA, buf[i * 4 + 3]!);
  }
  assert.equal(maxEndR, 0);
  assert.equal(maxEndG, 0);
  assert.ok(maxEndA < 0.01);
  assert.ok(maxEndB > 0.15);

  // 5. Same future, different past -> distinct B after splice cut
  const open = openStageFire();
  const night = simulate(NIGHT);
  const sfHot = makeSplicedRun(open, night, 600);
  const sfBase = makeSplicedRun(night, night, 600);
  sampleBenchHeat(sfHot, 900, buf);
  sampleBenchHeat(sfBase, 900, prv);
  let maxDiffB = 0;
  for (let i = 0; i < CELL_COUNT; i++) maxDiffB = Math.max(maxDiffB, Math.abs(buf[i * 4 + 2]! - prv[i * 4 + 2]!));
  assert.ok(maxDiffB > 0.05, `same future / different past should differ in B, got ${maxDiffB}`);
});

test('P23 primeBenchHeat: step bounds, edge cases, interleaving, abandonment, and transient memory release', () => {
  const refOpen = openStageFire();
  const refBuf = new Float32Array(SAMPLE_FLOATS);
  const testBuf = new Float32Array(SAMPLE_FLOATS);

  // Edge cases on targetTick & maxSteps
  const edgeRun = openStageFire();
  assert.equal(primeBenchHeat(edgeRun, 0, 0), true);
  assert.equal(primeBenchHeat(edgeRun, 39, 0), true);
  assert.equal(primeBenchHeat(edgeRun, NaN, 0), true);
  assert.equal(primeBenchHeat(edgeRun, -Infinity, 0), true);
  assert.equal(primeBenchHeat(edgeRun, Infinity, 0), true);
  assert.equal(primeBenchHeat(edgeRun, 1303, 0), false);
  assert.equal(primeBenchHeat(edgeRun, 1303, -5), false);
  assert.equal(primeBenchHeat(edgeRun, 1303, NaN), false);
  assert.equal(primeBenchHeat(edgeRun, 1303, 0.5), false);
  assert.equal(primeBenchHeat(edgeRun, 1303, -Infinity), false);

  // Tracking proxy verifies strict <= maxSteps (10 ticks per step) and zero future reads
  let maxSeenTick = -1;
  let callCount = 0;
  const proxy: Run = Object.freeze({
    input: { ...refOpen.input },
    estimate: refOpen.estimate,
    events: refOpen.events,
    markTick: refOpen.markTick,
    smokeTick: refOpen.smokeTick,
    saved: refOpen.saved,
    at(tick: number): Frame {
      const t = Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)));
      if (t > maxSeenTick) maxSeenTick = t;
      callCount++;
      return refOpen.at(t);
    },
  });
  // First step advances cursor 0 -> 10
  assert.equal(primeBenchHeat(proxy, 1303, 1), false);
  assert.ok(maxSeenTick <= 10, `step 1 read future tick ${maxSeenTick}`);
  // Repeated maxSteps=0 must do 0 work
  const before = callCount;
  assert.equal(primeBenchHeat(proxy, 1303, 0), false);
  assert.equal(callCount, before);

  // Interleave prime (abandon mid-checkpoint!) with arbitrary sample seeks and a second Run
  const primedOpen = openStageFire();
  const otherNight = simulate(NIGHT);
  assert.equal(primeBenchHeat(primedOpen, 1303, 3), false); // 3/4 of cp 1 (tick 30)
  sampleBenchHeat(otherNight, 960, testBuf);
  sampleBenchHeat(primedOpen, 17, testBuf);
  sampleBenchHeat(refOpen, 17, refBuf);
  assertBitEqual(testBuf, refBuf, 'interleaved sample@17 while prime mid-cp');

  // Continue priming past a checkpoint, then sample ahead via sampleBenchHeat, then resume priming
  assert.equal(primeBenchHeat(primedOpen, 1303, 2), false); // cp 1 done, 1/4 of cp 2 (tick 50)
  sampleBenchHeat(primedOpen, 215, testBuf); // forces cp 5 (tick 200), should sync prime cleanly
  sampleBenchHeat(refOpen, 215, refBuf);
  assertBitEqual(testBuf, refBuf, 'sample ahead past mid-prime@215');

  while (!primeBenchHeat(primedOpen, 1303, 4)) {
    sampleBenchHeat(otherNight, 1420, testBuf);
  }
  // Repeat after true performs 0 work and stays true
  assert.equal(primeBenchHeat(primedOpen, 1303, 10), true);
  assert.equal(primeBenchHeat(primedOpen, 1303, 0), true);

  for (const tk of [0, 40, 215, 627, 1280, 1300, 1303, 1330, 1800]) {
    sampleBenchHeat(primedOpen, tk, testBuf);
    sampleBenchHeat(refOpen, tk, refBuf);
    assertBitEqual(testBuf, refBuf, `after prime open@${tk}`);
  }

  // Transient snapshot bytes check: allocated mid-cp, freed on alignment, always <= 256 KiB
  const s = new BenchHeatSeries(simulate(NIGHT));
  assert.equal(s.ownBytes, 238128);
  assert.equal(s.primeInto(80, 1), false);
  assert.equal(s.ownBytes, 238128 + CELL_COUNT * 5 * 4);
  assert.ok(s.ownBytes <= 262144);
  assert.equal(s.primeInto(80, 3), false); // aligned at cp 1 (tick 40)
  assert.equal(s.ownBytes, 238128);
  assert.equal(s.primeInto(80, 4), true); // aligned at cp 2 (tick 80)
  assert.equal(s.ownBytes, 238128);
});

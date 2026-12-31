import assert from 'node:assert/strict';
import test from 'node:test';
import { COINS } from '../../src/app/experiment';
import { dryRun } from '../../src/app/gateMotion';
import {
  LAST_TICK,
  NIGHT,
  parseEquipment,
  type Care,
  type Fabric,
  type Inputs,
  type Work,
} from '../../src/contracts/index';
import { JAM_FREE_FIT } from '../../src/sim/constants';
import { computeEstimate } from '../../src/sim/estimate';
import { simulate } from '../../src/sim/index';
import { trackAge, type TrackRun, type TrackSample } from '../../src/trackAge/index';

function assertSameSample(actual: TrackSample, expected: TrackSample, label: string): void {
  assert.equal(actual.tick, expected.tick, `${label}: tick`);
  assert.equal(actual.closure, expected.closure, `${label}: closure`);
  assert.equal(actual.gapM, expected.gapM, `${label}: gapM`);
  assert.equal(actual.jammed, expected.jammed, `${label}: jammed`);
}

function assertMatchesDryRun(track: TrackRun, input: Readonly<Inputs>, label: string): void {
  const dr = dryRun(input);
  const stop = dr[dr.length - 1]!;
  assert.equal(track.stopTick, stop.tick, `${label}: stopTick vs dryRun`);
  assert.equal(track.gapM, stop.gapM, `${label}: gapM vs dryRun`);
  assert.equal(track.jammed, stop.jammed, `${label}: jammed vs dryRun`);

  for (let t = 0; t < dr.length; t++) {
    assertSameSample(track.at(t), dr[t]!, `${label} dryRun@${t}`);
  }
}

function assertMatchesSimulate(track: TrackRun, input: Readonly<Inputs>, label: string): void {
  const run = simulate(input);
  for (let t = 0; t <= LAST_TICK; t++) {
    const f = run.at(t);
    assertSameSample(
      track.at(t),
      { tick: f.tick, closure: f.closure, gapM: f.gapM, jammed: f.jammed },
      `${label} simulate@${t}`,
    );
  }
}

test('contract shape, no strings, input and sample immutability', () => {
  const input: Readonly<Inputs> = Object.freeze({ ...NIGHT, work: 'hire' });
  const before = structuredClone(input);

  const ta = trackAge(input);

  assert.deepEqual(Object.keys(ta), ['opening', 'afterService', 'threshold']);
  assert.deepEqual(Object.keys(ta.opening), ['fit', 'stopTick', 'gapM', 'jammed', 'at']);
  assert.deepEqual(Object.keys(ta.afterService), ['fit', 'stopTick', 'gapM', 'jammed', 'at']);
  assert.equal(ta.threshold, JAM_FREE_FIT);
  assert.equal(typeof ta.threshold, 'number');

  for (const run of [ta.opening, ta.afterService]) {
    assert.equal(typeof run.fit, 'number');
    assert.equal(typeof run.stopTick, 'number');
    assert.equal(typeof run.gapM, 'number');
    assert.equal(typeof run.jammed, 'boolean');
    assert.equal(typeof run.at, 'function');

    const s = run.at(120);
    assert.deepEqual(Object.keys(s), ['tick', 'closure', 'gapM', 'jammed']);
    assert.equal(typeof s.tick, 'number');
    assert.equal(typeof s.closure, 'number');
    assert.equal(typeof s.gapM, 'number');
    assert.equal(typeof s.jammed, 'boolean');

    // Verify no strings exist anywhere on returned structures
    for (const v of Object.values(run)) assert.notEqual(typeof v, 'string');
    for (const v of Object.values(s)) assert.notEqual(typeof v, 'string');
  }

  // Mutating returned sample does not corrupt subsequent queries
  const s1 = ta.afterService.at(100) as { tick: number; closure: number; gapM: number; jammed: boolean };
  const origClosure = s1.closure;
  s1.tick = -999;
  s1.closure = -1;
  s1.gapM = 999;
  s1.jammed = true;
  const s2 = ta.afterService.at(100);
  assert.equal(s2.tick, 100);
  assert.equal(s2.closure, origClosure);
  assert.equal(s2.jammed, false);

  assert.deepEqual(input, before);
});

test('all 105 legal standard NIGHT plans match dryRun and simulate bit-for-bit', () => {
  let legalCount = 0;

  for (const work of ['accept', 'hire', 'delay'] as Work[]) {
    for (const care of ['neglect', 'inspect', 'repair'] as Care[]) {
      for (const fabric of ['ordinary', 'treated'] as Fabric[]) {
        for (const eq of ['000', '001', '010', '011', '100', '101', '110', '111']) {
          const inp: Readonly<Inputs> = Object.freeze({
            ...NIGHT,
            work,
            care,
            fabric,
            ...parseEquipment(eq)!,
          });
          const est = computeEstimate(inp);
          if (est.cost > COINS) continue;
          legalCount++;

          const id = `${work[0]}${care[0]}${fabric[0]}${eq}`;
          const ta = trackAge(inp);

          assert.equal(ta.opening.fit, est.builtFit, `${id}: opening.fit`);
          assert.equal(ta.afterService.fit, est.finalFit, `${id}: afterService.fit`);
          assert.equal(ta.threshold, JAM_FREE_FIT, `${id}: threshold`);

          assertMatchesDryRun(ta.afterService, inp, `${id}.afterService`);
          assertMatchesSimulate(ta.afterService, inp, `${id}.afterService`);

          const openingOracle: Readonly<Inputs> = { ...inp, care: 'repair' };
          assertMatchesDryRun(ta.opening, openingOracle, `${id}.opening`);
          assertMatchesSimulate(ta.opening, openingOracle, `${id}.opening`);
        }
      }
    }
  }

  assert.equal(legalCount, 105);
});

test('pre-stop motion diverges on the shared tick scale (hio000 and aio000)', () => {
  // hio000 (40 coins): builtFit 1.0 -> finalFit 0.92 (closes vs jams)
  const hio: Inputs = { ...NIGHT, work: 'hire', care: 'inspect', fabric: 'ordinary' };
  const ta40 = trackAge(hio);
  assert.equal(ta40.opening.fit, 1);
  assert.equal(ta40.afterService.fit, 0.92);
  assert.equal(ta40.opening.jammed, false);
  assert.equal(ta40.afterService.jammed, true);
  assert.ok(ta40.opening.stopTick < ta40.afterService.stopTick);

  const minStop40 = Math.min(ta40.opening.stopTick, ta40.afterService.stopTick);
  for (const t of [60, 120, 180, 240, 300]) {
    assert.ok(t < minStop40, `expected ${t} < ${minStop40}`);
  }

  // Both branches accelerate identically until afterService hits its lower terminalSpeed (tick 36)
  for (let t = 0; t <= 35; t++) {
    assert.equal(ta40.opening.at(t).closure, ta40.afterService.at(t).closure, `hio000@${t}: shared accel`);
    assert.equal(ta40.opening.at(t).gapM, ta40.afterService.at(t).gapM, `hio000@${t}: shared accel gap`);
  }

  for (let t = 36; t < minStop40; t++) {
    const a = ta40.opening.at(t);
    const b = ta40.afterService.at(t);
    assert.equal(a.tick, t);
    assert.equal(b.tick, t);
    assert.equal(a.jammed, false);
    assert.equal(b.jammed, false);
    assert.ok(a.closure > 0 && b.closure > 0);
    assert.ok(a.gapM > 0 && b.gapM > 0);
    assert.ok(a.closure > b.closure, `hio000@${t}: expected opening closure > afterService closure`);
    assert.ok(a.gapM < b.gapM, `hio000@${t}: expected opening gapM < afterService gapM`);
  }

  // Between the two stop ticks: opening holds at floor while afterService keeps descending
  assert.ok(ta40.afterService.stopTick - ta40.opening.stopTick > 10);
  for (let t = ta40.opening.stopTick + 1; t < ta40.afterService.stopTick; t++) {
    const a = ta40.opening.at(t);
    const b = ta40.afterService.at(t);
    assert.equal(a.tick, t);
    assert.equal(b.tick, t);
    assert.equal(a.closure, 1);
    assert.equal(a.gapM, 0);
    assert.equal(a.jammed, false);
    assert.equal(b.jammed, false);
    assert.ok(b.gapM > ta40.afterService.gapM);
  }

  // After both stop: both hold their stop values on the shared tick scale
  for (const t of [ta40.afterService.stopTick, ta40.afterService.stopTick + 100, LAST_TICK]) {
    const a = ta40.opening.at(t);
    const b = ta40.afterService.at(t);
    assert.equal(a.tick, t);
    assert.equal(b.tick, t);
    assert.equal(a.gapM, 0);
    assert.equal(a.jammed, false);
    assert.equal(b.gapM, ta40.afterService.gapM);
    assert.equal(b.jammed, true);
  }

  // aio000 (10 coins): both jam, yet their motion diverges before the earlier stop (starting at tick 25)
  const aio: Inputs = { ...NIGHT, work: 'accept', care: 'inspect', fabric: 'ordinary' };
  const ta10 = trackAge(aio);
  assert.equal(ta10.opening.jammed, true);
  assert.equal(ta10.afterService.jammed, true);
  const minStop10 = Math.min(ta10.opening.stopTick, ta10.afterService.stopTick);
  for (let t = 0; t <= 24; t++) {
    assert.equal(ta10.opening.at(t).closure, ta10.afterService.at(t).closure, `aio000@${t}: shared accel`);
  }
  for (let t = 25; t < minStop10; t++) {
    const a = ta10.opening.at(t);
    const b = ta10.afterService.at(t);
    assert.equal(a.jammed, false);
    assert.equal(b.jammed, false);
    assert.ok(a.closure > b.closure, `aio000@${t}: expected opening closure > afterService closure`);
    assert.ok(a.gapM < b.gapM, `aio000@${t}: expected opening gapM < afterService gapM`);
  }
});

test('zero-wear control (care: repair) produces identical opening and afterService tracks', () => {
  for (const work of ['accept', 'hire', 'delay'] as Work[]) {
    for (const initialFit of [0.5, 2 / 3, 0.95, 1.0]) {
      const inp: Inputs = { ...NIGHT, work, care: 'repair', initialFit };
      const ta = trackAge(inp);
      assert.equal(ta.opening.fit, ta.afterService.fit);
      assert.equal(ta.opening.stopTick, ta.afterService.stopTick);
      assert.equal(ta.opening.gapM, ta.afterService.gapM);
      assert.equal(ta.opening.jammed, ta.afterService.jammed);
      for (let t = 0; t <= LAST_TICK; t++) {
        assertSameSample(ta.opening.at(t), ta.afterService.at(t), `repair/${work}/${initialFit}@${t}`);
      }
    }
  }
});

test('parametric parity: custom initialFit, fabric, delay, portalWidth, and seed', () => {
  // Custom initialFit values (including out-of-range and NaN)
  for (const initialFit of [0, 0.25, 0.5, 2 / 3, 0.75, 0.9, 1.0, -0.2, 1.2, Number.NaN]) {
    const inp: Inputs = { ...NIGHT, work: 'accept', care: 'inspect', initialFit };
    const ta = trackAge(inp);
    assertMatchesDryRun(ta.afterService, inp, `initialFit=${initialFit}`);
    assertMatchesSimulate(ta.afterService, inp, `initialFit=${initialFit}`);
  }

  // Fabric invariance (ordinary vs treated)
  const ord = trackAge({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'ordinary' });
  const trt = trackAge({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  for (let t = 0; t <= LAST_TICK; t++) {
    assertSameSample(ord.opening.at(t), trt.opening.at(t), `fabric.opening@${t}`);
    assertSameSample(ord.afterService.at(t), trt.afterService.at(t), `fabric.after@${t}`);
  }

  // Delay invariance (work: 'delay' vs work: 'hire')
  const hired = trackAge({ ...NIGHT, work: 'hire', care: 'inspect' });
  const delayed = trackAge({ ...NIGHT, work: 'delay', care: 'inspect' });
  for (let t = 0; t <= LAST_TICK; t++) {
    assertSameSample(hired.opening.at(t), delayed.opening.at(t), `delay.opening@${t}`);
    assertSameSample(hired.afterService.at(t), delayed.afterService.at(t), `delay.after@${t}`);
  }

  // Portal widths inside [4, 24]
  const widthStops = new Map<number, number>();
  for (const portalWidth of [4, 6.3, 10, 12.0, 12.6, 13.2, 16, 24]) {
    const inp: Inputs = { ...NIGHT, work: 'hire', care: 'inspect', portalWidth };
    const ta = trackAge(inp);
    assertMatchesDryRun(ta.afterService, inp, `width=${portalWidth}`);
    assertMatchesSimulate(ta.afterService, inp, `width=${portalWidth}`);
    widthStops.set(portalWidth, ta.afterService.stopTick);
  }
  assert.ok(widthStops.get(10)! < widthStops.get(16)!, 'narrower portal should stop earlier than wider');

  // Seeds including negative, fractional, NaN, and Infinity
  for (const seed of [0, 1, 1821, 1873, 2025, 9999, -42, 1873.9, Number.NaN, Number.POSITIVE_INFINITY]) {
    const inp: Inputs = { ...NIGHT, work: 'hire', care: 'inspect', seed };
    const ta = trackAge(inp);
    assertMatchesDryRun(ta.afterService, inp, `seed=${seed}`);
    assertMatchesSimulate(ta.afterService, inp, `seed=${seed}`);
  }
});

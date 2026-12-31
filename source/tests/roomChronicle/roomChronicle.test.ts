// node --import tsx --test tests/roomChronicle/roomChronicle.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { COINS } from '../../src/app/experiment';
import {
  BASELINE,
  LAST_TICK,
  NIGHT,
  SITE,
  parseEquipment,
  type Care,
  type Fabric,
  type Frame,
  type Inputs,
  type Run,
  type Work,
} from '../../src/contracts/index';
import { STAGE_FIRE_HUD_THRESHOLD, roomChronicle } from '../../src/roomChronicle/index';
import { galleryAt, rooms as GALLERY_ROOMS } from '../../src/sim/galleries';
import { SMOKE_READING, SUSTAINED_FLAME, roomFireVisible } from '../../src/sim/gallerySignal';
import { computeEstimate, getRunTelemetry, simulate } from '../../src/sim/index';

function independentScan(run: Run) {
  const tel = getRunTelemetry(run)!;
  let stageFirst: number | null = null;
  let stageLast: number | null = null;
  for (let t = 0; t <= LAST_TICK; t++) {
    if (tel.fire[t]! > STAGE_FIRE_HUD_THRESHOLD) {
      if (stageFirst === null) stageFirst = t;
      stageLast = t;
    }
  }
  const roofLost = run.events.find((e) => e.kind === 'lost' && e.zone === 'roof')?.tick ?? null;
  const stageRoofLost = run.events.find((e) => e.kind === 'lost' && e.zone === 'stage')?.tick ?? null;

  const byId = Object.fromEntries(
    GALLERY_ROOMS.map((id) => {
      let firstSmoke: number | null = null;
      let firstSustained: number | null = null;
      const intervals: Array<{ start: number; end: number }> = [];
      for (let t = 0; t <= LAST_TICK; t++) {
        const g = galleryAt(run, id, t);
        if (firstSmoke === null && g.smoke >= SMOKE_READING) firstSmoke = t;
        const vis = roomFireVisible(g);
        if (vis) {
          if (firstSustained === null && g.glow > SUSTAINED_FLAME) firstSustained = t;
          const prev = intervals[intervals.length - 1];
          if (prev && prev.end === t - 1) prev.end = t;
          else intervals.push({ start: t, end: t });
        }
      }
      const endG = galleryAt(run, id, LAST_TICK);
      return [
        id,
        {
          id,
          firstSmokeTick: firstSmoke,
          firstVisibleTick: intervals[0]?.start ?? null,
          firstSustainedTick: firstSustained,
          brightestTick: endG.brightest,
          lastVisibleTick: intervals.at(-1)?.end ?? null,
          visibleAtEnd: roomFireVisible(endG),
          visibleIntervals: intervals,
          damageTick: endG.lost,
        },
      ];
    }),
  );

  return { roofLost, stageRoofLost, stageFirst, stageLast, stageAtEnd: tel.fire[LAST_TICK]! > STAGE_FIRE_HUD_THRESHOLD, byId };
}

test('pure module with zero DOM, Three.js, simulate(), Math.random(), or strong Run arrays', () => {
  const raw = readFileSync(resolve('src/roomChronicle/index.ts'), 'utf8');
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(
    code,
    /simulate\(|from\s+['"]three['"]|document\.|window\.|Math\.random|Date\.now|new Map\(|setTimeout|setInterval/,
  );
});

test('all 105 legal plans plus varied seed, portalWidth, and legacyRoof match independent direct scan and neighbor invariants', () => {
  const inputs: Inputs[] = [];
  for (const work of ['accept', 'hire', 'delay'] as Work[]) {
    for (const care of ['neglect', 'inspect', 'repair'] as Care[]) {
      for (const fabric of ['ordinary', 'treated'] as Fabric[]) {
        for (const eq of ['000', '001', '010', '011', '100', '101', '110', '111']) {
          const inp: Inputs = { ...NIGHT, work, care, fabric, ...parseEquipment(eq)! };
          if (computeEstimate(inp).cost <= COINS) inputs.push(inp);
        }
      }
    }
  }
  assert.equal(inputs.length, 105);

  const extras: Inputs[] = [
    { ...NIGHT, seed: 1821 },
    { ...NIGHT, seed: 2025 },
    { ...NIGHT, seed: 9999 },
    { ...NIGHT, portalWidth: 10 },
    { ...NIGHT, portalWidth: 16 },
    { ...NIGHT, legacyRoof: true },
  ];

  for (const inp of [...inputs, ...extras]) {
    const run = simulate(inp);
    const ch = roomChronicle(run);
    const exp = independentScan(run);

    assert.equal(ch.available, true);
    assert.equal(ch.roofLostTick, exp.roofLost);
    assert.equal(ch.source.stageRoofLostTick, exp.stageRoofLost);
    assert.equal(ch.source.stageFireFirstTick, exp.stageFirst);
    assert.equal(ch.source.stageFireLastTick, exp.stageLast);
    assert.equal(ch.source.stageFireAtEnd, exp.stageAtEnd);
    assert.deepEqual(ch.rooms.map((r) => r.id), [...GALLERY_ROOMS]);
    assert.equal(Object.isFrozen(ch), true);
    assert.equal(Object.isFrozen(ch.rooms), true);

    for (const id of GALLERY_ROOMS) {
      const got = ch.byId[id];
      const ex = exp.byId[id]!;
      assert.deepEqual(got, ex);
      assert.equal(got.visibleAtEnd, got.lastVisibleTick === LAST_TICK);

      // Disjoint strictly increasing intervals (no fake merging across gaps)
      for (let i = 1; i < got.visibleIntervals.length; i++) {
        assert.ok(got.visibleIntervals[i - 1]!.end + 1 < got.visibleIntervals[i]!.start);
      }

      // Neighbor checks (t-1 / t / t+1) around every non-null event & interval boundary
      if (got.firstSmokeTick !== null) {
        if (got.firstSmokeTick > 0) assert.ok(galleryAt(run, id, got.firstSmokeTick - 1).smoke < SMOKE_READING);
        assert.ok(galleryAt(run, id, got.firstSmokeTick).smoke >= SMOKE_READING);
      }
      if (got.firstSustainedTick !== null) {
        if (got.firstSustainedTick > 0) {
          const prev = galleryAt(run, id, got.firstSustainedTick - 1);
          assert.ok(!(roomFireVisible(prev) && prev.glow > SUSTAINED_FLAME));
        }
        const cur = galleryAt(run, id, got.firstSustainedTick);
        assert.ok(roomFireVisible(cur) && cur.glow > SUSTAINED_FLAME);
      }
      for (const iv of got.visibleIntervals) {
        if (iv.start > 0) assert.equal(roomFireVisible(galleryAt(run, id, iv.start - 1)), false);
        assert.equal(roomFireVisible(galleryAt(run, id, iv.start)), true);
        assert.equal(roomFireVisible(galleryAt(run, id, iv.end)), true);
        if (iv.end < LAST_TICK) assert.equal(roomFireVisible(galleryAt(run, id, iv.end + 1)), false);
      }
    }
  }
});

test('milestone plans (base 10, hio000 40, hit000 62, hnt010 64), reverse/interleaved reads, and stable cache identity', () => {
  const base = simulate(NIGHT); // aio000, 10
  const hio000 = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'ordinary' }); // 40
  const hit000 = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' }); // 62
  const hnt010 = simulate({ ...NIGHT, work: 'hire', care: 'neglect', fabric: 'treated', water: 'pump' }); // 64

  const snaps = [base, hio000, hit000, hnt010].map((r) => JSON.stringify(r.input));
  const fwd = [base, hio000, hit000, hnt010].map((r) => roomChronicle(r));
  // Reverse order & interleaved reads
  const rev = [hnt010, hit000, hio000, base].map((r) => roomChronicle(r)).reverse();
  for (let i = 0; i < 4; i++) {
    assert.equal(rev[i], fwd[i], 'repeat read must return identical cached reference');
  }
  assert.deepEqual(
    [base, hio000, hit000, hnt010].map((r) => JSON.stringify(r.input)),
    snaps,
  );
  // Fresh simulate() instances match identically
  assert.deepEqual(roomChronicle(simulate(NIGHT)), fwd[0]);
  assert.deepEqual(roomChronicle(simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'ordinary' })), fwd[1]);

  // Known concrete NIGHT foyer facts
  assert.equal(fwd[0]!.roofLostTick, 1561);
  assert.equal(fwd[0]!.byId.foyer.firstVisibleTick, 1150);
  assert.equal(fwd[0]!.byId.foyer.firstSustainedTick, 1179);
  assert.equal(fwd[0]!.byId.foyer.brightestTick, 1340);
  assert.equal(fwd[0]!.byId.foyer.lastVisibleTick, 1544);
  assert.equal(fwd[0]!.byId.foyer.visibleAtEnd, false);

  // Treated winning plans (hit000 62, hnt010 64): no hall roof loss and no foyer visible fire
  assert.equal(fwd[2]!.roofLostTick, null);
  assert.equal(fwd[2]!.byId.foyer.firstVisibleTick, null);
  assert.equal(fwd[3]!.roofLostTick, null);
  assert.equal(fwd[3]!.byId.foyer.firstVisibleTick, null);
});

test('BASELINE and unregistered stub Runs report available=false honestly without fabricating ticks', () => {
  const legacy = simulate(BASELINE);
  const lc = roomChronicle(legacy);
  assert.equal(lc.available, false);
  assert.equal(lc.rooms.length, 3);
  for (const r of lc.rooms) {
    assert.equal(r.firstSmokeTick, null);
    assert.equal(r.firstVisibleTick, null);
    assert.equal(r.firstSustainedTick, null);
    assert.equal(r.brightestTick, null);
    assert.equal(r.lastVisibleTick, null);
    assert.equal(r.visibleAtEnd, false);
    assert.deepEqual(r.visibleIntervals, []);
    assert.equal(r.damageTick, null);
  }

  const stub: Run = Object.freeze({
    input: { ...NIGHT },
    estimate: computeEstimate(NIGHT),
    events: Object.freeze([]),
    markTick: null,
    smokeTick: null,
    saved: false,
    at: (t: number): Frame =>
      Object.freeze({
        tick: Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(t) ? t : 0))),
        closure: 0,
        gapM: SITE.portalHeight,
        openM2: SITE.portalWidth * SITE.portalHeight,
        jammed: false,
        contained: true,
        zones: Object.freeze({
          stage: Object.freeze({ smoke: 0, heat: 0, dose: 0, damage: 'intact' as const }),
          hall: Object.freeze({ smoke: 0, heat: 0, dose: 0, damage: 'intact' as const }),
          roof: Object.freeze({ smoke: 0, heat: 0, dose: 0, damage: 'intact' as const }),
        }),
        balance: Object.freeze({ emitted: 0, inside: 0, removed: 0 }),
      }),
  });
  const sc = roomChronicle(stub);
  assert.equal(sc.available, false);
  assert.equal(sc.roofLostTick, null);
  assert.equal(sc.source.stageFireFirstTick, null);
  assert.equal(sc.byId.foyer.firstSmokeTick, null);
});

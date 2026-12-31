// node --import tsx --test tests/atlasSignals/atlasSignals.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import {
  BASELINE,
  LAST_TICK,
  NIGHT,
  SITE,
  locationOf,
  mainViews,
  validView,
  viewpoints,
  type Frame,
  type PlaceKey,
  type Run,
} from '../../src/contracts/index';
import {
  DAMAGE_STAGE,
  ROOM_FLAME_STAGE,
  SIGNAL_UNITS,
  atlasSignals,
  findReading,
  hasSignificantDiff,
  readingDelta,
  roomFlameHistory,
  steadyAtlas,
} from '../../src/atlasSignals/index';
import { cityWater, fadeAtDawn } from '../../src/director/streetHeat';
import { reading as thermalReading } from '../../src/director/thermal';
import { instrument } from '../../src/engineering/instrument';
import { galleryAt } from '../../src/sim/galleries';
import { SUSTAINED_FLAME, roomFireVisible } from '../../src/sim/gallerySignal';
import { computeEstimate, getRunTelemetry, roofOpening, simulate } from '../../src/sim/index';

function makeSplicedRun(head: Run, tail: Run, cutTick: number): Run {
  const cutEvents = head.events.filter((e) => e.tick <= cutTick);
  return Object.freeze({
    input: { ...head.input },
    estimate: head.estimate,
    events: Object.freeze(cutEvents),
    markTick: head.markTick !== null && head.markTick <= cutTick ? head.markTick : null,
    smokeTick: head.smokeTick !== null && head.smokeTick <= cutTick ? head.smokeTick : null,
    saved: head.saved,
    at(tick: number): Frame {
      const t = Math.max(0, Math.min(LAST_TICK, Math.round(Number.isFinite(tick) ? tick : 0)));
      return t <= cutTick ? head.at(t) : tail.at(t);
    },
  });
}

test('pure imports, place order, valid viewpoints, unit dictionary, and frozen outputs', () => {
  for (const file of ['types.ts', 'index.ts']) {
    const raw = readFileSync(resolve('src/atlasSignals', file), 'utf8');
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /from\s+['"]three['"]|document\.|window\.|Math\.random|Date\.now|performance\.now|setTimeout|setInterval/);
  }

  const night = simulate(NIGHT);
  const store = simulate({ ...NIGHT, store: 'depot' });
  const f = atlasSignals(night, store, 1561);

  assert.equal(Object.isFrozen(f), true);
  assert.equal(Object.isFrozen(f.places), true);
  assert.equal(Object.isFrozen(f.places.court), true);
  assert.equal(Object.isFrozen(f.places.court.a.readings), true);
  assert.deepEqual(Object.keys(f.places), [...viewpoints]);
  assert.equal(Object.keys(SIGNAL_UNITS).length, 30);

  for (const k of viewpoints) {
    assert.equal(locationOf(f.places[k].where), k);
    assert.equal(validView(f.places[k].where, true), true);
    for (const side of [f.places[k].a, f.places[k].b]) {
      for (const r of side.readings) {
        assert.ok(r.kind in SIGNAL_UNITS, `missing unit for ${r.kind}`);
        assert.ok(Number.isFinite(r.value));
        assert.ok(r.since === null || (r.since >= 0 && r.since <= f.tick));
      }
    }
  }
});

test('values match direct model getters across all 15 viewpoints', () => {
  const night = simulate(NIGHT);
  const store = simulate({ ...NIGHT, store: 'depot' });
  const t = 1320;
  const f = atlasSignals(night, store, t);
  const fr = night.at(t);
  const inst = instrument(night, t);
  const tel = getRunTelemetry(night)!;
  const th = thermalReading({ run: night, frame: fr, phase: t / 30, scale: 1 });
  const foy = galleryAt(night, 'foyer', t);

  assert.equal(findReading(f.places.house.a, 'hall_heat')?.value, fr.zones.hall.heat);
  assert.equal(findReading(f.places.house.a, 'hall_smoke')?.value, fr.zones.hall.smoke);
  assert.equal(findReading(f.places.house.a, 'hall_burn')?.value, th.burn);
  assert.equal(findReading(f.places.guide.a, 'curtain_gap')?.value, fr.gapM);
  assert.equal(findReading(f.places.guide.a, 'fabric_breach')?.value, inst.breach);
  assert.equal(findReading(f.places.guide.a, 'fabric_char')?.value, inst.stageFabric);
  assert.equal(findReading(f.places.stage.a, 'stage_fire')?.value, inst.fire);
  assert.equal(findReading(f.places.stage.a, 'stage_heat')?.value, fr.zones.stage.heat);
  assert.equal(findReading(f.places.box.a, 'box_probe')?.value, inst.box);
  assert.equal(findReading(f.places.box.a, 'box_smoke_alert')?.since, night.smokeTick);
  assert.equal(findReading(f.places.bird.a, 'roof_opening')?.value, roofOpening(night, t));
  assert.equal(findReading(f.places.attic.a, 'roof_heat')?.value, fr.zones.roof.heat);
  assert.equal(findReading(f.places.store.a, 'fuel_remaining')?.value, tel.service!.fuel[t]);
  assert.equal(findReading(f.places.water.a, 'water_reserve')?.value, tel.service!.reserve[t]);
  assert.equal(findReading(f.places.foyer.a, 'room_heat')?.value, foy.heat);
  assert.equal(findReading(f.places.foyer.a, 'room_smoke')?.value, foy.smoke);
  assert.equal(findReading(f.places.foyer.a, 'room_soot')?.value, foy.soot);
  assert.equal(findReading(f.places.foyer.a, 'room_glow')?.value, foy.glow);
  assert.equal(
    findReading(f.places.street.a, 'city_water')?.value,
    cityWater(tel.service!.response[t]!, fadeAtDawn(t)),
  );
  assert.equal(
    readingDelta(f.places.store, 'fuel_remaining'),
    tel.service!.fuel[t]! < getRunTelemetry(store)!.service!.fuel[t]!
      ? getRunTelemetry(store)!.service!.fuel[t]! - tel.service!.fuel[t]!
      : getRunTelemetry(store)!.service!.fuel[t]! - tel.service!.fuel[t]!,
  );
});

test('distinguishes stage roof vs hall roof, active vs weak vs past flame, and NIGHT vs store milestones', () => {
  const night = simulate(NIGHT);
  const store = simulate({ ...NIGHT, store: 'depot' });
  const water = simulate({ ...NIGHT, water: 'pump' });
  const hire = simulate({ ...NIGHT, work: 'hire' });
  const saved1 = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  const saved2 = simulate({ ...NIGHT, work: 'hire', care: 'neglect', fabric: 'treated', water: 'pump' });

  // NIGHT vs store key milestones
  const f795 = atlasSignals(night, store, 795);
  assert.equal(f795.focus, 'store');
  assert.equal(f795.places.store.reason, 'fuel_remaining');
  assert.equal(f795.places.backstage.where, 'backstage2');

  const f1320 = atlasSignals(night, store, 1320);
  assert.equal(f1320.focus, 'foyer');
  assert.equal(findReading(f1320.places.foyer.a, 'room_flame')?.value, ROOM_FLAME_STAGE.sustained);
  assert.equal(findReading(f1320.places.foyer.b, 'room_flame')?.value, ROOM_FLAME_STAGE.none);

  const f1378 = atlasSignals(night, store, 1378);
  assert.equal(f1378.focus, 'foyer');

  const f1482 = atlasSignals(night, store, 1482);
  assert.equal(f1482.focus, 'house');
  assert.equal(findReading(f1482.places.house.a, 'hall_damage')?.value, DAMAGE_STAGE.lost);
  assert.equal(findReading(f1482.places.house.b, 'hall_damage')?.value, DAMAGE_STAGE.repairable);

  // At 1561: ONLY hall roof differs (stage roof lost on both!) -> court6
  const f1561 = atlasSignals(night, store, 1561);
  assert.equal(f1561.focus, 'court');
  assert.equal(f1561.places.court.where, 'court6');
  assert.equal(f1561.places.court.reason, 'hall_roof_damage');
  // Foyer flame is PAST ONLY at 1561 (P25: since = first extinguished tick 1545; peak/ignition stay in roomFlameHistory)
  const foy1561 = galleryAt(night, 'foyer', 1561);
  assert.equal(roomFireVisible(foy1561), false);
  assert.equal(findReading(f1561.places.foyer.a, 'room_flame')?.value, ROOM_FLAME_STAGE.past);
  assert.equal(findReading(f1561.places.foyer.a, 'room_flame')?.since, 1545);
  assert.deepEqual(roomFlameHistory(night, 'foyer', 1561), {
    firstVisible: 1150,
    firstSustained: 1179,
    brightest: 1340,
    lastVisible: 1544,
  });

  // At 1800: foyer ceiling failed at 1579 (most recent structural loss!)
  const f1800 = atlasSignals(night, store, 1800);
  assert.equal(f1800.focus, 'foyer');
  assert.equal(findReading(f1800.places.foyer.a, 'room_damage')?.value, 1);
  assert.equal(findReading(f1800.places.foyer.a, 'room_damage')?.since, 1579);

  // NIGHT vs water @ 900: ONLY stage roof lost -> court5!
  const w900 = atlasSignals(night, water, 900);
  assert.equal(w900.focus, 'court');
  assert.equal(w900.places.court.where, 'court5');
  assert.equal(w900.places.court.reason, 'stage_roof_damage');

  // NIGHT vs saved1 @ 1561: BOTH roofs differ -> court2!
  const s1561 = atlasSignals(night, saved1, 1561);
  assert.equal(s1561.places.court.where, 'court2');
  const s1800 = atlasSignals(night, saved2, 1800);
  assert.equal(s1800.places.court.where, 'court2');

  // work='hire' foyer @ 1481: weak visible flame without sustained ignition (stage 2)
  const h1481 = atlasSignals(night, hire, 1481);
  const foyHire = galleryAt(hire, 'foyer', 1481);
  assert.equal(roomFireVisible(foyHire), true);
  assert.ok(foyHire.glow <= SUSTAINED_FLAME);
  assert.equal(findReading(h1481.places.foyer.b, 'room_flame')?.value, ROOM_FLAME_STAGE.weak);
});

test('identical runs yield null diffs/focus and A/B swap preserves focus, reason, and where', () => {
  const a1 = simulate(NIGHT);
  const a2 = simulate(NIGHT);
  for (const t of [0, 300, 795, 1320, 1561, 1800]) {
    const tie = atlasSignals(a1, a2, t);
    assert.equal(tie.focus, null, `expected null focus on tie@${t}`);
    for (const k of viewpoints) assert.equal(tie.places[k].reason, null);
  }

  const water = simulate({ ...NIGHT, water: 'pump' });
  const saved = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  for (const t of [0, 260, 450, 795, 1224, 1320, 1561, 1800]) {
    for (const other of [water, saved]) {
      const ab = atlasSignals(a1, other, t);
      const ba = atlasSignals(other, a1, t);
      assert.equal(ab.focus, ba.focus, `swap focus mismatch@${t}`);
      for (const k of viewpoints) {
        assert.equal(ab.places[k].reason, ba.places[k].reason, `swap reason mismatch@${t}:${k}`);
        assert.equal(ab.places[k].where, ba.places[k].where, `swap where mismatch@${t}:${k}`);
        assert.deepEqual(ab.places[k].a, ba.places[k].b);
        assert.deepEqual(ab.places[k].b, ba.places[k].a);
      }
    }
  }
});

test('zero future event leaks on rewind from 1800 and across spliced Runs', () => {
  const probes = [0, 235, 500, 795, 1178, 1481, 1560];
  const freshNight = simulate(NIGHT);
  const freshStore = simulate({ ...NIGHT, store: 'depot' });
  const freshRef = probes.map((t) => atlasSignals(freshNight, freshStore, t));

  const rewNight = simulate(NIGHT);
  const rewStore = simulate({ ...NIGHT, store: 'depot' });
  atlasSignals(rewNight, rewStore, LAST_TICK);
  for (let i = 0; i < probes.length; i++) {
    const t = probes[i]!;
    const after = atlasSignals(rewNight, rewStore, t);
    assert.deepEqual(after, freshRef[i], `rewind mismatch at t=${t}`);
    for (const k of viewpoints) {
      for (const side of [after.places[k].a, after.places[k].b]) {
        for (const r of side.readings) {
          assert.ok(r.since === null || r.since <= t, `future since leaked at t=${t}: ${k}:${r.kind}=${r.since}`);
        }
      }
    }
  }

  // Spliced Runs: identical [0..600], opposite [601..1800]
  const cold = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  const spA = makeSplicedRun(freshNight, freshNight, 600);
  const spB = makeSplicedRun(freshNight, cold, 600);
  atlasSignals(spA, spB, LAST_TICK);
  for (const t of [0, 250, 450, 600]) {
    const f = atlasSignals(spA, spB, t);
    assert.equal(f.focus, null);
    for (const k of viewpoints) assert.equal(f.places[k].reason, null);
  }
});

test('legacy non-period BASELINE and stub Runs distinguish unknown from zero honestly', () => {
  const b1 = simulate(BASELINE);
  const b2 = simulate({ ...BASELINE, work: 'hire' });
  const f = atlasSignals(b1, b2, 900);

  assert.equal(f.places.foyer.a.available, false);
  assert.deepEqual(f.places.foyer.a.readings, []);
  assert.equal(findReading(f.places.foyer.a, 'room_flame'), null);
  assert.equal(f.places.store.a.available, false);
  assert.equal(findReading(f.places.store.a, 'fuel_remaining'), null);
  assert.equal(f.places.water.a.available, false);
  assert.equal(findReading(f.places.water.a, 'water_reserve'), null);
  assert.equal(hasSignificantDiff('fuel_remaining', null, null), false);
  if (f.focus !== null) assert.ok((mainViews as readonly PlaceKey[]).includes(f.focus), `legacy focus must be in mainViews, got ${f.focus}`);

  // Synthetic stub Run without telemetry (all zeros in house/stage/roof)
  const stub: Run = Object.freeze({
    input: { ...NIGHT },
    estimate: computeEstimate(NIGHT),
    events: Object.freeze([]),
    markTick: null,
    smokeTick: null,
    saved: true,
    at: (t: number) =>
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
  const fs = atlasSignals(stub, stub, 500);
  assert.equal(fs.focus, null);
  assert.equal(fs.places.foyer.a.available, false);
  assert.equal(findReading(fs.places.house.a, 'hall_heat')?.value, 0);
  assert.equal(findReading(fs.places.foyer.a, 'room_heat'), null);
});

test('warm atlasSignals latency stays well under 1 ms per query in Node', () => {
  const night = simulate(NIGHT);
  const store = simulate({ ...NIGHT, store: 'depot' });
  atlasSignals(night, store, LAST_TICK);
  const t0 = performance.now();
  for (let t = 0; t <= LAST_TICK; t++) atlasSignals(night, store, t);
  const meanMs = (performance.now() - t0) / (LAST_TICK + 1);
  assert.ok(meanMs < 1.0, `warm mean ${meanMs.toFixed(4)} ms >= 1.0 ms`);
});

test('P25: roof_opening.since tracks first positive opening separately from hall_roof_damage lossTick', () => {
  const night = simulate(NIGHT);
  const store = simulate({ ...NIGHT, store: 'depot' });
  const legacy = simulate({ ...NIGHT, legacyRoof: true });

  // Verify direct t-1/t/t+1 transition for hall_roof_damage (1561) and roof_opening (1586)
  assert.equal(roofOpening(night, 1585), 0);
  assert.ok(roofOpening(night, 1586) > 0);
  assert.ok(roofOpening(night, 1587) > roofOpening(night, 1586));

  const check = (t: number, dmgVal: number, dmgSince: number | null, openPos: boolean, openSince: number | null) => {
    const f = atlasSignals(night, store, t);
    for (const pk of ['bird', 'attic', 'court'] as const) {
      const dmg = findReading(f.places[pk].a, 'hall_roof_damage')!;
      const op = findReading(f.places[pk].a, 'roof_opening')!;
      assert.equal(dmg.value, dmgVal, `${pk}@${t} hall_roof_damage value`);
      assert.equal(dmg.since, dmgSince, `${pk}@${t} hall_roof_damage since`);
      assert.equal(op.value > 0, openPos, `${pk}@${t} roof_opening > 0`);
      assert.equal(op.since, openSince, `${pk}@${t} roof_opening since`);
    }
  };
  const repTick = night.events.find((e) => e.zone === 'roof' && e.kind === 'repairable')!.tick;
  check(1560, DAMAGE_STAGE.repairable, repTick, false, null);
  check(1561, DAMAGE_STAGE.lost, 1561, false, null);
  check(1585, DAMAGE_STAGE.lost, 1561, false, null);
  check(1586, DAMAGE_STAGE.lost, 1561, true, 1586);
  check(1587, DAMAGE_STAGE.lost, 1561, true, 1586);

  // legacyRoof: true keeps roof_opening strictly 0 / since null even after loss
  const fl = atlasSignals(legacy, store, 1650);
  assert.equal(findReading(fl.places.attic.a, 'hall_roof_damage')?.value, DAMAGE_STAGE.lost);
  assert.equal(findReading(fl.places.attic.a, 'roof_opening')?.value, 0);
  assert.equal(findReading(fl.places.attic.a, 'roof_opening')?.since, null);
});

test('P25: room_flame contiguous stages, room_glow.since=null, and causal roomFlameHistory', () => {
  const night = simulate(NIGHT);
  const hire = simulate({ ...NIGHT, work: 'hire' });
  const baseline = simulate(BASELINE);

  // Unavailable sources return null
  assert.equal(roomFlameHistory(baseline, 'foyer', 1500), null);
  assert.equal(roomFlameHistory(night, 'house' as unknown as 'foyer', 1500), null);

  // NIGHT foyer contiguous stages: none -> weak (1150) -> sustained (1179) -> cooling weak (1516) -> past (1545)
  const freshCases: Array<{ t: number; stage: number; since: number | null; hist: ReturnType<typeof roomFlameHistory> }> = [
    { t: 1149, stage: ROOM_FLAME_STAGE.none, since: null, hist: { firstVisible: null, firstSustained: null, brightest: null, lastVisible: null } },
    { t: 1150, stage: ROOM_FLAME_STAGE.weak, since: 1150, hist: { firstVisible: 1150, firstSustained: null, brightest: 1150, lastVisible: 1150 } },
    { t: 1178, stage: ROOM_FLAME_STAGE.weak, since: 1150, hist: { firstVisible: 1150, firstSustained: null, brightest: 1178, lastVisible: 1178 } },
    { t: 1179, stage: ROOM_FLAME_STAGE.sustained, since: 1179, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1179, lastVisible: 1179 } },
    { t: 1340, stage: ROOM_FLAME_STAGE.sustained, since: 1179, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1340, lastVisible: 1340 } },
    { t: 1515, stage: ROOM_FLAME_STAGE.sustained, since: 1179, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1340, lastVisible: 1515 } },
    { t: 1516, stage: ROOM_FLAME_STAGE.weak, since: 1516, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1340, lastVisible: 1516 } },
    { t: 1544, stage: ROOM_FLAME_STAGE.weak, since: 1516, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1340, lastVisible: 1544 } },
    { t: 1545, stage: ROOM_FLAME_STAGE.past, since: 1545, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1340, lastVisible: 1544 } },
    { t: 1800, stage: ROOM_FLAME_STAGE.past, since: 1545, hist: { firstVisible: 1150, firstSustained: 1179, brightest: 1340, lastVisible: 1544 } },
  ];

  // Fresh forward check
  for (const c of freshCases) {
    const f = atlasSignals(night, hire, c.t);
    const rf = findReading(f.places.foyer.a, 'room_flame')!;
    const rg = findReading(f.places.foyer.a, 'room_glow')!;
    assert.equal(rf.value, c.stage, `NIGHT foyer@${c.t} stage`);
    assert.equal(rf.since, c.since, `NIGHT foyer@${c.t} since`);
    assert.equal(rg.since, null, `NIGHT foyer@${c.t} room_glow.since must be null`);
    const sf = findReading(f.places.street.a, 'room_flame')!;
    assert.equal(sf.value, c.stage, `NIGHT street@${c.t} stage`);
    assert.equal(sf.since, c.since, `NIGHT street@${c.t} since`);
    const h = roomFlameHistory(night, 'foyer', c.t);
    assert.equal(Object.isFrozen(h), true);
    assert.deepEqual(h, c.hist, `NIGHT foyer@${c.t} history`);
  }

  // Rewind invariance after warming to 1800
  const rew = simulate(NIGHT);
  roomFlameHistory(rew, 'foyer', LAST_TICK);
  for (const c of freshCases) {
    assert.deepEqual(roomFlameHistory(rew, 'foyer', c.t), c.hist, `rewind history@${c.t}`);
  }

  // work:'hire' weak-only lifecycle (never reaches sustained)
  for (const c of [
    { t: 1419, stage: ROOM_FLAME_STAGE.none, since: null, firstVis: null, lastVis: null },
    { t: 1420, stage: ROOM_FLAME_STAGE.weak, since: 1420, firstVis: 1420, lastVis: 1420 },
    { t: 1546, stage: ROOM_FLAME_STAGE.weak, since: 1420, firstVis: 1420, lastVis: 1546 },
    { t: 1547, stage: ROOM_FLAME_STAGE.past, since: 1547, firstVis: 1420, lastVis: 1546 },
  ]) {
    const f = atlasSignals(night, hire, c.t);
    assert.equal(findReading(f.places.foyer.b, 'room_flame')?.value, c.stage, `hire foyer@${c.t} stage`);
    assert.equal(findReading(f.places.foyer.b, 'room_flame')?.since, c.since, `hire foyer@${c.t} since`);
    assert.equal(findReading(f.places.foyer.b, 'room_glow')?.since, null);
    const h = roomFlameHistory(hire, 'foyer', c.t)!;
    assert.equal(h.firstVisible, c.firstVis, `hire foyer@${c.t} firstVisible`);
    assert.equal(h.firstSustained, null, `hire foyer@${c.t} firstSustained must remain null`);
    assert.equal(h.lastVisible, c.lastVis, `hire foyer@${c.t} lastVisible`);
  }
});

test('P25: independent direct oracle checks all other non-null since boundaries (pump, city_water, breach, alerts)', () => {
  const night = simulate(NIGHT);
  const water = simulate({ ...NIGHT, water: 'pump' });
  const telN = getRunTelemetry(night)!;
  const telW = getRunTelemetry(water)!;

  // Pump delivery contiguous window on NIGHT+water: [253..927], null at 928+
  assert.equal(telW.service!.delivery[252], 0);
  assert.ok(telW.service!.delivery[253]! > 0);
  assert.ok(telW.service!.delivery[927]! > 0);
  assert.equal(telW.service!.delivery[928], 0);
  for (const [t, exp] of [[252, null], [253, 253], [254, 253], [927, 253], [928, null], [929, null]] as const) {
    const f = atlasSignals(night, water, t);
    assert.equal(findReading(f.places.water.b, 'pump_delivery')?.since, exp, `pump_delivery@${t}`);
  }

  // City water contiguous window on NIGHT: [1454..1799], null at 1800
  assert.equal(cityWater(telN.service!.response[1453]!, fadeAtDawn(1453)), 0);
  assert.ok(cityWater(telN.service!.response[1454]!, fadeAtDawn(1454)) > 0);
  assert.ok(cityWater(telN.service!.response[1799]!, fadeAtDawn(1799)) > 0);
  assert.equal(cityWater(telN.service!.response[1800]!, fadeAtDawn(1800)), 0);
  for (const [t, exp] of [[1453, null], [1454, 1454], [1455, 1454], [1799, 1454], [1800, null]] as const) {
    const f = atlasSignals(night, water, t);
    assert.equal(findReading(f.places.street.a, 'city_water')?.since, exp, `city_water@${t}`);
  }

  // Fabric breach direct first-positive check
  let firstBreach = -1;
  for (let k = 0; k <= LAST_TICK; k++) {
    if (telN.breach[k]! > 0) { firstBreach = k; break; }
  }
  assert.ok(firstBreach > 0);
  assert.equal(findReading(atlasSignals(night, water, firstBreach - 1).places.guide.a, 'fabric_breach')?.since, null);
  assert.equal(findReading(atlasSignals(night, water, firstBreach).places.guide.a, 'fabric_breach')?.since, firstBreach);

  // box_smoke_alert, curtain_jammed, and chalk_mark direct checks
  assert.ok(night.smokeTick !== null);
  assert.equal(findReading(atlasSignals(night, water, night.smokeTick - 1).places.box.a, 'box_smoke_alert')?.since, null);
  assert.equal(findReading(atlasSignals(night, water, night.smokeTick).places.box.a, 'box_smoke_alert')?.since, night.smokeTick);

  // NIGHT jams before y=0.55 chalk mark, so chalk_mark stays 0 / since null
  assert.equal(night.markTick, null);
  const nightEnd = atlasSignals(night, water, LAST_TICK);
  assert.equal(findReading(nightEnd.places.guide.a, 'chalk_mark')?.value, 0);
  assert.equal(findReading(nightEnd.places.guide.a, 'chalk_mark')?.since, null);

  // Unjammed run (hire/repair/treated, finalFit = 1.0) crosses chalk mark
  const clear = simulate({ ...NIGHT, work: 'hire', care: 'repair', fabric: 'treated' });
  assert.ok(clear.markTick !== null);
  const cmPrev = findReading(atlasSignals(night, clear, clear.markTick - 1).places.guide.b, 'chalk_mark')!;
  const cmHit = findReading(atlasSignals(night, clear, clear.markTick).places.guide.b, 'chalk_mark')!;
  assert.equal(cmPrev.value, 0);
  assert.equal(cmPrev.since, null);
  assert.equal(cmHit.value, 1);
  assert.equal(cmHit.since, clear.markTick);

  const jamTick = night.events.find((e) => e.kind === 'jam' && e.zone === 'stage')!.tick;
  assert.equal(findReading(atlasSignals(night, water, jamTick - 1).places.guide.a, 'curtain_jammed')?.since, null);
  assert.equal(findReading(atlasSignals(night, water, jamTick).places.guide.a, 'curtain_jammed')?.since, jamTick);
});

test('P25: stage_fire focus routes to backstage (not stage looking away from fire) while keeping fuel_remaining on store/backstage2', () => {
  const night = simulate(NIGHT);
  const store = simulate({ ...NIGHT, store: 'depot' });
  const water = simulate({ ...NIGHT, water: 'pump' });
  const saved1 = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  const saved2 = simulate({ ...NIGHT, work: 'hire', care: 'neglect', fabric: 'treated', water: 'pump' });
  const joint = simulate({ ...NIGHT, store: 'depot', water: 'pump' });

  for (const [label, other, lo, hi] of [
    ['depot', store, 871, 1178],
    ['pump', water, 354, 794],
    ['joint', joint, 354, 794],
  ] as const) {
    let backstageStageFireCount = 0;
    for (let t = lo; t <= hi; t++) {
      const f = atlasSignals(night, other, t);
      assert.ok(
        !(f.focus === 'stage' && f.places.stage.reason === 'stage_fire'),
        `${label}@${t} must not focus stage for stage_fire`,
      );
      if (f.focus === 'backstage' && f.places.backstage.reason === 'stage_fire') {
        assert.equal(f.places.backstage.where, 'backstage', `${label}@${t} where must be backstage`);
        backstageStageFireCount++;
      }
      assert.equal(locationOf(f.places[f.focus!].where), f.focus);
      assert.equal(validView(f.places[f.focus!].where, true), true);
    }
    assert.ok(backstageStageFireCount > 0, `expected backstage/stage_fire ticks in ${label} ${lo}..${hi}`);
  }

  // Fuel-only divergence still routes to store / backstage2
  const f795 = atlasSignals(night, store, 795);
  assert.equal(f795.focus, 'store');
  assert.equal(f795.places.store.reason, 'fuel_remaining');
  assert.equal(f795.places.backstage.where, 'backstage2');

  // Winning plans pair (C42 `wins`: saved1 vs saved2) stage_fire windows route to backstage
  for (const t of [380, 1200]) {
    const fw = atlasSignals(saved1, saved2, t);
    assert.equal(fw.focus, 'backstage', `wins@${t} focus`);
    assert.equal(fw.places.backstage.reason, 'stage_fire', `wins@${t} reason`);
    assert.equal(fw.places.backstage.where, 'backstage', `wins@${t} where`);
  }
  const fj = atlasSignals(night, joint, 500);
  assert.equal(fj.focus, 'backstage', 'joint@500 focus');
  assert.equal(fj.places.backstage.reason, 'stage_fire', 'joint@500 reason');
  assert.equal(fj.places.backstage.where, 'backstage', 'joint@500 where');
});

test('P26: steadyAtlas returns null on incomplete, copied, non-period, or stub Runs, and empty frame on valid ties', () => {
  const night = simulate(NIGHT);
  const night2 = simulate(NIGHT);
  const copied: Run = { ...night };
  const wall = simulate({ ...NIGHT, attic: 'partition' });
  const base1 = simulate(BASELINE);
  const base2 = simulate({ ...BASELINE, work: 'hire' });
  const stub = makeSplicedRun(night, wall, 600);

  // Copied Run loses WeakMap telemetry link -> must return null (never fake stage_fire 0.999 vs 0)
  assert.equal(steadyAtlas(night, copied, 900), null);
  assert.equal(steadyAtlas(copied, night, 900), null);

  // Non-period BASELINE -> null
  assert.equal(steadyAtlas(base1, base2, 900), null);
  assert.equal(steadyAtlas(night, base1, 900), null);

  // Unregistered spliced Run -> null
  assert.equal(steadyAtlas(night, stub, 500), null);
  assert.equal(steadyAtlas(stub, stub, 500), null);

  // Valid identical Runs -> non-null empty-focus frame (NOT null)
  const tie = steadyAtlas(night, night2, 900);
  assert.ok(tie !== null);
  assert.equal(tie.focus, null);
  for (const k of viewpoints) {
    assert.equal(tie.places[k].reason, null);
    assert.equal(locationOf(tie.places[k].where), k);
    assert.equal(validView(tie.places[k].where, true), true);
  }

  // Real attic partition difference at t=0 -> valid empty-focus frame (no invented temperature difference)
  const wall0 = steadyAtlas(night, wall, 0);
  assert.ok(wall0 !== null);
  assert.equal(wall0.focus, null);
  for (const k of viewpoints) assert.equal(wall0.places[k].reason, null);
});

test('P26: steadyAtlas suppresses fragile blips while preserving verbatim readings, fallback reasons, and 0-tick strong events', () => {
  const night = simulate(NIGHT);
  const neglect = simulate({ ...NIGHT, care: 'neglect' });
  const repair = simulate({ ...NIGHT, care: 'repair' });
  const hire = simulate({ ...NIGHT, work: 'hire' });
  const store = simulate({ ...NIGHT, store: 'depot' });
  const water = simulate({ ...NIGHT, water: 'pump' });
  const wall = simulate({ ...NIGHT, attic: 'partition' });
  const ano010 = simulate({ ...NIGHT, care: 'neglect', water: 'pump' });
  const clear = simulate({ ...NIGHT, work: 'hire', care: 'repair', fabric: 'treated' });

  // Raw readings remain bit-for-bit identical to atlasSignals, and focus always carries a reason
  for (const [a, b, ticks] of [
    [neglect, night, [155, 156, 664, 795, 1224, 1508]],
    [night, repair, [663, 793, 1179, 1515]],
    [night, wall, [491, 618, 635, 664, 1150, 1272]],
    [night, store, [0, 871, 1179, 1482, 1561, 1579]],
    [night, water, [0, 259, 354, 795, 1224]],
  ] as const) {
    for (const t of ticks) {
      const raw = atlasSignals(a, b, t);
      const st = steadyAtlas(a, b, t)!;
      assert.ok(st !== null);
      assert.equal(Object.isFrozen(st), true);
      assert.equal(Object.isFrozen(st.places), true);
      if (st.focus !== null) assert.ok(st.places[st.focus].reason !== null, `focus without reason @${t}`);
      for (const k of viewpoints) {
        assert.deepEqual(st.places[k].a, raw.places[k].a, `raw a altered ${k}@${t}`);
        assert.deepEqual(st.places[k].b, raw.places[k].b, `raw b altered ${k}@${t}`);
        assert.equal(locationOf(st.places[k].where), k);
        assert.equal(validView(st.places[k].where, true), true);
      }
    }
  }

  // Exact fragile 1-tick blips removed
  const ins155 = steadyAtlas(neglect, night, 155)!;
  assert.equal(ins155.focus, null);
  assert.equal(ins155.places.dance.reason, null);
  const ins664 = steadyAtlas(neglect, night, 664)!;
  assert.equal(ins664.focus, 'guide');
  assert.notEqual(ins664.places.dance.reason, 'room_flame');
  assert.equal(steadyAtlas(night, repair, 663)!.focus, 'guide');
  assert.equal(steadyAtlas(night, repair, 1515)!.focus, 'guide');

  // 1-tick stage_roof_damage intact<->repairable blip suppressed on ano010@281
  const raw281 = atlasSignals(night, ano010, 281);
  assert.equal(raw281.places.stage.reason, 'stage_roof_damage');
  const st281 = steadyAtlas(night, ano010, 281)!;
  assert.notEqual(st281.places.stage.reason, 'stage_roof_damage');
  assert.notEqual(st281.places.court.reason, 'stage_roof_damage');
  assert.notEqual(st281.places.backstage.reason, 'stage_roof_damage');

  // Fallback check: when a fragile top reason is suppressed on a place with a secondary steady signal
  assert.equal(atlasSignals(night, store, 1150).places.foyer.reason, 'room_flame');
  assert.equal(steadyAtlas(night, store, 1150)!.places.foyer.reason, 'room_heat');
  assert.equal(atlasSignals(night, water, 452).places.box.reason, 'box_smoke_alert');
  assert.equal(steadyAtlas(night, water, 452)!.places.box.reason, 'hall_heat');

  // 0-tick immediate strong boundaries
  const immediate: Array<[Run, Run, number, PlaceKey, string | null, string]> = [
    [night, store, 0, 'store', 'store', 'fuel_remaining'],
    [night, store, 871, 'backstage', 'backstage', 'stage_fire'],
    [night, store, 1179, 'foyer', 'foyer', 'room_flame'],
    [night, store, 1482, 'house', 'house', 'hall_damage'],
    [night, store, 1561, 'court', 'court6', 'hall_roof_damage'],
    [night, store, 1579, 'foyer', 'foyer', 'room_damage'],
    [night, water, 0, 'water', 'water', 'water_reserve'],
    [night, water, 259, 'water', 'water', 'pump_delivery'],
    [night, water, 354, 'backstage', 'backstage', 'stage_fire'],
    [night, water, 795, 'court', 'court5', 'stage_roof_damage'],
    [neglect, night, 795, 'court', 'court5', 'stage_roof_damage'],
    [neglect, night, 1224, 'dance', 'dance', 'room_damage'],
    [neglect, night, 1508, 'foyer', 'foyer', 'room_damage'],
    [night, repair, 793, 'court', 'court5', 'stage_roof_damage'],
    [night, hire, 489, 'guide', 'guide', 'curtain_jammed'],
    [night, wall, 618, 'attic', 'attic', 'hall_roof_damage'],
  ];
  for (const [a, b, t, expFocus, expWhere, expReason] of immediate) {
    const f = steadyAtlas(a, b, t)!;
    assert.equal(f.focus, expFocus, `immediate focus @${t} (${expReason})`);
    assert.equal(f.places[expFocus].where, expWhere, `immediate where @${t}`);
    assert.equal(f.places[expFocus].reason, expReason, `immediate reason @${t}`);
  }
  // chalk_mark on unjammed clear@347 is preserved immediately (not suppressed), even though Tier-2 stage_fire leads global focus
  const cmRaw = atlasSignals(night, clear, clear.markTick!);
  const cmSt = steadyAtlas(night, clear, clear.markTick!)!;
  assert.equal(findReading(cmSt.places.guide.b, 'chalk_mark')?.value, 1);
  assert.equal(findReading(cmSt.places.guide.b, 'chalk_mark')?.since, clear.markTick);
  assert.equal(cmSt.places.guide.reason, cmRaw.places.guide.reason);
  assert.equal(cmSt.focus, cmRaw.focus);
});

test('P26: steadyAtlas symmetry, rewind/jump invariance, separate Run instances, and warm median < 1 ms', () => {
  const neglectA = simulate({ ...NIGHT, care: 'neglect' });
  const nightA = simulate(NIGHT);
  const neglectB = simulate({ ...NIGHT, care: 'neglect' });
  const nightB = simulate(NIGHT);
  const wallA = simulate({ ...NIGHT, attic: 'partition' });
  const wallB = simulate({ ...NIGHT, attic: 'partition' });

  // Warm one pair to 1800, then jump backwards across fragile & strong ticks
  steadyAtlas(neglectA, nightA, LAST_TICK);
  for (const t of [155, 156, 664, 668, 669, 795, 1224, 1321, 1325, 1326, 1508, 1561, 0]) {
    const rew = steadyAtlas(neglectA, nightA, t)!;
    const fresh = steadyAtlas(neglectB, nightB, t)!;
    const sw = steadyAtlas(nightB, neglectB, t)!;
    assert.deepEqual(rew, fresh, `rewind mismatch @${t}`);
    assert.equal(rew.focus, sw.focus, `swap focus @${t}`);
    for (const k of viewpoints) {
      assert.equal(rew.places[k].reason, sw.places[k].reason, `swap reason ${k}@${t}`);
      assert.equal(rew.places[k].where, sw.places[k].where, `swap where ${k}@${t}`);
      assert.deepEqual(rew.places[k].a, sw.places[k].b);
      assert.deepEqual(rew.places[k].b, sw.places[k].a);
    }
  }

  // Real registered Runs sharing identical prefix [0..490]: rewinding from 1800 yields null focus on [0..490]
  steadyAtlas(nightA, wallA, LAST_TICK);
  for (const t of [0, 120, 300, 490]) {
    const rew = steadyAtlas(nightA, wallA, t)!;
    const fresh = steadyAtlas(nightB, wallB, t)!;
    assert.deepEqual(rew, fresh, `prefix rewind mismatch @${t}`);
    assert.equal(rew.focus, null, `prefix focus must be null @${t}`);
    for (const k of viewpoints) assert.equal(rew.places[k].reason, null);
  }

  // Warm median latency < 1.0 ms over 0..1800
  const samples: number[] = [];
  for (let t = 0; t <= LAST_TICK; t++) {
    const t0 = performance.now();
    steadyAtlas(neglectA, nightA, t);
    samples.push(performance.now() - t0);
  }
  samples.sort((x, y) => x - y);
  const median = samples[Math.floor((samples.length - 1) * 0.5)]!;
  assert.ok(median < 1.0, `steadyAtlas warm median ${median.toFixed(4)} ms >= 1.0 ms`);
});

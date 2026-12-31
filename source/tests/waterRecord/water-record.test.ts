import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE,
  FPS,
  LAST_TICK,
  NIGHT,
  type Frame,
  type Inputs,
  type Run,
} from '../../src/contracts/index';
import { getRunTelemetry, simulate, type RunTelemetry } from '../../src/sim/index';
import { registerRunTelemetry } from '../../src/sim/telemetry';
import {
  WATER_BALANCE_TOLERANCE,
  WATER_RECORD_UNITS,
  localWaterAt,
} from '../../src/waterRecord/index';

interface CaseSpec {
  readonly id: string;
  readonly input: Inputs;
}

const SEEDS = [1873, 4242] as const;

const MATRIX: readonly CaseSpec[] = SEEDS.flatMap((seed) => [
  // Without vs with local pump (accept / inspect / ordinary)
  { id: `no_pump_accept_ord_s${seed}`, input: { ...NIGHT, seed } },
  { id: `pump_accept_ord_s${seed}`, input: { ...NIGHT, seed, water: 'pump' } },
  // Store variations
  { id: `no_pump_store_s${seed}`, input: { ...NIGHT, seed, store: 'depot' } },
  { id: `pump_store_s${seed}`, input: { ...NIGHT, seed, store: 'depot', water: 'pump' } },
  // Attic partition variations
  { id: `no_pump_attic_s${seed}`, input: { ...NIGHT, seed, attic: 'partition' } },
  { id: `pump_attic_s${seed}`, input: { ...NIGHT, seed, attic: 'partition', water: 'pump' } },
  // Combined store + attic
  {
    id: `pump_store_attic_s${seed}`,
    input: { ...NIGHT, seed, store: 'depot', water: 'pump', attic: 'partition' },
  },
  // Curtain / gate choices: hire / ordinary, hire / treated, hire / repair / treated, delay / neglect / ordinary
  { id: `pump_hire_ord_s${seed}`, input: { ...NIGHT, seed, work: 'hire', water: 'pump' } },
  {
    id: `pump_hire_treated_s${seed}`,
    input: { ...NIGHT, seed, work: 'hire', fabric: 'treated', water: 'pump' },
  },
  {
    id: `pump_hire_repair_treated_store_s${seed}`,
    input: {
      ...NIGHT,
      seed,
      work: 'hire',
      care: 'repair',
      fabric: 'treated',
      store: 'depot',
      water: 'pump',
    },
  },
  {
    id: `no_pump_hire_repair_treated_s${seed}`,
    input: { ...NIGHT, seed, work: 'hire', care: 'repair', fabric: 'treated' },
  },
  {
    id: `pump_delay_neglect_ord_s${seed}`,
    input: { ...NIGHT, seed, work: 'delay', care: 'neglect', water: 'pump' },
  },
]);

function findActualBounds(run: Run): {
  firstActive: number | null;
  lastActive: number | null;
  firstDepleted: number | null;
  firstExternal: number | null;
  activeCount: number;
} {
  const srv = getRunTelemetry(run)!.service!;
  let firstActive: number | null = null;
  let lastActive: number | null = null;
  let firstDepleted: number | null = null;
  let firstExternal: number | null = null;
  let activeCount = 0;
  for (let t = 0; t <= LAST_TICK; t++) {
    if (srv.delivery[t]! > 0) {
      if (firstActive === null) firstActive = t;
      lastActive = t;
      activeCount++;
    }
    if (srv.reserve[0]! > 0 && srv.reserve[t]! <= 0 && firstDepleted === null) {
      firstDepleted = t;
    }
    if (srv.response[t]! > 0 && firstExternal === null) {
      firstExternal = t;
    }
  }
  return { firstActive, lastActive, firstDepleted, firstExternal, activeCount };
}

function makePartialTelemetryRun(): Run {
  const base = simulate({ ...NIGHT, water: 'pump' });
  const orig = getRunTelemetry(base)!;
  const srv = orig.service!;
  const stub: Run = Object.freeze({
    input: base.input,
    estimate: base.estimate,
    events: base.events,
    at: (t: number) => base.at(t),
    markTick: base.markTick,
    smokeTick: base.smokeTick,
    saved: base.saved,
  });
  const shortTel: RunTelemetry = Object.freeze({
    ...orig,
    service: Object.freeze({
      fuel: srv.fuel.slice(0, 100),
      reserve: srv.reserve.slice(0, 100),
      delivery: srv.delivery.slice(0, 100),
      response: srv.response.slice(0, 100),
    }),
  });
  registerRunTelemetry(stub, shortTel);
  return stub;
}

test('WATER_RECORD_UNITS declares all numeric fields in model units', () => {
  assert.equal(Object.isFrozen(WATER_RECORD_UNITS), true);
  assert.equal(WATER_RECORD_UNITS.activeSeconds, 'model_s');
  assert.equal(WATER_RECORD_UNITS.flowRate, 'capacity_per_model_s');
  assert.equal(WATER_RECORD_UNITS.spent, 'capacity_fraction');
  assert.equal(WATER_RECORD_UNITS.remaining, 'capacity_fraction');
  assert.equal(WATER_RECORD_UNITS.tick, 'tick');
  assert.equal(WATER_BALANCE_TOLERANCE, 1e-12);
});

test('missing telemetry / legacy Run / partial telemetry strictly return null', () => {
  const legacyRun = simulate(BASELINE);
  for (const t of [0, 253, 927, 1381, LAST_TICK]) {
    assert.equal(localWaterAt(legacyRun, t), null, `legacy BASELINE must return null at tick ${t}`);
  }

  const stubRun: Run = Object.freeze({
    input: { ...NIGHT, water: 'pump' as const },
    estimate: { cost: 22, delayDays: 0, builtFit: 2 / 3, finalFit: 2 / 3 - 0.08 },
    events: [],
    at: (t: number) => legacyRun.at(t),
    markTick: null,
    smokeTick: null,
    saved: false,
  });
  assert.equal(localWaterAt(stubRun, 0), null);
  assert.equal(localWaterAt(stubRun, 500), null);

  const partialRun = makePartialTelemetryRun();
  assert.equal(localWaterAt(partialRun, 0), null);
  assert.equal(localWaterAt(partialRun, 50), null);
  assert.equal(localWaterAt(partialRun, 500), null);

  // Guard against invalid object passed at runtime
  assert.equal(localWaterAt(null as unknown as Run, 0), null);
});

test('full matrix: boundary ticks, balance across 0..1800, rounding, and no fake jet continuation', () => {
  for (const spec of MATRIX) {
    const run = simulate(spec.input);
    const hasPump = spec.input.water === 'pump';
    const bounds = findActualBounds(run);
    const tel = getRunTelemetry(run)!;
    const srv = tel.service!;

    // Tick 0 checks
    const r0 = localWaterAt(run, 0);
    assert.ok(r0, spec.id);
    assert.equal(Object.isFrozen(r0), true);
    assert.equal(Object.isFrozen(r0.source), true);
    assert.equal(Object.isFrozen(r0.external), true);
    assert.equal(r0.tick, 0);
    assert.equal(r0.installed, hasPump);
    assert.equal(r0.initialCapacity, hasPump ? 1 : 0);
    assert.equal(r0.pumping, false);
    assert.equal(r0.flowRate, 0);
    assert.equal(r0.tickDraw, 0);
    assert.equal(r0.spent, 0);
    assert.equal(r0.remaining, r0.initialCapacity);
    assert.equal(r0.depleted, false);
    assert.equal(r0.depletedTick, null);
    assert.equal(r0.interval, 'none');
    assert.equal(r0.startTick, null);
    assert.equal(r0.endTick, null);
    assert.equal(r0.activeTicks, 0);
    assert.equal(r0.activeSeconds, 0);
    assert.equal(r0.external.active, false);
    assert.equal(r0.external.response, 0);
    assert.equal(r0.external.startTick, null);

    let prevRem = r0.remaining;
    let prevSpent = r0.spent;
    let prevActive = 0;

    for (let t = 0; t <= LAST_TICK; t++) {
      const rec = localWaterAt(run, t)!;
      assert.ok(rec, `${spec.id}@${t}`);
      assert.equal(rec.tick, t);
      assert.equal(rec.installed, hasPump);
      assert.equal(rec.flowRate, srv.delivery[t]);
      assert.equal(rec.remaining, srv.reserve[t]);
      assert.equal(rec.source.fire, tel.fire[t]);
      assert.equal(rec.source.fuel, srv.fuel[t]);
      assert.equal(rec.source.damage, run.at(t).zones.stage.damage);
      assert.equal(rec.source.contained, run.at(t).contained);
      assert.equal(rec.external.response, srv.response[t]);

      // Monotonicity and exact capacity conservation
      assert.ok(rec.remaining <= prevRem, `${spec.id}@${t}: remaining must not increase`);
      assert.ok(rec.spent >= prevSpent, `${spec.id}@${t}: spent must not decrease`);
      assert.equal(
        rec.spent + rec.remaining,
        rec.initialCapacity,
        `${spec.id}@${t}: spent + remaining must equal initialCapacity`,
      );
      assert.ok(
        rec.balanceError <= WATER_BALANCE_TOLERANCE,
        `${spec.id}@${t}: balanceError ${rec.balanceError} > ${WATER_BALANCE_TOLERANCE}`,
      );
      if (t > 0) {
        const stepErr = Math.abs(prevRem - rec.remaining - rec.tickDraw);
        assert.ok(stepErr <= 1e-15, `${spec.id}@${t}: stepErr=${stepErr}`);
      }

      // Explicit percentage rounding stays consistent within ±1% (exact .5 tie allowed)
      if (hasPump) {
        const pctSum = Math.round(rec.spent * 100) + Math.round(rec.remaining * 100);
        assert.ok(
          pctSum === 100 || pctSum === 101,
          `${spec.id}@${t}: unexpected rounded sum ${pctSum}`,
        );
      }

      // Strictly causal pointers (never leak future ticks)
      if (rec.startTick !== null) assert.ok(rec.startTick <= t);
      if (rec.endTick !== null) assert.ok(rec.endTick < t);
      if (rec.depletedTick !== null) assert.ok(rec.depletedTick <= t);
      if (rec.external.startTick !== null) assert.ok(rec.external.startTick <= t);

      // Active tick counter
      const expectedActive = prevActive + (rec.pumping ? 1 : 0);
      assert.equal(rec.activeTicks, expectedActive);
      assert.equal(rec.activeSeconds, expectedActive / FPS);

      // No fake jet continuation without pump or after depletion
      if (!hasPump) {
        assert.equal(rec.pumping, false);
        assert.equal(rec.flowRate, 0);
        assert.equal(rec.interval, 'none');
        assert.equal(rec.depleted, false);
        assert.equal(rec.depletedTick, null);
      } else if (bounds.lastActive !== null && t > bounds.lastActive) {
        assert.equal(rec.pumping, false, `${spec.id}@${t}: fake jet after lastActive`);
        assert.equal(rec.flowRate, 0, `${spec.id}@${t}: fake flowRate after lastActive`);
        assert.equal(rec.interval, 'completed');
        assert.equal(rec.endTick, bounds.lastActive);
        assert.equal(rec.remaining, 0);
        assert.equal(rec.spent, 1);
        assert.equal(rec.depleted, true);
      }

      prevRem = rec.remaining;
      prevSpent = rec.spent;
      prevActive = expectedActive;
    }

    // Specific boundary transitions for pump runs
    if (hasPump) {
      assert.ok(bounds.firstActive !== null && bounds.lastActive !== null);
      assert.equal(bounds.firstDepleted, bounds.lastActive);

      const beforeStart = localWaterAt(run, bounds.firstActive - 1)!;
      assert.equal(beforeStart.pumping, false);
      assert.equal(beforeStart.interval, 'none');
      assert.equal(beforeStart.startTick, null);
      assert.equal(beforeStart.endTick, null);

      const atStart = localWaterAt(run, bounds.firstActive)!;
      assert.equal(atStart.pumping, true);
      assert.ok(atStart.flowRate > 0);
      assert.equal(atStart.interval, 'active');
      assert.equal(atStart.startTick, bounds.firstActive);
      assert.equal(atStart.endTick, null);
      assert.equal(atStart.activeTicks, 1);

      const beforeEnd = localWaterAt(run, bounds.lastActive - 1)!;
      assert.equal(beforeEnd.pumping, true);
      assert.equal(beforeEnd.depleted, false);
      assert.ok(beforeEnd.remaining > 0);
      assert.equal(beforeEnd.endTick, null);

      const atEnd = localWaterAt(run, bounds.lastActive)!;
      assert.equal(atEnd.pumping, true);
      assert.ok(atEnd.flowRate > 0);
      assert.equal(atEnd.interval, 'active');
      assert.equal(atEnd.endTick, null);
      assert.equal(atEnd.depleted, true);
      assert.equal(atEnd.depletedTick, bounds.lastActive);
      assert.equal(atEnd.remaining, 0);
      assert.equal(atEnd.spent, 1);
      assert.equal(atEnd.activeTicks, bounds.activeCount);

      const afterEnd = localWaterAt(run, bounds.lastActive + 1)!;
      assert.equal(afterEnd.pumping, false);
      assert.equal(afterEnd.flowRate, 0);
      assert.equal(afterEnd.interval, 'completed');
      assert.equal(afterEnd.startTick, bounds.firstActive);
      assert.equal(afterEnd.endTick, bounds.lastActive);
      assert.equal(afterEnd.activeTicks, bounds.activeCount);

      // Exterior response must be strictly separate from local pump
      assert.ok(bounds.firstExternal !== null && bounds.firstExternal > bounds.lastActive);
      const beforeExt = localWaterAt(run, bounds.firstExternal - 1)!;
      const atExt = localWaterAt(run, bounds.firstExternal)!;
      assert.equal(beforeExt.external.active, false);
      assert.equal(beforeExt.external.startTick, null);
      assert.equal(atExt.external.active, true);
      assert.equal(atExt.external.startTick, bounds.firstExternal);
      assert.equal(atExt.pumping, false);
      assert.equal(atExt.flowRate, 0);
    }

    const rLast = localWaterAt(run, LAST_TICK)!;
    assert.equal(rLast.tick, LAST_TICK);
    assert.equal(rLast.external.active, true);
    assert.equal(rLast.external.startTick, bounds.firstExternal);
  }
});

test('tick clamping and sanitization match Run.at exactly', () => {
  const run = simulate({ ...NIGHT, water: 'pump' });
  const queries = [-100, -0.4, 0, 252.4, 252.6, 927.2, 1800, 2500, NaN, Infinity, -Infinity];
  for (const q of queries) {
    const rec = localWaterAt(run, q)!;
    const frame = run.at(q);
    assert.equal(rec.tick, frame.tick, `query=${q}`);
  }
});

test('causality & rewind scrubbing match fresh direct queries bit-for-bit', () => {
  const input: Inputs = { ...NIGHT, work: 'hire', fabric: 'treated', water: 'pump', seed: 4242 };
  const rewound = simulate(input);
  const bounds = findActualBounds(rewound);

  // Warm the cache all the way to LAST_TICK first, then scrub backwards and around.
  localWaterAt(rewound, LAST_TICK);
  const probeTicks = [
    0,
    100,
    bounds.firstActive! - 1,
    bounds.firstActive!,
    bounds.firstActive! + 120,
    bounds.lastActive! - 1,
    bounds.lastActive!,
    bounds.lastActive! + 1,
    bounds.firstExternal! - 1,
    bounds.firstExternal!,
    LAST_TICK,
    bounds.firstActive!,
    0,
  ];

  for (const t of probeTicks) {
    const fresh = simulate(input);
    assert.deepEqual(
      localWaterAt(rewound, t),
      localWaterAt(fresh, t),
      `rewound vs fresh mismatch at tick ${t}`,
    );
  }
});

test('interleaving distinct projects (including legacy null Run) never cross-contaminates cache', () => {
  const specs: CaseSpec[] = [
    { id: 'none', input: { ...NIGHT, seed: 1873 } },
    { id: 'pump', input: { ...NIGHT, seed: 1873, water: 'pump' } },
    { id: 'store_pump', input: { ...NIGHT, seed: 1873, store: 'depot', water: 'pump' } },
    { id: 'attic_pump', input: { ...NIGHT, seed: 1873, attic: 'partition', water: 'pump' } },
    {
      id: 'hire_treated_pump',
      input: { ...NIGHT, seed: 4242, work: 'hire', fabric: 'treated', water: 'pump' },
    },
    { id: 'legacy', input: { ...BASELINE, seed: 1873 } },
  ];

  const sharedRuns = specs.map((s) => simulate(s.input));
  const referenceRuns = specs.map((s) => simulate(s.input));
  const schedule = [1800, 0, 253, 927, 928, 1042, 1043, 1381, 400, 1200];

  for (const t of schedule) {
    for (let i = 0; i < specs.length; i++) {
      const actual = localWaterAt(sharedRuns[i]!, t);
      const expected = localWaterAt(referenceRuns[i]!, t);
      assert.deepEqual(actual, expected, `interleave mismatch for ${specs[i]!.id} at tick ${t}`);
    }
  }
});

test('store and attic affect source/duration honestly without leaking into installed/external flags', () => {
  const basePump = simulate({ ...NIGHT, water: 'pump', seed: 1873 });
  const storePump = simulate({ ...NIGHT, store: 'depot', water: 'pump', seed: 1873 });
  const atticPump = simulate({ ...NIGHT, attic: 'partition', water: 'pump', seed: 1873 });

  const bEnd = localWaterAt(basePump, 1200)!;
  const sEnd = localWaterAt(storePump, 1200)!;
  const aEnd = localWaterAt(atticPump, 1200)!;

  assert.equal(bEnd.installed, true);
  assert.equal(sEnd.installed, true);
  assert.equal(aEnd.installed, true);

  // Removing spare flats strongly lowers fire & fuel after local water runs out.
  assert.ok(sEnd.source.fuel < bEnd.source.fuel);
  assert.ok(sEnd.source.fire < bEnd.source.fire);
  // Partition wall blocks upper bypass without pretending to keep the local pump running.
  assert.equal(aEnd.endTick, bEnd.endTick);
  assert.equal(aEnd.pumping, false);
  assert.equal(aEnd.external.active, bEnd.external.active);
});

test('original Run, all 1801 frames, and telemetry arrays remain bit-for-bit untouched', () => {
  const run = simulate({ ...NIGHT, work: 'hire', fabric: 'treated', water: 'pump', seed: 1873 });
  const tel = getRunTelemetry(run)!;
  const srv = tel.service!;

  const snapInput = structuredClone(run.input);
  const snapEstimate = structuredClone(run.estimate);
  const snapEvents = structuredClone(run.events);
  const snapFrames: Frame[] = Array.from({ length: LAST_TICK + 1 }, (_, t) => structuredClone(run.at(t)));
  const snapFire = Float64Array.from(tel.fire);
  const snapFuel = Float64Array.from(srv.fuel);
  const snapReserve = Float64Array.from(srv.reserve);
  const snapDelivery = Float64Array.from(srv.delivery);
  const snapResponse = Float64Array.from(srv.response);

  // Exercise full scan and random scrubbing
  for (let t = LAST_TICK; t >= 0; t -= 17) localWaterAt(run, t);
  for (let t = 0; t <= LAST_TICK; t++) localWaterAt(run, t);

  assert.deepEqual(run.input, snapInput);
  assert.deepEqual(run.estimate, snapEstimate);
  assert.deepEqual(run.events, snapEvents);
  for (let t = 0; t <= LAST_TICK; t++) {
    assert.deepEqual(run.at(t), snapFrames[t], `frame mutated at tick ${t}`);
  }
  assert.deepEqual(tel.fire, snapFire);
  assert.deepEqual(srv.fuel, snapFuel);
  assert.deepEqual(srv.reserve, snapReserve);
  assert.deepEqual(srv.delivery, snapDelivery);
  assert.deepEqual(srv.response, snapResponse);
});

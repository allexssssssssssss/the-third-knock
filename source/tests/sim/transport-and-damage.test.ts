import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, ZONES } from '../../src/contracts/index';
import {
  BOX_SMOKE_THRESHOLD,
  MASS_BALANCE_TOLERANCE,
  simulate,
} from '../../src/sim/index';
import { REPRESENTATIVE_SCENARIOS } from '../../src/engineering/index';

test('mass conservation holds within tolerance at every tick across all representative scenarios', () => {
  for (const [name, inp] of Object.entries(REPRESENTATIVE_SCENARIOS)) {
    const run = simulate(inp);
    let prevEmitted = 0;
    let prevRemoved = 0;

    for (let t = 0; t <= LAST_TICK; t++) {
      const f = run.at(t);
      const { emitted, inside, removed } = f.balance;
      const err = Math.abs(emitted - (inside + removed));
      assert.ok(
        err <= MASS_BALANCE_TOLERANCE,
        `${name} tick ${t}: mass balance error ${err} > ${MASS_BALANCE_TOLERANCE}`,
      );
      assert.ok(inside >= 0, `${name} tick ${t}: negative inside mass`);
      assert.ok(emitted >= prevEmitted - 1e-12, `${name} tick ${t}: emitted decreased`);
      assert.ok(removed >= prevRemoved - 1e-12, `${name} tick ${t}: removed decreased`);
      prevEmitted = emitted;
      prevRemoved = removed;
    }

    assert.ok(run.at(LAST_TICK).balance.removed > 0, `${name}: removal should be positive by end`);
  }

  assert.ok(BOX_SMOKE_THRESHOLD > 0);
});

test('event ordering, uniqueness per (kind, zone), and consistency with markTick/smokeTick', () => {
  for (const [name, inp] of Object.entries(REPRESENTATIVE_SCENARIOS)) {
    const run = simulate(inp);
    assert.ok(run.events.length >= 1, `${name}: at least start event`);
    assert.equal(run.events[0]!.kind, 'start');
    assert.equal(run.events[0]!.tick, 0);

    const seen = new Set<string>();
    for (let i = 0; i < run.events.length; i++) {
      const ev = run.events[i]!;
      assert.ok(ev.tick >= 0 && ev.tick <= LAST_TICK, `${name}: event tick bounds`);
      if (i > 0) {
        assert.ok(
          ev.tick >= run.events[i - 1]!.tick,
          `${name}: events out of order at index ${i}`,
        );
      }
      const key = `${ev.kind}:${ev.zone}`;
      assert.ok(!seen.has(key), `${name}: duplicate event ${key}`);
      seen.add(key);
    }

    const markEv = run.events.find((e) => e.kind === 'mark');
    const smokeEv = run.events.find((e) => e.kind === 'smoke');
    assert.equal(markEv?.tick ?? null, run.markTick, `${name}: markTick mismatch`);
    assert.equal(smokeEv?.tick ?? null, run.smokeTick, `${name}: smokeTick mismatch`);

    for (const z of ZONES) {
      const repEv = run.events.find((e) => e.kind === 'repairable' && e.zone === z);
      const lostEv = run.events.find((e) => e.kind === 'lost' && e.zone === z);
      if (lostEv) {
        assert.ok(repEv, `${name} ${z}: lost without repairable`);
        assert.ok(repEv.tick <= lostEv.tick, `${name} ${z}: repairable after lost`);
      }
    }
  }
});

test('thermal exposure and damage are independent from mere tracer/smoke', () => {
  const ord = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const trt = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);

  // At tick 347, before barrier breach, hall smoke is identical while heat & dose already differ.
  const fOrd347 = ord.at(347);
  const fTrt347 = trt.at(347);
  assert.ok(
    Math.abs(fOrd347.zones.hall.smoke - fTrt347.zones.hall.smoke) < 1e-3,
    `expected matching hall smoke at tick 347 (${fOrd347.zones.hall.smoke} vs ${fTrt347.zones.hall.smoke})`,
  );
  assert.ok(
    fOrd347.zones.hall.heat > fTrt347.zones.hall.heat,
    'ordinary fabric must transmit more heat than treated fabric even with matching smoke',
  );
  assert.ok(
    fOrd347.zones.hall.dose > fTrt347.zones.hall.dose,
    'thermal dose must diverge independently from tracer concentration',
  );

  // In preservedHire, smoke is visibly present (> 0.5) at tick 600 while hall remains cool/intact.
  // Under P4's conservative sustained rule (qFire <= 0.05 for >= 2 s), containment arrives at tick 838 (not 512).
  const fTrt600 = trt.at(600);
  const fTrt900 = trt.at(900);
  assert.ok(fTrt600.zones.hall.smoke > 0.5);
  assert.equal(fTrt600.zones.hall.damage, 'intact');
  assert.equal(fTrt600.contained, false);
  assert.equal(fTrt900.contained, true);

  // Monotonic dose in every zone
  for (const z of ZONES) {
    let prevDose = 0;
    for (let t = 0; t <= LAST_TICK; t += 10) {
      const d = ord.at(t).zones[z].dose;
      assert.ok(d >= prevDose - 1e-12, `dose decreased for ${z} at tick ${t}`);
      prevDose = d;
    }
  }
});

test('multi-choice preservation and meaningful partial results', () => {
  const original = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const extra = simulate(REPRESENTATIVE_SCENARIOS.extra!);
  const repairedOrdinary = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const preservedHire = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const preservedDelay = simulate(REPRESENTATIVE_SCENARIOS.preservedDelay!);

  // Original historical-like failure: all zones lost
  assert.equal(original.saved, false);
  assert.equal(original.at(LAST_TICK).contained, false);
  assert.equal(original.at(LAST_TICK).zones.stage.damage, 'lost');
  assert.equal(original.at(LAST_TICK).zones.hall.damage, 'lost');
  assert.equal(original.at(LAST_TICK).zones.roof.damage, 'lost');

  // Meaningful partial result: extra keeps hall & roof repairable, though stage lost & uncontained
  assert.equal(extra.saved, false);
  assert.equal(extra.at(LAST_TICK).zones.stage.damage, 'lost');
  assert.equal(extra.at(LAST_TICK).zones.hall.damage, 'repairable');
  assert.equal(extra.at(LAST_TICK).zones.roof.damage, 'repairable');

  // Complete fit with ordinary fabric still breaches and fails containment
  assert.equal(repairedOrdinary.saved, false);
  assert.equal(repairedOrdinary.at(LAST_TICK).contained, false);
  assert.equal(repairedOrdinary.at(LAST_TICK).zones.hall.damage, 'repairable');

  // Multi-choice preservation via BOTH hire and delay with repair + treated fabric
  for (const preserved of [preservedHire, preservedDelay]) {
    assert.equal(preserved.saved, true);
    assert.equal(preserved.at(LAST_TICK).contained, true);
    assert.equal(preserved.at(LAST_TICK).zones.stage.damage, 'repairable');
    assert.equal(preserved.at(LAST_TICK).zones.hall.damage, 'intact');
    assert.equal(preserved.at(LAST_TICK).zones.roof.damage, 'intact');
  }
});

test('unreachable times and exact tie cases for markTick vs smokeTick', () => {
  // Unreachable mark (jams before y=0.55 m)
  const unreachableMark = simulate(REPRESENTATIVE_SCENARIOS.original!);
  assert.equal(unreachableMark.markTick, null);
  assert.ok(unreachableMark.smokeTick !== null);

  // Unreachable smoke (seals cleanly with treated fabric at 12.6 m)
  const unreachableSmoke = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  assert.ok(unreachableSmoke.markTick !== null);
  assert.equal(unreachableSmoke.smokeTick, null);

  // mark < smoke
  const markFirst = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  assert.ok(markFirst.markTick !== null && markFirst.smokeTick !== null);
  assert.ok(markFirst.markTick < markFirst.smokeTick);

  // smoke < mark (initialFit = 0.95 at Moynet width 13.2 m)
  const smokeFirst = simulate(REPRESENTATIVE_SCENARIOS.smokeBeforeMark!);
  assert.ok(smokeFirst.markTick !== null && smokeFirst.smokeTick !== null);
  assert.ok(smokeFirst.smokeTick < smokeFirst.markTick);

  // Exact tie (initialFit = 0.95 at default Lasalle width 12.6 m)
  const tie = simulate({
    ...BASELINE,
    work: 'accept',
    care: 'repair',
    fabric: 'ordinary',
    initialFit: 0.95,
  });
  assert.ok(tie.markTick !== null && tie.smokeTick !== null);
  assert.equal(tie.markTick, tie.smokeTick);
});

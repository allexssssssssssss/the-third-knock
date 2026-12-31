import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, ZONES } from '../../src/contracts/index';
import {
  CONTAIN_FIRE_THRESHOLD,
  CONTAIN_MAX_HALL_HEAT,
  CONTAIN_MAX_ROOF_HEAT,
  CONTAIN_MIN_TICK,
  CONTAIN_SUSTAIN_TICKS,
  simulate,
} from '../../src/sim/index';
import { createThermalState, stepThermal } from '../../src/sim/thermal';
import {
  PORTAL_WIDTH_SAMPLES,
  explainDecisions,
  instrument,
  runIntegrityAuditV2,
} from '../../src/engineering/index';

test('exhaustive 162-case independent containment oracle matches every tick and saved flag', () => {
  const works = ['accept', 'hire', 'delay'] as const;
  const cares = ['neglect', 'inspect', 'repair'] as const;
  const fabrics = ['ordinary', 'treated'] as const;
  const fits = [0.5, 2 / 3, 1.0];

  let checked = 0;
  for (const initialFit of fits) {
    for (const portalWidth of PORTAL_WIDTH_SAMPLES) {
      for (const work of works) {
        for (const care of cares) {
          for (const fabric of fabrics) {
            checked++;
            const run = simulate({ ...BASELINE, work, care, fabric, initialFit, portalWidth });

            // Independent sustained-interval oracle directly from Frame + instrument
            let streak = 0;
            let oracleContained = false;
            let finalStart: number | null = null;
            for (let t = 0; t <= LAST_TICK; t++) {
              const f = run.at(t);
              const inst = instrument(run, t);
              const cond =
                t >= CONTAIN_MIN_TICK &&
                inst.breach <= 0 &&
                inst.fire <= CONTAIN_FIRE_THRESHOLD &&
                f.zones.hall.heat <= CONTAIN_MAX_HALL_HEAT &&
                f.zones.roof.heat <= CONTAIN_MAX_ROOF_HEAT;
              if (cond) {
                streak++;
                if (streak >= CONTAIN_SUSTAIN_TICKS) {
                  if (!oracleContained) finalStart = t;
                  oracleContained = true;
                }
              } else {
                streak = 0;
                oracleContained = false;
                finalStart = null;
              }
              assert.equal(f.contained, oracleContained, `tick ${t} (${work}/${care}/${fabric}/${initialFit}/${portalWidth})`);
            }

            const end = run.at(LAST_TICK);
            const oracleSaved = oracleContained && ZONES.every((z) => end.zones[z].damage !== 'lost');
            assert.equal(run.saved, oracleSaved);
            if (!oracleContained) {
              assert.equal(explainDecisions(run).containsTick, null);
            } else {
              assert.equal(explainDecisions(run).containsTick, finalStart);
            }
          }
        }
      }
    }
  }
  assert.equal(checked, 162);
});

test('containment lapse oracle: reopening portal after sustained containment causally revokes contained', () => {
  const th = createThermalState();
  // First drive fire under fully sealed treated screen until sustained containment triggers
  for (let t = 1; t <= 950; t++) {
    stepThermal(th, { openM2: 0, closure: 1, jammed: false, fabric: 'treated', seed: 1873, tick: t });
  }
  assert.equal(th.contained, true, 'must achieve sustained containment when sealed');
  assert.ok(th.containStreak >= CONTAIN_SUSTAIN_TICKS);

  // Force reopening to simulate disturbance/re-ignition; contained must drop causally
  let lapsed = false;
  for (let t = 951; t <= 1200; t++) {
    stepThermal(th, { openM2: 140, closure: 0.2, jammed: false, fabric: 'treated', seed: 1873, tick: t });
    if (!th.contained) {
      lapsed = true;
      assert.equal(th.containStreak, 0);
      break;
    }
  }
  assert.equal(lapsed, true, 'containment must lapse honestly when conditions break');
});

test('arbitrary seeking around containment boundary, near-ties, and contradictory predictions', () => {
  const winRun = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  const cTick = winRun.events.find((e) => e.kind === 'contain')!.tick;
  assert.equal(cTick, 838);

  const seq = [0, LAST_TICK, cTick, cTick - 1, 600, 0, cTick];
  const obs = seq.map((t) => winRun.at(t).contained);
  assert.deepEqual(obs, [false, true, true, false, false, false, true]);

  // Boundary seeds around tieCase (0.95, 12.6 m)
  const seeds = [42, 1821, 1855, 1873, 1900, 2026];
  for (const seed of seeds) {
    const r = simulate({
      ...BASELINE,
      work: 'accept',
      care: 'repair',
      fabric: 'ordinary',
      initialFit: 0.95,
      seed,
    });
    assert.equal(r.markTick, 494);
    assert.ok(r.smokeTick !== null && r.smokeTick >= 494 && r.smokeTick <= 495);
    assert.equal(r.saved, false);
  }
});

test('runIntegrityAuditV2 documents exact P3 -> P4 conservative delta compactly', () => {
  const v2 = runIntegrityAuditV2();
  const json = JSON.stringify(v2);
  assert.ok(json.length < 30_000, `audit-v2 JSON too large: ${json.length} bytes`);
  assert.equal(v2.rule.inventedThresholds, true);
  assert.equal(v2.rule.fireMax, 0.05);
  assert.equal(v2.rule.sustainSeconds, 2);
  assert.equal(v2.deltaVsP3.p3SavedTotal, 30);
  assert.equal(v2.deltaVsP3.p4SavedTotal, 15);
  assert.equal(v2.deltaVsP3.p3PersistentGapSaves, 15);
  assert.equal(v2.deltaVsP3.p4PersistentGapSaves, 0);
  assert.equal(v2.deltaVsP3.p4SavedAffordable, 9);
  assert.equal(v2.defaultWidthSpace.savedAffordableExists, true);
  assert.equal(v2.formerGapExample.saved, false);
  assert.equal(v2.formerGapExample.contained, false);
  assert.ok(v2.externalTestDependencies.length >= 1);
});

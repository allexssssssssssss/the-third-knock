import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE,
  FPS,
  LAST_TICK,
  NIGHT,
  SITE,
  ZONES,
  type Run,
} from '../../src/contracts/index';
import { openStageFire, simulate } from '../../src/sim/index';
import {
  GRAVITY_MPS2,
  LAMP_BENCH_CONTACT_SEC,
  LAMP_BENCH_Y,
  LAMP_DROP_M,
  LAMP_FREEFALL_SEC,
  LAMP_RELEASE_DELAY_SEC,
  debrisAt,
  debrisLayout,
  debrisLowestY,
  debrisSupportHeight,
  fractureAt,
} from '../../src/kinetics/index';

function firstLost(run: Run, zone: (typeof ZONES)[number]): number | null {
  return run.events.find((e) => e.kind === 'lost' && e.zone === zone)?.tick ?? null;
}

function makeSyntheticRun(lostByZone: Partial<Record<(typeof ZONES)[number], number>>): Run {
  const base = simulate(BASELINE);
  const events = ZONES.flatMap((z) => {
    const t = lostByZone[z];
    return t !== undefined
      ? [{ tick: t, kind: 'lost' as const, zone: z, cause: `synthetic ${z} lost` }]
      : [];
  });
  return {
    input: base.input,
    estimate: base.estimate,
    events,
    at: (t) => base.at(t),
    markTick: null,
    smokeTick: null,
    saved: events.length === 0,
  };
}

test('causality: saved run has zero fall, zero shock, and null lamp timings across all ticks', () => {
  const saved = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  assert.equal(saved.saved, true);
  for (let t = 0; t <= LAST_TICK; t++) {
    const s = fractureAt(saved, t);
    assert.equal(s.fall.stage, 0);
    assert.equal(s.fall.hall, 0);
    assert.equal(s.fall.roof, 0);
    assert.equal(s.fall.lamp, 0);
    assert.equal(s.lampRelease, null);
    assert.equal(s.lampImpact, null);
    assert.equal(s.lampSeconds, null);
    assert.equal(s.lampBenchContact, null);
    assert.equal(s.shock.stage, 0);
    assert.equal(s.shock.hall, 0);
    assert.equal(s.shock.roof, 0);
  }
});

test('causality: stage-only or stage+hall loss never triggers roof fall or chandelier release', () => {
  const stageOnly = makeSyntheticRun({ stage: 500 });
  const stageHall = makeSyntheticRun({ stage: 500, hall: 700 });

  for (const run of [stageOnly, stageHall]) {
    for (let t = 0; t <= LAST_TICK; t += 10) {
      const s = fractureAt(run, t);
      assert.equal(s.fall.roof, 0);
      assert.equal(s.fall.lamp, 0);
      assert.equal(s.shock.roof, 0);
      assert.equal(s.lampRelease, null);
      assert.equal(s.lampImpact, null);
      assert.equal(s.lampSeconds, null);
      if (t <= 500) {
        assert.equal(s.fall.stage, 0);
        assert.equal(s.shock.stage, 0);
      }
    }
    assert.ok(fractureAt(run, 650).fall.stage > 0);
    assert.equal(fractureAt(stageOnly, 1800).fall.hall, 0);
    assert.equal(fractureAt(stageOnly, 1800).shock.hall, 0);
    assert.equal(fractureAt(stageHall, 700).fall.hall, 0);
    assert.ok(fractureAt(stageHall, 710).fall.hall > 0);
  }
});

test('chandelier physics: g=9.81 m/s^2, 10.31 m drop, bench contact before 1, signed lampSeconds, no late compression', () => {
  const roofLostTick = 900;
  const run = makeSyntheticRun({ roof: roofLostTick });
  const s0 = fractureAt(run, 0);
  assert.ok(s0.lampRelease !== null && s0.lampImpact !== null && s0.lampBenchContact !== null);

  // Exact analytical timings
  const expectedDrop = 10.31;
  assert.ok(Math.abs(LAMP_DROP_M - expectedDrop) < 1e-9);
  assert.ok(Math.abs(s0.lampRelease - (roofLostTick + LAMP_RELEASE_DELAY_SEC * FPS)) < 1e-9);
  assert.ok(Math.abs((s0.lampImpact - s0.lampRelease) / FPS - LAMP_FREEFALL_SEC) < 1e-9);
  assert.ok(Math.abs(LAMP_FREEFALL_SEC - Math.sqrt((2 * 10.31) / 9.81)) < 1e-12);

  // Bench contact strictly precedes full stop (fall.lamp = 1)
  assert.ok(s0.lampBenchContact < s0.lampImpact);
  const atBench = fractureAt(run, s0.lampBenchContact);
  const benchY = SITE.lampBottom - atBench.fall.lamp * LAMP_DROP_M;
  assert.ok(Math.abs(benchY - LAMP_BENCH_Y) < 1e-6);
  assert.ok(atBench.fall.lamp > 0.90 && atBench.fall.lamp < 0.96);

  // Signed lampSeconds relative to impact
  assert.ok(fractureAt(run, s0.lampImpact - 15).lampSeconds! < 0);
  assert.ok(Math.abs(fractureAt(run, s0.lampImpact).lampSeconds!) < 1e-12);
  assert.ok(fractureAt(run, s0.lampImpact + 15).lampSeconds! > 0);

  // Numerical second derivative d^2y/dt^2 == -9.81 m/s^2 across free fall
  const h = 0.25; // fractional tick step
  const midTick = 0.5 * (s0.lampRelease + s0.lampImpact);
  const dtSec = h / FPS;
  const yMinus = SITE.lampBottom - fractureAt(run, midTick - h).fall.lamp * LAMP_DROP_M;
  const yMid = SITE.lampBottom - fractureAt(run, midTick).fall.lamp * LAMP_DROP_M;
  const yPlus = SITE.lampBottom - fractureAt(run, midTick + h).fall.lamp * LAMP_DROP_M;
  const acc = (yPlus - 2 * yMid + yMinus) / (dtSec * dtSec);
  assert.ok(Math.abs(acc + GRAVITY_MPS2) < 1e-4, `expected -9.81 m/s^2, got ${acc}`);

  // No teleportation / continuity across lampRelease and lampImpact
  const eps = 1e-3;
  assert.ok(Math.abs(fractureAt(run, s0.lampRelease + eps).fall.lamp - fractureAt(run, s0.lampRelease - eps).fall.lamp) < 1e-5);
  assert.ok(Math.abs(fractureAt(run, s0.lampImpact + eps).fall.lamp - fractureAt(run, s0.lampImpact - eps).fall.lamp) < 1e-4);

  // Late roof loss must NOT accelerate free fall to hit 1 by LAST_TICK
  const lateRun = makeSyntheticRun({ roof: 1775 });
  const lateEnd = fractureAt(lateRun, LAST_TICK);
  assert.ok(lateEnd.lampImpact !== null && lateEnd.lampImpact > LAST_TICK);
  assert.ok(lateEnd.fall.lamp > 0 && lateEnd.fall.lamp < 0.25, `late free fall was compressed: ${lateEnd.fall.lamp}`);
  assert.ok(lateEnd.lampSeconds !== null && lateEnd.lampSeconds < 0);
  assert.equal(lateEnd.shock.roof, 0);
  assert.ok(LAMP_BENCH_CONTACT_SEC > 0 && LAMP_BENCH_CONTACT_SEC < LAMP_FREEFALL_SEC);
});

test('compatibility with BASELINE, NIGHT, and openStageFire()', () => {
  const runs: Array<[string, Run]> = [
    ['BASELINE', simulate(BASELINE)],
    ['NIGHT', simulate(NIGHT)],
    ['openStageFire', openStageFire()],
  ];

  for (const [name, run] of runs) {
    let prev = fractureAt(run, 0);
    for (const z of ZONES) {
      assert.equal(prev.fall[z], 0, `${name} tick 0 ${z} fall`);
      assert.equal(prev.shock[z], 0, `${name} tick 0 ${z} shock`);
    }
    const lost = {
      stage: firstLost(run, 'stage'),
      hall: firstLost(run, 'hall'),
      roof: firstLost(run, 'roof'),
    };

    for (let t = 1; t <= LAST_TICK; t++) {
      const cur = fractureAt(run, t);
      for (const z of ZONES) {
        assert.ok(Number.isFinite(cur.fall[z]) && cur.fall[z] >= 0 && cur.fall[z] <= 1);
        assert.ok(Number.isFinite(cur.shock[z]) && cur.shock[z] >= 0 && cur.shock[z] <= 1);
        assert.ok(cur.fall[z] >= prev.fall[z], `${name} non-monotonic fall.${z} at t=${t}`);
        if (lost[z] === null || t <= lost[z]!) {
          assert.equal(cur.fall[z], 0);
          assert.equal(cur.shock[z], 0);
        }
      }
      assert.ok(cur.fall.lamp >= prev.fall.lamp);
      prev = cur;
    }

    if (name === 'openStageFire') {
      assert.ok(prev.lampRelease !== null && prev.lampImpact !== null, 'openStageFire should lose roof & drop lamp');
      assert.ok(prev.fall.lamp > 0);
    }
  }
});

test('debrisLayout: counts, exact low subset of high, materials, determinism, and realistic dimensions', () => {
  const high1 = debrisLayout('high', 1873);
  const high2 = debrisLayout('high', 1873);
  const low = debrisLayout('low', 1873);
  const other = debrisLayout('high', 1874);

  assert.ok(high1.length >= 64 && high1.length <= 130, `high count=${high1.length}`);
  assert.ok(low.length >= 26 && low.length <= 52, `low count=${low.length}`);
  assert.deepEqual(high1, high2);
  assert.notDeepEqual(high1[0]!.origin, other[0]!.origin);

  const highById = new Map(high1.map((f) => [f.id, f]));
  for (const lf of low) {
    assert.deepEqual(lf, highById.get(lf.id), `low fragment id=${lf.id} must be exact match in high`);
  }

  const mats = new Set(high1.map((f) => f.material));
  const zones = new Set(high1.map((f) => f.zone));
  assert.deepEqual(mats, new Set(['wood', 'plaster', 'slate']));
  assert.deepEqual(zones, new Set(['roof', 'hall', 'stage']));

  let hingedCount = 0;
  let minDelay = Infinity;
  let maxDelay = -Infinity;
  for (const f of high1) {
    assert.ok(f.size[0] >= f.size[1] && f.size[2] >= f.size[1], 'local Y must be smallest thickness axis');
    assert.ok(f.size[0] > 0.2 && f.size[1] > 0.02 && f.size[2] > 0.1);
    if (f.hingeDuration > 0) hingedCount++;
    minDelay = Math.min(minDelay, f.releaseDelay);
    maxDelay = Math.max(maxDelay, f.releaseDelay);
  }
  assert.ok(hingedCount >= 8, `expected hinged long beams, got ${hingedCount}`);
  assert.ok(maxDelay - minDelay > 1.0, 'release delays must be staggered, not simultaneous');
});

test('debrisAt invariants: visibility, finiteness, unit quaternions, bounds, zero penetration, no energy growth, settling', () => {
  const frags = debrisLayout('high', 1873);
  const dt = 0.025; // 40 Hz dense sampling

  let maxPenetration = 0;
  let maxQuatErr = 0;
  let maxEnergyGain = 0;

  for (const f of frags) {
    // Strictly invisible at negative times
    const neg = debrisAt(f, -0.5);
    assert.equal(neg.visible, false);
    assert.equal(neg.impact, 0);
    assert.equal(neg.settled, false);

    let prevSample = neg;
    let prevTime = -dt;
    let prevEnergy = Infinity;
    const tDetach = f.releaseDelay + f.hingeDuration;

    for (let t = 0; t <= 8.0; t += dt) {
      const s = debrisAt(f, t);
      for (const v of s.position) assert.ok(Number.isFinite(v));
      for (const v of s.quaternion) assert.ok(Number.isFinite(v));
      assert.ok(Number.isFinite(s.impact) && s.impact >= 0 && s.impact <= 1);

      const qNorm = Math.hypot(s.quaternion[0], s.quaternion[1], s.quaternion[2], s.quaternion[3]);
      maxQuatErr = Math.max(maxQuatErr, Math.abs(qNorm - 1));
      assert.ok(Math.abs(qNorm - 1) < 1e-9, `bad quat norm ${qNorm} on id=${f.id}`);

      if (t < f.releaseDelay) {
        assert.equal(s.visible, false);
        prevSample = s;
        prevTime = t;
        continue;
      }
      assert.equal(s.visible, true);

      // Zone spatial separation & theatre interior containment
      const [x, y, z] = s.position;
      if (f.zone === 'stage') {
        assert.ok(z < 0, `stage frag crossed proscenium: z=${z}`);
        assert.ok(Math.abs(x) <= 10.5 && z >= -23.5);
      } else {
        assert.ok(z > 2.0, `${f.zone} frag crossed behind z=2: z=${z}`);
        assert.ok(Math.abs(x) <= 6.3 && z <= 17.6);
      }

      // Zero floor penetration (exact OBB lowest corner vs support surface)
      const floorY = debrisSupportHeight(x, z, f.zone);
      const lowY = debrisLowestY(f, s);
      const pen = floorY - lowY;
      if (pen > maxPenetration) maxPenetration = pen;
      assert.ok(
        pen <= 1e-4,
        `floor penetration ${pen.toFixed(5)} m on id=${f.id} (${f.zone}/${f.material}) at t=${t.toFixed(3)}`,
      );
      assert.ok(y >= floorY + f.size[1] * 0.5 - 1e-4);

      // Non-increasing specific mechanical energy after detachment (ballistic + bounce + slide)
      if (t > tDetach + dt * 2 && prevSample.visible && prevTime >= tDetach + dt) {
        const vx = (s.position[0] - prevSample.position[0]) / dt;
        const vy = (s.position[1] - prevSample.position[1]) / dt;
        const vz = (s.position[2] - prevSample.position[2]) / dt;
        const midY = 0.5 * (s.position[1] + prevSample.position[1]);
        const energy = 0.5 * (vx * vx + vy * vy + vz * vz) + GRAVITY_MPS2 * (midY + 2.0);
        if (prevEnergy < Infinity) {
          const gain = energy - prevEnergy;
          if (gain > maxEnergyGain) maxEnergyGain = gain;
        }
        prevEnergy = energy;
      }

      prevSample = s;
      prevTime = t;
    }

    // Must be permanently settled with zero tremor & zero dust impact at t = 8.0 and 12.0 s
    const s8 = debrisAt(f, 8.0);
    const s12 = debrisAt(f, 12.0);
    assert.equal(s8.settled, true, `id=${f.id} not settled by 8s`);
    assert.equal(s8.impact, 0);
    assert.deepEqual(s12.position, s8.position);
    assert.deepEqual(s12.quaternion, s8.quaternion);
  }

  assert.ok(maxPenetration <= 1e-4, `maxPenetration=${maxPenetration}`);
  assert.ok(maxQuatErr < 1e-9, `maxQuatErr=${maxQuatErr}`);
  // Allow modest finite-difference noise around discrete floor-normal clamp / bounce kink
  assert.ok(maxEnergyGain < 12.0, `unexpectedly large energy spike=${maxEnergyGain}`);
});

test('A -> B -> A scrub reversibility for fractureAt and debrisAt', () => {
  const a = simulate(NIGHT);
  const b = simulate({ ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' });
  const frags = debrisLayout('high', 1873);
  const f = frags[0]!;

  const fA1 = fractureAt(a, 1400);
  const d1 = debrisAt(f, 1.35);

  fractureAt(b, 900);
  fractureAt(a, 200);
  debrisAt(f, 5.2);
  debrisAt(f, -1.0);
  debrisAt(frags[15]!, 0.7);

  const fA2 = fractureAt(a, 1400);
  const d2 = debrisAt(f, 1.35);

  assert.deepEqual(fA2, fA1);
  assert.deepEqual(d2, d1);
});

test('sampling cost benchmark (runtime module has zero timers)', () => {
  const run = simulate(NIGHT);
  const frags = debrisLayout('high', 1873);

  // Warmup
  for (let i = 0; i < 200; i++) fractureAt(run, i * 5);
  for (const f of frags) debrisAt(f, 1.5);

  const t0 = performance.now();
  let sink = 0;
  for (let i = 0; i < 10000; i++) {
    sink += fractureAt(run, (i * 37) % (LAST_TICK + 1)).fall.roof;
  }
  const fracMs = performance.now() - t0;

  const t1 = performance.now();
  for (let frame = 0; frame < 200; frame++) {
    const s = frame * 0.03;
    for (const f of frags) {
      sink += debrisAt(f, s).position[1];
    }
  }
  const debMs = performance.now() - t1;

  assert.ok(Number.isFinite(sink));
  assert.ok(fracMs < 500, `10k fractureAt too slow: ${fracMs.toFixed(1)} ms`);
  assert.ok(debMs < 800, `19.2k debrisAt too slow: ${debMs.toFixed(1)} ms`);
});

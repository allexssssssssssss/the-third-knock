// node --import tsx --test tests/thirdEcho/thirdEcho.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import {
  SAMPLE_RATE,
  SPAN,
  TRANSDUCER_GAIN,
  impulse,
  type Lining,
  type Listener,
} from '../../src/audio/impulse';
import {
  LAST_TICK,
  NIGHT,
  SITE,
  type Damage,
  type Frame,
  type Run,
} from '../../src/contracts/index';
import { computeEstimate, simulate } from '../../src/sim/index';
import {
  AUDIBLE_THRESHOLD_RATIO,
  FIRST_REFLECTION_MS,
  thirdEcho,
} from '../../src/thirdEcho/index';

const LISTENERS: readonly Listener[] = ['box', 'rose'];
const LININGS: readonly Lining[] = ['velvet', 'timber'];

function hashFloat32(arr: Float32Array): string {
  return createHash('sha256')
    .update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
    .digest('hex');
}

/** Independent measurement helper (zero shared code with src/thirdEcho). */
function measureIndependent(samples: Float32Array, dry: Float32Array) {
  let dryPeak = 0;
  let dryEnergy = 0;
  let diffEnergy = 0;
  let peak = 0;
  for (let i = 0; i < dry.length; i++) {
    const dv = dry[i]!;
    const sv = samples[i]!;
    if (!Number.isFinite(sv)) throw new Error(`non-finite sample at ${i}`);
    const ad = Math.abs(dv);
    const as = Math.abs(sv);
    if (ad > dryPeak) dryPeak = ad;
    if (as > peak) peak = as;
    dryEnergy += dv * dv;
    const diff = sv - dv;
    diffEnergy += diff * diff;
  }
  const thresh = AUDIBLE_THRESHOLD_RATIO * dryPeak;
  let lastIdx = 0;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (Math.abs(samples[i]!) >= thresh) {
      lastIdx = i;
      break;
    }
  }
  return {
    dryPeak,
    peak,
    transducerPeak: peak * TRANSDUCER_GAIN,
    returnEnergy: dryEnergy > 0 ? diffEnergy / dryEnergy : 0,
    lastMs: +((lastIdx * 1000) / SAMPLE_RATE).toFixed(2),
  };
}

function makeSyntheticRun(
  hall: Damage,
  roof: Damage,
  stage: Damage,
  opts?: { hDose?: number; rDose?: number; sDose?: number; openM2?: number; closure?: number },
): Run {
  const openM2 = opts?.openM2 ?? SITE.portalWidth * SITE.portalHeight * 0.25;
  const closure = opts?.closure ?? 0.75;
  const frame: Frame = Object.freeze({
    tick: LAST_TICK,
    closure,
    gapM: SITE.portalHeight * (1 - closure),
    openM2,
    jammed: closure < 1,
    contained: hall === 'intact' && roof === 'intact' && stage === 'intact',
    zones: Object.freeze({
      stage: Object.freeze({ smoke: 0, heat: 0, dose: opts?.sDose ?? (stage === 'lost' ? 12 : stage === 'repairable' ? 3 : 0), damage: stage }),
      hall: Object.freeze({ smoke: 0, heat: 0, dose: opts?.hDose ?? (hall === 'lost' ? 16 : hall === 'repairable' ? 4 : 0), damage: hall }),
      roof: Object.freeze({ smoke: 0, heat: 0, dose: opts?.rDose ?? (roof === 'lost' ? 12 : roof === 'repairable' ? 2 : 0), damage: roof }),
    }),
    balance: Object.freeze({ emitted: 0, inside: 0, removed: 0 }),
  });
  return Object.freeze({
    input: { ...NIGHT },
    estimate: computeEstimate(NIGHT),
    events: Object.freeze([]),
    markTick: null,
    smokeTick: null,
    saved: false,
    at: () => frame,
  });
}

test('pure imports with zero DOM, Three.js, AudioContext, Game, Desk, or Math.random', () => {
  for (const file of ['types.ts', 'index.ts']) {
    const raw = readFileSync(resolve('src/thirdEcho', file), 'utf8');
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(
      code,
      /from\s+['"]three['"]|audio\/desk|app\/session|document\.|window\.|AudioContext|Math\.random|Date\.now|performance\.now|setTimeout|setInterval/,
    );
  }
});

test('open ruins (NIGHT and legacyRoof: true) match impulse("relic") verbatim without mutating existing impulses', () => {
  const baselineHashes = new Map<string, string>();
  for (const room of ['relic', 'wood', 'opera'] as const) {
    for (const listener of LISTENERS) {
      for (const lining of LININGS) {
        baselineHashes.set(`${room}:${listener}:${lining}`, hashFloat32(impulse(room, listener, lining)));
      }
    }
  }

  for (const run of [simulate(NIGHT), simulate({ ...NIGHT, legacyRoof: true })]) {
    for (const listener of LISTENERS) {
      for (const lining of LININGS) {
        const dry = impulse('relic', listener, lining);
        const echo = thirdEcho(run, listener, lining);
        assert.equal(echo.kind, 'open');
        assert.equal(echo.hall, 'lost');
        assert.equal(echo.roof, 'lost');
        assert.equal(echo.returnEnergy, 0);
        assert.equal(echo.paths.dominantDamping, 'open_ruin');
        assert.equal(echo.paths.roofOpenFrac, 1);
        assert.equal(echo.paths.firstReflectionMs, null);
        assert.notEqual(echo.samples, dry, 'must return a fresh buffer, never alias dry');
        assert.equal(echo.samples.length, Math.round(SPAN * SAMPLE_RATE));
        assert.equal(hashFloat32(echo.samples), hashFloat32(dry));
        const m = measureIndependent(echo.samples, dry);
        assert.equal(echo.lastMs, m.lastMs);
      }
    }
  }

  for (const [k, h] of baselineHashes) {
    const [room, listener, lining] = k.split(':') as ['relic' | 'wood' | 'opera', Listener, Lining];
    assert.equal(hashFloat32(impulse(room, listener, lining)), h, `impulse mutated: ${k}`);
  }
});

test('preserves dry strike verbatim before first reflection, keeps headroom under TRANSDUCER_GAIN, and fades tail cleanly', () => {
  const runs = [
    simulate(NIGHT),
    simulate({ ...NIGHT, attic: 'partition' }), // lost|repairable|lost
    simulate({ ...NIGHT, water: 'pump' }), // repairable|repairable|lost
    simulate({ ...NIGHT, store: 'depot' }), // repairable|repairable|lost
    simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' }), // repairable|repairable|repairable
    simulate({ ...NIGHT, work: 'delay', care: 'inspect', fabric: 'treated', water: 'pump', attic: 'partition' }), // intact|intact|repairable
    simulate({ ...NIGHT, work: 'delay', care: 'repair', water: 'pump' }), // dro010: saved=false, intact|intact|repairable
    makeSyntheticRun('repairable', 'lost', 'lost'), // walls without roof
    makeSyntheticRun('intact', 'intact', 'intact', { openM2: 0, closure: 1 }), // pristine enclosure
  ];

  for (const run of runs) {
    for (const listener of LISTENERS) {
      for (const lining of LININGS) {
        const dry = impulse('relic', listener, lining);
        const echo = thirdEcho(run, listener, lining);
        const m = measureIndependent(echo.samples, dry);

        assert.equal(echo.samples.length, Math.round(SPAN * SAMPLE_RATE));
        assert.ok(m.peak < 0.99, `clip peak=${m.peak}`);
        assert.ok(m.transducerPeak < 1.0, `transducer clip=${m.transducerPeak}`);
        assert.equal(echo.samples[echo.samples.length - 1], 0, 'tail must end at exact zero');
        assert.ok(Math.abs(echo.returnEnergy - m.returnEnergy) < 1e-9);
        assert.equal(echo.lastMs, m.lastMs);

        const firstSample = Math.round((FIRST_REFLECTION_MS[listener] / 1000) * SAMPLE_RATE);
        for (let i = 0; i < firstSample; i++) {
          assert.equal(echo.samples[i], dry[i], `dry strike altered at i=${i}`);
        }
      }
    }
  }
});

test('structural regimes, listener/lining differentiation, and independence from win/lose flag', () => {
  const openRuin = simulate(NIGHT);
  const hallLostRoofKept = simulate({ ...NIGHT, attic: 'partition' });
  const wallsNoRoof = makeSyntheticRun('repairable', 'lost', 'lost');
  const stageLostHallKept = simulate({ ...NIGHT, water: 'pump' });
  const allRepairable = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  const intactHallRoof = simulate({ ...NIGHT, work: 'delay', care: 'inspect', fabric: 'treated', water: 'pump', attic: 'partition' });
  const dro010 = simulate({ ...NIGHT, work: 'delay', care: 'repair', water: 'pump' });
  const pristine = makeSyntheticRun('intact', 'intact', 'intact', { openM2: 0, closure: 1 });

  // dro010 failed containment due to breach (saved=false), yet hall & roof are intact -> enclosed!
  assert.equal(dro010.saved, false);
  assert.equal(thirdEcho(dro010, 'box', 'velvet').kind, 'enclosed');

  // Strict ordering across regimes for both listeners and linings
  for (const listener of LISTENERS) {
    for (const lining of LININGS) {
      const eRuin = thirdEcho(openRuin, listener, lining);
      const eRoofOnly = thirdEcho(hallLostRoofKept, listener, lining);
      const eWallsNoRoof = thirdEcho(wallsNoRoof, listener, lining);
      const eStageLost = thirdEcho(stageLostHallKept, listener, lining);
      const eAllRep = thirdEcho(allRepairable, listener, lining);
      const eIntactHR = thirdEcho(intactHallRoof, listener, lining);
      const ePristine = thirdEcho(pristine, listener, lining);

      assert.equal(eRuin.kind, 'open');
      assert.equal(eRoofOnly.kind, 'open');
      assert.equal(eWallsNoRoof.kind, 'partial');
      assert.equal(eStageLost.kind, 'partial');
      assert.equal(eAllRep.kind, 'enclosed');
      assert.equal(eIntactHR.kind, 'enclosed');
      assert.equal(ePristine.kind, 'enclosed');

      assert.equal(eRuin.returnEnergy, 0);
      assert.ok(eRoofOnly.returnEnergy > 0 && eRoofOnly.returnEnergy < 0.03);
      if (listener === 'box') {
        assert.ok(eWallsNoRoof.returnEnergy > eRoofOnly.returnEnergy);
      } else {
        // Rosette sits directly beneath the surviving roof truss, so losing the roof can dip below overhead canopy scatter.
        assert.ok(eWallsNoRoof.returnEnergy > 0 && eWallsNoRoof.returnEnergy < 0.03);
      }
      assert.ok(eStageLost.returnEnergy > eRoofOnly.returnEnergy);
      assert.ok(eStageLost.returnEnergy > eWallsNoRoof.returnEnergy);
      assert.ok(eAllRep.returnEnergy > eStageLost.returnEnergy);
      assert.ok(eIntactHR.returnEnergy > eAllRep.returnEnergy);
      assert.ok(ePristine.returnEnergy > eIntactHR.returnEnergy);
    }
  }

  // Timber > velvet on every surviving regime; box vs rose differ on early arrivals
  for (const run of [hallLostRoofKept, wallsNoRoof, stageLostHallKept, allRepairable, intactHallRoof, pristine]) {
    for (const listener of LISTENERS) {
      const v = thirdEcho(run, listener, 'velvet');
      const t = thirdEcho(run, listener, 'timber');
      assert.ok(t.returnEnergy > v.returnEnergy, `timber must exceed velvet (${v.kind}, ${listener})`);
      assert.ok(t.lastMs >= v.lastMs, `timber lastMs must be >= velvet (${v.kind}, ${listener})`);
    }
    const bx = thirdEcho(run, 'box', 'velvet');
    const rs = thirdEcho(run, 'rose', 'velvet');
    assert.notEqual(hashFloat32(bx.samples), hashFloat32(rs.samples));
    assert.notEqual(bx.paths.firstReflectionMs, rs.paths.firstReflectionMs);
  }
});

test('determinism across price/delay/scrub, WeakMap identity, and fast cold/warm latency', () => {
  // hit000 and dit000 share exact same finalFit, fabric, seed, portalWidth -> identical physics, different cost/delayDays
  const hire = simulate({ ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' });
  const delay = simulate({ ...NIGHT, work: 'delay', care: 'inspect', fabric: 'treated' });
  assert.notEqual(hire.estimate.cost, delay.estimate.cost);
  assert.notEqual(hire.estimate.delayDays, delay.estimate.delayDays);
  assert.equal(hire.estimate.finalFit, delay.estimate.finalFit);

  hire.at(500);
  hire.at(0);
  const eHire = thirdEcho(hire, 'box', 'timber');
  const eDelay = thirdEcho(delay, 'box', 'timber');
  assert.equal(hashFloat32(eHire.samples), hashFloat32(eDelay.samples));
  assert.equal(eHire.kind, eDelay.kind);
  assert.equal(eHire.lastMs, eDelay.lastMs);
  assert.equal(eHire.returnEnergy, eDelay.returnEnergy);

  // Stable object and buffer identity on repeat lookup
  assert.equal(thirdEcho(hire, 'box', 'timber'), eHire);
  assert.equal(thirdEcho(hire, 'box', 'timber').samples, eHire.samples);
  assert.notEqual(thirdEcho(hire, 'box', 'velvet'), eHire);
  assert.equal(Object.isFrozen(eHire), true);
  assert.equal(Object.isFrozen(eHire.paths), true);

  // Cold generation < 25 ms, warm cache lookup < 0.05 ms
  const fresh = simulate({ ...NIGHT, work: 'delay', care: 'inspect', fabric: 'treated', water: 'pump', attic: 'partition' });
  const t0 = performance.now();
  thirdEcho(fresh, 'rose', 'timber');
  const coldMs = performance.now() - t0;
  const t1 = performance.now();
  for (let i = 0; i < 100; i++) thirdEcho(fresh, 'rose', 'timber');
  const warmMs = (performance.now() - t1) / 100;
  assert.ok(coldMs < 25, `cold ${coldMs.toFixed(2)} ms >= 25 ms`);
  assert.ok(warmMs < 0.05, `warm ${warmMs.toFixed(4)} ms >= 0.05 ms`);
});

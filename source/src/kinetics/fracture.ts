/**
 * Load-release envelope, physical chandelier drop (g = 9.81 m/s^2),
 * and local finite-support impact shock curves for THE THIRD KNOCK.
 *
 * Causality rules:
 *  - Failure of zone `z` starts strictly at the FIRST `lost` event of `z` in `run.events`.
 *  - If a zone has no `lost` event, `fall[z] === 0` and `shock[z] === 0` for all ticks.
 *  - If `roof` has no `lost` event, `fall.lamp === 0` and all lamp times are `null`.
 *  - Free fall is NEVER accelerated to force `fall.lamp = 1` before `LAST_TICK`.
 *  - All chandelier fall mechanics are artistic hypothesis — NOT documented historical timing.
 */
import { FPS, LAST_TICK, SITE, type Run, type View, type Zone } from '../contracts/index';
import { GRAVITY_MPS2, clamp01, smoothstep01 } from './math';

/** Exact vertical displacement of the chandelier bottom from hung to stopped (10.31 m). */
export const LAMP_DROP_M = SITE.lampBottom - SITE.lampStopBottom;

/** Delay (s) between first roof `lost` event and suspension failure under the dome. */
export const LAMP_RELEASE_DELAY_SEC = 0.42;

/** Exact free-fall duration (s) under g = 9.81 m/s^2 over LAMP_DROP_M (10.31 m). */
export const LAMP_FREEFALL_SEC = Math.sqrt((2 * LAMP_DROP_M) / GRAVITY_MPS2);

/**
 * Approximate top surface of the pit benches beneath the chandelier (z = 10.3 m).
 * Yields fall.lamp ≈ 0.9224 < 1, matching src/finish/parterre.ts impact onset (0.922).
 */
export const LAMP_BENCH_Y = -0.06;

/** Exact free-fall time (s) until chandelier bottom first contacts the pit benches. */
export const LAMP_BENCH_CONTACT_SEC = Math.sqrt(
  (2 * Math.max(0, SITE.lampBottom - LAMP_BENCH_Y)) / GRAVITY_MPS2,
);

export interface FractureState {
  readonly fall: View['fall'];
  /** Fractional tick when roof suspension gives way (null if roof is not lost). */
  readonly lampRelease: number | null;
  /** Fractional tick when chandelier bottom reaches SITE.lampStopBottom (may exceed LAST_TICK). */
  readonly lampImpact: number | null;
  /** Signed seconds relative to lampImpact (negative before impact, 0 at impact, positive after). */
  readonly lampSeconds: number | null;
  /** Normalized 0..1 local impact reaction pulse per zone (0 before loss and after decay). */
  readonly shock: Record<Zone, number>;
  /** Fractional tick when chandelier bottom first touches pit benches (null if roof is not lost). */
  readonly lampBenchContact: number | null;
}

interface ZoneTiming {
  /** End of phase 1: joint yield / local fracture creep (0 -> 0.08). */
  readonly t1: number;
  /** End of phase 2: hinge rotation & primary gravity drop (0.08 -> 0.86). */
  readonly t2: number;
  /** End of phase 3: damped settling onto rubble (0.86 -> 1.00). */
  readonly t3: number;
}

const ZONE_TIMING: Readonly<Record<Zone, ZoneTiming>> = Object.freeze({
  stage: Object.freeze({ t1: 0.35, t2: 2.05, t3: 3.20 }),
  hall: Object.freeze({ t1: 0.45, t2: 2.55, t3: 3.90 }),
  roof: Object.freeze({ t1: 0.50, t2: 2.85, t3: 4.30 }),
});

const lossTicksCache = new WeakMap<Run, Readonly<Record<Zone, number | null>>>();

function getFirstLossTicks(run: Run): Readonly<Record<Zone, number | null>> {
  const cached = lossTicksCache.get(run);
  if (cached) return cached;
  let stage: number | null = null;
  let hall: number | null = null;
  let roof: number | null = null;
  for (let i = 0; i < run.events.length; i++) {
    const e = run.events[i]!;
    if (e.kind !== 'lost') continue;
    if (e.zone === 'stage' && stage === null) stage = e.tick;
    else if (e.zone === 'hall' && hall === null) hall = e.tick;
    else if (e.zone === 'roof' && roof === null) roof = e.tick;
  }
  const res: Record<Zone, number | null> = Object.freeze({ stage, hall, roof });
  lossTicksCache.set(run, res);
  return res;
}

/**
 * Strictly monotonic, continuous 3-phase structural collapse envelope 0..1.
 *  - Phase 1 [0, t1]:   joint yield & under-break   (0.00 -> 0.08, quadratic creep)
 *  - Phase 2 [t1, t2]:  rotation & main descent     (0.08 -> 0.86, accelerating smooth S)
 *  - Phase 3 [t2, t3]:  rubble compaction / settle  (0.86 -> 1.00, decelerating ease-out)
 */
function evalZoneEnvelope(zone: Zone, secondsAfterLoss: number): number {
  if (secondsAfterLoss <= 0) return 0;
  const { t1, t2, t3 } = ZONE_TIMING[zone];
  if (secondsAfterLoss >= t3) return 1;
  if (secondsAfterLoss <= t1) {
    const u = secondsAfterLoss / t1;
    return 0.08 * u * u;
  }
  if (secondsAfterLoss <= t2) {
    const u = (secondsAfterLoss - t1) / (t2 - t1);
    return 0.08 + 0.78 * smoothstep01(u);
  }
  const u = (secondsAfterLoss - t2) / (t3 - t2);
  return 0.86 + 0.14 * (1 - (1 - u) * (1 - u));
}

/**
 * Finite-support impact shock pulse strictly in [0, amp].
 * Returns 0 for dt <= 0 and strictly 0 beyond `riseSec + decaySec` (no infinite tremor).
 */
function impactPulse(dt: number, amp: number, riseSec: number, decaySec: number): number {
  if (dt <= 0) return 0;
  if (dt < riseSec) {
    const u = dt / riseSec;
    return amp * u * u * (3 - 2 * u);
  }
  const rem = dt - riseSec;
  if (rem >= decaySec) return 0;
  const u = rem / decaySec;
  const env = (1 - u) * (1 - u);
  // Subtle damped low-order secondary ripple strictly bounded inside [0, 1].
  const ring = 0.82 + 0.18 * Math.cos(u * Math.PI * 3.0);
  return amp * env * ring;
}

function clampTickFloat(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  if (tick <= 0) return 0;
  if (tick >= LAST_TICK) return LAST_TICK;
  return tick;
}

/**
 * Pure absolute-time structural fracture & chandelier kinetics sample.
 * Safe for arbitrary scrubbing, fractional ticks, and repeated split-screen calls.
 */
export function fractureAt(run: Run, tick: number): FractureState {
  const t = clampTickFloat(tick);
  const lost = getFirstLossTicks(run);

  const stageSec = lost.stage !== null ? (t - lost.stage) / FPS : -1;
  const hallSec = lost.hall !== null ? (t - lost.hall) / FPS : -1;
  const roofSec = lost.roof !== null ? (t - lost.roof) / FPS : -1;

  const fallStage = stageSec > 0 ? evalZoneEnvelope('stage', stageSec) : 0;
  const fallHall = hallSec > 0 ? evalZoneEnvelope('hall', hallSec) : 0;
  const fallRoof = roofSec > 0 ? evalZoneEnvelope('roof', roofSec) : 0;

  let lampRelease: number | null = null;
  let lampImpact: number | null = null;
  let lampBenchContact: number | null = null;
  let lampSeconds: number | null = null;
  let fallLamp = 0;

  if (lost.roof !== null) {
    lampRelease = lost.roof + LAMP_RELEASE_DELAY_SEC * FPS;
    lampImpact = lampRelease + LAMP_FREEFALL_SEC * FPS;
    lampBenchContact = lampRelease + LAMP_BENCH_CONTACT_SEC * FPS;
    lampSeconds = (t - lampImpact) / FPS;
    const tau = (t - lampRelease) / FPS;
    if (tau > 0) {
      // Exact free-fall displacement: y(tau) = y0 - 0.5 * g * tau^2. Never compressed.
      const dropM = 0.5 * GRAVITY_MPS2 * tau * tau;
      fallLamp = dropM >= LAMP_DROP_M ? 1 : dropM / LAMP_DROP_M;
    }
  }

  // Local impact reactions: strictly 0 before zone loss and decay cleanly to 0.
  let shockStage = 0;
  if (stageSec > 0) {
    shockStage = clamp01(
      Math.max(
        impactPulse(stageSec - 1.45, 0.78, 0.06, 0.85),
        impactPulse(stageSec - 1.98, 0.52, 0.06, 0.75),
      ),
    );
  }

  let shockHall = 0;
  if (hallSec > 0) {
    const corniceHit = impactPulse(hallSec - 1.32, 0.68, 0.06, 0.82);
    const tierHit = impactPulse(hallSec - 1.90, 0.82, 0.07, 0.90);
    const lampHit =
      lampSeconds !== null && lampSeconds > 0
        ? impactPulse(lampSeconds, 0.92, 0.04, 1.05)
        : 0;
    shockHall = clamp01(Math.max(corniceHit, tierHit, lampHit));
  }

  let shockRoof = 0;
  if (roofSec > 0) {
    const lampHit =
      lampSeconds !== null && lampSeconds > 0
        ? impactPulse(lampSeconds, 0.95, 0.04, 1.05)
        : 0;
    const rafterHit = impactPulse(roofSec - 2.15, 0.72, 0.07, 0.88);
    shockRoof = clamp01(Math.max(lampHit, rafterHit));
  }

  return {
    fall: {
      stage: fallStage,
      hall: fallHall,
      roof: fallRoof,
      lamp: fallLamp,
    },
    lampRelease,
    lampImpact,
    lampSeconds,
    shock: {
      stage: shockStage,
      hall: shockHall,
      roof: shockRoof,
    },
    lampBenchContact,
  };
}

/**
 * P3 Causal Observable Instrument (src/engineering/instrument.ts).
 *
 * Exposes actual simulation-internal observables without changing public
 * Frame / Run shapes and WITHOUT ever resimulating. Reads immutable Float64Array
 * sidecar telemetry registered in a WeakMap by simulate().
 *
 * Timing alignment:
 *  - Every tick t (clamped & rounded identically to run.at(t)) reflects the exact
 *    end-of-step state after stepGate -> stepThermal -> stepTracer at tick t.
 *  - Therefore, at t === run.smokeTick, `box >= detect` is strictly guaranteed,
 *    and for every 0 <= t < run.smokeTick, `box < detect` is strictly guaranteed.
 */
import { LAST_TICK, SITE, type Run } from '../contracts/index';
import { BOX_SMOKE_THRESHOLD, PORTAL_HEIGHT_M, getRunTelemetry } from '../sim/index';

export interface InstrumentSample {
  /** Actual P1 delayed box observer value in native units before threshold. */
  readonly box: number;
  /** Fixed detection threshold (BOX_SMOKE_THRESHOLD = 0.25). */
  readonly detect: number;
  /** Fraction of covered screen fabric open due to thermal breach (0..1). */
  readonly breach: number;
  /** Stage fire intensity qFire (0..1). */
  readonly fire: number;
  /** Gross area of the lowered protective screen leaf (m^2). */
  readonly coveredM2: number;
  /** Total unblocked portal area including any fabric breach (m^2). */
  readonly effectiveM2: number;
  /** Normalized charring of the experimental protective screen (0..1). */
  readonly stageFabric: number;
}

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

/**
 * O(1) read-only accessor returning causal instrument observables for a Run at tick.
 * Never resimulates. Safe non-throwing fallback for synthetic stub Runs.
 */
export function instrument(run: Run, tick: number): InstrumentSample {
  const t = clampTick(tick);
  const frame = run.at(t);
  const tel = getRunTelemetry(run);

  const rawWidth = tel?.portalWidth ?? run.input.portalWidth;
  const portalWidth = Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : SITE.portalWidth;
  const portalAreaM2 = PORTAL_HEIGHT_M * portalWidth;
  const coveredM2 = Math.max(0, Math.min(portalAreaM2, frame.closure * portalAreaM2));

  if (!tel) {
    // Fallback for synthetic test stubs not produced by simulate() — never resimulates.
    return Object.freeze({
      box: 0,
      detect: BOX_SMOKE_THRESHOLD,
      breach: 0,
      fire: 0,
      coveredM2,
      effectiveM2: Math.min(portalAreaM2, Math.max(0, frame.openM2)),
      stageFabric: 0,
    });
  }

  const box = tel.box[t] ?? 0;
  const breach = tel.breach[t] ?? 0;
  const fire = tel.fire[t] ?? 0;
  const stageFabric = tel.stageFabric[t] ?? 0;
  const effectiveM2 = Math.min(portalAreaM2, Math.max(0, frame.openM2) + breach * coveredM2);

  return Object.freeze({
    box,
    detect: BOX_SMOKE_THRESHOLD,
    breach,
    fire,
    coveredM2,
    effectiveM2,
    stageFabric,
  });
}

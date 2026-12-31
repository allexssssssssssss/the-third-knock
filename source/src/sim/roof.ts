import type { Run } from '../contracts';
import { FPS } from './constants';
import { getRunTelemetry } from './telemetry';

/** Illustrative coefficients per model second. The roof over the auditorium
 * opens after its own support fails. A broken stage roof is a separate event.
 * The fraction describes the strength of the additional exchange path, with
 * no claim about a historical opening area or real ventilation capacity. */
export const ROOF_TRACER_RATE = 0.14;
export const ROOF_COOLING_RATE = 0.11;
const START_SECONDS = 0.8;
const FULL_SECONDS = 2.9;

/** Absolute time keeps this curve independent of the camera and seek order. */
export function openingAfterLoss(lossTick: number, tick: number): number {
  const age = (tick - lossTick) / FPS;
  if (age <= START_SECONDS) return 0;
  if (age >= FULL_SECONDS) return 1;
  const u = (age - START_SECONDS) / (FULL_SECONDS - START_SECONDS);
  return u * u * (3 - 2 * u);
}

/** Modelled opening fraction [0, 1]. Older and historical runs use only
 * the original vent regardless of the motion of the illustrated building. */
export function roofOpening(run: Run, tick: number): number {
  const roof = getRunTelemetry(run)?.roof;
  return roof ? openingAfterLoss(roof.lossTick, run.at(tick).tick) : 0;
}

/** Actual post-step transfers. extraPerSec is already part of exhaustPerSec.
 * coolingPerSec is the extra heat sink, not the net change in zone heat.
 * All three rates use relative game units per model second. */
export function roofExchange(run: Run, tick: number) {
  const t = run.at(tick).tick;
  const trace = getRunTelemetry(run);
  const roof = trace?.roof;
  return {
    opening: roof ? openingAfterLoss(roof.lossTick, t) : 0,
    exhaustPerSec: (trace?.exhaustRoof[t] ?? 0) * FPS,
    extraPerSec: (roof?.extraExhaust[t] ?? 0) * FPS,
    coolingPerSec: (roof?.extraCooling[t] ?? 0) * FPS,
  };
}

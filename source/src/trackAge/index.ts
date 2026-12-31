/**
 * Dual-age cold mechanical drop comparison for THE THIRD KNOCK (`src/trackAge/index.ts`).
 *
 * Compares the same gate mechanism on one shared integer tick scale (`0..LAST_TICK`)
 * at two fit values produced by the existing model's `computeEstimate`:
 *   - `opening`: thought-experiment cold drop on the built joint prior to 52-year wear
 *     (`e.builtFit`). This does NOT claim that a fire curtain existed in 1821.
 *   - `afterService`: cold drop after maintenance/service wear (`e.finalFit`).
 *
 * Rules:
 *   - Uses the project's real `computeEstimate`, `createGateState`, `stepGate`,
 *     `normalizeSeed`, `JAM_FREE_FIT`, `LAST_TICK`, and `SITE`. No own physics model,
 *     no fire/thermal/tracer/fabric recalculation, no UI/strings, no global growing cache,
 *     and zero mutation of the caller's input object.
 *   - Tick clamping follows `Run.at` (`src/sim/index.ts`): non-finite numbers map to `0`,
 *     finite numbers are rounded with `Math.round` and clamped to `[0, LAST_TICK]`.
 *     The returned `sample.tick` is always that clamped integer on the shared scale,
 *     while `closure`, `gapM`, and `jammed` hold their stop values for `t >= stopTick`.
 *   - Portal width sanitization is shared with the fire trial through sim/bounds:
 *     non-finite or `<= 0` maps to `SITE.portalWidth`, otherwise clamped to `[4, 24]`.
 */
import { LAST_TICK, type Inputs } from '../contracts/index';
import { clampTick, sanitizePortalWidth } from '../sim/bounds';
import { JAM_FREE_FIT } from '../sim/constants';
import { computeEstimate } from '../sim/estimate';
import { createGateState, stepGate } from '../sim/gate';
import { normalizeSeed } from '../sim/prng';

export interface TrackSample {
  readonly tick: number;
  readonly closure: number;
  readonly gapM: number;
  readonly jammed: boolean;
}

export interface TrackRun {
  readonly fit: number;
  readonly stopTick: number;
  readonly gapM: number;
  readonly jammed: boolean;
  at(tick: number): TrackSample;
}

export interface TrackAge {
  readonly opening: TrackRun;
  readonly afterService: TrackRun;
  readonly threshold: number;
}

function buildTrackRun(fit: number, portalWidth: number, seed: number): TrackRun {
  const state = createGateState({ finalFit: fit, portalWidth, seed });
  const closures: number[] = [];
  const gaps: number[] = [];
  let stopTick = 0;

  for (let tick = 0; tick <= LAST_TICK; tick++) {
    if (tick > 0) stepGate(state, tick, seed);
    closures.push(state.closure);
    gaps.push(state.gapM);
    stopTick = tick;
    if (state.jammed || state.gapM === 0) break;
  }

  const stopGapM = gaps[stopTick]!;
  const stopJammed = state.jammed;

  const at = (tick: number): TrackSample => {
    const t = clampTick(tick);
    const k = t <= stopTick ? t : stopTick;
    return {
      tick: t,
      closure: closures[k]!,
      gapM: gaps[k]!,
      jammed: k === stopTick && stopJammed,
    };
  };

  return Object.freeze({
    fit,
    stopTick,
    gapM: stopGapM,
    jammed: stopJammed,
    at,
  });
}

/**
 * Build a paired cold-drop comparison (`opening` vs `afterService`) on one shared
 * tick scale using the existing estimate and gate kinematics.
 */
export function trackAge(i: Readonly<Inputs>): TrackAge {
  const e = computeEstimate(i);
  const seed = normalizeSeed(i.seed);
  const portalWidth = sanitizePortalWidth(i.portalWidth);

  const opening = buildTrackRun(e.builtFit, portalWidth, seed);
  const afterService: TrackRun =
    e.finalFit === e.builtFit
      ? Object.freeze({
          fit: opening.fit,
          stopTick: opening.stopTick,
          gapM: opening.gapM,
          jammed: opening.jammed,
          at: opening.at,
        })
      : buildTrackRun(e.finalFit, portalWidth, seed);

  return Object.freeze({
    opening,
    afterService,
    threshold: JAM_FREE_FIT,
  });
}

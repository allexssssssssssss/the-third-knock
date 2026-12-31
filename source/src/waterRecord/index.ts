/**
 * P34 · Read-only deterministic local stage water record (`src/waterRecord/index.ts`).
 * Contract version: le-peletier/1.
 *
 * Reads ONLY existing Run / RunTelemetry.service observables without mutating
 * inputs, copying solver constants, referencing future ticks, importing DOM /
 * Three.js / director score / story sections, or inventing any wetting geometry.
 *
 * Dimensionless artistic model units only — no real-world flow, pressure,
 * volume, fire-safety time, or historic seconds can be read from this module.
 */
import { FPS, LAST_TICK, type Damage, type Run } from '../contracts/index';
import { clampTick } from '../sim/bounds';
import { CONTAIN_FIRE_THRESHOLD, getRunTelemetry, type RunTelemetry } from '../sim/index';

const FULL_SERIES_LENGTH = LAST_TICK + 1;

/** Discrete capacity-balance tolerance for IEEE-754 summation over 0..LAST_TICK. */
export const WATER_BALANCE_TOLERANCE = 1e-12;

export type WaterRecordUnit =
  | 'tick'
  | 'model_s'
  | 'capacity_per_model_s'
  | 'capacity_fraction'
  | 'fraction'
  | 'model_dose';

/** Explicit unit table for every numeric field in LocalWaterRecord. */
export const WATER_RECORD_UNITS: Readonly<{
  tick: WaterRecordUnit;
  startTick: WaterRecordUnit;
  endTick: WaterRecordUnit;
  depletedTick: WaterRecordUnit;
  activeTicks: WaterRecordUnit;
  activeSeconds: WaterRecordUnit;
  flowRate: WaterRecordUnit;
  tickDraw: WaterRecordUnit;
  initialCapacity: WaterRecordUnit;
  spent: WaterRecordUnit;
  remaining: WaterRecordUnit;
  balanceError: WaterRecordUnit;
  sourceFire: WaterRecordUnit;
  sourceHeat: WaterRecordUnit;
  sourceSmoke: WaterRecordUnit;
  sourceFuel: WaterRecordUnit;
  sourceDose: WaterRecordUnit;
  externalResponse: WaterRecordUnit;
  externalStartTick: WaterRecordUnit;
}> = Object.freeze({
  tick: 'tick',
  startTick: 'tick',
  endTick: 'tick',
  depletedTick: 'tick',
  activeTicks: 'tick',
  activeSeconds: 'model_s',
  flowRate: 'capacity_per_model_s',
  tickDraw: 'capacity_fraction',
  initialCapacity: 'capacity_fraction',
  spent: 'capacity_fraction',
  remaining: 'capacity_fraction',
  balanceError: 'capacity_fraction',
  sourceFire: 'fraction',
  sourceHeat: 'fraction',
  sourceSmoke: 'fraction',
  sourceFuel: 'fraction',
  sourceDose: 'model_dose',
  externalResponse: 'fraction',
  externalStartTick: 'tick',
});

/**
 * Interval convention (strictly causal up to `tick`, never peeking ahead):
 *  - `'none'`: no local delivery observed in `0..tick` (`startTick === null`, `endTick === null`).
 *  - `'active'`: `flowRate > 0` at `tick` (`pumping === true`). `startTick` is the first
 *    tick `<= tick` with `flowRate > 0`; `endTick` stays `null` because the interval is open
 *    at this tick (even on the final partial-draw tick where `remaining` hits `0` at step end).
 *  - `'completed'`: delivery started earlier (`startTick !== null`) and stopped before `tick`
 *    (`flowRate === 0`, `pumping === false`). `endTick` is the last tick `< tick` with `flowRate > 0`.
 */
export type WaterIntervalState = 'none' | 'active' | 'completed';

/** Qualitative state of the stage fire source at `tick` (dimensionless solver observables). */
export type SourceFireState = 'contained' | 'extinguished' | 'low' | 'active';

export interface StageSourceState {
  readonly fire: number;
  readonly heat: number;
  readonly smoke: number;
  readonly fuel: number;
  readonly dose: number;
  readonly damage: Damage;
  readonly contained: boolean;
  readonly state: SourceFireState;
}

/** Late exterior response tracked strictly separately from the local stage pump. */
export interface ExternalResponseState {
  readonly response: number;
  readonly active: boolean;
  readonly startTick: number | null;
}

export interface LocalWaterRecord {
  /** Normalized integer simulation tick in [0, LAST_TICK], matching run.at(tick).tick. */
  readonly tick: number;
  /** Whether the local stage pump is installed on this Run (`run.input.water === 'pump'`). */
  readonly installed: boolean;
  /** Initial cistern capacity recorded at tick 0 (`service.reserve[0]`, 0 or 1). */
  readonly initialCapacity: number;
  /** True iff local delivery rate > 0 on this tick. */
  readonly pumping: boolean;
  /** Per-model-second draw rate at this tick (`service.delivery[tick]`, units: capacity / model_s). */
  readonly flowRate: number;
  /** Capacity fraction drawn during this single step (`tick === 0 ? 0 : flowRate / FPS`). */
  readonly tickDraw: number;
  /** Cumulative capacity fraction spent by end of `tick` (`max(0, initialCapacity - remaining)`). */
  readonly spent: number;
  /** Remaining capacity fraction at end of `tick` (`service.reserve[tick]`). */
  readonly remaining: number;
  /** True when `initialCapacity > 0` and cistern capacity reached 0 by end of `tick`. */
  readonly depleted: boolean;
  /** Earliest tick `<= tick` when `remaining <= 0` (for `initialCapacity > 0`), else `null`. */
  readonly depletedTick: number | null;
  /** Absolute capacity-balance discrepancy `|spent - sum_{k=1..tick}(flowRate[k] / FPS)|`. */
  readonly balanceError: number;
  /** Strictly causal interval state up to `tick`. */
  readonly interval: WaterIntervalState;
  /** First tick `<= tick` with `flowRate > 0`, or `null` if delivery has not started by `tick`. */
  readonly startTick: number | null;
  /** Last tick `< tick` with `flowRate > 0` once `interval === 'completed'`, else `null`. */
  readonly endTick: number | null;
  /** Number of ticks in `0..tick` with `flowRate > 0`. */
  readonly activeTicks: number;
  /** Duration of actual delivery in model seconds (`activeTicks / FPS`, never historic seconds). */
  readonly activeSeconds: number;
  /** Stage fire source state at `tick`. */
  readonly source: StageSourceState;
  /** Late exterior response state at `tick` (never controls or continues local pump delivery). */
  readonly external: ExternalResponseState;
}

interface WaterScanCache {
  scannedUpTo: number;
  readonly initialCapacity: number;
  firstStart: number;
  lastActive: number;
  firstDepleted: number;
  firstExt: number;
  activeCount: number;
  drawAcc: number;
  readonly startTick: Int16Array;
  readonly endTick: Int16Array;
  readonly depletedTick: Int16Array;
  readonly activeTicks: Uint16Array;
  readonly extStartTick: Int16Array;
  readonly cumDraw: Float64Array;
}

const cacheByRun = new WeakMap<Run, WaterScanCache>();

function createInt16Series(): Int16Array {
  const arr = new Int16Array(FULL_SERIES_LENGTH);
  arr.fill(-1);
  return arr;
}

function hasCompleteWaterTelemetry(tel: RunTelemetry | undefined): tel is RunTelemetry & {
  readonly service: NonNullable<RunTelemetry['service']>;
} {
  if (!tel || !tel.service) return false;
  const srv = tel.service;
  return (
    tel.fire.length >= FULL_SERIES_LENGTH &&
    srv.fuel.length >= FULL_SERIES_LENGTH &&
    srv.reserve.length >= FULL_SERIES_LENGTH &&
    srv.delivery.length >= FULL_SERIES_LENGTH &&
    srv.response.length >= FULL_SERIES_LENGTH
  );
}

function classifySourceState(fire: number, contained: boolean): SourceFireState {
  if (contained) return 'contained';
  if (fire <= 1e-9) return 'extinguished';
  if (fire <= CONTAIN_FIRE_THRESHOLD) return 'low';
  return 'active';
}

function ensureScanned(
  run: Run,
  tel: RunTelemetry & { readonly service: NonNullable<RunTelemetry['service']> },
  t: number,
): WaterScanCache | null {
  const srv = tel.service;
  let cache = cacheByRun.get(run);
  if (!cache) {
    const init = srv.reserve[0]!;
    if (!Number.isFinite(init)) return null;
    cache = {
      scannedUpTo: -1,
      initialCapacity: init,
      firstStart: -1,
      lastActive: -1,
      firstDepleted: -1,
      firstExt: -1,
      activeCount: 0,
      drawAcc: 0,
      startTick: createInt16Series(),
      endTick: createInt16Series(),
      depletedTick: createInt16Series(),
      activeTicks: new Uint16Array(FULL_SERIES_LENGTH),
      extStartTick: createInt16Series(),
      cumDraw: new Float64Array(FULL_SERIES_LENGTH),
    };
    cacheByRun.set(run, cache);
  }

  if (t > cache.scannedUpTo) {
    const init = cache.initialCapacity;
    for (let k = cache.scannedUpTo + 1; k <= t; k++) {
      const rate = srv.delivery[k]!;
      const rem = srv.reserve[k]!;
      const resp = srv.response[k]!;
      if (!Number.isFinite(rate) || !Number.isFinite(rem) || !Number.isFinite(resp)) {
        return null;
      }

      const pumping = rate > 0;
      if (pumping) {
        if (cache.firstStart < 0) cache.firstStart = k;
        cache.lastActive = k;
        cache.activeCount += 1;
        if (k > 0) cache.drawAcc += rate / FPS;
      }

      if (init > 0 && rem <= 0 && cache.firstDepleted < 0) {
        cache.firstDepleted = k;
      }

      if (resp > 0 && cache.firstExt < 0) {
        cache.firstExt = k;
      }

      cache.startTick[k] = cache.firstStart;
      cache.endTick[k] = !pumping && cache.firstStart >= 0 ? cache.lastActive : -1;
      cache.depletedTick[k] = cache.firstDepleted;
      cache.activeTicks[k] = cache.activeCount;
      cache.extStartTick[k] = cache.firstExt;
      cache.cumDraw[k] = cache.drawAcc;
    }
    cache.scannedUpTo = t;
  }

  return cache;
}

/**
 * Return a deeply frozen, strictly causal local stage water record for `run` at `tick`,
 * or `null` when `run` lacks period service telemetry (e.g. legacy BASELINE or stub Run).
 *
 * Complexity: lazy O(T) scan on demand per Run (cached in WeakMap), O(1) read thereafter.
 * Non-finite ticks map to 0, finite ticks round and clamp to [0, LAST_TICK] identically to Run.at.
 */
export function localWaterAt(run: Run, tick: number): LocalWaterRecord | null {
  if (!run || typeof run !== 'object' || !run.input || typeof run.at !== 'function') {
    return null;
  }
  if (run.input.period !== '1873') {
    return null;
  }
  const tel = getRunTelemetry(run);
  if (!hasCompleteWaterTelemetry(tel)) {
    return null;
  }

  const t = clampTick(tick);
  const srv = tel.service;
  const flowRate = srv.delivery[t]!;
  const remaining = srv.reserve[t]!;
  const fire = tel.fire[t]!;
  const fuel = srv.fuel[t]!;
  const response = srv.response[t]!;
  if (
    !Number.isFinite(flowRate) ||
    !Number.isFinite(remaining) ||
    !Number.isFinite(fire) ||
    !Number.isFinite(fuel) ||
    !Number.isFinite(response)
  ) {
    return null;
  }

  const cache = ensureScanned(run, tel, t);
  if (!cache) return null;

  const frame = run.at(t);
  const stage = frame.zones.stage;
  const installed = run.input.water === 'pump';
  const initialCapacity = cache.initialCapacity;
  const pumping = flowRate > 0;
  const tickDraw = t === 0 ? 0 : flowRate / FPS;
  const spent = Math.max(0, initialCapacity - remaining);
  const depleted = initialCapacity > 0 && remaining <= 0;
  const balanceError = Math.abs(spent - cache.cumDraw[t]!);

  const rawStart = cache.startTick[t]!;
  const rawEnd = cache.endTick[t]!;
  const rawDepleted = cache.depletedTick[t]!;
  const rawExtStart = cache.extStartTick[t]!;
  const startTick = rawStart >= 0 ? rawStart : null;
  const endTick = rawEnd >= 0 ? rawEnd : null;
  const depletedTick = rawDepleted >= 0 ? rawDepleted : null;
  const externalStartTick = rawExtStart >= 0 ? rawExtStart : null;
  const activeTicks = cache.activeTicks[t]!;
  const interval: WaterIntervalState = pumping
    ? 'active'
    : startTick !== null
      ? 'completed'
      : 'none';

  return Object.freeze({
    tick: t,
    installed,
    initialCapacity,
    pumping,
    flowRate,
    tickDraw,
    spent,
    remaining,
    depleted,
    depletedTick,
    balanceError,
    interval,
    startTick,
    endTick,
    activeTicks,
    activeSeconds: activeTicks / FPS,
    source: Object.freeze({
      fire,
      heat: stage.heat,
      smoke: stage.smoke,
      fuel,
      dose: stage.dose,
      damage: stage.damage,
      contained: frame.contained,
      state: classifySourceState(fire, frame.contained),
    }),
    external: Object.freeze({
      response,
      active: response > 0,
      startTick: externalStartTick,
    }),
  });
}

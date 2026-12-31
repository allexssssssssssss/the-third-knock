/**
 * THE THIRD KNOCK · P8 One-Decision Counterfactual Engine (src/margins/index.ts).
 * Contract version: le-peletier/1.
 *
 * Compares a real `period === '1873'` Run against a full `simulate()` rerun
 * with exactly ONE selected protection measure ('store' | 'water' | 'attic')
 * deleted from the copied input. Zero approximations, zero duplicated solver
 * formulas, zero DOM/Three.js/timers, cached by Run identity via WeakMap.
 *
 * Game model only — never draw conclusions about real buildings or life safety.
 */
import {
  LAST_TICK,
  ZONES,
  protections,
  selected,
  type Inputs,
  type Protection,
  type Run,
  type Zone,
} from '../contracts/index';
import { instrument } from '../engineering/instrument';
import { getRunTelemetry, simulate } from '../sim/index';

/**
 * Threshold in native units for declaring the first visible physical difference
 * across `fire`, `stageHeat`, `roofHeat`, `hallSmoke`, and `opening` (m^2).
 */
export const MARGIN_DIFF_THRESHOLD = 1e-5;

/**
 * Explicit tie-break order when multiple physical channels first diverge on
 * the same tick (material damage loss/change takes priority, then fire/heat/gap/smoke).
 */
export const FIRST_KIND_ORDER = ['damage', 'fire', 'heat', 'gap', 'smoke'] as const;
export type FirstDiffKind = (typeof FIRST_KIND_ORDER)[number];

export interface Trace {
  readonly stageLoss: number | null;
  readonly hallLoss: number | null;
  readonly roofLoss: number | null;
  readonly smokeTick: number | null;
  readonly markTick: number | null;
  readonly contained: boolean;
  readonly saved: boolean;
  readonly peakFire: number;
  readonly peakRoof: number;
}

export interface Sample {
  readonly fire: number;
  readonly stageHeat: number;
  readonly roofHeat: number;
  readonly hallSmoke: number;
  readonly fuel: number;
  readonly reserve: number;
  readonly delivery: number;
  readonly opening: number;
}

export interface Margin {
  readonly key: Protection;
  readonly cost: number;
  readonly withWork: Trace;
  readonly withoutWork: Trace;
  readonly firstTick: number | null;
  readonly firstKind: FirstDiffKind | null;
  at(tick: number): { readonly withWork: Sample; readonly withoutWork: Sample };
}

const PROTECTION_SET = new Set<string>(protections);
const cacheByRun = new WeakMap<Run, Map<Protection, Margin | null>>();

function finiteOrZero(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/** Matches exact tick clamping/rounding semantics of `src/sim/index.ts`. */
function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const rounded = Math.round(tick);
  if (rounded <= 0) return 0;
  if (rounded >= LAST_TICK) return LAST_TICK;
  return rounded;
}

function firstLossTick(run: Run, zone: Zone): number | null {
  for (let i = 0; i < run.events.length; i++) {
    const e = run.events[i]!;
    if (e.kind === 'lost' && e.zone === zone) {
      return e.tick;
    }
  }
  return null;
}

function sampleAt(run: Run, t: number): Sample {
  const frame = run.at(t);
  const inst = instrument(run, t);
  const tel = getRunTelemetry(run);
  const svc = tel?.service;

  return Object.freeze({
    fire: finiteOrZero(tel?.fire[t] ?? inst.fire),
    stageHeat: finiteOrZero(frame.zones.stage.heat),
    roofHeat: finiteOrZero(frame.zones.roof.heat),
    hallSmoke: finiteOrZero(frame.zones.hall.smoke),
    fuel: finiteOrZero(svc?.fuel[t] ?? 0),
    reserve: finiteOrZero(svc?.reserve[t] ?? 0),
    delivery: finiteOrZero(svc?.delivery[t] ?? 0),
    opening: finiteOrZero(inst.effectiveM2),
  });
}

function buildTrace(run: Run): Trace {
  const tel = getRunTelemetry(run);
  let peakFire = 0;
  let peakRoof = 0;
  for (let t = 0; t <= LAST_TICK; t++) {
    const q = finiteOrZero(tel?.fire[t] ?? instrument(run, t).fire);
    const rh = finiteOrZero(run.at(t).zones.roof.heat);
    if (q > peakFire) peakFire = q;
    if (rh > peakRoof) peakRoof = rh;
  }

  return Object.freeze({
    stageLoss: firstLossTick(run, 'stage'),
    hallLoss: firstLossTick(run, 'hall'),
    roofLoss: firstLossTick(run, 'roof'),
    smokeTick: run.smokeTick,
    markTick: run.markTick,
    contained: run.at(LAST_TICK).contained,
    saved: run.saved,
    peakFire,
    peakRoof,
  });
}

function findFirstPhysicalDiff(
  withRun: Run,
  withoutRun: Run,
): { firstTick: number | null; firstKind: FirstDiffKind | null } {
  const telW = getRunTelemetry(withRun);
  const telO = getRunTelemetry(withoutRun);

  for (let t = 0; t <= LAST_TICK; t++) {
    const fW = withRun.at(t);
    const fO = withoutRun.at(t);

    // 1. damage change (loss / repairable transition)
    for (let i = 0; i < ZONES.length; i++) {
      const z = ZONES[i]!;
      if (fW.zones[z].damage !== fO.zones[z].damage) {
        return { firstTick: t, firstKind: 'damage' };
      }
    }

    // 2. fire intensity
    const fireW = finiteOrZero(telW?.fire[t] ?? instrument(withRun, t).fire);
    const fireO = finiteOrZero(telO?.fire[t] ?? instrument(withoutRun, t).fire);
    if (Math.abs(fireW - fireO) >= MARGIN_DIFF_THRESHOLD) {
      return { firstTick: t, firstKind: 'fire' };
    }

    // 3. stageHeat or roofHeat
    const stageDiff = Math.abs(finiteOrZero(fW.zones.stage.heat) - finiteOrZero(fO.zones.stage.heat));
    const roofDiff = Math.abs(finiteOrZero(fW.zones.roof.heat) - finiteOrZero(fO.zones.roof.heat));
    if (stageDiff >= MARGIN_DIFF_THRESHOLD || roofDiff >= MARGIN_DIFF_THRESHOLD) {
      return { firstTick: t, firstKind: 'heat' };
    }

    // 4. effective open area (m^2, from instrument.effectiveM2)
    const openW = finiteOrZero(instrument(withRun, t).effectiveM2);
    const openO = finiteOrZero(instrument(withoutRun, t).effectiveM2);
    if (Math.abs(openW - openO) >= MARGIN_DIFF_THRESHOLD) {
      return { firstTick: t, firstKind: 'gap' };
    }

    // 5. hallSmoke
    const smokeDiff = Math.abs(finiteOrZero(fW.zones.hall.smoke) - finiteOrZero(fO.zones.hall.smoke));
    if (smokeDiff >= MARGIN_DIFF_THRESHOLD) {
      return { firstTick: t, firstKind: 'smoke' };
    }
  }

  return { firstTick: null, firstKind: null };
}

/**
 * Compute the exact marginal counterfactual effect of one selected 1873 protection
 * measure (`'store' | 'water' | 'attic'`) by deleting that key from a shallow copy
 * of `run.input` and executing a full `simulate()` rerun.
 *
 * Returns `null` for non-1873 runs, unselected measures, or invalid keys.
 * Cached strictly per `(run, key)` via `WeakMap`.
 */
export function marginal(run: Run, key: Protection): Margin | null {
  if (!run || typeof run !== 'object' || !run.input || typeof run.input !== 'object') {
    return null;
  }
  if (typeof key !== 'string' || !PROTECTION_SET.has(key)) {
    return null;
  }

  let perKey = cacheByRun.get(run);
  if (perKey && perKey.has(key)) {
    return perKey.get(key) ?? null;
  }
  if (!perKey) {
    perKey = new Map<Protection, Margin | null>();
    cacheByRun.set(run, perKey);
  }

  if (run.input.period !== '1873' || run.input[key] !== selected[key]) {
    perKey.set(key, null);
    return null;
  }

  // Delete the single measure key cleanly rather than setting false/undefined.
  const withoutInput: Inputs = { ...run.input };
  delete withoutInput[key];

  const withoutRun = simulate(withoutInput);
  const cost = finiteOrZero(run.estimate.cost - withoutRun.estimate.cost);
  const withWork = buildTrace(run);
  const withoutWork = buildTrace(withoutRun);
  const { firstTick, firstKind } = findFirstPhysicalDiff(run, withoutRun);

  const margin: Margin = Object.freeze({
    key,
    cost,
    withWork,
    withoutWork,
    firstTick,
    firstKind,
    at(tick: number) {
      const t = clampTick(tick);
      return Object.freeze({
        withWork: sampleAt(run, t),
        withoutWork: sampleAt(withoutRun, t),
      });
    },
  });

  perKey.set(key, margin);
  return margin;
}

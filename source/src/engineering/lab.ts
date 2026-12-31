/**
 * P4 Causal Decision-Attribution & Robustness Lab (src/engineering/lab.ts).
 *
 * Exports:
 *  - explainDecisions(run: Run): LabResult
 *  - robustness(run: Run): RobustnessResult
 *
 * Pure, deterministic, zero DOM, zero app imports. Cached strictly by Run
 * identity in WeakMaps; NO alternate Run arrays are retained in memory.
 */
import { LAST_TICK, ZONES, type Inputs, type Run, type Zone } from '../contracts/index';
import { DOSE_LOST, simulate } from '../sim/index';
import { clampUnit } from '../sim/estimate';
import { compareRuns } from './compare';
import { instrument } from './instrument';
import { PORTAL_WIDTH_SAMPLES } from './sensitivity';

export type DecisionKey = 'work' | 'care' | 'fabric' | 'aisles' | 'seating' | 'drape' | 'store'|'water'|'attic';

const DECISION_KEYS: readonly DecisionKey[] = ['work', 'care', 'fabric', 'drape', 'seating', 'aisles','store','water','attic'];
const DEFAULT_DECISIONS: Readonly<Pick<Inputs, DecisionKey>> = Object.freeze({
  work: 'accept',
  care: 'inspect',
  fabric: 'ordinary',
});
const FIT_DELTAS: readonly number[] = Object.freeze([-0.08, 0, 0.08]);

export interface DecisionChange {
  readonly key: DecisionKey;
  /** Estimate coin cost difference: with decision minus baseline decision. */
  readonly costDelta: number;
  /** Estimate delay days difference: with decision minus baseline decision. */
  readonly daysDelta: number;
  /** First tick of any physical frame divergence vs removing this decision (null if identical). */
  readonly firstTick: number | null;
  /** Whether the run still achieves saved=true when this single decision is reverted. */
  readonly savedWithout: boolean;
  /** True iff the actual run is saved=true and reverting this decision alone loses it. */
  readonly necessary: boolean;
  /** True iff reverting this decision alone produces an identical physical trajectory. */
  readonly physicallyNull: boolean;
  /** smokeTick(with) - smokeTick(without); null if either side never reaches box threshold. */
  readonly deltaBoxTicks: number | null;
  /** Final stage thermal dose difference: with minus without. */
  readonly deltaStageDose: number;
}

export interface LabResult {
  readonly changes: readonly DecisionChange[];
  /** Inclusion-minimal winning subsets of player's changed keys ([] when run lost). */
  readonly minimal: readonly (readonly DecisionKey[])[];
  /** Start tick of final uninterrupted contained===true interval reaching LAST_TICK (null if uncontained). */
  readonly containsTick: number | null;
  /** Zone with the smallest unused proportion of DOSE_LOST at horizon. */
  readonly weakest: Zone;
  /** Unused proportion of DOSE_LOST[weakest] at horizon (negative when lost). */
  readonly reserve: number;
}

export interface RobustnessRow {
  readonly width: number;
  readonly fit: number;
  readonly saved: boolean;
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly breach: number;
  readonly stageDose: number;
  readonly roofDose: number;
  readonly hallDose: number;
}

export interface RobustnessResult {
  readonly total: number;
  readonly saved: number;
  readonly rows: readonly RobustnessRow[];
}

const labCache = new WeakMap<Run, LabResult>();
const robCache = new WeakMap<Run, RobustnessResult>();

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function findFinalContainedStart(run: Run): number | null {
  if (!run.at(LAST_TICK).contained) return null;
  let start = LAST_TICK;
  while (start > 0 && run.at(start - 1).contained) {
    start--;
  }
  return start;
}

function computeWeakestAndReserve(run: Run): { weakest: Zone; reserve: number } {
  const end = run.at(LAST_TICK);
  let weakest: Zone = 'stage';
  let minReserve = Infinity;
  for (const z of ZONES) {
    const r = (DOSE_LOST[z] - end.zones[z].dose) / DOSE_LOST[z];
    if (r < minReserve) {
      minReserve = r;
      weakest = z;
    }
  }
  return { weakest, reserve: round6(minReserve) };
}

function isSubset(small: readonly DecisionKey[], big: readonly DecisionKey[]): boolean {
  return small.every((k) => big.includes(k));
}

function buildSubsetInput(base: Readonly<Inputs>, activeKeys: readonly DecisionKey[]): Inputs {
  return {
    work: activeKeys.includes('work') ? base.work : DEFAULT_DECISIONS.work,
    care: activeKeys.includes('care') ? base.care : DEFAULT_DECISIONS.care,
    fabric: activeKeys.includes('fabric') ? base.fabric : DEFAULT_DECISIONS.fabric,
    ...(activeKeys.includes('drape') ? {drape:base.drape}:{}),
    ...(activeKeys.includes('seating') ? {seating:base.seating}:{}),
    ...(activeKeys.includes('aisles') ? {aisles:base.aisles}:{}),
    ...(base.period?{period:base.period}:{}),
    ...(base.legacyRoof?{legacyRoof:true as const}:{}),
    ...(activeKeys.includes('store')?{store:base.store}:{}),
    ...(activeKeys.includes('water')?{water:base.water}:{}),
    ...(activeKeys.includes('attic')?{attic:base.attic}:{}),
    initialFit: base.initialFit,
    portalWidth: base.portalWidth,
    seed: base.seed,
  };
}

/**
 * Explain the player's decisions via actual counterfactual reruns, keeping
 * initialFit, portalWidth, seed, and clock strictly frozen.
 * Cached by Run identity; retains zero alternate Run objects.
 */
export function explainDecisions(run: Run): LabResult {
  const cached = labCache.get(run);
  if (cached) return cached;

  const changedKeys: DecisionKey[] = DECISION_KEYS.filter(
    (k) => run.input[k] !== DEFAULT_DECISIONS[k],
  );
  const runEndStageDose = run.at(LAST_TICK).zones.stage.dose;

  const changes: DecisionChange[] = changedKeys.map((key) => {
    const withoutInput: Inputs = {
      ...run.input,
      [key]: DEFAULT_DECISIONS[key],
    };
    const withoutRun = simulate(withoutInput);
    const cmp = compareRuns(withoutRun, run);
    const withoutStageDose = withoutRun.at(LAST_TICK).zones.stage.dose;

    // Never subtract null smokeTick as zero.
    const deltaBoxTicks =
      run.smokeTick !== null && withoutRun.smokeTick !== null
        ? run.smokeTick - withoutRun.smokeTick
        : null;

    return Object.freeze({
      key,
      costDelta: run.estimate.cost - withoutRun.estimate.cost,
      daysDelta: run.estimate.delayDays - withoutRun.estimate.delayDays,
      firstTick: cmp.firstPhysicalDivergence?.tick ?? null,
      savedWithout: withoutRun.saved,
      necessary: run.saved && !withoutRun.saved,
      physicallyNull: cmp.isPhysicallyIdentical,
      deltaBoxTicks,
      deltaStageDose: round6(runEndStageDose - withoutStageDose),
    });
  });

  // Compute all inclusion-minimal winning subsets of changedKeys ([] when run lost).
  const minimal: (readonly DecisionKey[])[] = [];
  if (run.saved) {
    const n = changedKeys.length;
    const allSubsets: DecisionKey[][] = [];
    for (let mask = 0; mask < (1 << n); mask++) {
      const sub: DecisionKey[] = [];
      for (let i = 0; i < n; i++) {
        if ((mask & (1 << i)) !== 0) sub.push(changedKeys[i]!);
      }
      allSubsets.push(sub);
    }
    allSubsets.sort((a, b) => a.length - b.length);

    for (const sub of allSubsets) {
      if (minimal.some((win) => isSubset(win, sub))) continue;
      const wins =
        sub.length === n
          ? run.saved
          : simulate(buildSubsetInput(run.input, sub)).saved;
      if (wins) {
        minimal.push(Object.freeze(sub));
      }
    }
  }

  const { weakest, reserve } = computeWeakestAndReserve(run);
  const result: LabResult = Object.freeze({
    changes: Object.freeze(changes),
    minimal: Object.freeze(minimal),
    containsTick: findFinalContainedStart(run),
    weakest,
    reserve,
  });

  labCache.set(run, result);
  return result;
}

/** Deduplicated sorted fit offsets clamped to [0, 1], avoiding edge duplicates. */
export function robustnessFitSamples(initialFit: number): readonly number[] {
  const seen = new Set<number>();
  for (const d of FIT_DELTAS) {
    seen.add(clampUnit(initialFit + d));
  }
  return Array.from(seen).sort((a, b) => a - b);
}

/**
 * Evaluate robustness across widths [12.0, 12.6, 13.2] m and clamped
 * initialFit offsets [-0.08, 0, +0.08] with fixed seed. Not a forecast or probability.
 * Cached by Run identity; retains zero alternate Run objects.
 */
export function robustness(run: Run): RobustnessResult {
  const cached = robCache.get(run);
  if (cached) return cached;

  const fits = robustnessFitSamples(run.input.initialFit);
  const rows: RobustnessRow[] = [];
  let savedCount = 0;

  for (const fit of fits) {
    for (const width of PORTAL_WIDTH_SAMPLES) {
      const alt = simulate({
        ...run.input,
        initialFit: fit,
        portalWidth: width,
      });
      const end = alt.at(LAST_TICK);
      const inst = instrument(alt, LAST_TICK);
      if (alt.saved) savedCount++;
      rows.push(
        Object.freeze({
          width,
          fit,
          saved: alt.saved,
          markTick: alt.markTick,
          smokeTick: alt.smokeTick,
          breach: round6(inst.breach),
          stageDose: round6(end.zones.stage.dose),
          roofDose: round6(end.zones.roof.dose),
          hallDose: round6(end.zones.hall.dose),
        }),
      );
    }
  }

  const result: RobustnessResult = Object.freeze({
    total: rows.length,
    saved: savedCount,
    rows: Object.freeze(rows),
  });
  robCache.set(run, result);
  return result;
}

/**
 * Compact deterministic parameter sweep for P2 (src/engineering/sweep.ts).
 * Uses the existing P1 `simulate()` engine without any modification.
 * Maps:
 *  1. Complete 3 × 3 × 2 decision grid (18 runs at BASELINE)
 *  2. Fit × portal-width jam & prediction boundary grid
 *  3. Seed uncertainty sweep on 5 key scenarios
 */
import {
  BASELINE,
  LAST_TICK,
  VERSION,
  type Care,
  type Damage,
  type Fabric,
  type Work,
  type Zone,
} from '../contracts/index';
import { BOX_SMOKE_THRESHOLD, JAM_FREE_FIT, simulate } from '../sim/index';
import { evaluatePrediction, type PredictionOutcome } from './prediction';
import { PORTAL_WIDTH_SAMPLES } from './sensitivity';

export const SWEEP_WORKS: readonly Work[] = Object.freeze(['accept', 'hire', 'delay']);
export const SWEEP_CARES: readonly Care[] = Object.freeze(['neglect', 'inspect', 'repair']);
export const SWEEP_FABRICS: readonly Fabric[] = Object.freeze(['ordinary', 'treated']);
export const SWEEP_FITS: readonly number[] = Object.freeze([0.5, 2 / 3, 0.85, 0.92, 0.95, 1.0]);
export const SWEEP_SEEDS: readonly number[] = Object.freeze([1821, 1855, 1873, 1900, 2026]);

export interface DecisionSweepRow {
  readonly work: Work;
  readonly care: Care;
  readonly fabric: Fabric;
  readonly cost: number;
  readonly delayDays: number;
  readonly finalFit: number;
  readonly jammed: boolean;
  readonly contained: boolean;
  readonly saved: boolean;
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly predictionOutcome: PredictionOutcome;
  readonly finalDamage: Readonly<Record<Zone, Damage>>;
  readonly finalGapM: number;
}

export interface BoundarySweepRow {
  readonly initialFit: number;
  readonly portalWidth: number;
  readonly fabric: Fabric;
  readonly jammed: boolean;
  readonly contained: boolean;
  readonly saved: boolean;
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly predictionOutcome: PredictionOutcome;
}

export interface SeedUncertaintyRow {
  readonly scenario: string;
  readonly seeds: readonly number[];
  readonly markTickRange: readonly [number | null, number | null];
  readonly smokeTickRange: readonly [number | null, number | null];
  readonly hallDoseRange: readonly [number, number];
  readonly savedInvariant: boolean;
  readonly damageInvariant: boolean;
  readonly outcomeInvariant: boolean;
}

export interface ParameterSweepResult {
  readonly contractVersion: typeof VERSION;
  readonly milestone: 'P2';
  readonly thresholds: {
    readonly jamFreeFit: number;
    readonly boxSmokeThreshold: number;
    readonly portalWidthsM: readonly number[];
  };
  readonly decisionGrid: readonly DecisionSweepRow[];
  readonly decisionSummary: {
    readonly totalRuns: number;
    readonly savedCount: number;
    readonly savedCombos: readonly string[];
    readonly partialHallRepairableCount: number;
    readonly allLostCount: number;
    readonly hireDelayEquivalencePairs: number;
    readonly hireDelayAllPhysicallyEquivalent: boolean;
  };
  readonly boundaryGrid: readonly BoundarySweepRow[];
  readonly seedUncertainty: readonly SeedUncertaintyRow[];
  readonly disclaimer: string;
}

function r4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

function minMaxTick(values: readonly (number | null)[]): readonly [number | null, number | null] {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return [null, null];
  return [Math.min(...nums), Math.max(...nums)];
}

/** Run the compact P2 parameter sweep over the unchanged P1 engine. */
export function runParameterSweep(): ParameterSweepResult {
  const decisionGrid: DecisionSweepRow[] = [];
  const hireByKey = new Map<string, ReturnType<typeof simulate>>();
  const delayByKey = new Map<string, ReturnType<typeof simulate>>();

  let savedCount = 0;
  let partialHallRepairableCount = 0;
  let allLostCount = 0;
  const savedCombos: string[] = [];

  for (const work of SWEEP_WORKS) {
    for (const care of SWEEP_CARES) {
      for (const fabric of SWEEP_FABRICS) {
        const run = simulate({ ...BASELINE, work, care, fabric });
        const f = run.at(LAST_TICK);
        const pred = evaluatePrediction(run);
        const row: DecisionSweepRow = Object.freeze({
          work,
          care,
          fabric,
          cost: run.estimate.cost,
          delayDays: run.estimate.delayDays,
          finalFit: r4(run.estimate.finalFit),
          jammed: f.jammed,
          contained: f.contained,
          saved: run.saved,
          markTick: run.markTick,
          smokeTick: run.smokeTick,
          predictionOutcome: pred.outcome,
          finalDamage: Object.freeze({
            stage: f.zones.stage.damage,
            hall: f.zones.hall.damage,
            roof: f.zones.roof.damage,
          }),
          finalGapM: r4(f.gapM),
        });
        decisionGrid.push(row);

        if (run.saved) {
          savedCount++;
          savedCombos.push(`${work}+${care}+${fabric}`);
        } else if (f.zones.hall.damage === 'repairable') {
          partialHallRepairableCount++;
        } else if (
          f.zones.stage.damage === 'lost' &&
          f.zones.hall.damage === 'lost' &&
          f.zones.roof.damage === 'lost'
        ) {
          allLostCount++;
        }

        const key = `${care}+${fabric}`;
        if (work === 'hire') hireByKey.set(key, run);
        if (work === 'delay') delayByKey.set(key, run);
      }
    }
  }

  let hireDelayEquivalencePairs = 0;
  let hireDelayAllPhysicallyEquivalent = true;
  for (const [key, hRun] of hireByKey.entries()) {
    const dRun = delayByKey.get(key);
    if (!dRun) continue;
    hireDelayEquivalencePairs++;
    const hf = hRun.at(LAST_TICK);
    const df = dRun.at(LAST_TICK);
    const same =
      hRun.markTick === dRun.markTick &&
      hRun.smokeTick === dRun.smokeTick &&
      hRun.saved === dRun.saved &&
      hf.closure === df.closure &&
      hf.jammed === df.jammed &&
      hf.contained === df.contained &&
      hf.zones.hall.dose === df.zones.hall.dose;
    if (!same) hireDelayAllPhysicallyEquivalent = false;
  }

  const boundaryGrid: BoundarySweepRow[] = [];
  for (const initialFit of SWEEP_FITS) {
    for (const portalWidth of PORTAL_WIDTH_SAMPLES) {
      const fabrics: readonly Fabric[] = initialFit === 1.0 ? ['ordinary', 'treated'] : ['ordinary'];
      for (const fabric of fabrics) {
        const run = simulate({
          ...BASELINE,
          work: 'accept',
          care: 'repair',
          fabric,
          initialFit,
          portalWidth,
        });
        const f = run.at(LAST_TICK);
        boundaryGrid.push(
          Object.freeze({
            initialFit: r4(initialFit),
            portalWidth,
            fabric,
            jammed: f.jammed,
            contained: f.contained,
            saved: run.saved,
            markTick: run.markTick,
            smokeTick: run.smokeTick,
            predictionOutcome: evaluatePrediction(run).outcome,
          }),
        );
      }
    }
  }

  const seedTargets = [
    { scenario: 'original', input: { ...BASELINE } },
    { scenario: 'extra', input: { ...BASELINE, work: 'hire' as const } },
    {
      scenario: 'repairedOrdinary',
      input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'ordinary' as const },
    },
    {
      scenario: 'preservedHire',
      input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'treated' as const },
    },
    {
      scenario: 'tieCase',
      input: { ...BASELINE, work: 'accept' as const, care: 'repair' as const, fabric: 'ordinary' as const, initialFit: 0.95 },
    },
  ] as const;

  const seedUncertainty: SeedUncertaintyRow[] = seedTargets.map(({ scenario, input }) => {
    const runs = SWEEP_SEEDS.map((seed) => simulate({ ...input, seed }));
    const marks = runs.map((r) => r.markTick);
    const smokes = runs.map((r) => r.smokeTick);
    const doses = runs.map((r) => r.at(LAST_TICK).zones.hall.dose);
    const first = runs[0]!;
    const firstEnd = first.at(LAST_TICK);
    const firstOut = evaluatePrediction(first).outcome;

    return Object.freeze({
      scenario,
      seeds: SWEEP_SEEDS,
      markTickRange: minMaxTick(marks),
      smokeTickRange: minMaxTick(smokes),
      hallDoseRange: Object.freeze([r4(Math.min(...doses)), r4(Math.max(...doses))]) as readonly [number, number],
      savedInvariant: runs.every((r) => r.saved === first.saved),
      damageInvariant: runs.every((r) => {
        const e = r.at(LAST_TICK);
        return (
          e.zones.stage.damage === firstEnd.zones.stage.damage &&
          e.zones.hall.damage === firstEnd.zones.hall.damage &&
          e.zones.roof.damage === firstEnd.zones.roof.damage
        );
      }),
      outcomeInvariant: runs.every((r) => evaluatePrediction(r).outcome === firstOut),
    });
  });

  return {
    contractVersion: VERSION,
    milestone: 'P2',
    thresholds: {
      jamFreeFit: JAM_FREE_FIT,
      boxSmokeThreshold: BOX_SMOKE_THRESHOLD,
      portalWidthsM: [...PORTAL_WIDTH_SAMPLES],
    },
    decisionGrid,
    decisionSummary: {
      totalRuns: decisionGrid.length,
      savedCount,
      savedCombos,
      partialHallRepairableCount,
      allLostCount,
      hireDelayEquivalencePairs,
      hireDelayAllPhysicallyEquivalent,
    },
    boundaryGrid,
    seedUncertainty,
    disclaimer:
      'Sweeps run strictly against unchanged P1 engine. Values are illustrative approximations for a game, not real fire-safety predictions or recommendations.',
  };
}

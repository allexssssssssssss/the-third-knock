/**
 * Representative scenarios and compact machine-readable fixture builder for P1.
 * Includes all 6 contract fixtures from src/contracts/fixtures.ts plus paired
 * preservation, partial-result, unreachable-time, and exact-tie cases.
 */
import { BASELINE, VERSION, type Inputs } from '../contracts/index';
import { scenarios as CONTRACT_SCENARIOS } from '../contracts/fixtures';
import { BOX_SMOKE_THRESHOLD, JAM_FREE_FIT, MASS_BALANCE_TOLERANCE, simulate } from '../sim/index';
import { compareRuns } from './compare';
import { evaluatePrediction } from './prediction';
import { PORTAL_WIDTH_SAMPLES, summarizeSensitivity } from './sensitivity';
import { sampleTrace } from './trace';

export const REPRESENTATIVE_SCENARIOS: Readonly<Record<string, Inputs>> = Object.freeze({
  original: Object.freeze({ ...CONTRACT_SCENARIOS.original! }),
  extra: Object.freeze({ ...CONTRACT_SCENARIOS.extra! }),
  delayed: Object.freeze({ ...CONTRACT_SCENARIOS.delayed! }),
  complete: Object.freeze({ ...CONTRACT_SCENARIOS.complete! }),
  redundant: Object.freeze({ ...CONTRACT_SCENARIOS.redundant! }),
  intermediate: Object.freeze({ ...CONTRACT_SCENARIOS.intermediate! }),
  neglected: Object.freeze({ ...BASELINE, care: 'neglect' }),
  repairedOrdinary: Object.freeze({
    ...BASELINE,
    work: 'hire',
    care: 'repair',
    fabric: 'ordinary',
  }),
  preservedHire: Object.freeze({
    ...BASELINE,
    work: 'hire',
    care: 'repair',
    fabric: 'treated',
  }),
  preservedDelay: Object.freeze({
    ...BASELINE,
    work: 'delay',
    care: 'repair',
    fabric: 'treated',
  }),
  tieCase: Object.freeze({
    ...BASELINE,
    work: 'accept',
    care: 'repair',
    fabric: 'ordinary',
    initialFit: 0.95,
  }),
  smokeBeforeMark: Object.freeze({
    ...BASELINE,
    work: 'accept',
    care: 'repair',
    fabric: 'ordinary',
    initialFit: 0.95,
    portalWidth: 13.2,
  }),
});

const CHECKPOINT_TICKS = [0, 300, 600, 900, 1200, 1800] as const;

function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

/** Build a compact JSON-serializable P1 fixture payload (< 50 KB). */
export function buildRepresentativeFixture() {
  const runs = Object.fromEntries(
    Object.entries(REPRESENTATIVE_SCENARIOS).map(([name, input]) => [name, simulate(input)]),
  );

  const scenarioSummaries = Object.fromEntries(
    Object.entries(runs).map(([name, run]) => {
      const trace = sampleTrace(run, { stepTicks: 600, includeEventTicks: false });
      const prediction = evaluatePrediction(run);
      const checkpoints = CHECKPOINT_TICKS.map((t) => {
        const f = run.at(t);
        return {
          tick: f.tick,
          closure: round4(f.closure),
          gapM: round4(f.gapM),
          openM2: round4(f.openM2),
          jammed: f.jammed,
          contained: f.contained,
          smoke: {
            stage: round4(f.zones.stage.smoke),
            hall: round4(f.zones.hall.smoke),
            roof: round4(f.zones.roof.smoke),
          },
          heat: {
            stage: round4(f.zones.stage.heat),
            hall: round4(f.zones.hall.heat),
            roof: round4(f.zones.roof.heat),
          },
          dose: {
            stage: round4(f.zones.stage.dose),
            hall: round4(f.zones.hall.dose),
            roof: round4(f.zones.roof.dose),
          },
          damage: {
            stage: f.zones.stage.damage,
            hall: f.zones.hall.damage,
            roof: f.zones.roof.damage,
          },
        };
      });

      return [
        name,
        {
          input: run.input,
          estimate: run.estimate,
          markTick: run.markTick,
          smokeTick: run.smokeTick,
          saved: run.saved,
          predictionOutcome: prediction.outcome,
          deltaTicks: prediction.deltaTicks,
          maxMassBalanceError: Number(trace.maxMassBalanceError.toExponential(3)),
          events: run.events.map((e) => ({ tick: e.tick, kind: e.kind, zone: e.zone })),
          checkpoints,
        },
      ];
    }),
  );

  const pairedComparisons = {
    completeVsRedundant: compareRuns(runs.complete!, runs.redundant!),
    extraVsDelayed: compareRuns(runs.extra!, runs.delayed!),
    originalVsExtra: compareRuns(runs.original!, runs.extra!),
    repairedOrdinaryVsPreservedHire: compareRuns(runs.repairedOrdinary!, runs.preservedHire!),
    preservedHireVsPreservedDelay: compareRuns(runs.preservedHire!, runs.preservedDelay!),
  };

  const sensitivity = {
    original: summarizeSensitivity(REPRESENTATIVE_SCENARIOS.original!, PORTAL_WIDTH_SAMPLES),
    extra: summarizeSensitivity(REPRESENTATIVE_SCENARIOS.extra!, PORTAL_WIDTH_SAMPLES),
    preservedHire: summarizeSensitivity(
      REPRESENTATIVE_SCENARIOS.preservedHire!,
      PORTAL_WIDTH_SAMPLES,
    ),
    tieCase: summarizeSensitivity(REPRESENTATIVE_SCENARIOS.tieCase!, PORTAL_WIDTH_SAMPLES),
  };

  return {
    contractVersion: VERSION,
    milestone: 'P1',
    author: 'Antigravity engineering contributor',
    modelThresholds: {
      boxSmokeThreshold: BOX_SMOKE_THRESHOLD,
      jamFreeFit: JAM_FREE_FIT,
      massBalanceTolerance: MASS_BALANCE_TOLERANCE,
      portalWidthSamplesM: [...PORTAL_WIDTH_SAMPLES],
    },
    disclaimer:
      'Illustrative dimensionless game model only. Numbers are approximations, not historical survey precision or real fire-safety recommendations.',
    scenarios: scenarioSummaries,
    pairedComparisons,
    sensitivity,
  };
}

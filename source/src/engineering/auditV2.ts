/**
 * P4 Audit v2 (src/engineering/auditV2.ts).
 *
 * Documents the exact reachable-space and containment-timing delta produced
 * by adopting the conservative P4 containment rule (qFire <= 0.05 sustained for
 * >= 2 model seconds, invented fictional game thresholds) without altering P1
 * raw dynamics, balance, or readout. Keeps P3.audit.json intact as history.
 */
import { BASELINE, LAST_TICK, VERSION, type Care, type Fabric, type Work } from '../contracts/index';
import {
  CONTAIN_FIRE_THRESHOLD,
  CONTAIN_MAX_HALL_HEAT,
  CONTAIN_MAX_ROOF_HEAT,
  CONTAIN_MIN_TICK,
  CONTAIN_SUSTAIN_SECONDS,
  CONTAIN_SUSTAIN_TICKS,
  FPS,
  simulate,
} from '../sim/index';
import { instrument } from './instrument';
import { PORTAL_WIDTH_SAMPLES } from './sensitivity';

const WORKS: readonly Work[] = ['accept', 'hire', 'delay'];
const CARES: readonly Care[] = ['neglect', 'inspect', 'repair'];
const FABRICS: readonly Fabric[] = ['ordinary', 'treated'];
const INITIAL_FITS: readonly number[] = [0.5, 2 / 3, 1.0];
const COINS_BUDGET = 65;

export interface SavedCaseResidual {
  readonly initialFit: number;
  readonly portalWidth: number;
  readonly work: Work;
  readonly care: Care;
  readonly fabric: Fabric;
  readonly cost: number;
  readonly delayDays: number;
  readonly containTick: number | null;
  readonly residualGapM: number;
  readonly residualEffectiveM2: number;
  readonly endFire: number;
}

export interface IntegrityAuditV2Result {
  readonly contractVersion: typeof VERSION;
  readonly milestone: 'P4';
  readonly rule: {
    readonly inventedThresholds: true;
    readonly minTick: number;
    readonly fireMax: number;
    readonly sustainSeconds: number;
    readonly sustainTicks: number;
    readonly hallHeatMax: number;
    readonly roofHeatMax: number;
    readonly zeroEffectiveGapRequired: false;
  };
  readonly deltaVsP3: {
    readonly p3SavedTotal: number;
    readonly p4SavedTotal: number;
    readonly p3SavedAffordable: number;
    readonly p4SavedAffordable: number;
    readonly p3PersistentGapSaves: number;
    readonly p4PersistentGapSaves: number;
    readonly p3DefaultSavedCount: number;
    readonly p4DefaultSavedCount: number;
    readonly p3PreservedContainTick: number;
    readonly p4PreservedContainTick: number | null;
    readonly p4PreservedContainSec: number | null;
  };
  readonly defaultWidthSpace: {
    readonly total: number;
    readonly savedAffordableExists: boolean;
    readonly savedCombos: readonly string[];
  };
  readonly savedCases: readonly SavedCaseResidual[];
  readonly formerGapExample: Readonly<{
    work: Work;
    care: Care;
    fabric: Fabric;
    cost: number;
    gapM: number;
    endFire: number;
    contained: boolean;
    saved: boolean;
  }>;
  readonly externalTestDependencies: readonly string[];
  readonly disclaimer: string;
}

function r4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

/** Run the P4 v2 audit documenting the conservative containment rule delta. */
export function runIntegrityAuditV2(): IntegrityAuditV2Result {
  let p4SavedTotal = 0;
  let p4SavedAffordable = 0;
  let p4PersistentGapSaves = 0;
  const savedCases: SavedCaseResidual[] = [];
  const defaultSavedCombos: string[] = [];

  for (const initialFit of INITIAL_FITS) {
    for (const portalWidth of PORTAL_WIDTH_SAMPLES) {
      for (const work of WORKS) {
        for (const care of CARES) {
          for (const fabric of FABRICS) {
            const run = simulate({ ...BASELINE, work, care, fabric, initialFit, portalWidth });
            const end = run.at(LAST_TICK);
            const inst = instrument(run, LAST_TICK);
            if (!run.saved) continue;

            p4SavedTotal++;
            if (run.estimate.cost <= COINS_BUDGET) p4SavedAffordable++;
            if (end.gapM > 0.05) p4PersistentGapSaves++;

            const cEv = run.events.find((e) => e.kind === 'contain');
            savedCases.push({
              initialFit: r4(initialFit),
              portalWidth,
              work,
              care,
              fabric,
              cost: run.estimate.cost,
              delayDays: run.estimate.delayDays,
              containTick: cEv?.tick ?? null,
              residualGapM: r4(end.gapM),
              residualEffectiveM2: r4(inst.effectiveM2),
              endFire: r4(inst.fire),
            });

            if (Math.abs(initialFit - 2 / 3) < 1e-6 && portalWidth === 12.6) {
              defaultSavedCombos.push(`${work}+${care}+${fabric}`);
            }
          }
        }
      }
    }
  }

  const gapRun = simulate({ ...BASELINE, work: 'hire', care: 'inspect', fabric: 'treated' });
  const gapEnd = gapRun.at(LAST_TICK);
  const gapInst = instrument(gapRun, LAST_TICK);

  const presRun = simulate({ ...BASELINE, work: 'hire', care: 'repair', fabric: 'treated' });
  const presContain = presRun.events.find((e) => e.kind === 'contain')?.tick ?? null;

  return {
    contractVersion: VERSION,
    milestone: 'P4',
    rule: {
      inventedThresholds: true,
      minTick: CONTAIN_MIN_TICK,
      fireMax: CONTAIN_FIRE_THRESHOLD,
      sustainSeconds: CONTAIN_SUSTAIN_SECONDS,
      sustainTicks: CONTAIN_SUSTAIN_TICKS,
      hallHeatMax: CONTAIN_MAX_HALL_HEAT,
      roofHeatMax: CONTAIN_MAX_ROOF_HEAT,
      zeroEffectiveGapRequired: false,
    },
    deltaVsP3: {
      p3SavedTotal: 30,
      p4SavedTotal,
      p3SavedAffordable: 24,
      p4SavedAffordable,
      p3PersistentGapSaves: 15,
      p4PersistentGapSaves,
      p3DefaultSavedCount: 4,
      p4DefaultSavedCount: defaultSavedCombos.length,
      p3PreservedContainTick: 512,
      p4PreservedContainTick: presContain,
      p4PreservedContainSec: presContain === null ? null : r4(presContain / FPS),
    },
    defaultWidthSpace: {
      total: 18,
      savedAffordableExists: savedCases.some(
        (c) =>
          Math.abs(c.initialFit - r4(2 / 3)) < 1e-3 &&
          c.portalWidth === 12.6 &&
          c.cost <= COINS_BUDGET,
      ),
      savedCombos: defaultSavedCombos,
    },
    savedCases,
    formerGapExample: {
      work: 'hire',
      care: 'inspect',
      fabric: 'treated',
      cost: gapRun.estimate.cost,
      gapM: r4(gapEnd.gapM),
      endFire: r4(gapInst.fire),
      contained: gapEnd.contained,
      saved: gapRun.saved,
    },
    externalTestDependencies: [
      'tests/e2e/integration.test.ts (uses Experiment, simulate, createTheatre, impulse; expects delay+repair+treated to be saved)',
      'tests/e2e/interface.test.ts (coordinate anchors, clock, and fixture controls)',
      'tests/e2e/score.test.ts (director score timing only; independent of src/sim)',
    ],
    disclaimer:
      'Dimensionless fictional game model. Thresholds (qFire <= 0.05 sustained >= 2 s) are invented game rules, not safety advice or probabilities.',
  };
}

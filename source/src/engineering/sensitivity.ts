/**
 * Portal-width sensitivity summary at the three historical reference widths:
 * 12.0 m (Landormy), 12.6 m (Lasalle, default), and 13.2 m (Moynet).
 *
 * These are alternative numeric assumptions without claim to survey precision
 * of the 1873 Salle Le Peletier condition.
 */
import { LAST_TICK, VERSION, type Damage, type Inputs, type Zone } from '../contracts/index';
import { BOX_SMOKE_THRESHOLD, simulate } from '../sim/index';
import { evaluatePrediction, type PredictionOutcome } from './prediction';

export const PORTAL_WIDTH_SAMPLES = Object.freeze([12.0, 12.6, 13.2] as const);

export interface WidthSensitivityRow {
  readonly portalWidth: number;
  readonly finalClosure: number;
  readonly finalGapM: number;
  readonly finalOpenM2: number;
  readonly jammed: boolean;
  readonly contained: boolean;
  readonly saved: boolean;
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly predictionOutcome: PredictionOutcome;
  readonly finalDamage: Readonly<Record<Zone, Damage>>;
  readonly finalDose: Readonly<Record<Zone, number>>;
}

export interface SensitivitySummary {
  readonly contractVersion: typeof VERSION;
  readonly baseInput: Readonly<Inputs>;
  readonly widths: readonly number[];
  readonly assumptions: readonly string[];
  readonly rows: readonly WidthSensitivityRow[];
  readonly invariance: {
    readonly savedInvariant: boolean;
    readonly containedInvariant: boolean;
    readonly jammedInvariant: boolean;
    readonly outcomeInvariant: boolean;
    readonly damageInvariant: boolean;
  };
}

function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

/**
 * Evaluate a base input across portal widths (default: [12.0, 12.6, 13.2] m)
 * and summarize both numeric rows and qualitative invariance.
 */
export function summarizeSensitivity(
  baseInput: Readonly<Inputs>,
  widths: readonly number[] = PORTAL_WIDTH_SAMPLES,
): SensitivitySummary {
  const rows: WidthSensitivityRow[] = widths.map((portalWidth) => {
    const run = simulate({ ...baseInput, portalWidth });
    const f = run.at(LAST_TICK);
    const pred = evaluatePrediction(run);
    return Object.freeze({
      portalWidth,
      finalClosure: round4(f.closure),
      finalGapM: round4(f.gapM),
      finalOpenM2: round4(f.openM2),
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
      finalDose: Object.freeze({
        stage: round4(f.zones.stage.dose),
        hall: round4(f.zones.hall.dose),
        roof: round4(f.zones.roof.dose),
      }),
    });
  });

  const first = rows[0];
  const savedInvariant = first ? rows.every((r) => r.saved === first.saved) : true;
  const containedInvariant = first ? rows.every((r) => r.contained === first.contained) : true;
  const jammedInvariant = first ? rows.every((r) => r.jammed === first.jammed) : true;
  const outcomeInvariant = first
    ? rows.every((r) => r.predictionOutcome === first.predictionOutcome)
    : true;
  const damageInvariant = first
    ? rows.every(
        (r) =>
          r.finalDamage.stage === first.finalDamage.stage &&
          r.finalDamage.hall === first.finalDamage.hall &&
          r.finalDamage.roof === first.finalDamage.roof,
      )
    : true;

  return Object.freeze({
    contractVersion: VERSION,
    baseInput: Object.freeze({ ...baseInput }),
    widths: Object.freeze([...widths]),
    assumptions: Object.freeze([
      '12.0 m (Paul Landormy), 12.6 m (Albert de Lasalle p.238, default geometry), and 13.2 m (Georges Moynet p.195) are alternative numeric assumptions, not a survey of the 1873 room.',
      'All compartment smoke, heat, and dose values are dimensionless illustrative quantities for a game — no real fire-safety or intervention claims.',
      `Box smoke detection uses disclosed threshold BOX_SMOKE_THRESHOLD=${BOX_SMOKE_THRESHOLD} at SITE.boxProbe.`,
      'Portal height stays fixed at SITE.portalHeight=13.8 m across width sweeps.',
      'Prediction, camera, render resolution, particles, and audio are never simulation inputs.',
    ]),
    rows: Object.freeze(rows),
    invariance: Object.freeze({
      savedInvariant,
      containedInvariant,
      jammedInvariant,
      outcomeInvariant,
      damageInvariant,
    }),
  });
}

/**
 * Prediction comparison helper: compares markTick (edge crossing SITE.chalk[1])
 * against smokeTick (first tracer detection above BOX_SMOKE_THRESHOLD at
 * SITE.boxProbe).
 */
import type { Run } from '../contracts/index';
import { BOX_SMOKE_THRESHOLD, FPS } from '../sim/index';

export type PredictionOutcome = 'mark-first' | 'smoke-first' | 'tie' | 'neither';

export interface PredictionSummary {
  readonly outcome: PredictionOutcome;
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly markSeconds: number | null;
  readonly smokeSeconds: number | null;
  /** markTick - smokeTick when both exist; negative means mark preceded smoke. */
  readonly deltaTicks: number | null;
  readonly boxSmokeThreshold: number;
  readonly explanation: string;
}

function toSeconds(tick: number | null): number | null {
  return tick === null ? null : Number((tick / FPS).toFixed(3));
}

/** Evaluate whether the chalk mark or box smoke occurred first for a Run. */
export function evaluatePrediction(run: Run): PredictionSummary {
  const { markTick, smokeTick } = run;

  let outcome: PredictionOutcome;
  let deltaTicks: number | null = null;
  let explanation: string;

  if (markTick === null && smokeTick === null) {
    outcome = 'neither';
    explanation =
      `Neither mark y=0.55 m nor box smoke threshold (${BOX_SMOKE_THRESHOLD}) was reached within the 60 s window.`;
  } else if (markTick !== null && smokeTick === null) {
    outcome = 'mark-first';
    explanation =
      `Edge crossed mark at tick ${markTick} (${toSeconds(markTick)} s); box probe never reached ${BOX_SMOKE_THRESHOLD}.`;
  } else if (markTick === null && smokeTick !== null) {
    outcome = 'smoke-first';
    explanation =
      `Box probe reached ${BOX_SMOKE_THRESHOLD} at tick ${smokeTick} (${toSeconds(smokeTick)} s); barrier never crossed the mark.`;
  } else {
    deltaTicks = markTick! - smokeTick!;
    if (deltaTicks < 0) {
      outcome = 'mark-first';
      explanation =
        `Edge crossed mark at tick ${markTick} (${Math.abs(deltaTicks)} ticks before box smoke at ${smokeTick}).`;
    } else if (deltaTicks > 0) {
      outcome = 'smoke-first';
      explanation =
        `Box smoke reached ${BOX_SMOKE_THRESHOLD} at tick ${smokeTick} (${deltaTicks} ticks before mark at ${markTick}).`;
    } else {
      outcome = 'tie';
      explanation =
        `Exact tie: edge crossed mark and box probe reached ${BOX_SMOKE_THRESHOLD} at tick ${markTick} (${toSeconds(markTick)} s).`;
    }
  }

  return Object.freeze({
    outcome,
    markTick,
    smokeTick,
    markSeconds: toSeconds(markTick),
    smokeSeconds: toSeconds(smokeTick),
    deltaTicks,
    boxSmokeThreshold: BOX_SMOKE_THRESHOLD,
    explanation,
  });
}

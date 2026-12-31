/**
 * Estimate and normalized fit/wear model.
 * Links: work decision -> builtFit -> care/inspection wear -> finalFit.
 *
 * Economy is strictly abstract (coins and schedule days after 16 August).
 * Hiring always incurs a fixed mobilization cost even when initialFit = 1,
 * producing an intentional cost-only null result when the barrier is already
 * complete. Postponement ('delay') substitutes schedule days for labour coins.
 */
import {protectionCost} from '../contracts/night';
import {refitCost} from '../contracts/room';
import type { Estimate, Inputs } from '../contracts/index';
import {
  CARE_COST,
  CARE_WEAR,
  DELAY_BASE_DAYS,
  DELAY_EFFORT_DAYS,
  FABRIC_COST,
  HIRE_EFFORT_COST,
  HIRE_MOBILIZATION_COST,
  JAM_FREE_FIT,
  WORK_FIT_GAIN,
} from './constants';

/**
 * Clamp to [0, 1], map non-finite values to 0, snap within 1e-12 of endpoints,
 * and quantize to 1e-9 so algebraically equal fit paths (e.g. 2/3 + 1/3 - 0.08
 * vs 0.92 - 0) produce bit-identical floats.
 */
export function clampUnit(x: number): number {
  if (!Number.isFinite(x)) return 0;
  let v = x;
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  if (v < 1e-12) return 0;
  if (1 - v < 1e-12) return 1;
  return Math.round(v * 1e9) / 1e9;
}

/** Compute abstract estimate and normalized build/final fit for an input. */
export function computeEstimate(input: Readonly<Inputs>): Estimate {
  const initialFit = clampUnit(input.initialFit);

  let rawGain = 0;
  let workCost = 0;
  let delayDays = 0;

  if (input.work === 'hire') {
    rawGain = WORK_FIT_GAIN;
    const effectiveGain = Math.min(1 - initialFit, rawGain);
    // Finite mobilization fee is charged even when effectiveGain === 0.
    workCost = HIRE_MOBILIZATION_COST + Math.round(HIRE_EFFORT_COST * effectiveGain);
  } else if (input.work === 'delay') {
    rawGain = WORK_FIT_GAIN;
    const effectiveGain = Math.min(1 - initialFit, rawGain);
    // Postponement trades schedule days for labour cost.
    delayDays = DELAY_BASE_DAYS + Math.round(DELAY_EFFORT_DAYS * effectiveGain);
  }

  const builtFit = clampUnit(initialFit + rawGain);
  const wear = CARE_WEAR[input.care];
  const finalFit = clampUnit(builtFit - wear);

  const cost = workCost + CARE_COST[input.care] + FABRIC_COST[input.fabric] + refitCost(input)+protectionCost(input);

  return Object.freeze({
    cost,
    delayDays,
    builtFit,
    finalFit,
  });
}

export interface EstimateModelDoc {
  readonly currencyUnit: string;
  readonly timeUnit: string;
  readonly fitScale: string;
  readonly workFitGain: number;
  readonly hireMobilizationCost: number;
  readonly hireEffortCost: number;
  readonly delayBaseDays: number;
  readonly delayEffortDays: number;
  readonly careWear: Readonly<Record<string, number>>;
  readonly careCost: Readonly<Record<string, number>>;
  readonly fabricCost: Readonly<Record<string, number>>;
  readonly jamFreeFit: number;
  readonly note: string;
}

/** Plain metadata explaining normalized wear and the abstract economy. */
export function describeEstimateModel(): EstimateModelDoc {
  return Object.freeze({
    currencyUnit: 'abstract coins (game economy, not historical francs)',
    timeUnit: 'abstract days after 16 August (game schedule)',
    fitScale: 'normalized [0..1] mechanical fit; visible defect = 1 - finalFit',
    workFitGain: WORK_FIT_GAIN,
    hireMobilizationCost: HIRE_MOBILIZATION_COST,
    hireEffortCost: HIRE_EFFORT_COST,
    delayBaseDays: DELAY_BASE_DAYS,
    delayEffortDays: DELAY_EFFORT_DAYS,
    careWear: CARE_WEAR,
    careCost: CARE_COST,
    fabricCost: FABRIC_COST,
    jamFreeFit: JAM_FREE_FIT,
    note:
      'Physics receives finalFit, fabric, portalWidth, seed and relative material loads. ' +
      'Hiring always charges HIRE_MOBILIZATION_COST even if initialFit = 1, ' +
      'so redundant hiring yields a pure cost-only null physical result.',
  });
}

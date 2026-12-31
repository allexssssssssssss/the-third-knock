/**
 * Side-by-side comparison of two simulation runs.
 * Reports:
 *  - estimate deltas and cost-only null result detection
 *  - first physical divergence (continuous/boolean frame state difference)
 *  - first material consequence (damage tier, milestone event, or final saved)
 *  - milestone summary and prediction outcomes
 */
import {
  LAST_TICK,
  ZONES,
  type Damage,
  type EventName,
  type Frame,
  type Run,
  type Zone,
} from '../contracts/index';
import { evaluatePrediction, type PredictionSummary } from './prediction';

export interface DivergencePoint {
  readonly tick: number;
  readonly metric: string;
  readonly baseValue: number | boolean | string;
  readonly altValue: number | boolean | string;
  readonly delta: number | null;
  readonly explanation: string;
}

export interface EstimateDelta {
  readonly cost: number;
  readonly delayDays: number;
  readonly builtFit: number;
  readonly finalFit: number;
}

export interface MilestoneSummary {
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly jamTick: number | null;
  readonly containTick: number | null;
  readonly saved: boolean;
  readonly finalDamage: Readonly<Record<Zone, Damage>>;
}

export interface RunComparison {
  readonly estimateDelta: EstimateDelta;
  /** True when estimate differs in cost/delay but physical trajectory is identical. */
  readonly costOnlyNullResult: boolean;
  readonly isPhysicallyIdentical: boolean;
  readonly firstPhysicalDivergence: DivergencePoint | null;
  readonly firstMaterialConsequence: DivergencePoint | null;
  readonly milestones: {
    readonly base: MilestoneSummary;
    readonly alt: MilestoneSummary;
  };
  readonly prediction: {
    readonly base: PredictionSummary;
    readonly alt: PredictionSummary;
  };
}

export const comparisonTolerance = 1e-6;
export interface CompareOptions {
  /** Absolute tolerance for numeric frame differences (default: 1e-6). */
  readonly eps?: number;
}

function findEventTick(run: Run, kind: EventName, zone?: Zone): number | null {
  for (const ev of run.events) {
    if (ev.kind === kind && (zone === undefined || ev.zone === zone)) {
      return ev.tick;
    }
  }
  return null;
}

function summarizeMilestones(run: Run): MilestoneSummary {
  const finalFrame = run.at(LAST_TICK);
  return Object.freeze({
    markTick: run.markTick,
    smokeTick: run.smokeTick,
    jamTick: findEventTick(run, 'jam'),
    containTick: findEventTick(run, 'contain'),
    saved: run.saved,
    finalDamage: Object.freeze({
      stage: finalFrame.zones.stage.damage,
      hall: finalFrame.zones.hall.damage,
      roof: finalFrame.zones.roof.damage,
    }),
  });
}

function checkFrameDivergence(a: Frame, b: Frame, eps: number): DivergencePoint | null {
  if (a.jammed !== b.jammed) {
    return {
      tick: a.tick,
      metric: 'jammed',
      baseValue: a.jammed,
      altValue: b.jammed,
      delta: null,
      explanation: `Guide jam state diverged at tick ${a.tick}: ${a.jammed} vs ${b.jammed}.`,
    };
  }
  if (a.contained !== b.contained) {
    return {
      tick: a.tick,
      metric: 'contained',
      baseValue: a.contained,
      altValue: b.contained,
      delta: null,
      explanation: `Containment state diverged at tick ${a.tick}: ${a.contained} vs ${b.contained}.`,
    };
  }

  const scalars: readonly [string, number, number][] = [
    ['closure', a.closure, b.closure],
    ['gapM', a.gapM, b.gapM],
    ['openM2', a.openM2, b.openM2],
  ];
  for (const [metric, av, bv] of scalars) {
    const delta = bv - av;
    if (Math.abs(delta) > eps) {
      return {
        tick: a.tick,
        metric,
        baseValue: av,
        altValue: bv,
        delta,
        explanation: `${metric} diverged at tick ${a.tick} (delta=${delta.toExponential(3)}).`,
      };
    }
  }

  for (const z of ZONES) {
    const za = a.zones[z];
    const zb = b.zones[z];
    if (za.damage !== zb.damage) {
      return {
        tick: a.tick,
        metric: `zones.${z}.damage`,
        baseValue: za.damage,
        altValue: zb.damage,
        delta: null,
        explanation: `${z} damage tier diverged at tick ${a.tick}: ${za.damage} vs ${zb.damage}.`,
      };
    }
    const zScalars: readonly [string, number, number][] = [
      [`zones.${z}.smoke`, za.smoke, zb.smoke],
      [`zones.${z}.heat`, za.heat, zb.heat],
      [`zones.${z}.dose`, za.dose, zb.dose],
    ];
    for (const [metric, av, bv] of zScalars) {
      const delta = bv - av;
      if (Math.abs(delta) > eps) {
        return {
          tick: a.tick,
          metric,
          baseValue: av,
          altValue: bv,
          delta,
          explanation: `${metric} diverged at tick ${a.tick} (delta=${delta.toExponential(3)}).`,
        };
      }
    }
  }

  const balPairs: readonly [string, number, number][] = [
    ['balance.emitted', a.balance.emitted, b.balance.emitted],
    ['balance.inside', a.balance.inside, b.balance.inside],
    ['balance.removed', a.balance.removed, b.balance.removed],
  ];
  for (const [metric, av, bv] of balPairs) {
    const delta = bv - av;
    if (Math.abs(delta) > eps) {
      return {
        tick: a.tick,
        metric,
        baseValue: av,
        altValue: bv,
        delta,
        explanation: `${metric} diverged at tick ${a.tick} (delta=${delta.toExponential(3)}).`,
      };
    }
  }

  return null;
}

function findFirstMaterialConsequence(base: Run, alt: Run): DivergencePoint | null {
  const milestoneKinds: readonly EventName[] = [
    'jam',
    'mark',
    'smoke',
    'spread',
    'contain',
    'repairable',
    'lost',
  ];

  // Build earliest tick per (kind, zone) for both runs.
  const baseEv = new Map<string, number>();
  const altEv = new Map<string, number>();
  for (const ev of base.events) {
    if (milestoneKinds.includes(ev.kind)) {
      const key = `${ev.kind}:${ev.zone}`;
      if (!baseEv.has(key)) baseEv.set(key, ev.tick);
    }
  }
  for (const ev of alt.events) {
    if (milestoneKinds.includes(ev.kind)) {
      const key = `${ev.kind}:${ev.zone}`;
      if (!altEv.has(key)) altEv.set(key, ev.tick);
    }
  }

  let best: DivergencePoint | null = null;
  const allKeys = new Set<string>([...baseEv.keys(), ...altEv.keys()]);
  for (const key of allKeys) {
    const bt = baseEv.get(key) ?? null;
    const at = altEv.get(key) ?? null;
    if (bt === at) continue;
    const effectiveTick = Math.min(bt ?? LAST_TICK, at ?? LAST_TICK);
    const candidate: DivergencePoint = {
      tick: effectiveTick,
      metric: `event.${key}`,
      baseValue: bt === null ? 'none' : bt,
      altValue: at === null ? 'none' : at,
      delta: bt !== null && at !== null ? at - bt : null,
      explanation: `Milestone ${key} differed: base=${bt ?? 'none'} vs alt=${at ?? 'none'}.`,
    };
    if (best === null || candidate.tick < best.tick) {
      best = candidate;
    }
  }

  // Also check frame-level damage tier / contained difference if earlier.
  for (let tick = 0; tick <= LAST_TICK; tick++) {
    if (best !== null && tick >= best.tick) break;
    const a = base.at(tick);
    const b = alt.at(tick);
    if (a.contained !== b.contained) {
      best = {
        tick,
        metric: 'contained',
        baseValue: a.contained,
        altValue: b.contained,
        delta: null,
        explanation: `Containment outcome changed at tick ${tick}: ${a.contained} vs ${b.contained}.`,
      };
      break;
    }
    for (const z of ZONES) {
      if (a.zones[z].damage !== b.zones[z].damage) {
        best = {
          tick,
          metric: `zones.${z}.damage`,
          baseValue: a.zones[z].damage,
          altValue: b.zones[z].damage,
          delta: null,
          explanation: `${z} damage tier changed at tick ${tick}: ${a.zones[z].damage} vs ${b.zones[z].damage}.`,
        };
        break;
      }
    }
    if (best !== null && best.tick === tick) break;
  }

  if (best === null && base.saved !== alt.saved) {
    best = {
      tick: LAST_TICK,
      metric: 'saved',
      baseValue: base.saved,
      altValue: alt.saved,
      delta: null,
      explanation: `Final saved state differed: ${base.saved} vs ${alt.saved}.`,
    };
  }

  return best;
}

/**
 * Compare two Run objects and report their estimate deltas, first physical
 * divergence, first material consequence, milestones, and predictions.
 */
export function compareRuns(
  base: Run,
  alt: Run,
  options: CompareOptions = {},
): RunComparison {
  const eps = options.eps ?? comparisonTolerance;

  const estimateDelta: EstimateDelta = Object.freeze({
    cost: alt.estimate.cost - base.estimate.cost,
    delayDays: alt.estimate.delayDays - base.estimate.delayDays,
    builtFit: Number((alt.estimate.builtFit - base.estimate.builtFit).toFixed(9)),
    finalFit: Number((alt.estimate.finalFit - base.estimate.finalFit).toFixed(9)),
  });

  let firstPhysicalDivergence: DivergencePoint | null = null;
  for (let tick = 0; tick <= LAST_TICK; tick++) {
    const diff = checkFrameDivergence(base.at(tick), alt.at(tick), eps);
    if (diff !== null) {
      firstPhysicalDivergence = Object.freeze(diff);
      break;
    }
  }

  const firstMaterialConsequenceRaw = findFirstMaterialConsequence(base, alt);
  const firstMaterialConsequence = firstMaterialConsequenceRaw
    ? Object.freeze(firstMaterialConsequenceRaw)
    : null;

  const isPhysicallyIdentical =
    firstPhysicalDivergence === null &&
    firstMaterialConsequence === null &&
    base.markTick === alt.markTick &&
    base.smokeTick === alt.smokeTick &&
    base.saved === alt.saved;

  const costOnlyNullResult =
    isPhysicallyIdentical && (estimateDelta.cost !== 0 || estimateDelta.delayDays !== 0);

  return Object.freeze({
    estimateDelta,
    costOnlyNullResult,
    isPhysicallyIdentical,
    firstPhysicalDivergence,
    firstMaterialConsequence,
    milestones: Object.freeze({
      base: summarizeMilestones(base),
      alt: summarizeMilestones(alt),
    }),
    prediction: Object.freeze({
      base: evaluatePrediction(base),
      alt: evaluatePrediction(alt),
    }),
  });
}

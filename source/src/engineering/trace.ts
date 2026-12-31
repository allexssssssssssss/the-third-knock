/**
 * Compact numeric trace sampler and diff helper for engineering views.
 * Pure data only — no DOM, no UI.
 */
import { LAST_TICK, ZONES, type Damage, type Run, type Zone } from '../contracts/index';
import { FPS } from '../sim/index';

export interface ZoneTraceStats {
  readonly peakSmoke: number;
  readonly peakHeat: number;
  readonly finalDose: number;
  readonly finalDamage: Damage;
}

export interface TraceSample {
  readonly tick: number;
  readonly timeSec: number;
  readonly closure: number;
  readonly gapM: number;
  readonly openM2: number;
  readonly jammed: boolean;
  readonly contained: boolean;
  readonly smoke: Readonly<Record<Zone, number>>;
  readonly heat: Readonly<Record<Zone, number>>;
  readonly dose: Readonly<Record<Zone, number>>;
  readonly damage: Readonly<Record<Zone, Damage>>;
  readonly balanceError: number;
}

export interface NumericTrace {
  readonly stepTicks: number;
  readonly samples: readonly TraceSample[];
  readonly maxMassBalanceError: number;
  readonly zones: Readonly<Record<Zone, ZoneTraceStats>>;
}

export interface TraceDiffPoint {
  readonly tick: number;
  readonly closureDelta: number;
  readonly openM2Delta: number;
  readonly smokeDelta: Readonly<Record<Zone, number>>;
  readonly heatDelta: Readonly<Record<Zone, number>>;
  readonly doseDelta: Readonly<Record<Zone, number>>;
}

export interface TraceOptions {
  /** Sampling stride in ticks (default: 150 = 5 s). */
  readonly stepTicks?: number;
  /** Also include every milestone event tick from run.events (default: true). */
  readonly includeEventTicks?: boolean;
}

function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

function sampleTickSet(run: Run, stepTicks: number, includeEventTicks: boolean): number[] {
  const stride = Math.max(1, Math.round(stepTicks));
  const ticks = new Set<number>();
  for (let t = 0; t <= LAST_TICK; t += stride) {
    ticks.add(t);
  }
  ticks.add(LAST_TICK);
  if (includeEventTicks) {
    for (const ev of run.events) {
      ticks.add(ev.tick);
    }
  }
  return Array.from(ticks).sort((a, b) => a - b);
}

/** Sample a compact numeric trace and compute full-run peaks & mass balance error. */
export function sampleTrace(run: Run, options: TraceOptions = {}): NumericTrace {
  const stepTicks = options.stepTicks ?? 150;
  const includeEventTicks = options.includeEventTicks ?? true;

  const peakSmoke: Record<Zone, number> = { stage: 0, hall: 0, roof: 0 };
  const peakHeat: Record<Zone, number> = { stage: 0, hall: 0, roof: 0 };
  let maxMassBalanceError = 0;

  for (let t = 0; t <= LAST_TICK; t++) {
    const f = run.at(t);
    const err = Math.abs(f.balance.emitted - (f.balance.inside + f.balance.removed));
    if (err > maxMassBalanceError) maxMassBalanceError = err;
    for (const z of ZONES) {
      if (f.zones[z].smoke > peakSmoke[z]) peakSmoke[z] = f.zones[z].smoke;
      if (f.zones[z].heat > peakHeat[z]) peakHeat[z] = f.zones[z].heat;
    }
  }

  const finalFrame = run.at(LAST_TICK);
  const ticks = sampleTickSet(run, stepTicks, includeEventTicks);
  const samples: TraceSample[] = ticks.map((tick) => {
    const f = run.at(tick);
    const err = Math.abs(f.balance.emitted - (f.balance.inside + f.balance.removed));
    return Object.freeze({
      tick,
      timeSec: Number((tick / FPS).toFixed(3)),
      closure: round4(f.closure),
      gapM: round4(f.gapM),
      openM2: round4(f.openM2),
      jammed: f.jammed,
      contained: f.contained,
      smoke: Object.freeze({
        stage: round4(f.zones.stage.smoke),
        hall: round4(f.zones.hall.smoke),
        roof: round4(f.zones.roof.smoke),
      }),
      heat: Object.freeze({
        stage: round4(f.zones.stage.heat),
        hall: round4(f.zones.hall.heat),
        roof: round4(f.zones.roof.heat),
      }),
      dose: Object.freeze({
        stage: round4(f.zones.stage.dose),
        hall: round4(f.zones.hall.dose),
        roof: round4(f.zones.roof.dose),
      }),
      damage: Object.freeze({
        stage: f.zones.stage.damage,
        hall: f.zones.hall.damage,
        roof: f.zones.roof.damage,
      }),
      balanceError: err,
    });
  });

  return Object.freeze({
    stepTicks,
    samples: Object.freeze(samples),
    maxMassBalanceError,
    zones: Object.freeze({
      stage: Object.freeze({
        peakSmoke: round4(peakSmoke.stage),
        peakHeat: round4(peakHeat.stage),
        finalDose: round4(finalFrame.zones.stage.dose),
        finalDamage: finalFrame.zones.stage.damage,
      }),
      hall: Object.freeze({
        peakSmoke: round4(peakSmoke.hall),
        peakHeat: round4(peakHeat.hall),
        finalDose: round4(finalFrame.zones.hall.dose),
        finalDamage: finalFrame.zones.hall.damage,
      }),
      roof: Object.freeze({
        peakSmoke: round4(peakSmoke.roof),
        peakHeat: round4(peakHeat.roof),
        finalDose: round4(finalFrame.zones.roof.dose),
        finalDamage: finalFrame.zones.roof.damage,
      }),
    }),
  });
}

/** Sample numeric differences (alt - base) on a uniform tick grid. */
export function traceDiff(base: Run, alt: Run, stepTicks = 150): readonly TraceDiffPoint[] {
  const stride = Math.max(1, Math.round(stepTicks));
  const out: TraceDiffPoint[] = [];
  for (let t = 0; t <= LAST_TICK; t += stride) {
    const a = base.at(t);
    const b = alt.at(t);
    out.push(
      Object.freeze({
        tick: t,
        closureDelta: round4(b.closure - a.closure),
        openM2Delta: round4(b.openM2 - a.openM2),
        smokeDelta: Object.freeze({
          stage: round4(b.zones.stage.smoke - a.zones.stage.smoke),
          hall: round4(b.zones.hall.smoke - a.zones.hall.smoke),
          roof: round4(b.zones.roof.smoke - a.zones.roof.smoke),
        }),
        heatDelta: Object.freeze({
          stage: round4(b.zones.stage.heat - a.zones.stage.heat),
          hall: round4(b.zones.hall.heat - a.zones.hall.heat),
          roof: round4(b.zones.roof.heat - a.zones.roof.heat),
        }),
        doseDelta: Object.freeze({
          stage: round4(b.zones.stage.dose - a.zones.stage.dose),
          hall: round4(b.zones.hall.dose - a.zones.hall.dose),
          roof: round4(b.zones.roof.dose - a.zones.roof.dose),
        }),
      }),
    );
  }
  if (out[out.length - 1]?.tick !== LAST_TICK) {
    const a = base.at(LAST_TICK);
    const b = alt.at(LAST_TICK);
    out.push(
      Object.freeze({
        tick: LAST_TICK,
        closureDelta: round4(b.closure - a.closure),
        openM2Delta: round4(b.openM2 - a.openM2),
        smokeDelta: Object.freeze({
          stage: round4(b.zones.stage.smoke - a.zones.stage.smoke),
          hall: round4(b.zones.hall.smoke - a.zones.hall.smoke),
          roof: round4(b.zones.roof.smoke - a.zones.roof.smoke),
        }),
        heatDelta: Object.freeze({
          stage: round4(b.zones.stage.heat - a.zones.stage.heat),
          hall: round4(b.zones.hall.heat - a.zones.hall.heat),
          roof: round4(b.zones.roof.heat - a.zones.roof.heat),
        }),
        doseDelta: Object.freeze({
          stage: round4(b.zones.stage.dose - a.zones.stage.dose),
          hall: round4(b.zones.hall.dose - a.zones.hall.dose),
          roof: round4(b.zones.roof.dose - a.zones.roof.dose),
        }),
      }),
    );
  }
  return Object.freeze(out);
}

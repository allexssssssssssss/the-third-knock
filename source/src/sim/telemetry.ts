/**
 * WeakMap sidecar storing per-Run immutable internal telemetry arrays.
 * Keeps public Frame and Run shapes 100% unchanged while enabling O(1)
 * zero-resimulation access to delayed box readings, fabric breach,
 * fire intensity, screen charring, and exact per-tick tracer transport.
 * Automatically GC'd with Run.
 */
import type { Run } from '../contracts/index';

export const TELEMETRY_SERIES_COUNT = 18;

export interface RunTelemetry {
  readonly portalWidth: number;
  /** Only allocated on support failure in the current night model. */
  readonly roof?: Readonly<{
    lossTick: number;
    extraExhaust: Float64Array;
    extraCooling: Float64Array;
  }>;
  readonly box: Float64Array;
  readonly breach: Float64Array;
  readonly fire: Float64Array;
  readonly service?:Readonly<{fuel:Float64Array;reserve:Float64Array;delivery:Float64Array;response:Float64Array}>;
  readonly stageFabric: Float64Array;
  /** Per-tick integrated normalized tracer transfers (0 at tick 0). */
  readonly emit: Float64Array;
  readonly stageToHall: Float64Array;
  readonly hallToRoof: Float64Array;
  readonly roofToHall: Float64Array;
  readonly exhaustStage: Float64Array;
  readonly exhaustRoof: Float64Array;
  readonly depositStage: Float64Array;
  readonly depositHall: Float64Array;
  readonly depositRoof: Float64Array;
  /** Post-step stored normalized tracer amounts per zone (0 at tick 0). */
  readonly massStage: Float64Array;
  readonly massHall: Float64Array;
  readonly massRoof: Float64Array;
  /** Cumulative removal split between ventilation exhaustion and deposition. */
  readonly cumExhaust: Float64Array;
  readonly cumDeposit: Float64Array;
}

const telemetryByRun = new WeakMap<Run, RunTelemetry>();

/** Register immutable telemetry sidecar for a newly created Run. */
export function registerRunTelemetry(run: Run, telemetry: RunTelemetry): void {
  telemetryByRun.set(run, telemetry);
}

/** Retrieve sidecar telemetry for a Run created by simulate() (undefined for stubs). */
export function getRunTelemetry(run: Run): RunTelemetry | undefined {
  return telemetryByRun.get(run);
}

/** Exact TypedArray payload size in bytes stored in a RunTelemetry sidecar. */
export function telemetryByteSize(t: RunTelemetry): number {
  return (
    (t.roof ? t.roof.extraExhaust.byteLength + t.roof.extraCooling.byteLength : 0) +
    (t.service?Object.values(t.service).reduce((s,a)=>s+a.byteLength,0):0)+
    t.box.byteLength +
    t.breach.byteLength +
    t.fire.byteLength +
    t.stageFabric.byteLength +
    t.emit.byteLength +
    t.stageToHall.byteLength +
    t.hallToRoof.byteLength +
    t.roofToHall.byteLength +
    t.exhaustStage.byteLength +
    t.exhaustRoof.byteLength +
    t.depositStage.byteLength +
    t.depositHall.byteLength +
    t.depositRoof.byteLength +
    t.massStage.byteLength +
    t.massHall.byteLength +
    t.massRoof.byteLength +
    t.cumExhaust.byteLength +
    t.cumDeposit.byteLength
  );
}

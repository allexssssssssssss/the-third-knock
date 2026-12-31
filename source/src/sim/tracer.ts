/**
 * Conservative 3-compartment tracer transport + delayed box probe observer.
 *
 * Mass conservation invariant:
 *   emitted === (mass.stage + mass.hall + mass.roof) + (exhausted + deposited)
 * within floating-point rounding (< 1e-9, well below MASS_BALANCE_TOLERANCE = 1e-6).
 *
 * Every inter-compartment flux is strictly zero-sum. Removal distinguishes
 * ventilation exhaustion from surface deposition. First box detection at
 * SITE.boxProbe uses a separate 3-stage Erlang advection-dispersion observer
 * that reads compartment concentration without altering conserved mass.
 */
import type { Zone } from '../contracts/index';
import {
  BOX_SMOKE_THRESHOLD,
  DT,
  NORM_VOLUME,
  REF_OPEN_AREA_M2,
  SITE,
  SMOKE_OPTICAL_GAIN,
} from './constants';
import { signedNoise } from './prng';
import { ROOF_TRACER_RATE } from './roof';

export interface TracerTickFlux {
  emit: number;
  stageToHall: number;
  hallToRoof: number;
  roofToHall: number;
  exhaustStage: number;
  exhaustRoof: number;
  depositStage: number;
  depositHall: number;
  depositRoof: number;
}

export interface TracerState {
  mass: Record<Zone, number>;
  emitted: number;
  exhausted: number;
  deposited: number;
  /** Separate 3-stage Erlang delay line for the observation at SITE.boxProbe. */
  probeLine: [number, number, number];
  boxConc: number;
  boxDetected: boolean;
  /** Per-tick integrated transfers recorded in-place at the exact integration sites. */
  readonly flux: TracerTickFlux;
}

export interface TracerStepInput {
  readonly roofOpening?: number;
  readonly openM2: number;
  readonly breachFrac: number;
  readonly closure: number;
  readonly qFire: number;
  readonly portalWidth: number;
  readonly seed: number;
  readonly tick: number;
}

export interface TracerSnapshot {
  readonly smoke: Record<Zone, number>;
  readonly boxConc: number;
  readonly emitted: number;
  readonly inside: number;
  readonly removed: number;
  readonly exhausted: number;
  readonly deposited: number;
}

function clamp01(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x;
}

/** Create initial tracer state at tick 0 (zero mass emitted). */
export function createTracerState(): TracerState {
  return {
    mass: { stage: 0, hall: 0, roof: 0 },
    emitted: 0,
    exhausted: 0,
    deposited: 0,
    probeLine: [0, 0, 0],
    boxConc: 0,
    boxDetected: false,
    flux: {
      emit: 0,
      stageToHall: 0,
      hallToRoof: 0,
      roofToHall: 0,
      exhaustStage: 0,
      exhaustRoof: 0,
      depositStage: 0,
      depositHall: 0,
      depositRoof: 0,
    },
  };
}

/** Advance one tick. Return the newly opened outlet's share of exhaustRoof. */
export function stepTracer(state: TracerState, input: TracerStepInput): number {
  const { openM2, breachFrac, closure, qFire, portalWidth, seed, tick } = input;
  const flux = state.flux;
  if (tick <= 0) {
    flux.emit = 0;
    flux.stageToHall = 0;
    flux.hallToRoof = 0;
    flux.roofToHall = 0;
    flux.exhaustStage = 0;
    flux.exhaustRoof = 0;
    flux.depositStage = 0;
    flux.depositHall = 0;
    flux.depositRoof = 0;
    return 0;
  }

  const openFrac = clamp01(openM2 / REF_OPEN_AREA_M2);
  const effOpenFrac = clamp01(openFrac + breachFrac * closure);

  // 1. Source emission into stage volume (linked to fire intensity, bounded jitter).
  const emitJitter = 1 + 0.015 * signedNoise(seed, tick, 3);
  const dmEmit = Math.max(0, 0.24 * qFire * emitJitter * DT);
  state.mass.stage += dmEmit;
  state.emitted += dmEmit;
  flux.emit = dmEmit;

  // Compute current concentrations for flux rates.
  const cStage = state.mass.stage / NORM_VOLUME.stage;
  const cHall = state.mass.hall / NORM_VOLUME.hall;
  const cRoof = state.mass.roof / NORM_VOLUME.roof;

  // 2. Conservative inter-compartment exchanges (capped so mass never goes negative).
  //    a) Stage -> Hall through portal opening + any fabric breach + tiny perimeter leakage.
  const kStageHall = 0.002 + 0.62 * effOpenFrac;
  const dmStageHallRaw = Math.max(0, kStageHall * (cStage - cHall) * DT);
  const dmStageHall = Math.min(state.mass.stage * 0.45, dmStageHallRaw);
  state.mass.stage -= dmStageHall;
  state.mass.hall += dmStageHall;
  flux.stageToHall = dmStageHall;

  //    b) Hall -> Roof buoyant plume transport.
  const kHallRoof = 0.14;
  const dmHallRoofRaw = Math.max(0, kHallRoof * (cHall - cRoof) * DT);
  const dmHallRoof = Math.min(state.mass.hall * 0.45, dmHallRoofRaw);
  state.mass.hall -= dmHallRoof;
  state.mass.roof += dmHallRoof;
  flux.hallToRoof = dmHallRoof;

  //    c) Small direct Hall <-> Roof backflow when roof exceeds hall concentration.
  let dmRoofHall = 0;
  if (cRoof > cHall) {
    dmRoofHall = Math.min(state.mass.roof * 0.25, 0.03 * (cRoof - cHall) * DT);
    state.mass.roof -= dmRoofHall;
    state.mass.hall += dmRoofHall;
  }
  flux.roofToHall = dmRoofHall;

  // 3. Removal terms: ventilation exhaustion + wall/surface deposition.
  //    Exhaust occurs primarily at stage vent and roof lantern/dome; deposition in all zones.
  const exhaustStage = Math.min(state.mass.stage, 0.045 * state.mass.stage * DT);
  state.mass.stage -= exhaustStage;
  state.exhausted += exhaustStage;
  flux.exhaustStage = exhaustStage;

  const exhaustRoof = Math.min(state.mass.roof, 0.05 * state.mass.roof * DT);
  state.mass.roof -= exhaustRoof;
  state.exhausted += exhaustRoof;
  flux.exhaustRoof = exhaustRoof;

  const depStage = Math.min(state.mass.stage, 0.012 * state.mass.stage * DT);
  state.mass.stage -= depStage;
  state.deposited += depStage;
  flux.depositStage = depStage;

  const depHall = Math.min(state.mass.hall, 0.01 * state.mass.hall * DT);
  state.mass.hall -= depHall;
  state.deposited += depHall;
  flux.depositHall = depHall;

  const depRoof = Math.min(state.mass.roof, 0.01 * state.mass.roof * DT);
  state.mass.roof -= depRoof;
  state.deposited += depRoof;
  flux.depositRoof = depRoof;

  // The new outlet draws only from tracer remaining after normal venting and
  // deposition. Charge both ledgers exactly once. Never count this as a
  // roof-to-hall return flow or another tracer source.
  const extraExhaust = state.mass.roof * ROOF_TRACER_RATE * (input.roofOpening ?? 0) * DT;
  state.mass.roof -= extraExhaust;
  state.exhausted += extraExhaust;
  flux.exhaustRoof += extraExhaust;

  // 4. Separate 3-stage Erlang advection-dispersion observer for SITE.boxProbe.
  //    Path length uses SITE.boxProbe and half-portal edge so wider portals shorten
  //    lateral transit slightly from the edge of the opening to the right-hand box.
  const dx = Math.max(0.5, SITE.boxProbe[0] - Math.min(SITE.boxProbe[0] - 0.5, portalWidth * 0.5));
  const dy = SITE.boxProbe[1] - SITE.chalk[1];
  const dz = SITE.boxProbe[2] - SITE.chalk[2];
  const pathLengthM = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const transitSec = Math.max(2.0, 1.35 * pathLengthM + 2.8 * (1 - Math.min(1, effOpenFrac * 1.4)));
  const kStage = 3 / transitSec;

  const cHallNow = state.mass.hall / NORM_VOLUME.hall;
  const cStageNow = state.mass.stage / NORM_VOLUME.stage;
  // Probe sees mixed hall plume plus direct portal jet when open or breached.
  const drive = cHallNow + 0.08 * effOpenFrac * cStageNow;

  const [p0, p1, p2] = state.probeLine;
  const alpha = Math.min(1, kStage * DT);
  const next0 = p0 + alpha * (drive - p0);
  const next1 = p1 + alpha * (next0 - p1);
  const next2 = p2 + alpha * (next1 - p2);
  state.probeLine = [next0, next1, next2];
  state.boxConc = Math.max(0, next2);

  if (!state.boxDetected && state.boxConc >= BOX_SMOKE_THRESHOLD) {
    state.boxDetected = true;
  }
  return extraExhaust;
}

/** Read dimensionless visual smoke index and exact mass balance accounting. */
export function snapshotTracer(state: TracerState): TracerSnapshot {
  const inside = state.mass.stage + state.mass.hall + state.mass.roof;
  const removed = state.exhausted + state.deposited;

  const smoke: Record<Zone, number> = {
    stage: clamp01((state.mass.stage / NORM_VOLUME.stage) * SMOKE_OPTICAL_GAIN),
    hall: clamp01((state.mass.hall / NORM_VOLUME.hall) * SMOKE_OPTICAL_GAIN),
    roof: clamp01((state.mass.roof / NORM_VOLUME.roof) * SMOKE_OPTICAL_GAIN),
  };

  return {
    smoke,
    boxConc: state.boxConc,
    emitted: state.emitted,
    inside,
    removed,
    exhausted: state.exhausted,
    deposited: state.deposited,
  };
}

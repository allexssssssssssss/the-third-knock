/**
 * Continuous damped counterweight gate kinematics through the actual portal opening.
 *
 * CRITICAL INVARIANT: Takes ONLY { finalFit, portalWidth, seed }.
 * Never receives work, care, or initialFit, guaranteeing by construction that
 * identical finalFit produces identical gate movement across all decision paths.
 */
import {
  DT,
  JAM_FREE_FIT,
  NOMINAL_GATE_ACCEL_MPS2,
  NOMINAL_GATE_SPEED_MPS,
  PORTAL_HEIGHT_M,
  SITE,
} from './constants';
import { clampUnit } from './estimate';
import { signedNoise } from './prng';

export interface GateParams {
  readonly finalFit: number;
  readonly portalWidth: number;
  readonly seed: number;
}

export interface GateState {
  edgeY: number;
  velocity: number;
  closure: number;
  gapM: number;
  openM2: number;
  jammed: boolean;
  readonly visibleDefect: number;
  readonly willJam: boolean;
  readonly jamClosure: number;
  readonly targetEdgeY: number;
  readonly portalWidth: number;
  readonly terminalSpeed: number;
}

/** Initialize gate state at tick 0 (fully raised, closure = 0). */
export function createGateState(params: GateParams): GateState {
  const finalFit = clampUnit(params.finalFit);
  const portalWidth = params.portalWidth;
  const visibleDefect = clampUnit(1 - finalFit);
  const willJam = finalFit < JAM_FREE_FIT;
  const jamClosure = willJam
    ? Math.min(0.935, Math.max(0.08, 0.08 + 0.88 * finalFit))
    : 1.0;
  const targetEdgeY = PORTAL_HEIGHT_M * (1 - jamClosure);

  // Drag increases with the square root of visible defect and mildly with portal width.
  const dragFactor = 1 + 2.2 * Math.sqrt(Math.max(0, 1 - finalFit));
  const widthFactor = Math.max(0.5, portalWidth / SITE.portalWidth);
  const terminalSpeed = NOMINAL_GATE_SPEED_MPS / (dragFactor * Math.pow(widthFactor, 0.35));

  return {
    edgeY: PORTAL_HEIGHT_M,
    velocity: 0,
    closure: 0,
    gapM: PORTAL_HEIGHT_M,
    openM2: PORTAL_HEIGHT_M * portalWidth,
    jammed: false,
    visibleDefect,
    willJam,
    jamClosure,
    targetEdgeY,
    portalWidth,
    terminalSpeed,
  };
}

/** Advance gate by one fixed tick DT (pure mutation of caller-owned state). */
export function stepGate(state: GateState, tick: number, seed: number): void {
  if (tick <= 0) {
    state.edgeY = PORTAL_HEIGHT_M;
    state.velocity = 0;
    state.closure = 0;
    state.gapM = PORTAL_HEIGHT_M;
    state.openM2 = PORTAL_HEIGHT_M * state.portalWidth;
    state.jammed = false;
    return;
  }

  if (state.jammed) {
    // Locked in guide jam: keep exact geometric values consistent.
    state.velocity = 0;
    state.closure = state.jamClosure;
    state.edgeY = state.targetEdgeY;
    state.gapM = PORTAL_HEIGHT_M * (1 - state.closure);
    state.openM2 = state.gapM * state.portalWidth;
    return;
  }

  if (state.edgeY <= 0 && !state.willJam) {
    state.velocity = 0;
    state.edgeY = 0;
    state.closure = 1;
    state.gapM = 0;
    state.openM2 = 0;
    return;
  }

  // Slight bounded mechanical chatter from seed (±1% on nominal step).
  const jitter = 1 + 0.01 * signedNoise(seed, tick, 1);
  const vTarget = state.terminalSpeed * jitter;
  const accel = NOMINAL_GATE_ACCEL_MPS2;

  if (state.velocity < vTarget) {
    state.velocity = Math.min(vTarget, state.velocity + accel * DT);
  } else {
    state.velocity = Math.max(vTarget, state.velocity - accel * DT);
  }

  const nextEdgeY = Math.max(state.targetEdgeY, state.edgeY - state.velocity * DT);
  state.edgeY = nextEdgeY;

  const rawClosure = 1 - state.edgeY / PORTAL_HEIGHT_M;
  state.closure = clampUnit(rawClosure);

  if (state.willJam && (state.closure >= state.jamClosure - 1e-9 || state.edgeY <= state.targetEdgeY + 1e-9)) {
    state.closure = state.jamClosure;
    state.edgeY = state.targetEdgeY;
    state.velocity = 0;
    state.jammed = true;
  } else if (!state.willJam && (state.closure >= 1 - 1e-9 || state.edgeY <= 1e-9)) {
    state.closure = 1;
    state.edgeY = 0;
    state.velocity = 0;
  }

  state.gapM = Math.max(0, PORTAL_HEIGHT_M * (1 - state.closure));
  state.openM2 = state.gapM * state.portalWidth;
}

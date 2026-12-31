/**
 * Separate thermal exposure, barrier charring/breach, damage, and containment model.
 *
 * CRITICAL INVARIANT: Completely independent from tracer/smoke transport and
 * from the 'work' choice. Reads ONLY { openM2, closure, jammed, fabric, seed, tick, load }.
 * Heat is bounded in [0, 1]; cumulative exposure dose is monotonically non-decreasing.
 */
import type { Damage, Fabric, Zone } from '../contracts/index';
import {
  CONTAIN_FIRE_THRESHOLD,
  CONTAIN_MAX_HALL_HEAT,
  CONTAIN_MAX_ROOF_HEAT,
  CONTAIN_MIN_TICK,
  CONTAIN_SUSTAIN_TICKS,
  DOSE_LOST,
  DOSE_REPAIRABLE,
  DT,
  FABRIC_BREACH_CHAR_ONSET,
  FABRIC_CHAR_ONSET,
  FABRIC_CHAR_RATE,
  FABRIC_MAX_BREACH_FRACTION,
  FABRIC_THERMAL_TRANSMITTANCE,
  HEAT_DAMAGE_ONSET,
  REF_OPEN_AREA_M2,
} from './constants';
import {secondary,dressing,type Contents} from './furnishing';
import {release,wetCooling,type Attack} from './brigade';
import { signedNoise } from './prng';
import { ROOF_COOLING_RATE } from './roof';

export interface ThermalState {
  qFire: number;
  fuel: number;
  char: number;
  breachFrac: number;
  heat: Record<Zone, number>;
  dose: Record<Zone, number>;
  damage: Record<Zone, Damage>;
  containStreak: number;
  contained: boolean;
}

export interface ThermalStepInput {
  readonly roofOpening?: number;
  readonly load?: Contents;
  readonly attack?: Attack;
  readonly openM2: number;
  readonly closure: number;
  readonly jammed: boolean;
  readonly fabric: Fabric;
  readonly seed: number;
  readonly tick: number;
}

/** Create initial thermal state at tick 0 (ignition starting on stage). */
export function createThermalState(): ThermalState {
  return {
    qFire: 0.06,
    fuel: 1.0,
    char: 0.0,
    breachFrac: 0.0,
    heat: { stage: 0.04, hall: 0.0, roof: 0.0 },
    dose: { stage: 0.0, hall: 0.0, roof: 0.0 },
    damage: { stage: 'intact', hall: 'intact', roof: 'intact' },
    containStreak: 0,
    contained: false,
  };
}

function classifyDamage(dose: number, zone: Zone): Damage {
  if (dose >= DOSE_LOST[zone]) return 'lost';
  if (dose >= DOSE_REPAIRABLE[zone]) return 'repairable';
  return 'intact';
}

function clamp01(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x;
}

/** One tick of the cloth law, also used on the matching workshop samples.
 * Heat is a dimensionless model input. The workshop never writes to a Run. */
export function exposeFabric(state: Pick<ThermalState, 'char' | 'breachFrac'>, fabric: Fabric, heat: number, closure: number): void {
  // Barrier charring depends on fabric rating and stage heat exposure (independent of smoke).
  const charOnset = FABRIC_CHAR_ONSET[fabric];
  if (heat > charOnset && closure > 0.15) {
    const dChar = FABRIC_CHAR_RATE[fabric] * (heat - charOnset) * Math.min(1, closure + 0.2) * DT;
    state.char = clamp01(state.char + dChar);
  }

  if (state.char > FABRIC_BREACH_CHAR_ONSET) {
    const norm = (state.char - FABRIC_BREACH_CHAR_ONSET) / (1 - FABRIC_BREACH_CHAR_ONSET);
    state.breachFrac = FABRIC_MAX_BREACH_FRACTION * Math.min(1, norm * 2.5);
  } else {
    state.breachFrac = 0;
  }
}

/** Advance one tick. Return only the additional heat lost at the broken roof. */
export function stepThermal(state: ThermalState, input: ThermalStepInput): number {
  const { openM2, closure, fabric, seed, tick } = input;
  if (tick <= 0) return 0;

  // Normalized geometric opening plus any thermal breach through charred fabric.
  const openFrac = clamp01(openM2 / REF_OPEN_AREA_M2);
  const effOpenFrac = clamp01(openFrac + state.breachFrac * closure);

  // Oxygen/draft feedback keeps fire growing when opening or breach supplies air;
  // a sealed non-breaching barrier starves the stage fire.
  const airSupply = Math.min(1, 0.02 + 2.5 * effOpenFrac);
  const fireJitter = 1 + 0.02 * signedNoise(seed, tick, 2);

  const attack=input.attack;
  if(attack)release(state,attack,tick,airSupply,fireJitter);
  else if (state.fuel > 0) {
    const targetQ = (0.08 + 0.92 * airSupply) * dressing(state.heat.stage, input.load?.cloth ?? 1);
    const growth = 0.24 * airSupply * Math.max(0, targetQ - state.qFire) * fireJitter;
    const starvationDecay = (1 - airSupply) * 0.18 * state.qFire;
    const dq = (growth - starvationDecay) * Math.min(1, state.fuel * 3);
    state.qFire = clamp01(state.qFire + dq * DT);
    // Fuel burns down gently proportional to heat release.
    state.fuel = clamp01(state.fuel - 0.008 * state.qFire * DT);
  } else {
    state.qFire = clamp01(state.qFire - 0.14 * state.qFire * DT);
  }

  // Stage excess heat tracks fire intensity minus cooling through stage vent & envelope.
  const stageVentCooling = 0.16+(attack?wetCooling(attack):0);
  const stageExchange = 0.16 * effOpenFrac * Math.max(0, state.heat.stage - state.heat.hall);
  const dHeatStage =
    (0.18 * state.qFire - stageVentCooling * state.heat.stage - stageExchange) * DT;
  state.heat.stage = clamp01(state.heat.stage + dHeatStage);

  exposeFabric(state, fabric, state.heat.stage, closure);

  // Convective heat through opening/breach + radiative/conductive transmission across closed barrier.
  const radCoeff = FABRIC_THERMAL_TRANSMITTANCE[fabric] * closure;
  const stageToHall =
    (0.45 * effOpenFrac + 0.14 * radCoeff) * Math.max(0, state.heat.stage - state.heat.hall);
  // Buoyancy carries warm plume from hall upward to roof volume.
  const hallToRoof = 0.16 * Math.max(0, state.heat.hall - state.heat.roof);
  // Direct stage-to-roof radiative/leakage heat (upper fly-loft linkage even without box smoke).
  // A wall above the portal interrupts the upper bypass. The auditorium
  // can still heat its own roof. The opening and tracer path stay untouched.
  const bypass=attack?.wall?1-.91*clamp01((state.heat.stage-.14)/.26):1;
  const stageToRoof =
    bypass*(0.06 * effOpenFrac + 0.015 * radCoeff) * Math.max(0, state.heat.stage - state.heat.roof);

  const localReduction = secondary(state.heat.hall, input.load?.stalls ?? 1);
  const cooling=attack?.outside??0;
  const dHeatHall = (stageToHall - hallToRoof - (.055+.096*cooling)*state.heat.hall - localReduction) * DT;
  const dHeatRoof = (hallToRoof + stageToRoof - (.038+.049*cooling)*state.heat.roof) * DT;

  state.heat.hall = clamp01(state.heat.hall + dHeatHall);
  state.heat.roof = clamp01(state.heat.roof + dHeatRoof);
  // The vent acts on the remaining heat before this tick's dose is added.
  // A cooler upper layer can draw more heat from the hall on the next tick.
  const beforeOpening = state.heat.roof;
  if (input.roofOpening) {
    state.heat.roof *= 1 - ROOF_COOLING_RATE * input.roofOpening * DT;
  }

  // Cumulative exposure dose (monotonically non-decreasing, strictly from heat not tracer).
  const zones: readonly Zone[] = ['stage', 'hall', 'roof'];
  for (const z of zones) {
    const excess = Math.max(0, state.heat[z] - HEAT_DAMAGE_ONSET[z]);
    if (excess > 0) {
      state.dose[z] += excess * DT * 0.72;
    }
    state.damage[z] = classifyDamage(state.dose[z], z);
  }

  // P4 conservative causal containment rule: require original conditions AND
  // qFire <= 0.05 (invented game threshold) sustained for >= 2 model seconds
  // (CONTAIN_SUSTAIN_TICKS = 60 consecutive ticks). Tracks lapse honestly if
  // any condition breaks afterward.
  const condMet =
    tick >= CONTAIN_MIN_TICK &&
    state.breachFrac <= 0 &&
    state.qFire <= CONTAIN_FIRE_THRESHOLD &&
    state.heat.hall <= CONTAIN_MAX_HALL_HEAT &&
    state.heat.roof <= CONTAIN_MAX_ROOF_HEAT;

  if (condMet) {
    state.containStreak += 1;
    if (state.containStreak >= CONTAIN_SUSTAIN_TICKS) {
      state.contained = true;
    }
  } else {
    state.containStreak = 0;
    state.contained = false;
  }
  return beforeOpening - state.heat.roof;
}

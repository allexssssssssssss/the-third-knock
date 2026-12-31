/**
 * THE THIRD KNOCK · Deterministic simulation module (src/sim/index.ts).
 * Contract version: le-peletier/1.
 *
 * Pure math, zero DOM, zero Three.js runtime imports, zero Math.random(),
 * zero wall-clock calls. Exports `simulate: Simulate` matching src/contracts/index.ts.
 */
import {
  LAST_TICK,
  SITE,
  ZONES,
  type Damage,
  type Frame,
  type Inputs,
  type Run,
  type SimEvent,
  type Simulate,
  type Zone,
  type ZoneState,
} from '../contracts/index';
import {
  BOX_SMOKE_THRESHOLD,
  JAM_FREE_FIT,
  MARK_HEIGHT_M,
  MASS_BALANCE_TOLERANCE,
  SPREAD_HEAT_THRESHOLD,
} from './constants';
import { computeEstimate, describeEstimateModel } from './estimate';
import { createGateState, stepGate } from './gate';
import { clampTick, sanitizePortalWidth } from './bounds';
import { normalizeSeed } from './prng';
import {
  TELEMETRY_SERIES_COUNT,
  getRunTelemetry,
  registerRunTelemetry,
  telemetryByteSize,
  type RunTelemetry,
} from './telemetry';
import {roomDelta} from '../contracts/room';
import {equipment,nightOf,type Measures} from '../contracts/night';
import {brigade} from './brigade';
import {contents,type Contents} from './furnishing';
import { createThermalState, stepThermal } from './thermal';
import { createTracerState, snapshotTracer, stepTracer, type TracerTickFlux } from './tracer';
import { openingAfterLoss } from './roof';

export {
  BOX_SMOKE_THRESHOLD,
  JAM_FREE_FIT,
  MARK_HEIGHT_M,
  MASS_BALANCE_TOLERANCE,
  TELEMETRY_SERIES_COUNT,
  computeEstimate,
  describeEstimateModel,
  getRunTelemetry,
  telemetryByteSize,
  type RunTelemetry,
  type TracerTickFlux,
};
export * from './constants';
export { roofOpening, roofExchange } from './roof';

interface PhysicsInputs {
  readonly openStage: boolean;
  readonly roofExchange: boolean;
  readonly load: Contents;
  readonly measures: Measures;
  readonly finalFit: number;
  readonly fabric: Inputs['fabric'];
  readonly portalWidth: number;
  readonly seed: number;
}

interface Trajectory {
  readonly frames: readonly Frame[];
  readonly events: readonly SimEvent[];
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly saved: boolean;
  readonly telemetry: RunTelemetry;
}

function freezeZone(smoke: number, heat: number, dose: number, damage: Damage): ZoneState {
  return Object.freeze({ smoke, heat, dose, damage });
}

/**
 * Pure physics runner.
 * Accepts ONLY { finalFit, fabric, portalWidth, seed, load } — never work/care/initialFit —
 * enforcing by construction that identical finalFit yields identical trajectories.
 */
function runPhysics(phys: PhysicsInputs): Trajectory {
  const seed = normalizeSeed(phys.seed);
  const gate = createGateState({
    finalFit: phys.finalFit,
    portalWidth: phys.portalWidth,
    seed,
  });
  const thermal = createThermalState();
  const attack=nightOf(phys.measures)?brigade(phys.measures):undefined;
  if(attack)thermal.fuel=attack.available;
  const service=attack?{fuel:new Float64Array(LAST_TICK+1),reserve:new Float64Array(LAST_TICK+1),
    delivery:new Float64Array(LAST_TICK+1),response:new Float64Array(LAST_TICK+1)}:undefined;
  const tracer = createTracerState();
  let roof: RunTelemetry['roof'];

  const frames: Frame[] = new Array(LAST_TICK + 1);
  const events: SimEvent[] = [];
  const boxSeries = new Float64Array(LAST_TICK + 1);
  const breachSeries = new Float64Array(LAST_TICK + 1);
  const fireSeries = new Float64Array(LAST_TICK + 1);
  const stageFabricSeries = new Float64Array(LAST_TICK + 1);
  const emitSeries = new Float64Array(LAST_TICK + 1);
  const stageToHallSeries = new Float64Array(LAST_TICK + 1);
  const hallToRoofSeries = new Float64Array(LAST_TICK + 1);
  const roofToHallSeries = new Float64Array(LAST_TICK + 1);
  const exhaustStageSeries = new Float64Array(LAST_TICK + 1);
  const exhaustRoofSeries = new Float64Array(LAST_TICK + 1);
  const depositStageSeries = new Float64Array(LAST_TICK + 1);
  const depositHallSeries = new Float64Array(LAST_TICK + 1);
  const depositRoofSeries = new Float64Array(LAST_TICK + 1);
  const massStageSeries = new Float64Array(LAST_TICK + 1);
  const massHallSeries = new Float64Array(LAST_TICK + 1);
  const massRoofSeries = new Float64Array(LAST_TICK + 1);
  const cumExhaustSeries = new Float64Array(LAST_TICK + 1);
  const cumDepositSeries = new Float64Array(LAST_TICK + 1);
  let cumExhaustAcc = 0;
  let cumDepositAcc = 0;

  let markTick: number | null = null;
  let smokeTick: number | null = null;
  let jamLogged = false;
  let wasContained = false;
  let containLogged = false;
  let containLapseLogged = false;
  const spreadLogged: Record<'hall' | 'roof', boolean> = { hall: false, roof: false };
  const repairableLogged: Record<Zone, boolean> = { stage: false, hall: false, roof: false };
  const lostLogged: Record<Zone, boolean> = { stage: false, hall: false, roof: false };

  events.push(
    Object.freeze({
      tick: 0,
      kind: 'start',
      zone: 'stage',
      cause: 'ignition at stage prompt side (SITE.ignition)',
    }),
  );

  for (let tick = 0; tick <= LAST_TICK; tick++) {
    if (tick > 0) {
      if (!phys.openStage) stepGate(gate, tick, seed);
      const roofOpening = roof ? openingAfterLoss(roof.lossTick, tick) : 0;
      const extraCooling = stepThermal(thermal, {
        roofOpening,
        openM2: gate.openM2,
        closure: gate.closure,
        jammed: gate.jammed,
        fabric: phys.fabric,
        load: phys.load, attack,
        seed,
        tick,
      });
      const extraExhaust = stepTracer(tracer, {
        roofOpening,
        openM2: gate.openM2,
        breachFrac: thermal.breachFrac,
        closure: gate.closure,
        qFire: thermal.qFire,
        portalWidth: phys.portalWidth,
        seed,
        tick,
      });
      if (roof) {
        roof.extraExhaust[tick] = extraExhaust;
        roof.extraCooling[tick] = extraCooling;
      }
    }

    const tr = snapshotTracer(tracer);

    // Record exact sidecar observables aligned to this tick (post-stepTracer,
    // identical alignment point where smokeTick and breach/fire effects are evaluated).
    boxSeries[tick] = tracer.boxConc;
    breachSeries[tick] = thermal.breachFrac;
    fireSeries[tick] = thermal.qFire;
    if(service&&attack){
      service.fuel[tick]=thermal.fuel;service.reserve[tick]=attack.reserve;
      service.delivery[tick]=attack.water;service.response[tick]=attack.outside
    }
    stageFabricSeries[tick] = thermal.char;
    const fx = tracer.flux;
    emitSeries[tick] = fx.emit;
    stageToHallSeries[tick] = fx.stageToHall;
    hallToRoofSeries[tick] = fx.hallToRoof;
    roofToHallSeries[tick] = fx.roofToHall;
    exhaustStageSeries[tick] = fx.exhaustStage;
    exhaustRoofSeries[tick] = fx.exhaustRoof;
    depositStageSeries[tick] = fx.depositStage;
    depositHallSeries[tick] = fx.depositHall;
    depositRoofSeries[tick] = fx.depositRoof;
    massStageSeries[tick] = tracer.mass.stage;
    massHallSeries[tick] = tracer.mass.hall;
    massRoofSeries[tick] = tracer.mass.roof;
    cumExhaustAcc += fx.exhaustStage + fx.exhaustRoof;
    cumDepositAcc += fx.depositStage + fx.depositHall + fx.depositRoof;
    cumExhaustSeries[tick] = cumExhaustAcc;
    cumDepositSeries[tick] = cumDepositAcc;

    // Record ordered milestone events strictly at the tick they occur.
    if (!jamLogged && gate.jammed) {
      jamLogged = true;
      events.push(
        Object.freeze({
          tick,
          kind: 'jam',
          zone: 'stage',
          cause: `guides jammed at closure=${gate.closure.toFixed(4)} (finalFit=${phys.finalFit.toFixed(4)} < ${JAM_FREE_FIT})`,
        }),
      );
    }

    if (markTick === null && gate.edgeY <= MARK_HEIGHT_M + 1e-9) {
      markTick = tick;
      events.push(
        Object.freeze({
          tick,
          kind: 'mark',
          zone: 'stage',
          cause: `bottom edge crossed chalk mark y=${MARK_HEIGHT_M} m`,
        }),
      );
    }

    if (smokeTick === null && tracer.boxDetected) {
      smokeTick = tick;
      events.push(
        Object.freeze({
          tick,
          kind: 'smoke',
          zone: 'hall',
          cause: `box probe concentration reached disclosed threshold ${BOX_SMOKE_THRESHOLD}`,
        }),
      );
    }

    if (!spreadLogged.hall && thermal.heat.hall >= SPREAD_HEAT_THRESHOLD.hall) {
      spreadLogged.hall = true;
      events.push(
        Object.freeze({
          tick,
          kind: 'spread',
          zone: 'hall',
          cause: `hall heat reached ${SPREAD_HEAT_THRESHOLD.hall}`,
        }),
      );
    }

    if (!spreadLogged.roof && thermal.heat.roof >= SPREAD_HEAT_THRESHOLD.roof) {
      spreadLogged.roof = true;
      events.push(
        Object.freeze({
          tick,
          kind: 'spread',
          zone: 'roof',
          cause: `roof heat reached ${SPREAD_HEAT_THRESHOLD.roof}`,
        }),
      );
    }

    if (!wasContained && thermal.contained && !containLogged) {
      containLogged = true;
      events.push(
        Object.freeze({
          tick,
          kind: 'contain',
          zone: 'stage',
          cause: 'stage fire sustained <= 0.05 for >= 2 s with intact screen and bounded hall/roof heat',
        }),
      );
    } else if (wasContained && !thermal.contained && !containLapseLogged) {
      containLapseLogged = true;
      events.push(
        Object.freeze({
          tick,
          kind: 'spread',
          zone: 'stage',
          cause: 'containment lost: fire, heat, or screen breach exceeded sustained ceiling',
        }),
      );
    }
    wasContained = thermal.contained;

    for (const z of ZONES) {
      const dmg = thermal.damage[z];
      if (!repairableLogged[z] && (dmg === 'repairable' || dmg === 'lost')) {
        repairableLogged[z] = true;
        events.push(
          Object.freeze({
            tick,
            kind: 'repairable',
            zone: z,
            cause: `${z} thermal exposure dose reached repairable threshold`,
          }),
        );
      }
      if (!lostLogged[z] && dmg === 'lost') {
        lostLogged[z] = true;
        // The current exposure caused the irreversible failure. Its effects
        // can only enter subsequent steps and cannot move the loss tick.
        if (z === 'roof' && phys.roofExchange) {
          roof = Object.freeze({
            lossTick: tick,
            extraExhaust: new Float64Array(LAST_TICK + 1),
            extraCooling: new Float64Array(LAST_TICK + 1),
          });
        }
        events.push(
          Object.freeze({
            tick,
            kind: 'lost',
            zone: z,
            cause: `${z} thermal exposure dose reached loss threshold`,
          }),
        );
      }
    }

    const frame: Frame = Object.freeze({
      tick,
      closure: gate.closure,
      gapM: gate.gapM,
      openM2: gate.openM2,
      jammed: gate.jammed,
      contained: thermal.contained,
      zones: Object.freeze({
        stage: freezeZone(tr.smoke.stage, thermal.heat.stage, thermal.dose.stage, thermal.damage.stage),
        hall: freezeZone(tr.smoke.hall, thermal.heat.hall, thermal.dose.hall, thermal.damage.hall),
        roof: freezeZone(tr.smoke.roof, thermal.heat.roof, thermal.dose.roof, thermal.damage.roof),
      }),
      balance: Object.freeze({
        emitted: tr.emitted,
        inside: tr.inside,
        removed: tr.removed,
      }),
    });

    frames[tick] = frame;
  }

  const finalFrame = frames[LAST_TICK]!;
  const saved = finalFrame.contained && ZONES.every((z) => finalFrame.zones[z].damage !== 'lost');

  return {
    frames: Object.freeze(frames),
    events: Object.freeze(events),
    markTick,
    smokeTick,
    saved,
    telemetry: Object.freeze({
      portalWidth: phys.portalWidth,
      box: boxSeries,
      ...(roof ? {roof} : {}),
      breach: breachSeries,
      fire: fireSeries,...(service?{service}:{}),
      stageFabric: stageFabricSeries,
      emit: emitSeries,
      stageToHall: stageToHallSeries,
      hallToRoof: hallToRoofSeries,
      roofToHall: roofToHallSeries,
      exhaustStage: exhaustStageSeries,
      exhaustRoof: exhaustRoofSeries,
      depositStage: depositStageSeries,
      depositHall: depositHallSeries,
      depositRoof: depositRoofSeries,
      massStage: massStageSeries,
      massHall: massHallSeries,
      massRoof: massRoofSeries,
      cumExhaust: cumExhaustSeries,
      cumDeposit: cumDepositSeries,
    }),
  };
}

/**
 * Main exported simulation entrypoint required by THE THIRD KNOCK v1 contract.
 */
export const simulate: Simulate = (input) => execute(input,false);

/** A separate visual driver for the chronicle, with no hypothetical screen.
 * It has no price, victory condition or historic clock in the UI. Never feed
 * it to the A/B comparator, receipts or the user's estimate. */
export function openStageFire(): Run{
 return execute({period:'1873',work:'accept',care:'inspect',fabric:'ordinary',initialFit:2/3,portalWidth:SITE.portalWidth,seed:1873},true)
}

function execute(input:Readonly<Inputs>,openStage:boolean):Run {
  const portalWidth = sanitizePortalWidth(input.portalWidth);
  const frozenInput: Inputs = Object.freeze({
    ...roomDelta(input), ...equipment(input),
    ...(input.legacyRoof === true && nightOf(input) ? {legacyRoof:true as const} : {}),
    work: input.work,
    care: input.care,
    fabric: input.fabric,
    initialFit: input.initialFit,
    portalWidth,
    seed: input.seed,
  });

  const estimate = computeEstimate(frozenInput);
  const trajectory = runPhysics({
    openStage,
    roofExchange: !openStage && nightOf(frozenInput) && !frozenInput.legacyRoof,
    load: contents(frozenInput), measures:equipment(frozenInput),
    finalFit: estimate.finalFit,
    fabric: frozenInput.fabric,
    portalWidth: frozenInput.portalWidth,
    seed: frozenInput.seed,
  });

  const run: Run = Object.freeze({
    input: frozenInput,
    estimate,
    events: trajectory.events,
    at(tick: number): Frame {
      return trajectory.frames[clampTick(tick)]!;
    },
    markTick: trajectory.markTick,
    smokeTick: trajectory.smokeTick,
    saved: trajectory.saved,
  });
  registerRunTelemetry(run, trajectory.telemetry);
  return run;
};

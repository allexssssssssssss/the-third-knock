/** A11 — Exterior 1873 Parisian nozzle crews (`src/lance/index.ts`).
 *  Exports `createLance(q)` with direct children `ladder_crew` (at real ladder 1 / jets[1])
 *  and `ground_crew` (at jets[2] with tangent brass lance & flexible ground hose).
 *  Pure deterministic function of absolute (time, attack, water). Zero dt, timers, DOM, lights, or cameras. */
import { Group } from 'three';
import type { Quality } from '../contracts';
import { clamp01 } from '../brigade/geom';
import { createLanceMaterials, CREW_BASIS } from './crewBuilder';
import { buildLadderCrew } from './ladderCrew';
import { buildGroundCrew } from './groundCrew';

export const LANCE_ATTACK_THRESHOLD = 0.32;

export interface LanceCrews {
  root: Group;
  apply(time: number, attack: number, water: number): void;
  dispose(): void;
}

export function createLance(quality: Quality): LanceCrews {
  const root = new Group();
  root.name = 'street_lance_crews';
  root.userData.evidence = 'invented';
  root.userData.basis = CREW_BASIS;

  const mats = createLanceMaterials(quality);
  const ladderCrew = buildLadderCrew(mats, quality);
  const groundCrew = buildGroundCrew(mats, quality);

  root.add(ladderCrew.group, groundCrew.group);

  let disposed = false;

  const apply = (time: number, attack: number, water: number): void => {
    if (disposed) return;
    const t = Number.isFinite(time) ? time : 0;
    const att = clamp01(attack);
    const w = clamp01(water);

    const visible = att > LANCE_ATTACK_THRESHOLD;
    root.visible = visible;
    if (!visible) return;

    ladderCrew.apply(t, w);
    groundCrew.apply(t, w);
    root.updateMatrixWorld(true);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    ladderCrew.dispose();
    groundCrew.dispose();
    mats.dispose();
    root.clear();
    root.removeFromParent();
  };

  apply(0, 1, 0);

  return { root, apply, dispose };
}

export {
  LADDER_X,
  LADDER_BASE_Y,
  LADDER_TOP_Y,
  LADDER_BASE_Z,
  LADDER_CONTACT_Z,
  LADDER_RAIL_HALF_X,
  LADDER_RUNG_COUNT,
  LADDER_RUNG_HALF_W,
  LADDER_RUNG_HALF_H,
  LADDER_RUNG_HALF_D,
  LADDER_RIGHT_RUNG,
  LADDER_LEFT_RUNG,
  ladderRungCenter,
  ladderRailZ,
  getJet1BrassGeometry,
} from './ladderCrew';

export {
  GROUND_HOSE_R,
  GROUND_COLLAR_R,
  GROUND_LANCE_LEN,
  getJet2Geometry,
} from './groundCrew';

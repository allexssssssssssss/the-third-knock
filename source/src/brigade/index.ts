/** A9 — 1873 Parisian street fire brigade (`src/brigade/index.ts`).
 *  Standalone local coordinate frame (metres, Y up, ground y=0, rocker along X, camera +Z, facade -Z).
 *  Zero background, street, lights, cameras, DOM, Math.random, Date.now, or timers. */
import { Group, Vector3 } from 'three';
import type { Quality } from '../contracts';
import { createBrigadeMaterials, disposeBrigadeMaterials } from './materials';
import { buildPump } from './pump';
import {
  LEFT_FIREFIGHTER_SPEC,
  RIGHT_FIREFIGHTER_SPEC,
  buildFirefighter,
} from './firefighter';

export const FOOTPRINT_MAX_X = 2.55;
export const FOOTPRINT_MAX_Z = 1.38;

export interface Brigade {
  root: Group;
  apply(seconds: number, effort: number): void;
  dispose(): void;
}

export function createBrigade(quality: Quality): Brigade {
  const root = new Group();
  root.name = 'street_fire_brigade';
  root.userData.evidence = 'invented';
  root.userData.basis =
    '1873 Paris street hand fire brigade (pompe à bras and two adult sapeurs-pompiers); invented reconstruction';

  const mats = createBrigadeMaterials(quality);
  const pump = buildPump(mats, quality);
  const leftFF = buildFirefighter(LEFT_FIREFIGHTER_SPEC, mats, quality);
  const rightFF = buildFirefighter(RIGHT_FIREFIGHTER_SPEC, mats, quality);

  root.add(pump.group, leftFF.group, rightFF.group);

  let disposed = false;

  // Scratch vectors (zero alloc inside apply)
  const _hLL = new Vector3();
  const _hLR = new Vector3();
  const _hRL = new Vector3();
  const _hRR = new Vector3();

  const apply = (seconds: number, effort: number): void => {
    if (disposed) return;

    const st = pump.apply(seconds, effort);
    pump.rocker.updateMatrixWorld(true);

    // Extract handle target positions strictly in brigade root local space (works even if root is moved/rotated!)
    _hLL.copy(pump.handles.leftLeft.position).applyMatrix4(pump.rocker.matrix);
    _hLR.copy(pump.handles.leftRight.position).applyMatrix4(pump.rocker.matrix);
    _hRL.copy(pump.handles.rightLeft.position).applyMatrix4(pump.rocker.matrix);
    _hRR.copy(pump.handles.rightRight.position).applyMatrix4(pump.rocker.matrix);

    leftFF.apply(_hLL, _hLR, st.strokeNorm, st.effort);
    rightFF.apply(_hRL, _hRR, st.strokeNorm, st.effort);
    root.updateMatrixWorld(true);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    for (const g of pump.geometries) g.dispose();
    for (const g of leftFF.geometries) g.dispose();
    for (const g of rightFF.geometries) g.dispose();
    disposeBrigadeMaterials(mats);
    root.clear();
    root.removeFromParent();
  };

  // Seed default resting pose
  apply(0, 0);

  return { root, apply, dispose };
}

export {
  CYCLE_SECONDS,
  STROKES_PER_CYCLE,
  HOSE_END,
  PUMP_PIVOT_Y,
  PUMP_HALF_SPAN,
  PUMP_ROD_LEN,
  PUMP_GLAND_TOP_Y,
  PUMP_PLUNGER_LEN,
  HANDLE_X,
  HANDLE_GRIP_Z,
  HANDLE_R,
  solvePumpState,
} from './pump';
export { WRIST_OFFSET } from './firefighter';

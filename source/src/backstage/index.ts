/** A8 — Working backstage module (`src/backstage/index.ts`).
 *  Matches existing raked stage geometry from src/theatre/stage.ts without touching shared routes.
 *  Pure world coordinates, zero DOM/lights/cameras/timers/Math.random/Date.now, zero allocs in apply(). */
import { Group, type Object3D } from 'three';
import type { Quality, View, XYZ } from '../contracts';
import { clamp01 } from './geom';
import {
  applySootToBackstageMaterials,
  createBackstageMaterials,
  disposeBackstageMaterials,
} from './materials';
import { buildFlats } from './flats';
import { buildRigging } from './rigging';
import { buildBench } from './bench';

export interface BackstageViewSpec {
  pos: XYZ;
  look: XYZ;
  fov: number;
}

export interface Backstage {
  root: Group;
  views: readonly BackstageViewSpec[];
  apply(v: Readonly<View>, lift: number): void;
  dispose(): void;
}

/** Exactly three usable backstage cameras (near plane 0.028, fov in degrees).
 *  0: Fly tackle, counterweight arbor & through-sightline to auditorium horseshoe.
 *  1: From behind Wing 0's stage-braces toward reverse flats next to A7 protection_store.
 *  2: Intimate carpenter's workbench looking in depth past Wing 3 toward proscenium light. */
const BACKSTAGE_VIEWS: readonly BackstageViewSpec[] = Object.freeze([
  Object.freeze({
    pos: Object.freeze([-4.45, 2.30, -15.35] as const),
    look: Object.freeze([2.05, 5.45, -5.20] as const),
    fov: 66,
  }),
  Object.freeze({
    pos: Object.freeze([-9.45, 1.92, -5.70] as const),
    look: Object.freeze([-6.95, 1.86, -1.95] as const),
    fov: 58,
  }),
  Object.freeze({
    pos: Object.freeze([-4.45, 1.94, -18.52] as const),
    look: Object.freeze([-1.25, 1.62, -9.50] as const),
    fov: 52,
  }),
]);

export function createBackstage(quality: Quality, theatre?: Object3D): Backstage {
  const root = new Group();
  root.name = 'working_backstage';

  const mats = createBackstageMaterials(quality);
  const flats = buildFlats(mats, quality, theatre);
  const rigging = buildRigging(mats, quality);
  const bench = buildBench(mats, quality);

  root.add(flats.group, rigging.group, bench.group);

  let disposed = false;

  const apply = (v: Readonly<View>, lift: number): void => {
    if (disposed) return;

    const isRuin = v.era === 'ruin';
    const isRepaired = v.era === 'repaired';
    const hidden =
      v.era === 'timber' ||
      v.era === 'dismantled' ||
      (!isRuin && !isRepaired && clamp01(v.build) < 0.75);

    root.visible = !hidden;
    if (hidden) {
      flats.apply(0);
      return;
    }

    const effFall = isRepaired ? 0 : isRuin ? 1 : clamp01(v.fall.stage);
    const effSoot = isRepaired ? 0 : isRuin ? 1 : clamp01(v.soot.stage);
    const effLift = clamp01(lift);

    applySootToBackstageMaterials(mats, effSoot);
    flats.apply(effFall);
    rigging.apply(effLift, effFall);
    bench.apply(effFall);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    flats.releasePaint();
    for (const g of flats.geometries) g.dispose();
    for (const g of rigging.geometries) g.dispose();
    for (const g of bench.geometries) g.dispose();
    disposeBackstageMaterials(mats);
    root.clear();
    root.removeFromParent();
  };

  // Seed default resting pose
  apply(
    {
      era: 'opera',
      build: 1,
      age: 0.9,
      fall: { stage: 0, hall: 0, roof: 0, lamp: 0 },
      device: null,
      soot: { stage: 0, hall: 0, roof: 0 },
      time: 0,
    },
    0,
  );

  return { root, views: BACKSTAGE_VIEWS, apply, dispose };
}

export {
  WING_DEPTHS,
  WING_W,
  WING_H,
  BACKDROP_Z,
  BACKDROP_W,
  BACKDROP_H,
  wingInnerX,
} from './flats';
export {
  RIG_Z,
  RIG_Z_B,
  PIECE_CX,
  PIECE_W,
  PIECE_H,
  PIECE_BOT_MIN,
  PIECE_BOT_MAX,
  RIG_TRAVEL,
  RIG_EYE_A_X,
  RIG_EYE_B_X,
  RIG_SHEAVE_R,
  RIG_SHEAVE_Y,
  RIG_HEAD_X,
  RIG_ARBOR_X,
  RIG_ARBOR_H,
  RIG_ARBOR_TOP_AT_ZERO,
  RIG_RETURN_Y,
  RIG_PINRAIL_X,
  RIG_PINRAIL_Y,
  solveRiggingKinematics,
} from './rigging';
export { BENCH_ANCHOR } from './bench';

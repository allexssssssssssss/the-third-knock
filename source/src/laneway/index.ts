/** A12 — 1873 Parisian service lane backdrop (`src/laneway/index.ts`).
 *  Sits flush against existing `adjoining_houses` east face (`x = -28.187`) and south return (`z = -13.850`).
 *  Exports `createLaneway(q)` returning `{ root, apply(state), dispose }`. Zero THREE.Light, timers, or DOM. */
import { Group } from 'three';
import type { Quality } from '../contracts';
import { clamp01, smoothstep } from '../brigade/geom';
import { createLanewayMaterials, LANTERN_POS } from './materials';
import { buildLanewayFacade, CORNER_Z, DOOR_Z, WALL_TOP_Y, WALL_X } from './facade';
import { buildWetPaving } from './wetPaving';

export const LANE_BUILD_GATE = 0.94;

export interface LaneState {
  time: number;
  day: number;
  build: number;
  attack: number;
  water: number;
}

export interface Laneway {
  root: Group;
  apply(state: LaneState): void;
  dispose(): void;
}

const ROOT_BASIS =
  'Artistic reconstruction of an 1873 Parisian service lane behind A11 ground crew (no documented auditorium exit or signage)';

export function createLaneway(quality: Quality): Laneway {
  const root = new Group();
  root.name = 'service_laneway';
  root.userData.evidence = 'invented';
  root.userData.basis = ROOT_BASIS;

  const mats = createLanewayMaterials(quality);
  const facade = buildLanewayFacade(mats, quality);
  const wet = buildWetPaving(mats);

  for (const g of facade.groups) root.add(g);
  root.add(wet.group);

  let disposed = false;

  const apply = (raw: LaneState): void => {
    if (disposed) return;
    const time = Number.isFinite(raw.time) ? raw.time : 0;
    const day = clamp01(raw.day);
    const build = clamp01(raw.build);
    const attack = clamp01(raw.attack);
    const water = clamp01(raw.water);

    const vis = build >= LANE_BUILD_GATE;
    root.visible = vis;
    if (!vis) return;

    const night = 1 - smoothstep(0.15, 0.58, day);
    const flicker = 0.92 + 0.05 * Math.sin(time * 8.7) + 0.03 * Math.cos(time * 14.3);

    mats.uniforms.laneCue.value.set(night, flicker, water, attack);
    mats.uniforms.laneTime.value = time;

    // Modulate glowing gas-lantern glass & additive halo cleanly (off at dawn/day!)
    mats.lanternGlassMat.emissiveIntensity = 3.2 * night * flicker;
    facade.haloMesh.visible = night > 0.01;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    for (const g of facade.geometries) g.dispose();
    wet.geometry.dispose();
    mats.dispose();
    root.clear();
    root.removeFromParent();
  };

  apply({ time: 0, day: 0, build: 1, attack: 1, water: 1 });

  return { root, apply, dispose };
}

export { WALL_X, CORNER_Z, DOOR_Z, WALL_TOP_Y, LANTERN_POS };

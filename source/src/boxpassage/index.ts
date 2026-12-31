/** A14 — Walkable 1821/1873 Parisian Opera first-tier corridor & rabbeted hero box door (`src/boxpassage/index.ts`).
 *  Strictly bounded in x in [9.35, 12.18], z in [1.50, 16.30]. Zero lights, cameras, renderer, DOM, or timers. */
import { Color, Group } from 'three';
import type { Quality } from '../contracts';
import { clamp01 } from '../brigade/geom';
import {
  CAMERA_RADIUS,
  CEIL_Y,
  DOOR_BAYS_Z,
  DOOR_CENTER_Z,
  DOOR_CLEAR_H,
  DOOR_CLEAR_W,
  DOOR_HINGE_X,
  DOOR_HINGE_Z,
  DOOR_LEAF_THICK,
  DOOR_LEAF_W,
  DOOR_MAX_ANGLE,
  DOOR_TOP_Y,
  DOOR_WALL_INNER_X,
  DOOR_WALL_OUTER_X,
  DOOR_Z_MAX,
  DOOR_Z_MIN,
  EAST_WALL_INNER_X,
  EYE_Y,
  FLOOR_Y,
  HERO_CASING_MAX_X,
  HERO_CASING_NORTH_MAX_Z,
  HERO_CASING_SOUTH_MIN_Z,
  HERO_CASING_TOP_MIN_Y,
  NORTH_WALL_INNER_Z,
  SCONCE_POSITIONS_Z,
  SOUTH_WALL_INNER_Z,
  canWalkPassage,
  clearDoorSwing,
  corridorBounds,
  corridorStarts,
  doorAngleRad,
  type CorridorStart,
} from './collision';
import { createPassageMaterials } from './materials';
import { buildCorridorGeometry } from './architecture';

export interface PassageState {
  /** 0 = 1821 opening (warm candle/oil honey glow, clean walls), 1 = 1873 eve of fire (brighter gas-ivory glow, patina/soot) */
  age: number;
  /** 0 = closed, 1 = fully open into corridor */
  door: number;
  /** 0..1 sconce & auditorium doorway illumination */
  lamps: number;
  /** 0..1 upper-ceiling smoke veiling */
  smoke: number;
  /** 0..1 extra sconce/baseboard soot buildup when no local strip is supplied */
  soot: number;
  /** Optional 12 pre-scaled samples at cell centres along +Z (1.62..16.18 m). Copied on apply. */
  sootStrip?: Float32Array;
}

export interface BoxPassage {
  root: Group;
  apply(state: PassageState): void;
  dispose(): void;
}

const ROOT_BASIS =
  'Reconstruction of a first-tier Parisian Opera wood-and-plaster corridor behind the hero box (no surviving drawings or signage)';

// Zero-allocation color endpoints for 1821 honey-amber vs 1873 bright gas-ivory flames/shades
const _flame1821 = new Color(0xffc978);
const _flame1873 = new Color(0xfff6dc);
const _globe1821 = new Color(0xff9b3e);
const _globe1873 = new Color(0xffc36c);
const _halo1821 = new Color(0xff8c2b);
const _halo1873 = new Color(0xffb452);

export function createBoxPassage(quality: Quality): BoxPassage {
  const root = new Group();
  root.name = 'box_passage';
  root.userData.evidence = 'estimate';
  root.userData.basis = ROOT_BASIS;

  const mats = createPassageMaterials(quality);
  const built = buildCorridorGeometry(mats, quality);

  root.add(built.staticGroup);
  root.add(built.doorPivot);

  root.userData.textureBytes = mats.textureBytes;

  let disposed = false;

  const apply = (raw: PassageState): void => {
    if (disposed) return;
    const age = clamp01(raw.age);
    const door = clamp01(raw.door);
    const lamps = clamp01(raw.lamps);
    const smoke = clamp01(raw.smoke);
    const soot = clamp01(raw.soot);

    // Zero-allocation deterministic state writes
    built.doorPivot.rotation.set(0, doorAngleRad(door), 0);
    mats.uniforms.uCue.value.set(age, door, lamps, smoke);
    // The caller can reuse its working buffer immediately, including before the first render.
    const src = raw.sootStrip;
    const dst = mats.uniforms.uSootStrip.value;
    const local = src?.length === dst.length;
    if (local) {
      for (let i = 0; i < dst.length; i++) dst[i] = clamp01(src[i]);
    } else {
      dst.fill(0);
    }
    mats.uniforms.uSoot.value.set(soot, local ? 1 : 0, 0, 0);

    mats.globeMat.emissive.copy(_globe1821).lerp(_globe1873, age);
    mats.globeMat.emissiveIntensity = 0.05 + lamps * (0.68 + 0.36 * age);

    mats.flameMat.color.copy(_flame1821).lerp(_flame1873, age);
    built.flameMesh.visible = lamps > 0.01;

    mats.haloMat.color.copy(_halo1821).lerp(_halo1873, age);
    mats.haloMat.opacity = 0.28 * lamps * (0.72 + 0.28 * age);
    built.haloMesh.visible = lamps > 0.01;

    mats.smokeMat.opacity = 0.34 * smoke;
    built.smokeMesh.visible = smoke > 0.01;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    for (const g of built.geometries) g.dispose();
    mats.dispose();
    root.clear();
    root.removeFromParent();
  };

  apply({ age: 0, door: 1, lamps: 1, smoke: 0, soot: 0 });

  return { root, apply, dispose };
}

export {
  corridorBounds,
  canWalkPassage,
  clearDoorSwing,
  corridorStarts,
  doorAngleRad,
  FLOOR_Y,
  CEIL_Y,
  EYE_Y,
  CAMERA_RADIUS,
  DOOR_CENTER_Z,
  DOOR_CLEAR_W,
  DOOR_CLEAR_H,
  DOOR_Z_MIN,
  DOOR_Z_MAX,
  DOOR_TOP_Y,
  DOOR_WALL_OUTER_X,
  DOOR_WALL_INNER_X,
  EAST_WALL_INNER_X,
  NORTH_WALL_INNER_Z,
  SOUTH_WALL_INNER_Z,
  DOOR_HINGE_X,
  DOOR_HINGE_Z,
  DOOR_LEAF_W,
  DOOR_LEAF_THICK,
  DOOR_MAX_ANGLE,
  DOOR_BAYS_Z,
  SCONCE_POSITIONS_Z,
  HERO_CASING_MAX_X,
  HERO_CASING_NORTH_MAX_Z,
  HERO_CASING_SOUTH_MIN_Z,
  HERO_CASING_TOP_MIN_Y,
  type CorridorStart,
};

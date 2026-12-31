/** A24 — Isolated auditorium exit craftsmanship module (`src/doorcraft/index.ts`).
 *  Contract: `createDoorCraft(q: Quality): { root, apply(v, working?), dispose() }`.
 *  - World coordinates (`0,0,0`), sibling to `ground_floor_passages`.
 *  - Visibility parity with `Passages`: `era !== 'timber' && era !== 'dismantled' && build >= 0.72`.
 *  - Zero physical lights, zero shadow passes, zero external textures, zero per-frame allocations.
 *  - Artistic reconstruction (`evidence = 'invented'`). */
import { Group, Mesh } from 'three';
import type { Quality, View } from '../contracts';
import { buildDoorCraftGeometries, type DoorCraftGeometries } from './geometry';
import { createDoorMaterials } from './materials';

const BASIS =
  'Mid-19th-century French theatre exit carpentry, cast-bronze lantern cages, leaf hardware, ' +
  'relief keystones, botanical spandrels, and stair brasswork reconstructed around Debret PLANS GF 227 f19 openings.';

export function createDoorCraft(q: Quality): {
  root: Group;
  apply(v: View, working?: boolean): void;
  dispose(): void;
} {
  const root = new Group();
  root.name = 'door_craft';
  root.userData = { evidence: 'invented', basis: BASIS };

  const geos: DoorCraftGeometries = buildDoorCraftGeometries(q);
  const mats = createDoorMaterials(q);
  const meshes: Mesh[] = [];

  const attach = (name: string, geo: Mesh['geometry'], mat: Mesh['material']): void => {
    const m = new Mesh(geo, mat);
    m.name = name;
    m.castShadow = false;
    m.receiveShadow = false;
    m.userData = { evidence: 'invented', basis: BASIS };
    root.add(m);
    meshes.push(m);
  };

  attach('doorcraft_joinery', geos.joinery, mats.joinery);
  attach('doorcraft_gilt', geos.gilt, mats.gilt);
  attach('doorcraft_bronze', geos.bronze, mats.bronze);
  if (geos.stucco && mats.stucco) {
    attach('doorcraft_stucco', geos.stucco, mats.stucco);
  }

  let disposed = false;

  const apply = (v: View, working = false): void => {
    if (disposed) return;
    root.visible = v.era !== 'timber' && v.era !== 'dismantled' && v.build >= 0.72;
    if (!root.visible) return;
    mats.apply(v, working);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const m of meshes) {
      root.remove(m);
      m.geometry.dispose();
    }
    mats.dispose();
  };

  return { root, apply, dispose };
}

export { buildDoorCraftGeometries } from './geometry';
export type { SupportCheck } from './builder';

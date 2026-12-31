/** A7 — Night stage protection equipment module (`src/protection/index.ts`).
 *  Three player-selectable historic variants:
 *   1. store='depot'    (spare scenery rack emptied; Gazette des tribunaux, 3 Apr 1840 precedent)
 *   2. water='pump'     (manual twin-piston lever pump, tank & leather hose; Odéon Paris precedent)
 *   3. attic='partition'(masonry firewall above proscenium arch; Albert Cavos, 1847 precedent)
 *  Pure world coordinates, zero DOM/lights/cameras/scene, zero runtime sim imports, zero allocs in apply(). */
import { Group } from 'three';
import type { Measures, Quality, View } from '../contracts';
import { applySootToMaterials, createProtectionMaterials, disposeProtectionMaterials } from './materials';
import { buildStore } from './store';
import { buildWater } from './water';
import { buildAttic } from './attic';

export interface ProtectionService {
  reserve: number;
  delivery: number;
}

export interface Protection {
  root: Group;
  apply(view: Readonly<View>, measures: Readonly<Measures>, service: Readonly<ProtectionService>): void;
  dispose(): void;
}

export type CreateProtection = (quality: Quality) => Protection;

export function createProtection(quality: Quality): Protection {
  const root = new Group();
  root.name = 'night_protection';

  const mats = createProtectionMaterials(quality);
  const store = buildStore(mats, quality);
  const water = buildWater(mats, quality);
  const attic = buildAttic(mats, quality);

  root.add(store.group, water.group, attic.group);

  let disposed = false;

  const apply = (
    view: Readonly<View>,
    measures: Readonly<Measures>,
    service: Readonly<ProtectionService>,
  ): void => {
    if (disposed) return;

    const hidden =
      view.era === 'timber' ||
      view.era === 'dismantled' ||
      view.build < 0.85;
    root.visible = !hidden;
    if (hidden) return;

    const isRepaired = view.era === 'repaired';
    const isRuin = view.era === 'ruin';

    const stageSoot = isRepaired ? 0 : isRuin ? 1 : view.soot.stage;
    const roofSoot = isRepaired ? 0 : isRuin ? 1 : view.soot.roof;
    const fallStage = isRepaired ? 0 : isRuin ? 1 : view.fall.stage;
    const fallRoof = isRepaired ? 0 : isRuin ? 1 : view.fall.roof;

    applySootToMaterials(mats, stageSoot, roofSoot);

    const showStock = measures.store !== 'depot';
    const usePump = measures.water === 'pump';
    const hasPartition = measures.attic === 'partition';

    store.apply(showStock, fallStage, isRuin);
    water.apply(usePump, view.time, service.reserve, service.delivery, fallStage, isRuin);
    attic.apply(hasPartition, fallRoof, isRuin);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const g of store.geometries) g.dispose();
    for (const g of water.geometries) g.dispose();
    for (const g of attic.geometries) g.dispose();
    disposeProtectionMaterials(mats);
    root.removeFromParent();
  };

  return { root, apply, dispose };
}

export {
  PUMP_GLAND_TOP_Y,
  PUMP_HALF_SPAN_A,
  PUMP_PLUNGER_LEN,
  PUMP_PIVOT_Y,
  PUMP_ROD_LEN_L,
  PUMP_STROKE_FREQ_HZ,
  solvePumpKinematics,
} from './water';
export { STORE_ANCHOR } from './store';
export { WATER_ANCHOR } from './water';
export { ATTIC_Z } from './attic';

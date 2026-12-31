/** Public contract for A26 mahogany handrail restoration (`src/railRepair`).
 *  Replaces only `geometry` and `material` on existing `hero_notch_repair_inlay`
 *  and `hero_notch_repair_pins` inside `theatre.root`, keeping their exact names,
 *  object references, parent, and `eras.ts` visibility control intact.
 *  Adds 1 optional child mesh (`hero_notch_repair_key`) strictly under
 *  `hero_notch_repair_inlay` so `eras.ts` toggles it automatically. */
import { Mesh, type BufferGeometry, type Group, type Material } from 'three';
import type { Quality, View } from '../contracts';
import {
  buildBrassPinsGeometry,
  buildKerfAndButterflyGeometry,
  buildScarfInlayGeometry,
} from './geometry';
import { createRailRepairMaterials } from './materials';

export interface RailRepairHandle {
  apply(v: View): void;
  dispose(): void;
}

const BASIS =
  'Conforming nineteenth-century Parisian cabinetmaker scarf splice (enture), butterfly key (papillon), hide-glue kerf seam, and turned brass pinning dowels keeping the 1821 chisel gouge unobstructed.';

interface MeshSnapshot {
  mesh: Mesh;
  geometry: BufferGeometry;
  material: Material | Material[];
  userData: Record<string, unknown>;
  castShadow: boolean;
  receiveShadow: boolean;
}

function captureSnapshot(mesh: Mesh): MeshSnapshot {
  return {
    mesh,
    geometry: mesh.geometry,
    material: mesh.material,
    userData: { ...mesh.userData },
    castShadow: mesh.castShadow,
    receiveShadow: mesh.receiveShadow,
  };
}

function restoreSnapshot(snap: MeshSnapshot): void {
  snap.mesh.geometry = snap.geometry;
  snap.mesh.material = snap.material;
  snap.mesh.castShadow = snap.castShadow;
  snap.mesh.receiveShadow = snap.receiveShadow;
  for (const key of Object.keys(snap.mesh.userData)) {
    delete snap.mesh.userData[key];
  }
  Object.assign(snap.mesh.userData, snap.userData);
}

export function createRailRepair(root: Group, q: Quality): RailRepairHandle {
  const inlayObj = root.getObjectByName('hero_notch_repair_inlay');
  const pinsObj = root.getObjectByName('hero_notch_repair_pins');
  if (!(inlayObj instanceof Mesh)) {
    throw new Error('createRailRepair: missing Mesh "hero_notch_repair_inlay" in theatre root');
  }
  if (!(pinsObj instanceof Mesh)) {
    throw new Error('createRailRepair: missing Mesh "hero_notch_repair_pins" in theatre root');
  }

  const inlaySnap = captureSnapshot(inlayObj);
  const pinsSnap = captureSnapshot(pinsObj);

  const scarfGeo = buildScarfInlayGeometry(q);
  const keyGeo = buildKerfAndButterflyGeometry(q);
  const pinsGeo = buildBrassPinsGeometry(q);
  const mats = createRailRepairMaterials(q);

  inlayObj.geometry = scarfGeo;
  inlayObj.material = mats.scarfWoodMat;
  inlayObj.castShadow = false;
  inlayObj.receiveShadow = true;
  inlayObj.userData.evidence = 'invented';
  inlayObj.userData.basis = BASIS;

  pinsObj.geometry = pinsGeo;
  pinsObj.material = mats.brassPinsMat;
  pinsObj.castShadow = false;
  pinsObj.receiveShadow = true;
  pinsObj.userData.evidence = 'invented';
  pinsObj.userData.basis = BASIS;

  // Single optional child directly under `hero_notch_repair_inlay` so `eras.ts` hides it automatically.
  const keyMesh = new Mesh(keyGeo, mats.keyKerfMat);
  keyMesh.name = 'hero_notch_repair_key';
  keyMesh.castShadow = false;
  keyMesh.receiveShadow = true;
  keyMesh.userData = { evidence: 'invented', basis: BASIS };
  inlayObj.add(keyMesh);

  let disposed = false;

  const apply = (v: View): void => {
    if (disposed) return;
    mats.applyView(v);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    inlayObj.remove(keyMesh);
    restoreSnapshot(inlaySnap);
    restoreSnapshot(pinsSnap);
    scarfGeo.dispose();
    keyGeo.dispose();
    pinsGeo.dispose();
    mats.dispose();
  };

  return { apply, dispose };
}

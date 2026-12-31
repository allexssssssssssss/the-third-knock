/** A35 · Isolated foyer ceiling-breach & fallen-debris contact module.
 *  Artistic hypothesis only — zero new obstacles, physics, or screen-space effects.
 *
 *  Public API:
 *    createFoyerRubble(root: Group, quality: Quality) -> { root, update, dispose }
 *
 *  Budget:
 *    - Exactly 2 draw calls when active (0 when inactive)
 *    - <= 6,000 tris High, <= 3,000 tris Low
 *    - 0 textures, 0 new THREE.Light instances, lazy allocation
 *    - Strictly inactive (visible = false, 0 pixel diff) unless cold === true && collapse >= 0.92 */
import { Group, Mesh, MeshStandardMaterial, type BufferGeometry, type ShaderMaterial } from 'three';
import type { Quality } from '../contracts';
import { createDepositMaterial } from './deposit';
import {
  buildDepositGeometry,
  buildSolidRubbleGeometry,
  clampSoot,
  COLLAPSE_THRESHOLD,
  isFoyerRubbleActive,
} from './geometry';

export {
  BUST_PEDESTAL_BOUNDS,
  COLLAPSE_THRESHOLD,
  FOYER_H,
  FOYER_X,
  FOYER_Z,
  isFoyerRubbleActive,
  isInsideBustPedestal,
  isInsideLandedSlab,
  LANDED_SLABS,
  OPENING_CUTS,
  TRACE_KEEPOUT_RADIUS,
  TRACE_SLAB_0,
} from './geometry';
export { auditDepositGlsl, createDepositMaterial, DEPOSIT_FS, DEPOSIT_VS } from './deposit';

export interface FoyerRubbleHandle {
  root: Group;
  update(cold: boolean, collapse: number, soot: number): void;
  dispose(): void;
}

const META = Object.freeze({
  evidence: 'invented',
  basis: 'A35 artistic study: jagged ceiling plaster fracture, splintered laths, recessed charred attic cavity and matte floor soot/plaster dust contact for cold post-fire foyer inspection.',
});

export const FOYER_INTEGRATION_GUIDE = `
// 1. src/director/galleryStage.ts — import:
import { createFoyerRubble, type FoyerRubbleHandle } from '../foyerRubble';

// 2. GalleryStage field & constructor (only when place === 'foyer'):
private foyerRubble?: FoyerRubbleHandle;
if (foyer) this.foyerRubble = createFoyerRubble(model.root, quality);

// 3. GalleryStage.apply(...) — immediately after this.model.apply(state):
this.foyerRubble?.update(!!source.plate, collapse, soot);

// 4. GalleryStage.dispose():
this.foyerRubble?.dispose();
`.trim();

export function createFoyerRubble(root: Group, quality: Quality): FoyerRubbleHandle {
  const group = new Group();
  group.name = 'foyer_rubble';
  group.visible = false;
  group.userData = { ...META };
  root.add(group);

  let built = false;
  let disposed = false;
  let solidGeo: BufferGeometry | undefined;
  let depositGeo: BufferGeometry | undefined;
  let solidMat: MeshStandardMaterial | undefined;
  let depositMat: ShaderMaterial | undefined;

  function ensureBuilt() {
    if (built) return;
    built = true;

    solidGeo = buildSolidRubbleGeometry(quality);
    solidMat = new MeshStandardMaterial({
      name: 'foyer_rubble_solid_mat',
      vertexColors: true,
      roughness: 0.91,
      metalness: 0.0,
    });
    const solidMesh = new Mesh(solidGeo, solidMat);
    solidMesh.name = 'foyer_rubble_solid';
    solidMesh.castShadow = false;
    solidMesh.receiveShadow = false;
    solidMesh.userData = { ...META };

    depositGeo = buildDepositGeometry(quality);
    depositMat = createDepositMaterial();
    const depositMesh = new Mesh(depositGeo, depositMat);
    depositMesh.name = 'foyer_rubble_deposit';
    depositMesh.castShadow = false;
    depositMesh.receiveShadow = false;
    depositMesh.renderOrder = 1;
    depositMesh.userData = { ...META };

    group.add(solidMesh, depositMesh);
  }

  function update(cold: boolean, collapse: number, soot: number): void {
    if (disposed) return;
    if (!isFoyerRubbleActive(cold, collapse)) {
      if (group.visible) group.visible = false;
      return;
    }
    ensureBuilt();
    const s = clampSoot(soot);
    if (depositMat) {
      depositMat.uniforms.uCollapse.value = Math.min(1, Math.max(COLLAPSE_THRESHOLD, collapse));
      depositMat.uniforms.uSoot.value = s;
    }
    if (solidMat) {
      // Subtle soot darkening without flattening plaster fracture highlights
      const k = 1 - 0.14 * s;
      solidMat.color.setRGB(k, k * 0.99, k * 0.97);
    }
    group.visible = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    group.removeFromParent();
    solidGeo?.dispose();
    depositGeo?.dispose();
    solidMat?.dispose();
    depositMat?.dispose();
    solidGeo = undefined;
    depositGeo = undefined;
    solidMat = undefined;
    depositMat = undefined;
    group.clear();
  }

  return { root: group, update, dispose };
}

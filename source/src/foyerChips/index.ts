/** A36 · Isolated foyer rubble silhouette improvement module.
 *  Improves ONLY the static `rubble` mesh geometry (active when `collapse >= 0.92`),
 *  replacing pointed cone crumbs and rectangular rails with stepped plaster chunks,
 *  oblique shards, classical gilded cornice profiles, paired end splinters, and
 *  flaked gilding rim chips.
 *
 *  Preserves the exact original mesh, material (`annex_chips`), attributes
 *  (`position`, `color`, `uv`, `normal` + `Uint16` index), color bounds, C52
 *  shader bands, `renderOrder`, name, transforms, visibility, and shared disposal.
 *  0 extra meshes, 0 extra draw calls, 0 shader changes. */
import { BufferGeometry, Mesh, MeshStandardMaterial, type Group } from 'three';
import type { Quality } from '../contracts';
import { buildFoyerChipsGeometry } from './geometry';

export {
  buildFoyerChips,
  buildFoyerChipsGeometry,
  BUST_PEDESTAL_BOUNDS,
  CHIP_PALETTE,
  COLLAPSE_THRESHOLD,
  FOYER_H,
  isBlockedByFoyerMask,
  isFoyerWalkZone,
  isInsideBustPedestal,
  isInsideLandedSlab,
  LANDED_SLABS,
  OPENING_CUTS,
  RAIL_SPECS,
  RAIL_TRIM,
  RING_ARCS,
  RING_CX,
  RING_CZ,
  RING_RADIUS,
  RING_TUBE_R,
  SLAB_TOP_Y,
  supportHeightAt,
  TRACE_KEEPOUT_RADIUS,
  TRACE_SLAB_0,
} from './geometry';
export type { BeamSpec, BuildResult, BuildStats, CutSample, FragmentPlacement, RingArcSpec, SlabFootprint } from './geometry';

export interface FoyerChipsHandle {
  apply(on: boolean): void;
  dispose(): void;
}

interface LiveEntry {
  quality: Quality;
  handle: FoyerChipsHandle;
}

const live = new WeakMap<Mesh, LiveEntry>();

export const FOYER_CHIPS_INTEGRATION_GUIDE = `
// 1. src/director/galleryStage.ts — import:
import { createFoyerChips, type FoyerChipsHandle } from '../foyerChips';

// 2. GalleryStage constructor (only when place === 'foyer'), after createFoyerRubble & createSlabSurface:
private foyerChips?: FoyerChipsHandle;
if (foyer) {
  this.breach = createFoyerRubble(model.root, quality);
  createSlabSurface(model.root);
  this.foyerChips = createFoyerChips(model.root, quality);
}

// 3. Optional A/B toggle (enabled by default):
this.foyerChips?.apply(false); // exact original geometry
this.foyerChips?.apply(true);  // improved A36 geometry

// 4. GalleryStage.dispose() (also auto-disposed when original rubble geometry is disposed by model.dispose()):
this.foyerChips?.dispose();
`.trim();

/** Install once on the foyer model, after `createFoyerRubble` and `createSlabSurface`.
 *  Swaps only `rubble.geometry` between the original and improved deterministic buffers. */
export function createFoyerChips(root: Group, quality: Quality, enabled = true): FoyerChipsHandle {
  const mesh = root.getObjectByName('rubble');
  const material = mesh instanceof Mesh ? mesh.material : undefined;
  if (
    root.name !== 'annex_foyer' ||
    !(mesh instanceof Mesh) ||
    !(mesh.geometry instanceof BufferGeometry) ||
    !(material instanceof MeshStandardMaterial) ||
    material.name !== 'annex_chips' ||
    !material.vertexColors
  ) {
    return { apply() {}, dispose() {} };
  }

  const prior = live.get(mesh);
  if (prior) {
    if (prior.quality === quality) {
      prior.handle.apply(enabled);
      return prior.handle;
    }
    prior.handle.dispose();
  }

  const originalGeo = mesh.geometry;
  const improvedGeo = buildFoyerChipsGeometry(quality);
  let disposed = false;

  const apply = (on: boolean): void => {
    if (disposed || live.get(mesh)?.handle !== handle) return;
    mesh.geometry = on ? improvedGeo : originalGeo;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (live.get(mesh)?.handle === handle) live.delete(mesh);
    originalGeo.removeEventListener('dispose', dispose);
    if (mesh.geometry === improvedGeo) mesh.geometry = originalGeo;
    improvedGeo.dispose();
  };

  const handle: FoyerChipsHandle = { apply, dispose };
  live.set(mesh, { quality, handle });
  originalGeo.addEventListener('dispose', dispose);
  apply(enabled);
  return handle;
}

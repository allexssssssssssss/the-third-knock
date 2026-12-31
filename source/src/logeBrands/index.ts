/**
 * P37 · Falling embers from the theatre boxes (src/logeBrands/index.ts).
 *
 * Exports
 *   createLogeBrands(quality: Quality) → {
 *     root: THREE.Group,
 *     apply(field: Float32Array, seconds: number, scale: number, upper: number): void,
 *     dispose(): void,
 *   }
 *
 * - World coordinates with an identity transform on root.
 * - One InstancedMesh, one draw call at either quality and none on empty frames.
 * - High detail stays below 3,500 live triangles (240 × 14 = 3,360).
 * - Low detail stays below 1,200 live triangles (140 × 8 = 1,120).
 * - No allocations in apply().
 * - Works with WebGL2, fog and tone mapping.
 */
import { Group, InstancedBufferAttribute, InstancedMesh } from 'three';
import type { Quality } from '../contracts/index';
import {
  MAX_INSTANCES_HIGH,
  MAX_INSTANCES_LOW,
  createBrandGeometry,
} from './geometry';
import {
  buildPockets,
  populateInstances,
  type InstanceBuffers,
  type PopulateStats,
} from './pockets';
import { createLogeBrandsMaterial } from './shader';

export {
  HERO_NOTCH_CLEAR_HALF_Z,
  HERO_NOTCH_Z,
  MAX_INSTANCES_HIGH,
  MAX_INSTANCES_LOW,
  PIT_PORTAL_Z_MAX,
  PIT_PORTAL_Z_MIN,
  SAFE_Z_MAX,
  SAFE_Z_MIN,
  TIER_OFFSET,
  TIER_Y_FLOOR,
  TIER_Y_RAIL,
  TIER_Y_SOFFIT,
  TRIS_PER_BRAND_HIGH,
  TRIS_PER_BRAND_LOW,
  createBrandGeometry,
  isForbiddenEdgeZone,
  parterreSafeY,
  safeCeilingY,
  safeFloorY,
  sampleParapetEdge,
} from './geometry';

export {
  EXPECTED_FIELD_LENGTH,
  KIND_BRAND,
  KIND_DUST,
  KIND_TAIL,
  buildPockets,
  populateInstances,
  samplePocketDrive,
  transformLocalVertex,
  type InstanceBuffers,
  type PocketDrive,
  type PocketSpec,
  type PopulateStats,
} from './pockets';

export interface LogeBrandsHandle {
  readonly root: Group;
  apply(field: Float32Array, seconds: number, scale: number, upper: number): void;
  dispose(): void;
}

const SHARED_POCKETS = buildPockets();

export function createLogeBrands(quality: Quality): LogeBrandsHandle {
  const high = quality === 'high';
  const maxInstances = high ? MAX_INSTANCES_HIGH : MAX_INSTANCES_LOW;

  const root = new Group();
  root.name = 'loge_brands';
  root.visible = false;
  root.matrixAutoUpdate = true;
  root.userData = {
    evidence: 'invented',
    basis:
      `Illustrative falling charred brands (${quality}) detached from real Salle Le Peletier ` +
      `box-rail edges, driven solely by current-frame BoxFronts.field R (muted G for smouldering); ` +
      `zero lights, textures, or simulation side effects.`,
  };

  const geo = createBrandGeometry(quality);
  const material = createLogeBrandsMaterial();

  const posArr = new Float32Array(maxInstances * 3);
  const quatArr = new Float32Array(maxInstances * 4);
  const scaleArr = new Float32Array(maxInstances * 3);
  const stateArr = new Float32Array(maxInstances * 4);
  const metaArr = new Float32Array(maxInstances * 2);

  const posAttr = new InstancedBufferAttribute(posArr, 3);
  const quatAttr = new InstancedBufferAttribute(quatArr, 4);
  const scaleAttr = new InstancedBufferAttribute(scaleArr, 3);
  const stateAttr = new InstancedBufferAttribute(stateArr, 4);
  const metaAttr = new InstancedBufferAttribute(metaArr, 2);

  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aQuat', quatAttr);
  geo.setAttribute('aScale', scaleAttr);
  geo.setAttribute('aState', stateAttr);
  geo.setAttribute('aMeta', metaAttr);

  const mesh = new InstancedMesh(geo, material, maxInstances);
  mesh.name = high ? 'loge_brands_high' : 'loge_brands_low';
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 7;
  mesh.userData = { ...root.userData };
  root.add(mesh);

  const buffers: InstanceBuffers = {
    pos: posArr,
    quat: quatArr,
    scale: scaleArr,
    state: stateArr,
    meta: metaArr,
  };
  const stats: PopulateStats = { count: 0, brands: 0, tails: 0, dust: 0 };
  let disposed = false;

  const apply = (field: Float32Array, seconds: number, scale: number, upper: number): void => {
    if (disposed) return;

    const count = populateInstances(quality, SHARED_POCKETS, field, seconds, scale, upper, buffers, stats);
    mesh.count = count;
    const active = count > 0;
    mesh.visible = active;
    root.visible = active;

    if (active) {
      posAttr.needsUpdate = true;
      quatAttr.needsUpdate = true;
      scaleAttr.needsUpdate = true;
      stateAttr.needsUpdate = true;
      metaAttr.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    mesh.visible = false;
    mesh.count = 0;
    root.remove(mesh);
    mesh.dispose();
    geo.dispose();
    material.dispose();
  };

  return { root, apply, dispose };
}

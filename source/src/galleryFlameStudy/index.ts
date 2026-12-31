/** Isolated reversible attachment for A32 GalleryStage doorway flame study.
 *  Zero runtime `three` imports so it bundles cleanly as IIFE for Playwright
 *  in-memory injection against C46 Play HTML.
 *
 *  Strictly protects auditorium Stage.fire (`hall-radiance` / `BOX_FRONT` /
 *  main `stage-radiance` span) and StreetStage (`ROOF_DRAFT` / `rue_le_peletier`). */
import type { Group, Scene } from 'three';
import { patchGalleryFlameShader } from './patch';

export {
  GALLERY_INTEGRATION_GUIDE,
  GALLERY_ORIGINAL_ANCHOR,
  GALLERY_REFINED_GLSL,
  countTextureSamples,
  isGalleryFlamePatched,
  patchGalleryFlameShader,
} from './patch';

interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

interface DuckShaderMaterial {
  isShaderMaterial?: boolean;
  defines?: Record<string, unknown>;
  uniforms?: {
    span?: { value?: Vec3Like };
    [key: string]: unknown;
  };
  fragmentShader?: string;
  needsUpdate?: boolean;
}

interface DuckObject {
  isMesh?: boolean;
  name?: string;
  parent?: DuckObject | null;
  material?: DuckShaderMaterial;
  traverse(cb: (o: DuckObject) => void): void;
}

export type GalleryFlameTarget =
  | { scene?: Pick<Scene, 'name'>; fire: { group: Group } }
  | Group;

export interface GalleryFlameStudyHandle {
  enable(): void;
  disable(): void;
  dispose(): void;
  isEnabled(): boolean;
  patchedCount(): number;
}

interface TargetEntry {
  mat: DuckShaderMaterial;
  originalFrag: string;
  patchedFrag: string;
}

function findRootSceneName(target: GalleryFlameTarget, group: DuckObject): string {
  if ('fire' in target && target.scene && typeof target.scene.name === 'string') {
    return target.scene.name;
  }
  let cur: DuckObject | null | undefined = group;
  while (cur?.parent) cur = cur.parent;
  return typeof cur?.name === 'string' ? cur.name : '';
}

/** Attaches strictly to verified `GalleryStage` volumetric fire materials.
 *  Throws without mutating anything if given auditorium stage/hall fire,
 *  exterior street `ROOF_DRAFT` fire, or any non-`inspection_*` scene. */
export function attachGalleryFlameStudy(target: GalleryFlameTarget): GalleryFlameStudyHandle {
  const group = ('fire' in target ? target.fire.group : target) as unknown as DuckObject;
  if (!group || typeof group.traverse !== 'function') {
    throw new Error('attachGalleryFlameStudy: invalid fire group target');
  }

  const sceneName = findRootSceneName(target, group);
  if (sceneName && !sceneName.startsWith('inspection_')) {
    throw new Error(
      `attachGalleryFlameStudy: refusing non-gallery scene "${sceneName}" (only inspection_* allowed)`,
    );
  }

  // First pass: validate ALL meshes before patching ANY material.
  const materialsToPatch: DuckShaderMaterial[] = [];
  const seen = new Set<DuckShaderMaterial>();

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.name === 'hall-radiance') {
      throw new Error('attachGalleryFlameStudy: refusing auditorium fire group containing hall-radiance');
    }
    const mat = obj.material;
    if (!mat || !mat.isShaderMaterial) return;
    if (mat.defines?.BOX_FRONT) {
      throw new Error('attachGalleryFlameStudy: refusing BOX_FRONT auditorium shader material');
    }
    if (mat.defines?.ROOF_DRAFT) {
      throw new Error('attachGalleryFlameStudy: refusing ROOF_DRAFT exterior shader material');
    }
    if (obj.name !== 'stage-radiance') return;
    const span = mat.uniforms?.span?.value;
    if (span && (span.x > 8 || span.y > 8 || span.z > 4)) {
      throw new Error(
        `attachGalleryFlameStudy: refusing oversized main-stage volume (${span.x.toFixed(2)}x${span.y.toFixed(2)}x${span.z.toFixed(2)})`,
      );
    }
    if (typeof mat.fragmentShader !== 'string') return;
    if (seen.has(mat)) return;
    seen.add(mat);
    materialsToPatch.push(mat);
  });

  if (materialsToPatch.length === 0) {
    throw new Error('attachGalleryFlameStudy: no verified GalleryStage flame materials found');
  }

  const entries: TargetEntry[] = materialsToPatch.map((mat) => ({
    mat,
    originalFrag: mat.fragmentShader as string,
    patchedFrag: patchGalleryFlameShader(mat.fragmentShader as string),
  }));

  let enabled = false;
  let disposed = false;

  const enable = (): void => {
    if (disposed || enabled) return;
    for (const e of entries) {
      e.mat.fragmentShader = e.patchedFrag;
      e.mat.needsUpdate = true;
    }
    enabled = true;
  };

  const disable = (): void => {
    if (!enabled) return;
    for (const e of entries) {
      if (e.mat.fragmentShader === e.patchedFrag) {
        e.mat.fragmentShader = e.originalFrag;
        e.mat.needsUpdate = true;
      }
    }
    enabled = false;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    disable();
    entries.length = 0;
  };

  return {
    enable,
    disable,
    dispose,
    isEnabled: () => enabled,
    patchedCount: () => entries.length,
  };
}

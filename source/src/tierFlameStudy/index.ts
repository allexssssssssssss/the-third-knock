/** Isolated reversible attachment for A30 volumetric tier-flame study.
 *  Zero runtime `three` imports so it bundles cleanly into standalone tests and
 *  in-memory Playwright A/B injection against C46 Night and Play HTML. */
import type { Group } from 'three';
import { patchBoxFrontShader } from './patch';

export {
  BOX_FRONT_ORIGINAL_ANCHOR,
  BOX_FRONT_REFINED_GLSL,
  countTextureSamples,
  isBoxFrontPatched,
  patchBoxFrontShader,
} from './patch';

interface DuckShaderMaterial {
  isShaderMaterial?: boolean;
  defines?: Record<string, unknown>;
  fragmentShader?: string;
  needsUpdate?: boolean;
}

interface DuckMesh {
  isMesh?: boolean;
  name?: string;
  material?: DuckShaderMaterial;
  traverse(cb: (o: DuckMesh) => void): void;
}

export interface TierFlameStudyHandle {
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

/** Attaches strictly to `hall-radiance` ShaderMaterials with `defines.BOX_FRONT`.
 *  Leaves `stage-radiance`, `ROOF_DRAFT`, geometry, uniforms, and draw calls untouched. */
export function attachTierFlameStudy(fireGroup: Group): TierFlameStudyHandle {
  const entries: TargetEntry[] = [];
  const seen = new Set<DuckShaderMaterial>();

  (fireGroup as unknown as DuckMesh).traverse((obj) => {
    if (!obj.isMesh || obj.name !== 'hall-radiance') return;
    const mat = obj.material;
    if (!mat || !mat.isShaderMaterial || seen.has(mat)) return;
    if (!mat.defines || !mat.defines.BOX_FRONT || mat.defines.ROOF_DRAFT) return;
    if (typeof mat.fragmentShader !== 'string') return;
    seen.add(mat);
    entries.push({
      mat,
      originalFrag: mat.fragmentShader,
      patchedFrag: patchBoxFrontShader(mat.fragmentShader),
    });
  });

  if (entries.length === 0) {
    throw new Error('attachTierFlameStudy: no hall-radiance BOX_FRONT shader materials found');
  }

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

/** Isolated reversible attachment for A34 StreetStage foyer facade flame study.
 *  Zero runtime `three` imports so `esbuild` bundles cleanly as IIFE for
 *  Playwright in-memory injection against the Night HTML build.
 *
 *  Targets STRICTLY the five foyer volumes (`0, 1, 6, 7, 8`) inside scene
 *  `rue_le_peletier`. Refuses `ROOF_DRAFT` (2, 3, 4, 5, 9), auditorium
 *  `BOX_FRONT` / `hall-radiance`, interior `GalleryStage` (`inspection_*`),
 *  draperies, and every other scene without mutating anything. */
import type { Group, Scene } from 'three';
import {
  FACADE_FOYER_INDICES,
  FACADE_ORIGINAL_ANCHOR,
  FACADE_VOLUME_SPECS,
  patchFacadeFlameShader,
  type FacadeVolumeSpec,
} from './patch';

export {
  FACADE_FOYER_INDICES,
  FACADE_INTEGRATION_GUIDE,
  FACADE_ORIGINAL_ANCHOR,
  FACADE_VOLUME_SPECS,
  auditFacadeGlslSafety,
  buildFacadeFlameGlsl,
  countTextureSamples,
  isFacadeFlamePatched,
  patchFacadeFlameShader,
  type FacadeFlameRole,
  type FacadeSideBias,
  type FacadeVolumeSpec,
  type GlslSafetyAudit,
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
    lo?: { value?: Vec3Like };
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
  children?: DuckObject[];
  material?: DuckShaderMaterial;
  traverse(cb: (o: DuckObject) => void): void;
}

export type FacadeFlameTarget =
  | { scene?: Pick<Scene, 'name'>; fire: { group: Group } }
  | { scene: Pick<Scene, 'name'> & { traverse?: Group['traverse'] }; group?: Group }
  | Group;

export interface FacadeFlameStudyHandle {
  enable(): void;
  disable(): void;
  dispose(): void;
  isEnabled(): boolean;
  patchedCount(): number;
  patchedIndices(): readonly number[];
}

interface TargetEntry {
  spec: FacadeVolumeSpec;
  mat: DuckShaderMaterial;
  originalFrag: string;
  patchedFrag: string;
}

function findRootSceneName(target: FacadeFlameTarget, group: DuckObject): string {
  if ('scene' in target && target.scene && typeof target.scene.name === 'string') {
    return target.scene.name;
  }
  let cur: DuckObject | null | undefined = group;
  while (cur?.parent) cur = cur.parent;
  return typeof cur?.name === 'string' ? cur.name : '';
}

function resolveGroup(target: FacadeFlameTarget): DuckObject | null {
  if ('fire' in target && target.fire?.group) {
    return target.fire.group as unknown as DuckObject;
  }
  if ('group' in target && target.group) {
    return target.group as unknown as DuckObject;
  }
  if ('traverse' in target && typeof target.traverse === 'function') {
    return target as unknown as DuckObject;
  }
  return null;
}

function verifyVolumeBounds(spec: FacadeVolumeSpec, mat: DuckShaderMaterial): void {
  const lo = mat.uniforms?.lo?.value;
  const span = mat.uniforms?.span?.value;
  if (!lo || !span) {
    throw new Error(
      `attachFacadeFlameStudy: missing lo/span uniforms on volume ${spec.index} (${spec.label})`,
    );
  }
  const cz = lo.z + span.z * 0.5;
  if (spec.role === 'cornice') {
    const ok =
      lo.y >= 11 &&
      lo.y <= 14 &&
      span.x >= 5 &&
      span.x <= 9 &&
      span.y >= 6 &&
      span.y <= 10 &&
      cz >= -6 &&
      cz <= 1;
    if (!ok) {
      throw new Error(
        `attachFacadeFlameStudy: volume ${spec.index} bounds do not match foyer cornice ` +
          `(lo.y=${lo.y.toFixed(2)}, span=${span.x.toFixed(2)}x${span.y.toFixed(2)}, cz=${cz.toFixed(2)})`,
      );
    }
    return;
  }
  const ok =
    lo.y >= 6 &&
    lo.y <= 9 &&
    span.x >= 2.5 &&
    span.x <= 4.5 &&
    span.y >= 5 &&
    span.y <= 9 &&
    Math.abs(cz) < 2;
  if (!ok) {
    throw new Error(
      `attachFacadeFlameStudy: volume ${spec.index} bounds do not match foyer arch ` +
        `(lo.y=${lo.y.toFixed(2)}, span=${span.x.toFixed(2)}x${span.y.toFixed(2)}, cz=${cz.toFixed(2)})`,
    );
  }
}

/** Attaches strictly to verified `StreetStage` foyer facade flame volumes
 *  (`0, 1, 6, 7, 8`) inside `rue_le_peletier`. Throws without mutating any
 *  material if any safety guard fails. */
export function attachFacadeFlameStudy(
  target: FacadeFlameTarget,
): FacadeFlameStudyHandle {
  const group = resolveGroup(target);
  if (!group || typeof group.traverse !== 'function') {
    throw new Error('attachFacadeFlameStudy: invalid fire group target');
  }

  const sceneName = findRootSceneName(target, group);
  if (sceneName !== 'rue_le_peletier') {
    throw new Error(
      `attachFacadeFlameStudy: refusing scene "${sceneName}" (only "rue_le_peletier" allowed)`,
    );
  }

  // First pass: collect and validate ALL volumes before mutating ANY material.
  const meshes: DuckObject[] = [];
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.name === 'hall-radiance') {
      throw new Error(
        'attachFacadeFlameStudy: refusing auditorium fire group containing hall-radiance',
      );
    }
    const mat = obj.material;
    if (mat?.isShaderMaterial && mat.defines?.BOX_FRONT) {
      throw new Error(
        'attachFacadeFlameStudy: refusing BOX_FRONT auditorium shader material',
      );
    }
    if (obj.name === 'stage-radiance') {
      meshes.push(obj);
    }
  });

  if (meshes.length < 10) {
    throw new Error(
      `attachFacadeFlameStudy: expected >=10 StreetStage fire volumes, found ${meshes.length}`,
    );
  }

  // Verify the five excluded rear/hall roof volumes are ROOF_DRAFT.
  for (const excluded of [2, 3, 4, 5, 9] as const) {
    const mat = meshes[excluded]?.material;
    if (!mat?.isShaderMaterial || !mat.defines?.ROOF_DRAFT) {
      throw new Error(
        `attachFacadeFlameStudy: expected excluded volume ${excluded} to have ROOF_DRAFT define`,
      );
    }
  }

  const seen = new Set<DuckShaderMaterial>();
  const entries: TargetEntry[] = [];

  for (const spec of FACADE_VOLUME_SPECS) {
    const mesh = meshes[spec.index];
    const mat = mesh?.material;
    if (!mat || !mat.isShaderMaterial || typeof mat.fragmentShader !== 'string') {
      throw new Error(
        `attachFacadeFlameStudy: missing ShaderMaterial at volume ${spec.index} (${spec.label})`,
      );
    }
    if (mat.defines?.ROOF_DRAFT) {
      throw new Error(
        `attachFacadeFlameStudy: refusing ROOF_DRAFT shader at target index ${spec.index}`,
      );
    }
    if (mat.defines?.BOX_FRONT) {
      throw new Error(
        `attachFacadeFlameStudy: refusing BOX_FRONT shader at target index ${spec.index}`,
      );
    }
    if (seen.has(mat)) {
      throw new Error(
        `attachFacadeFlameStudy: shared material detected at index ${spec.index}; refusing shared patch`,
      );
    }
    seen.add(mat);
    verifyVolumeBounds(spec, mat);
    if (!mat.fragmentShader.includes(FACADE_ORIGINAL_ANCHOR)) {
      throw new Error(
        `attachFacadeFlameStudy: original anchor not found at volume ${spec.index} (${spec.label})`,
      );
    }
    entries.push({
      spec,
      mat,
      originalFrag: mat.fragmentShader,
      patchedFrag: patchFacadeFlameShader(mat.fragmentShader, spec.role, spec.bias),
    });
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
    patchedIndices: () => (disposed ? [] : [...FACADE_FOYER_INDICES]),
  };
}

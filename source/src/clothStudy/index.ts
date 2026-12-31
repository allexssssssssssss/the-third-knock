/** Isolated reversible A/B harness wrapper for A31 protective cloth study.
 *  Zero runtime `three` imports so it bundles cleanly into standalone tests and
 *  in-memory Playwright injection against C46 Play HTML without duplicate Three.js.
 *
 *  Production integration in `src/theatre/materials.ts` does NOT need this wrapper:
 *  simply replace `createIronSheetTexture` with `createProtectiveClothTexture` and
 *  apply `CLOTH_MATERIAL_SPEC` on `mat_device_sheet`. */
import type { Group } from 'three';
import {
  CLOTH_MATERIAL_SPEC,
  DEFAULT_CLOTH_SEED,
  paintProtectiveClothRGBA,
} from './clothTexture';

export {
  CLOTH_MATERIAL_SPEC,
  DEFAULT_CLOTH_SEED,
  createProtectiveClothTexture,
  paintProtectiveClothRGBA,
} from './clothTexture';

interface DuckColor {
  r: number;
  g: number;
  b: number;
  setRGB(r: number, g: number, b: number): void;
  setHex?(hex: number): void;
}

interface DuckTexture {
  image: unknown;
  needsUpdate: boolean;
  clone(): DuckTexture;
  dispose(): void;
}

interface DuckMaterial {
  isMeshStandardMaterial?: boolean;
  name?: string;
  map?: DuckTexture | null;
  color: DuckColor;
  roughness: number;
  metalness: number;
  onBeforeRender?: (...args: unknown[]) => void;
  clone(): DuckMaterial;
  dispose(): void;
}

interface DuckMesh {
  isMesh?: boolean;
  name?: string;
  material?: DuckMaterial;
  traverse(cb: (o: DuckMesh) => void): void;
}

export interface ClothStudyHandle {
  enable(): void;
  disable(): void;
  dispose(): void;
  isEnabled(): boolean;
  genMs: number;
  seed: number;
  size: number;
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return [toLin((n >> 16) & 255), toLin((n >> 8) & 255), toLin(n & 255)];
}

/** Attaches ONLY to meshes using material `'mat_device_sheet'`.
 *  Leaves `mat_curtain_crimson`, `mat_iron_device`, `mat_device_breach_rim`, geometry,
 *  and draw calls untouched. */
export function attachClothStudy(
  root: Group,
  size = 512,
  seed: number = DEFAULT_CLOTH_SEED,
): ClothStudyHandle {
  const targets: Array<{ mesh: DuckMesh; orig: DuckMaterial }> = [];
  (root as unknown as DuckMesh).traverse((obj) => {
    if (!obj.isMesh || !obj.material || !obj.material.isMeshStandardMaterial) return;
    if (obj.material.name !== 'mat_device_sheet') return;
    targets.push({ mesh: obj, orig: obj.material });
  });

  if (targets.length === 0) {
    throw new Error('attachClothStudy: no Mesh with material "mat_device_sheet" found');
  }

  const orig = targets[0].orig;
  const origMap = orig.map;
  if (!origMap || typeof origMap.clone !== 'function') {
    throw new Error('attachClothStudy: mat_device_sheet has no cloneable map texture');
  }

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rgba = paintProtectiveClothRGBA(size, seed);
  const genMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 100) / 100;

  let clothImage: unknown = { data: rgba, width: size, height: size };
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d');
    if (ctx) {
      const imgData = ctx.createImageData(size, size);
      imgData.data.set(rgba);
      ctx.putImageData(imgData, 0, 0);
      clothImage = cv;
    }
  }

  const clothTex = origMap.clone();
  clothTex.image = clothImage;
  clothTex.needsUpdate = true;

  const clothMat = orig.clone();
  clothMat.map = clothTex;
  clothMat.roughness = CLOTH_MATERIAL_SPEC.roughness;
  clothMat.metalness = CLOTH_MATERIAL_SPEC.metalness;

  const freshRGB = hexToLinearRgb(CLOTH_MATERIAL_SPEC.color);
  const agedRGB = hexToLinearRgb(CLOTH_MATERIAL_SPEC.aged);
  const charRGB = hexToLinearRgb(CLOTH_MATERIAL_SPEC.char);
  clothMat.color.setRGB(freshRGB[0], freshRGB[1], freshRGB[2]);

  // Follow original material's soot/char progress during live fire without keeping steel metalness.
  const origFreshLuma = 0.2126 * 0.658 + 0.7152 * 0.687 + 0.0722 * 0.730;
  const origCharLuma = 0.2126 * 0.040 + 0.7152 * 0.032 + 0.0722 * 0.027;
  const prevOnBeforeRender = orig.onBeforeRender;
  clothMat.onBeforeRender = function (...args: unknown[]) {
    if (typeof prevOnBeforeRender === 'function') prevOnBeforeRender.apply(this, args);
    const l = 0.2126 * orig.color.r + 0.7152 * orig.color.g + 0.0722 * orig.color.b;
    const dark = Math.max(0, Math.min(1, (origFreshLuma - l) / Math.max(0.01, origFreshLuma - origCharLuma)));
    const ageMix = Math.min(1, dark * 2.2);
    const charMix = Math.max(0, Math.min(1, (dark - 0.15) / 0.85));
    const r = (freshRGB[0] + (agedRGB[0] - freshRGB[0]) * ageMix) * (1 - charMix) + charRGB[0] * charMix;
    const g = (freshRGB[1] + (agedRGB[1] - freshRGB[1]) * ageMix) * (1 - charMix) + charRGB[1] * charMix;
    const b = (freshRGB[2] + (agedRGB[2] - freshRGB[2]) * ageMix) * (1 - charMix) + charRGB[2] * charMix;
    clothMat.color.setRGB(r, g, b);
    clothMat.roughness = Math.min(
      CLOTH_MATERIAL_SPEC.charRoughness,
      CLOTH_MATERIAL_SPEC.roughness + 0.05 * ageMix + 0.06 * charMix,
    );
    clothMat.metalness = Math.max(
      CLOTH_MATERIAL_SPEC.charMetalnessMin,
      CLOTH_MATERIAL_SPEC.metalness * (1 - charMix),
    );
  };

  let enabled = false;
  let disposed = false;

  const enable = (): void => {
    if (disposed || enabled) return;
    for (const t of targets) t.mesh.material = clothMat;
    enabled = true;
  };

  const disable = (): void => {
    if (!enabled) return;
    for (const t of targets) {
      if (t.mesh.material === clothMat) t.mesh.material = t.orig;
    }
    enabled = false;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    disable();
    clothMat.dispose();
    clothTex.dispose();
    targets.length = 0;
  };

  return {
    enable,
    disable,
    dispose,
    isEnabled: () => enabled,
    genMs,
    seed,
    size,
  };
}

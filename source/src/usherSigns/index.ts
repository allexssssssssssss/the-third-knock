/**
 * P39 · Старинные указатели зрительского пути (src/usherSigns/index.ts).
 *
 * Оригинальная художественная гипотеза XIX века:
 *   - Максимум 2 draw call на активную комнату (usher_boards + usher_brass).
 *   - High <= 8 000 треугольников, Low <= 4 000 треугольников.
 *   - Без файловых текстур, без DOM/браузера при импорте, без внешних зависимостей.
 *   - root в локальных координатах комнаты с единичной матрицей.
 *   - Детерминированное apply(day, soot), безопасный повторный dispose().
 */
import * as T from 'three';
import type { Quality } from '../contracts';
import { buildSignAtlas } from './atlas';
import { buildUsherGeometries } from './geometry';
import { createUsherMaterials } from './shader';
import type { UsherSignPlace } from './spec';

export { buildSignAtlas, type AtlasBandUV, type SignAtlas } from './atlas';
export { GLYPH_SPECS, measureText, sampleGlyphCoverage } from './font';
export {
  STAIRCASE_SIGNS,
  VESTIBULE_SIGNS,
  columnShaftRadius,
  signsForPlace,
  type SignFaceSpec,
  type SignMountKind,
  type SignSpec,
  type UsherSignPlace,
} from './spec';

export interface UsherSignsHandle {
  readonly root: T.Group;
  apply(day: number, soot: number): void;
  dispose(): void;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? (v <= 0 ? 0 : v >= 1 ? 1 : v) : 0);

const BASIS =
  'Invented 19th-century French opera wayfinding signage (dark painted enamel, Didone serif lettering, ' +
  'walnut casing, patinated brass rims and architectural fasteners) scaled to Donnet pl. 20 / reconstructed vestibule and staircase.';

export function createUsherSigns(place: UsherSignPlace, q: Quality): UsherSignsHandle {
  const atlas = buildSignAtlas(place, q);
  const { boardsGeo, brassGeo } = buildUsherGeometries(place, q, atlas);
  const { boardMat, brassMat, uState } = createUsherMaterials(place, atlas.texture);

  const root = new T.Group();
  root.name = `usher_signs_${place}`;
  root.userData = { evidence: 'invented', basis: BASIS, place, quality: q };

  const boardsMesh = new T.Mesh(boardsGeo, boardMat);
  boardsMesh.name = `usher_boards_${place}`;
  boardsMesh.userData = { evidence: 'invented', basis: BASIS };

  const brassMesh = new T.Mesh(brassGeo, brassMat);
  brassMesh.name = `usher_brass_${place}`;
  brassMesh.userData = { evidence: 'invented', basis: BASIS };

  root.add(boardsMesh, brassMesh);
  root.updateMatrixWorld(true);

  let disposed = false;

  const apply = (day: number, soot: number): void => {
    if (disposed) return;
    uState.value.set(clamp01(day), clamp01(soot));
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    root.clear();
    boardsGeo.dispose();
    brassGeo.dispose();
    boardMat.dispose();
    brassMat.dispose();
    atlas.texture.dispose();
  };

  apply(0, 0);
  return { root, apply, dispose };
}

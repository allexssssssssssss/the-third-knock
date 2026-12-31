/** Expensive, deterministic part shared between the worker and synchronous fallback.
 * Only plain values and transferable typed arrays cross the boundary. */
import { RepeatWrapping, type BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import { applyMetricBoxUVs, mergeColored } from '../brigade/geom';
import { paintLibrary } from './materials';
import { buildLibraryArchitecture } from './room';
import { buildLibraryProps } from './props';

// Preserve draw order. A zero tile size keeps authored UVs.
export const libraryMeshes = [
  ['plasterParts', 'plasterMat', 'lib_plaster_walls', 2.4],
  ['parquetParts', 'parquetMat', 'lib_parquet_floor', 1.6],
  ['walnutParts', 'walnutMat', 'lib_walnut_cases', 1.2],
  ['deskParts', 'deskWoodMat', 'lib_desk_and_chair', 1.0],
  ['stoneParts', 'stoneMat', 'lib_stone_fireplace', 1.4],
  ['bookParts', 'bookMat', 'lib_book_bindings', 0.45],
  ['paperParts', 'paperMat', 'lib_book_pages', 0.5],
  ['catalogParts', 'catalogMat', 'lib_catalog_paper', 0],
  ['brassParts', 'brassMat', 'lib_brass_hardware', 0.6],
  ['rugParts', 'rugMat', 'lib_rug', 1.2],
  ['blotterParts', 'blotterMat', 'lib_blotter_and_cloth', 0.8],
  ['quillParts', 'quillMat', 'lib_quill_pen', 0],
  ['inkParts', 'inkMat', 'lib_ink_surface', 0.2],
  ['lampShadeParts', 'lampShadeMat', 'lib_lamp_shade', 0.4],
  ['flameParts', 'flameMat', 'lib_lamp_flame', 0.1],
  ['glassParts', 'glassMat', 'lib_clear_glass', 0.4],
  ['windowGlassParts', 'windowGlassMat', 'lib_window_glass', 1.0],
  ['exteriorParts', 'exteriorMat', 'exterior_paris_silhouettes', 2.0],
  ['aoParts', 'aoMat', 'lib_contact_ao', 1.0],
] as const;

function pack(parts: BufferGeometry[], tileMeters: number) {
  const geo = mergeColored(parts.map(p => {
    if (!p.index) return p;
    const non = p.toNonIndexed();
    p.dispose();
    return non;
  }));
  if (tileMeters) applyMetricBoxUVs(geo, tileMeters);
  const a = geo.attributes;
  const box = geo.boundingBox!;
  // mergeColored creates non-indexed Float32 attributes and computes both bounds.
  const data = {
    position: a.position.array as Float32Array,
    normal: a.normal.array as Float32Array,
    uv: a.uv.array as Float32Array,
    color: a.color.array as Float32Array,
    bounds: [...box.min.toArray(), ...box.max.toArray(), geo.boundingSphere!.radius],
  };
  geo.dispose();
  return data;
}

export function prepareLibrary(quality: Quality) {
  const maps = paintLibrary(quality);
  const arch = buildLibraryArchitecture();
  const parts = { ...arch, ...buildLibraryProps(arch, quality) };
  const meshes = libraryMeshes.map(([key, , , tile]) => pack(parts[key], tile));
  return { version: 1 as const, quality, maps, meshes };
}

export type LibraryData = ReturnType<typeof prepareLibrary>;

/** No per-pixel or per-vertex scans on the receiving thread. */
export function validLibraryData(quality: Quality, raw: unknown): raw is LibraryData {
  const data = raw as LibraryData | undefined;
  if (data?.version !== 1 || data.quality !== quality ||
      !Array.isArray(data.maps) || data.maps.length !== 16 ||
      !Array.isArray(data.meshes) || data.meshes.length !== libraryMeshes.length) return false;
  for (const map of data.maps) {
    if (!(map?.data instanceof Uint8Array) || !map.data.length || map.w !== map.h ||
        map.data.length !== map.w * map.h * 4 || map.wrap !== RepeatWrapping ||
        typeof map.srgb !== 'boolean' || typeof map.mipmaps !== 'boolean') return false;
  }
  if (data.maps[0].w !== (quality === 'high' ? 256 : 128)) return false;
  for (const g of data.meshes) {
    if (!(g?.position instanceof Float32Array) || !(g.normal instanceof Float32Array) ||
        !(g.uv instanceof Float32Array) || !(g.color instanceof Float32Array)) return false;
    const n = g.position.length;
    if (!n || n % 9 || g.normal.length !== n || g.color.length !== n || g.uv.length * 3 !== n * 2 ||
        !Array.isArray(g.bounds) || g.bounds.length !== 7 || !(g.bounds[6] > 0) ||
        !g.bounds.every(Number.isFinite)) return false;
  }
  return true;
}

export function libraryTransfers(data: LibraryData): ArrayBuffer[] {
  return [
    ...data.maps.map(m => m.data.buffer),
    ...data.meshes.flatMap(g => [g.position.buffer, g.normal.buffer, g.uv.buffer, g.color.buffer]),
  ] as ArrayBuffer[];
}

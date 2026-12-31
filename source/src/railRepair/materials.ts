/** Deterministic, Node-safe procedural PBR textures (`THREE.DataTexture`) and
 *  period-accurate restoration materials (`FrontSide`, zero self-illumination). */
import {
  Color,
  DataTexture,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
  type Texture,
} from 'three';
import type { Quality, View } from '../contracts';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeDataTex(
  w: number,
  h: number,
  data: Uint8Array,
  srgb: boolean,
): DataTexture {
  const tex = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  tex.colorSpace = srgb ? SRGBColorSpace : tex.colorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Longitudinal aged Cuban mahogany repair grain with fine elongated vessel streaks,
 *  matching bump relief and hand-rubbed satin oil roughness map. */
function buildMahoganyMaps(size: number, seed: number): {
  albedo: DataTexture;
  bump: DataTexture;
  roughness: DataTexture;
} {
  const rng = mulberry32(seed);
  const col = new Uint8Array(size * size * 4);
  const bmp = new Uint8Array(size * size * 4);
  const rgh = new Uint8Array(size * size * 4);

  // Build elongated longitudinal wood-vessel streaks (no single-pixel polka dots!).
  const streakField = new Float32Array(size * size);
  streakField.fill(1.0);
  const streakCount = Math.round(size * 2.2);
  for (let s = 0; s < streakCount; s++) {
    const sx = Math.floor(rng() * size);
    const sy0 = Math.floor(rng() * size);
    const len = 8 + Math.floor(rng() * Math.max(12, size * 0.2));
    const depth = 0.028 + rng() * 0.032;
    for (let k = 0; k < len; k++) {
      const y = (sy0 + k) % size;
      const taper = Math.sin((k / Math.max(1, len - 1)) * Math.PI);
      const idx = y * size + sx;
      streakField[idx] = Math.min(streakField[idx], 1.0 - depth * taper);
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave =
        Math.sin((u * 12 + Math.sin(v * Math.PI * 2) * 0.28) * Math.PI) * 0.5 +
        Math.sin((u * 26 + v * Math.PI * 2) * 0.65) * 0.28 +
        Math.cos((u * 5 - v * Math.PI * 2) * 0.7) * 0.22;
      const ribbon = 0.5 + 0.5 * Math.sin((u * 4 + Math.sin(v * Math.PI * 2) * 0.08) * Math.PI);
      const fiber = Math.sin(u * size * 0.9 + Math.sin(v * Math.PI * 2) * 1.4) * 0.5 + 0.5;
      const pore = streakField[y * size + x];

      // Harmonious younger aged Cuban mahogany — distinct from darkened 1821 rail, never garish orange.
      const tone = (0.76 + 0.13 * wave + 0.07 * ribbon) * (0.94 + 0.06 * fiber) * pore;
      const r = Math.min(255, Math.max(0, Math.round(138 * tone)));
      const g = Math.min(255, Math.max(0, Math.round(80 * tone)));
      const b = Math.min(255, Math.max(0, Math.round(49 * tone)));
      const idx = (y * size + x) * 4;
      col[idx] = r;
      col[idx + 1] = g;
      col[idx + 2] = b;
      col[idx + 3] = 255;

      const hVal = Math.min(255, Math.max(0, Math.round((132 + 28 * wave + 14 * fiber) * Math.sqrt(pore))));
      bmp[idx] = hVal;
      bmp[idx + 1] = hVal;
      bmp[idx + 2] = hVal;
      bmp[idx + 3] = 255;

      // Oil-rubbed satin finish: calm specular response on curved crown & bevels.
      const ro = Math.min(255, Math.max(0, Math.round((pore < 0.96 ? 152 : 122) + 26 * (1 - ribbon) + 14 * (1 - fiber))));
      rgh[idx] = ro;
      rgh[idx + 1] = ro;
      rgh[idx + 2] = ro;
      rgh[idx + 3] = 255;
    }
  }

  return {
    albedo: makeDataTex(size, size, col, true),
    bump: makeDataTex(size, size, bmp, false),
    roughness: makeDataTex(size, size, rgh, false),
  };
}

/** Fine straight transverse grain & subtle hide-glue texture for butterfly key & kerf bevel. */
function buildCrossGrainMaps(size: number, seed: number): {
  albedo: DataTexture;
  bump: DataTexture;
} {
  const rng = mulberry32(seed);
  const col = new Uint8Array(size * size * 4);
  const bmp = new Uint8Array(size * size * 4);

  const rowTint = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    rowTint[y] = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(y * 0.42)) + (rng() - 0.5) * 0.06;
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const base = rowTint[y];
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Straight fine cross-grain oriented along U across the butterfly key.
      const micro = 0.94 + 0.06 * Math.sin((v * 34 + Math.sin(u * Math.PI * 2) * 0.14) * Math.PI);
      const t = Math.min(1, Math.max(0.72, base * micro));
      const idx = (y * size + x) * 4;
      const gray = Math.min(255, Math.max(0, Math.round(230 * t)));
      col[idx] = gray;
      col[idx + 1] = Math.min(255, Math.round(gray * 0.96));
      col[idx + 2] = Math.min(255, Math.round(gray * 0.91));
      col[idx + 3] = 255;
      const h = Math.min(255, Math.max(0, Math.round(128 + 38 * (t - 0.88) * 5)));
      bmp[idx] = h;
      bmp[idx + 1] = h;
      bmp[idx + 2] = h;
      bmp[idx + 3] = 255;
    }
  }
  return {
    albedo: makeDataTex(size, size, col, true),
    bump: makeDataTex(size, size, bmp, false),
  };
}

/** Concentric brushed-lathe rubbed antique brass texture for turned pinning dowels. */
function buildBrushedBrassMaps(size: number, seed: number): {
  albedo: DataTexture;
  roughness: DataTexture;
} {
  const rng = mulberry32(seed);
  const col = new Uint8Array(size * size * 4);
  const rgh = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5) / size - 0.5;
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const rad = Math.hypot(dx, dy) * 2;
      const ring = 0.92 + 0.08 * Math.sin(rad * 42 + (rng() - 0.5) * 0.35);
      const patina = 1.0 - 0.14 * Math.min(1, Math.max(0, rad - 0.55));
      const f = ring * patina;
      const idx = (y * size + x) * 4;
      col[idx] = Math.min(255, Math.round(212 * f));
      col[idx + 1] = Math.min(255, Math.round(168 * f));
      col[idx + 2] = Math.min(255, Math.round(86 * f));
      col[idx + 3] = 255;
      const ro = Math.min(255, Math.max(0, Math.round(78 + 42 * Math.min(1, rad) + (rng() - 0.5) * 18)));
      rgh[idx] = ro;
      rgh[idx + 1] = ro;
      rgh[idx + 2] = ro;
      rgh[idx + 3] = 255;
    }
  }
  return {
    albedo: makeDataTex(size, size, col, true),
    roughness: makeDataTex(size, size, rgh, false),
  };
}

export interface RailRepairMaterials {
  scarfWoodMat: MeshStandardMaterial;
  keyKerfMat: MeshStandardMaterial;
  brassPinsMat: MeshStandardMaterial;
  textures: Texture[];
  materials: MeshStandardMaterial[];
  applyView(v: View): void;
  dispose(): void;
}

const BASIS =
  'Conforming nineteenth-century Parisian cabinetmaker scarf splice (enture), butterfly key (papillon), hide-glue kerf seam, and turned brass pinning dowels keeping the 1821 chisel gouge unobstructed.';

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

export function createRailRepairMaterials(q: Quality): RailRepairMaterials {
  const size = q === 'high' ? 128 : 64;
  const wood = buildMahoganyMaps(size, 182101);
  const cross = buildCrossGrainMaps(size, 182102);
  const brass = buildBrushedBrassMaps(size, 182103);

  const scarfWoodMat = new MeshStandardMaterial({
    name: 'rail_repair_scarf_wood',
    color: new Color('#d6ab84'),
    map: wood.albedo,
    bumpMap: wood.bump,
    bumpScale: 0.0014,
    roughnessMap: wood.roughness,
    roughness: 0.92, // modulated by roughnessMap (~0.33–0.63 effective)
    metalness: 0.03,
    side: FrontSide,
    fog: true,
    emissive: new Color(0x000000),
    emissiveIntensity: 0,
  });
  scarfWoodMat.userData = { evidence: 'invented', basis: BASIS };

  const keyKerfMat = new MeshStandardMaterial({
    name: 'rail_repair_key_kerf',
    color: new Color('#d8c4b0'),
    map: cross.albedo,
    bumpMap: cross.bump,
    bumpScale: 0.0012,
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.02,
    side: FrontSide,
    fog: true,
    emissive: new Color(0x000000),
    emissiveIntensity: 0,
  });
  keyKerfMat.userData = { evidence: 'invented', basis: BASIS };

  const brassPinsMat = new MeshStandardMaterial({
    name: 'rail_repair_brass_pins',
    color: new Color('#f2ddaa'),
    map: brass.albedo,
    roughnessMap: brass.roughness,
    roughness: 0.92, // modulated by roughnessMap (~0.30–0.48 effective)
    metalness: 0.86,
    side: FrontSide,
    fog: true,
    emissive: new Color(0x000000),
    emissiveIntensity: 0,
  });
  brassPinsMat.userData = { evidence: 'invented', basis: BASIS };

  const textures: Texture[] = [
    wood.albedo,
    wood.bump,
    wood.roughness,
    cross.albedo,
    cross.bump,
    brass.albedo,
    brass.roughness,
  ];
  const materials: MeshStandardMaterial[] = [scarfWoodMat, keyKerfMat, brassPinsMat];

  // Zero-allocation color endpoints for deterministic seek/rewind.
  const scarfFresh = new Color('#dab290');
  const scarfAged = new Color('#ba8d6c');
  const scarfSoot = new Color('#362820');
  const keyFresh = new Color('#cbb094');
  const keyAged = new Color('#a68a6e');
  const keySoot = new Color('#2e241f');
  const brassFresh = new Color('#f2da9e');
  const brassAged = new Color('#cca96c');
  const brassSoot = new Color('#4d4030');

  let disposed = false;

  const applyView = (v: View): void => {
    if (disposed) return;
    const age = clamp01(v.age);
    const soot = clamp01(v.soot.hall) * 0.45;

    scarfWoodMat.color.copy(scarfFresh).lerp(scarfAged, age).lerp(scarfSoot, soot);
    scarfWoodMat.roughness = 0.92 + 0.08 * age + 0.04 * soot;

    keyKerfMat.color.copy(keyFresh).lerp(keyAged, age).lerp(keySoot, soot);
    keyKerfMat.roughness = 0.52 + 0.10 * age + 0.22 * soot;

    brassPinsMat.color.copy(brassFresh).lerp(brassAged, age).lerp(brassSoot, soot);
    brassPinsMat.roughness = 0.86 + 0.12 * age + 0.14 * soot;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { scarfWoodMat, keyKerfMat, brassPinsMat, textures, materials, applyView, dispose };
}

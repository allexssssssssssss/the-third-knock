/** A31 — Deterministic procedural heavy woven protective cloth texture & calibrated
 *  PBR material specification intended as a drop-in replacement for
 *  `createIronSheetTexture` and `mat_device_sheet` in `src/theatre/materials.ts`.
 *
 *  Historical note: this is a counterfactual, illustrative woven fire curtain canvas
 *  (stretched flat on the frame, no decorative drapery, no rivets, no posters) — not
 *  claimed as a literal archival pattern from Salle Le Peletier. */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

export const DEFAULT_CLOTH_SEED = 18210816;

/** Drop-in material parameters for `mat_device_sheet` in `src/theatre/materials.ts`.
 *  Calibrated for `proscenium.ts`'s `(0.34, 0.36, 0.40)` vertex-color multiplier so the
 *  curtain reads as heavy, dark, matte slate-taupe protective cloth — legible in shadow,
 *  never a white tarp, and free of metallic specular flashes across the chalk mark. */
export const CLOTH_MATERIAL_SPEC = {
  color: '#b4a99a',
  aged: '#94897c',
  char: '#2d2621',
  roughness: 0.96,
  agedRoughness: 0.98,
  charRoughness: 1.0,
  metalness: 0.0,
  charMetalnessMin: 0.0,
  sootCap: 0.56,
} as const;

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Fast precomputed seamless grid for bilinear value noise (avoids 750k+ hashes per 512² texture). */
function buildNoiseGrid(pw: number, ph: number, seed: number): Float32Array {
  const g = new Float32Array(pw * ph);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      g[y * pw + x] = hash2(x, y, seed) - 0.5;
    }
  }
  return g;
}

/** Coefficients for one strip of a seamless grid. Each x has the same
 * eased coordinate across all output rows. Rebuild only on crossing
 * a grid row. Store three separate terms so the additions and the
 * last two multiplies remain in exactly the original order. */
function noiseRows(s: number, pw: number, ph: number, seed: number) {
  const grid = buildNoiseGrid(pw, ph, seed);
  const x0 = new Uint8Array(s), ux = new Float64Array(s);
  for (let x = 0; x < s; x++) {
    const u = (x / (s - 1)) * pw;
    const floor = Math.floor(u), f = u - floor;
    x0[x] = floor % pw;
    ux[x] = f * f * (3 - 2 * f);
  }

  const terms = new Float64Array(s * 3);
  let row = -1;
  function prepare(v: number): number {
    const y = v * ph, floor = Math.floor(y), f = y - floor;
    const next = floor % ph;
    if (row !== next) {
      row = next;
      const r0 = row * pw, r1 = (row + 1 < ph ? row + 1 : 0) * pw;
      for (let x = 0, i = 0; x < s; x++, i += 3) {
        const j = x0[x], k = j + 1 < pw ? j + 1 : 0;
        const a = grid[r0 + j], b = grid[r0 + k];
        const c = grid[r1 + j], d = grid[r1 + k];
        terms[i] = a + (b - a) * ux[x];
        terms[i + 1] = c - a;
        terms[i + 2] = (a - b - c + d) * ux[x];
      }
    }
    return f * f * (3 - 2 * f);
  }
  return { terms, prepare };
}

function noiseAt(terms: Float64Array, i: number, uy: number) {
  return terms[i] + terms[i + 1] * uy + terms[i + 2] * uy;
}

/** Pure deterministic RGBA pixel generator (works in Node & browser, zero `Math.random`).
 *  Canvas orientation matches Three.js `CanvasTexture` (`flipY = true`):
 *  - canvas top (`y = 0`) -> UV.y = 1 (top roller edge)
 *  - canvas bottom (`y = size - 1`) -> UV.y = 0 (weighted bottom hem beside chalk mark). */
export function paintProtectiveClothRGBA(
  size: number,
  seed: number = DEFAULT_CLOTH_SEED,
): Uint8ClampedArray {
  const s = Math.max(64, Math.floor(size));
  const out = new Uint8ClampedArray(s * s * 4);
  const rng = mulberry32(seed);

  // Five broad sewn vertical cloth panels (~2.5 m each across 12.68 m) with quiet dye-lot shift.
  const panelCount = 5;
  const panelShift = new Float32Array(panelCount);
  const panelWarm = new Float32Array(panelCount);
  for (let i = 0; i < panelCount; i++) {
    panelShift[i] = (rng() - 0.5) * 14;
    panelWarm[i] = (rng() - 0.5) * 6;
  }

  // Subtle band-limited vertical warp variation (anti-moiré: period >= 3.2 px at 512).
  const warp = new Float32Array(s);
  const weft = new Float32Array(s);
  const waveScale = Math.max(4, s / 4.2);
  for (let i = 0; i < s; i++) {
    const t = i / s;
    const w0 = Math.sin(t * waveScale * Math.PI * 2);
    const w1 = Math.sin(t * (waveScale * 0.47) * Math.PI * 2 + 1.3);
    warp[i] = 0.55 * w0 + 0.45 * w1 + (rng() - 0.5) * 0.35;
    weft[i] = 0.50 * Math.sin(t * (waveScale * 0.88) * Math.PI * 2 + 0.7) + 0.50 * Math.cos(t * (waveScale * 0.39) * Math.PI * 2) + (rng() - 0.5) * 0.35;
  }

  // Soft vertical tension columns (flat stretched canvas, subtle roller wear — no drapes).
  const tension = new Float32Array(s);
  for (let x = 0; x < s; x++) {
    const u = x / s;
    tension[x] =
      3.5 * Math.sin(u * Math.PI * 10 + 0.4) +
      2.2 * Math.sin(u * Math.PI * 24 + 1.9);
  }

  // Scale seam thicknesses cleanly with texture resolution.
  const pxScale = s / 512;
  const seamHalf = Math.max(2.0, 4.0 * pxScale);
  const horizBandV = 0.52; // one quiet mid-height webbing reinforcement strip (avoids metal-plate grid!)

  // Per-column terms, stored in the same order used by paintRow.
  // Warp, tension, dye, seam, welt, vertical and horizontal stitching,
  // binding, edge stitch, hem stitch and warmth. Local to this call.
  const stride = 11;
  const columns = new Float64Array(s * stride);
  for (let x = 0, c = 0; x < s; x++, c += stride) {
    const u = x / (s - 1), localU = u * panelCount;
    const panelIdx = Math.min(panelCount - 1, Math.floor(localU));
    columns[c] = 6.8 * warp[x];
    columns[c + 1] = tension[x] * 1.45;
    columns[c + 2] = panelShift[panelIdx];
    columns[c + 10] = panelWarm[panelIdx];
    const distSeam = Math.min(localU - Math.floor(localU), Math.ceil(localU) - localU);
    const dV = (distSeam / panelCount) * s;
    if (localU > 0.05 && localU < panelCount - 0.05 && dV < seamHalf * 3.2) {
      columns[c + 3] = Math.exp(-Math.pow(dV / (seamHalf * 0.85), 2)) * 20;
      columns[c + 4] = Math.exp(-Math.pow((dV - seamHalf * 1.45) / (seamHalf * 0.75), 2)) * 9;
      if (Math.abs(dV - seamHalf * 1.1) < 1.0 * pxScale) columns[c + 5] = 11;
    }
    const edgeU = Math.min(u, 1 - u);
    columns[c + 7] = edgeU < 0.025 ? -26 * (1 - edgeU / 0.025) : 0;
    columns[c + 8] = Math.abs(edgeU - 0.028) * s < seamHalf * 0.55 ? -10 : 0;
    const stitchWave = Math.sin(x * (0.38 / pxScale));
    columns[c + 6] = stitchWave > 0.30 ? 7 : 0;
    columns[c + 9] = stitchWave > 0.25 ? 12 : 0;
  }

  const coarse = noiseRows(s, 10, 8, seed + 17);
  const mid = noiseRows(s, 26, 22, seed + 53);
  const fine = noiseRows(s, 64, 58, seed + 97);

  // The exact diagonal phase depends on both x and y.
  const twillFreq = (Math.PI * 2) / Math.max(3.0, 4.6 * pxScale);

  // Base heavy warm-slate protective canvas (calibrated for proscenium vertex color ~0.36).
  const baseR = 142;
  const baseG = 132;
  const baseB = 118;

  // Keep the rare webbing and hem branches outside the hot function.
  // Some rows switch from exact zero to fractional shades. Each shade
  // is read back as a double, preserving the original addition order.
  const shape = new Float64Array(6);
  function paintRow(y: number, yc: number, ym: number, yf: number,
                    vertical: number, horizontal: number, hem: number) {
    const rowWear = shape[0], pocket = shape[1], lip = shape[2];
    const foldLit = shape[3], foldDark = shape[4], band = shape[5];
    const phase = y * 0.82, rowWeft = 5.8 * weft[y];
    const low = coarse.terms, medium = mid.terms, high = fine.terms;
    for (let x = 0, i = 0, c = 0, idx = y * s * 4; x < s; x++, i += 3, c += stride, idx += 4) {
      const nCoarse = noiseAt(low, i, yc);
      const nMid = noiseAt(medium, i, ym);
      const nFine = noiseAt(high, i, yf);
      const twill = Math.sin((x + phase) * twillFreq);
      const weave = columns[c] + rowWeft + 5.2 * twill;
      const grain = nCoarse * 26 + nMid * 15 + nFine * 9 + weave + columns[c + 1];
      const totalDelta = columns[c + 2] + grain + rowWear + pocket + lip +
        foldLit - foldDark - columns[c + 3] + columns[c + 4] + vertical * columns[c + 5] +
        band + horizontal * columns[c + 6] + columns[c + 7] + columns[c + 8];

      const hemStitch = hem * columns[c + 9], pWarm = columns[c + 10];
      // Round as before, then use the destination array for 0..255 clamping.
      out[idx] = Math.round(baseR + totalDelta + pWarm + hemStitch);
      out[idx + 1] = Math.round(baseG + totalDelta + pWarm * 0.35 + hemStitch * 0.92);
      out[idx + 2] = Math.round(baseB + totalDelta - pWarm * 0.55 + hemStitch * 0.80);
      out[idx + 3] = 255;
    }
  }

  for (let y = 0; y < s; y++) {
    const v = 1 - y / (s - 1); // 0 = bottom hem, 1 = top roller
    const rowWear =
      -12 * Math.exp(-Math.pow((v - 0.96) / 0.14, 2)) + // dust near top roller
      -9 * Math.exp(-Math.pow((v - 0.08) / 0.10, 2));   // handling wear near bottom

    // Single quiet wide horizontal stitched webbing strip (broad cloth band, not plate seam)
    const dH = Math.abs(v - horizBandV) * s;
    let hBand = 0;
    let hStitch = 0;
    if (dH < 10 * pxScale) {
      hBand = -9 * (1 - dH / (10 * pxScale));
      if (Math.abs(dH - 8.5 * pxScale) < 1.1 * pxScale && Math.sin(y * 0.01 + 1) >= 0) {
        hStitch = 7;
      }
    }

    // Weighted bottom hem pocket (v ∈ [0, 0.062]) with crisp bottom lip & subtle stitched fold line
    const hemBand = v < 0.062 ? 1 : 0;
    const dHemFold = Math.abs(v - 0.062) * s;
    const hemFoldDark = Math.exp(-Math.pow(dHemFold / (seamHalf * 0.9), 2)) * 22;
    const hemFoldLit = Math.exp(-Math.pow((v - 0.070) * s / (seamHalf * 0.7), 2)) * 12;
    // Lower crisp silhouette lip (reads clearly at 5.57 m and 1.52 m next to chalk mark)
    const hemLipEdge = v < 0.014 ? -36 * (1 - v / 0.014) : 0;
    const hemPocketShade = hemBand ? -20 + 8 * Math.sin((v / 0.062) * Math.PI) : 0;

    shape[0] = rowWear;
    shape[1] = hemPocketShade;
    shape[2] = hemLipEdge;
    shape[3] = hemFoldLit;
    shape[4] = hemFoldDark;
    shape[5] = hBand;
    const stitchRow = Math.sin(y * (0.42 / pxScale)) > 0.20;
    const hemRow = Math.abs(v - 0.055) * s < 1.0 * pxScale;
    paintRow(y, coarse.prepare(v), mid.prepare(v), fine.prepare(v),
             stitchRow ? 1 : 0, hStitch ? 1 : 0, hemRow ? 1 : 0);
  }

  return out;
}

/** Drop-in replacement for `createIronSheetTexture(size)` in `src/theatre/materials.ts`.
 *  Returns `null` in Node/headless DOM-less environments (matching `makeCanvas`). */
export function createProtectiveClothTexture(
  size: number,
  seed: number = DEFAULT_CLOTH_SEED,
): Texture | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const rgba = paintProtectiveClothRGBA(size, seed);
    const imgData = ctx.createImageData(size, size);
    imgData.data.set(rgba);
    ctx.putImageData(imgData, 0, 0);

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/** A16 — Deterministic procedural textures & period materials for the Rue Drouot library (`src/libraryroom/materials.ts`).
 *  Includes refined chevron parquet w/ window-mullion sunlight shadow, matte bookcase recess AO,
 *  laid cotton top-sheet w/ subtle crease & pale illegible ink, ruled working catalogue page,
 *  fine quill-feather barb texture, crisp morocco spine leather, glossy ink meniscus, curl shadow,
 *  and translucent lower-rim emerald oil-lamp shade. Total high textures <= 3.2 MiB (budget 4.0 MiB). */
import {
  Color,
  DataTexture,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  UnsignedByteType,
  type Material,
} from 'three';
import type { Quality } from '../contracts';
import { createRng } from '../brigade/geom';
import { ROOM_H, ROOM_HALF_D, ROOM_HALF_W, WIN_CX, WIN_W } from './layout';

export interface LibraryMaterials {
  plasterMat: MeshStandardMaterial;
  parquetMat: MeshStandardMaterial;
  walnutMat: MeshStandardMaterial;
  deskWoodMat: MeshStandardMaterial;
  stoneMat: MeshStandardMaterial;
  bookMat: MeshStandardMaterial;
  brassMat: MeshStandardMaterial;
  rugMat: MeshStandardMaterial;
  blotterMat: MeshStandardMaterial;
  paperMat: MeshStandardMaterial;
  topSheetMat: MeshStandardMaterial;
  catalogMat: MeshStandardMaterial;
  curlShadowMat: MeshBasicMaterial;
  quillMat: MeshStandardMaterial;
  inkMat: MeshStandardMaterial;
  lampShadeMat: MeshStandardMaterial;
  flameMat: MeshBasicMaterial;
  glassMat: MeshStandardMaterial;
  windowGlassMat: MeshStandardMaterial;
  exteriorMat: MeshStandardMaterial;
  skyMat: ShaderMaterial;
  smokeMatA: MeshBasicMaterial;
  smokeMatB: MeshBasicMaterial;
  aoMat: MeshBasicMaterial;
  skyUniforms: { uDawn: { value: number } };
  smokeTexA: DataTexture;
  smokeTexB: DataTexture;
  textureBytes: number;
  all: Material[];
  dispose(): void;
}

const BASIS_ARCH =
  'Estimate: period 1873 Parisian administrative library finishes (no surviving floor plans or paint records)';
const BASIS_PROPS =
  'Invented: procedural bindings, optical papers/catalogue (zero readable names, dates, or musical notation), quill barbs & oil lamp shaders';
const BASIS_EXT =
  'Invented: distant rue Drouot mansard silhouette, night-to-morning sky shader & drifting smoke layers';

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % freq) + freq) % freq;
  const x1 = (x0 + 1) % freq;
  const y0 = ((iy % freq) + freq) % freq;
  const y1 = (y0 + 1) % freq;
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
}

function fbm(u: number, v: number, baseFreq: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let f = baseFreq;
  let norm = 0;
  for (let o = 0; o < 4; o++) {
    sum += tileNoise(u, v, f, seed + o * 37) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

function makeTex(
  data: Uint8Array,
  w: number,
  h: number,
  srgb: boolean,
  mipmaps = true,
  wrap = RepeatWrapping,
) {
  return { data, w, h, srgb, mipmaps, wrap };
}

function realizeTexture({ data, w, h, srgb, mipmaps, wrap }: ReturnType<typeof makeTex>): DataTexture {
  const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.magFilter = LinearFilter;
  t.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  t.generateMipmaps = mipmaps;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Refined 45° French chevron parquet (`point de Hongrie`) with thinner, softer bevel seams. */
function genParquet(aSize: number, rSize: number) {
  const rng = createRng(18731);
  const tones = Float32Array.from({ length: 16 }, () => 0.84 + rng() * 0.28);
  const a = new Uint8Array(aSize * aSize * 4);
  for (let y = 0; y < aSize; y++) {
    const v = y / aSize;
    for (let x = 0; x < aSize; x++) {
      const u = x / aSize;
      const colF = u * 4;
      const col = Math.floor(colF);
      const cu = colF - col;
      const slant = col % 2 === 0 ? cu : 1 - cu;
      const stripF = (v * 6 + slant * 1.0) % 6;
      const strip = Math.floor(stripF);
      const sf = stripF - strip;
      const seamCol = cu < 0.013 || cu > 0.987;
      const seamStrip = sf < 0.022 || sf > 0.978;
      const along = col % 2 === 0 ? (u + v) * 1.4 : (-u + v) * 1.4;
      const cross = col % 2 === 0 ? (u - v) * 8.0 : (u + v) * 8.0;
      const grain = 0.5 + 0.5 * Math.sin(cross * 2.1 + fbm(u, v, 8, 21) * 5.0);
      const fine = fbm(along * 0.5, v, 16, 42);
      let s = tones[(col * 5 + strip) % 16] * (0.86 + grain * 0.10 + (fine - 0.5) * 0.09);
      if (seamCol || seamStrip) s *= 0.62;
      const i = (y * aSize + x) * 4;
      a[i] = Math.min(255, Math.max(0, Math.round(202 * s)));
      a[i + 1] = Math.min(255, Math.max(0, Math.round(162 * s)));
      a[i + 2] = Math.min(255, Math.max(0, Math.round(122 * s)));
      a[i + 3] = 255;
    }
  }
  const r = new Uint8Array(rSize * rSize * 4);
  for (let y = 0; y < rSize; y++) {
    const v = y / rSize;
    for (let x = 0; x < rSize; x++) {
      const u = x / rSize;
      const colF = u * 4;
      const col = Math.floor(colF);
      const cu = colF - col;
      const sf = ((v * 6 + (col % 2 === 0 ? cu : 1 - cu)) % 1 + 1) % 1;
      const seam = cu < 0.015 || cu > 0.985 || sf < 0.025 || sf > 0.975;
      const n = fbm(u, v, 8, 99);
      const g = Math.min(255, Math.max(0, Math.round((seam ? 0.90 : 0.62 + n * 0.24) * 255)));
      const i = (y * rSize + x) * 4;
      r[i] = g;
      r[i + 1] = g;
      r[i + 2] = g;
      r[i + 3] = 255;
    }
  }
  return { albedo: makeTex(a, aSize, aSize, true), rough: makeTex(r, rSize, rSize, false) };
}

/** Directional French-polished walnut grain for bookcases & desk. */
function genWalnut(aSize: number, rSize: number) {
  const a = new Uint8Array(aSize * aSize * 4);
  for (let y = 0; y < aSize; y++) {
    const v = y / aSize;
    for (let x = 0; x < aSize; x++) {
      const u = x / aSize;
      const warp = fbm(u, v * 0.5, 4, 211) * 0.14;
      const ring = 0.5 + 0.5 * Math.sin((u * 12 + warp * 9) * Math.PI * 2);
      const fine = fbm(u * 2, v * 0.5, 16, 222);
      const t = 0.78 + ring * 0.17 + (fine - 0.5) * 0.12;
      const i = (y * aSize + x) * 4;
      a[i] = Math.min(255, Math.max(0, Math.round(228 * t)));
      a[i + 1] = Math.min(255, Math.max(0, Math.round(210 * t)));
      a[i + 2] = Math.min(255, Math.max(0, Math.round(188 * t)));
      a[i + 3] = 255;
    }
  }
  const r = new Uint8Array(rSize * rSize * 4);
  for (let y = 0; y < rSize; y++) {
    const v = y / rSize;
    for (let x = 0; x < rSize; x++) {
      const u = x / rSize;
      const n = fbm(u * 2, v, 8, 233);
      const g = Math.min(255, Math.max(0, Math.round((0.50 + n * 0.26) * 255)));
      const i = (y * rSize + x) * 4;
      r[i] = g;
      r[i + 1] = g;
      r[i + 2] = g;
      r[i + 3] = 255;
    }
  }
  return { albedo: makeTex(a, aSize, aSize, true), rough: makeTex(r, rSize, rSize, false) };
}

/** Soft trowelled muted stone-taupe Parisian lime plaster. */
function genPlaster(aSize: number, rSize: number) {
  const a = new Uint8Array(aSize * aSize * 4);
  for (let y = 0; y < aSize; y++) {
    const v = y / aSize;
    for (let x = 0; x < aSize; x++) {
      const u = x / aSize;
      const macro = fbm(u, v, 4, 311);
      const grain = fbm(u, v, 16, 322);
      const s = 0.88 + macro * 0.11 + (grain - 0.5) * 0.05;
      const i = (y * aSize + x) * 4;
      a[i] = Math.min(255, Math.max(0, Math.round(234 * s)));
      a[i + 1] = Math.min(255, Math.max(0, Math.round(226 * s)));
      a[i + 2] = Math.min(255, Math.max(0, Math.round(210 * s)));
      a[i + 3] = 255;
    }
  }
  const r = new Uint8Array(rSize * rSize * 4);
  for (let y = 0; y < rSize; y++) {
    const v = y / rSize;
    for (let x = 0; x < rSize; x++) {
      const u = x / rSize;
      const n = fbm(u, v, 8, 333);
      const g = Math.min(255, Math.max(0, Math.round((0.82 + n * 0.14) * 255)));
      const i = (y * rSize + x) * 4;
      r[i] = g;
      r[i + 1] = g;
      r[i + 2] = g;
      r[i + 3] = 255;
    }
  }
  return { albedo: makeTex(a, aSize, aSize, true), rough: makeTex(r, rSize, rSize, false) };
}

/** Crisp morocco leather grain & subtle vertical hinge wear for hero book spines (zero blotchy macro noise!). */
function genSpineLeather(size: number) {
  const a = new Uint8Array(size * size * 4);
  const r = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pebble = tileNoise(u, v, 48, 419) * 0.65 + tileNoise(u, v, 24, 431) * 0.35;
      const crease = Math.sin(v * Math.PI * 16 + tileNoise(u, v, 8, 443) * 1.4) * 0.03;
      const edgeWear = (u < 0.09 || u > 0.91) ? 0.08 : 0.0;
      const s = 0.87 + pebble * 0.14 + crease + edgeWear;
      const i = (y * size + x) * 4;
      const av = Math.min(255, Math.max(0, Math.round(238 * s)));
      a[i] = av;
      a[i + 1] = Math.round(av * 0.97);
      a[i + 2] = Math.round(av * 0.93);
      a[i + 3] = 255;
      const rv = Math.min(255, Math.max(0, Math.round((0.56 + (1 - pebble) * 0.30 - edgeWear * 1.5) * 255)));
      r[i] = rv;
      r[i + 1] = rv;
      r[i + 2] = rv;
      r[i + 3] = 255;
    }
  }
  return { albedo: makeTex(a, size, size, true), rough: makeTex(r, size, size, false) };
}

/** Velvety woven baize/wool grain for desk blotter & rug. */
function genFabric(size: number) {
  const a = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const weave = 0.5 + 0.5 * Math.sin(((x + y) / size) * Math.PI * 24) * 0.35;
      const grain = tileNoise(u, v, 24, 517) * 0.5 + tileNoise(u, v, 12, 523) * 0.5;
      const wear = fbm(u, v, 4, 511);
      const s = 0.88 + (weave - 0.5) * 0.02 + (grain - 0.5) * 0.065 + (wear - 0.5) * 0.08;
      const i = (y * size + x) * 4;
      const c = Math.min(255, Math.max(0, Math.round(240 * s)));
      a[i] = c;
      a[i + 1] = c;
      a[i + 2] = c;
      a[i + 3] = 255;
    }
  }
  return { tex: makeTex(a, size, size, true) };
}

/** Top working warm rag-cotton sheet: faint crease fold, warm aged edges & 3-4 sparse delicate
 *  illegible sepia ink marks (~80% clean, calibrated so Frame 06 morning light never bleaches!). */
function genTopSheetTex(size: number) {
  const d = new Uint8Array(size * size * 4);
  const rng = createRng(18732);
  const strokes = [
    { y0: 0.78, x0: 0.14, x1: 0.48, amp: 0.007, phase: rng() * 6 },
    { y0: 0.72, x0: 0.14, x1: 0.58, amp: 0.006, phase: rng() * 6 },
    { y0: 0.66, x0: 0.14, x1: 0.36, amp: 0.006, phase: rng() * 6 },
    { y0: 0.59, x0: 0.16, x1: 0.41, amp: 0.006, phase: rng() * 6 },
  ];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const laid = 0.5 + 0.5 * Math.sin(v * Math.PI * 110);
      const fiber = fbm(u, v, 8, 601);
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const warmEdge = 1 - Math.min(1, edge / 0.14);
      // Warm rag-cotton midtone (keeps tonal relief & ink legible even under morning daylight!)
      let r = 210 + (fiber - 0.5) * 12 - (laid - 0.5) * 4 - warmEdge * 18;
      let g = 198 + (fiber - 0.5) * 11 - (laid - 0.5) * 4 - warmEdge * 22;
      let b = 174 + (fiber - 0.5) * 11 - (laid - 0.5) * 3 - warmEdge * 26;

      // Subtle diagonal fold crease across middle of sheet
      const creaseD = Math.abs(v - 0.48 - (u - 0.5) * 0.04);
      if (creaseD < 0.014) {
        const shade = (1 - creaseD / 0.014) * ((v > 0.48) ? 14 : -9);
        r -= shade;
        g -= shade;
        b -= shade;
      }

      // Sparse delicate broken illegible sepia ink strokes (leaving ~80% of sheet clean)
      let ink = 0;
      for (const st of strokes) {
        if (u < st.x0 || u > st.x1) continue;
        const wave = Math.sin(u * 68 + st.phase) * st.amp + Math.sin(u * 145 + st.phase * 1.7) * st.amp * 0.5;
        const breakMask = Math.sin(u * 31 + st.phase) > -0.35 ? 1 : 0;
        const dist = Math.abs(v - (st.y0 + wave));
        if (dist < 0.0055 && breakMask) {
          ink = Math.max(ink, (1 - dist / 0.0055) * 0.44);
        }
      }
      if (u > 0.27 && u < 0.36 && Math.abs(v - 0.66 - (u - 0.315) * 0.08) < 0.004) {
        ink = Math.max(ink, 0.36);
      }

      if (ink > 0) {
        r = r * (1 - ink) + 64 * ink;
        g = g * (1 - ink) + 46 * ink;
        b = b * (1 - ink) + 34 * ink;
      }

      const i = (y * size + x) * 4;
      d[i] = Math.min(255, Math.max(0, Math.round(r)));
      d[i + 1] = Math.min(255, Math.max(0, Math.round(g)));
      d[i + 2] = Math.min(255, Math.max(0, Math.round(b)));
      d[i + 3] = 255;
    }
  }
  return { tex: makeTex(d, size, size, true, true) };
}

/** Working ruled archival catalogue / ledger page: warm aged rag paper (~194/178/148), double sepia
 *  border, left shelf-index column, right tally column, 14 structured illegible entry rows with rich
 *  iron-gall ink contrast, rubbed corner wear & inner binding shadow.
 *  Strictly NO real names, dates, seals/stamps, or 5-line musical staves! */
function genCatalogTex(size: number) {
  const d = new Uint8Array(size * size * 4);
  const rng = createRng(18733);
  const lineLens = Float32Array.from({ length: 14 }, () => 0.36 + rng() * 0.46);
  const rowHasBrace = [false, true, false, false, false, true, false, false, false, false, true, false, false, false];
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fiber = fbm(u, v, 8, 677);
      const fine = fbm(u, v, 24, 691);
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const fox = 1 - Math.min(1, edge / 0.16);
      // Warm thumb-wear darkening near outer lower corner
      const thumb = Math.max(0, 1 - Math.hypot(u - 0.88, v - 0.16) / 0.28);
      // Subtle binding-margin shadow darkening along inner edge (u < 0.08)
      const bindAO = u < 0.08 ? (1 - u / 0.08) * 0.24 : 0;

      let r = (194 + (fiber - 0.5) * 14 + (fine - 0.5) * 6 - fox * 26 - thumb * 18) * (1 - bindAO);
      let g = (178 + (fiber - 0.5) * 13 + (fine - 0.5) * 5 - fox * 30 - thumb * 20) * (1 - bindAO);
      let b = (148 + (fiber - 0.5) * 12 + (fine - 0.5) * 5 - fox * 34 - thumb * 22) * (1 - bindAO);

      let ink = 0;
      // Double outer frame border + left shelf-index column + right tally column
      const outerB =
        Math.abs(u - 0.06) < 0.0032 ||
        Math.abs(u - 0.94) < 0.0032 ||
        Math.abs(v - 0.06) < 0.0032 ||
        Math.abs(v - 0.94) < 0.0032;
      const innerB =
        Math.abs(u - 0.075) < 0.0024 ||
        Math.abs(u - 0.925) < 0.0024 ||
        Math.abs(v - 0.075) < 0.0024 ||
        Math.abs(v - 0.925) < 0.0024;
      const colLeft = Math.abs(u - 0.19) < 0.0030 && v > 0.09 && v < 0.85;
      const colRight = Math.abs(u - 0.79) < 0.0030 && v > 0.09 && v < 0.85;
      if (outerB) ink = 0.44;
      else if (innerB) ink = 0.26;
      if (colLeft || colRight) ink = Math.max(ink, 0.36);

      // Header double-rule & small non-verbal geometric diamond flourish
      if ((Math.abs(v - 0.85) < 0.0032 || Math.abs(v - 0.865) < 0.0022) && u > 0.08 && u < 0.92) {
        ink = Math.max(ink, 0.46);
      }
      const dH = Math.abs((u - 0.50) * 2.2) + Math.abs((v - 0.895) * 3.8);
      if (dH < 0.045) ink = Math.max(ink, 0.50);
      if (Math.abs(v - 0.895) < 0.0025 && ((u > 0.34 && u < 0.46) || (u > 0.54 && u < 0.66))) {
        ink = Math.max(ink, 0.38);
      }

      // 14 structured archival entry rows with rich iron-gall sepia ink cadence
      for (let row = 0; row < 14; row++) {
        const ry = 0.79 - row * 0.050;
        if (Math.abs(v - ry) > 0.016) continue;
        // Faint horizontal entry baseline guide (alternating, clearly NOT 5-line musical staves!)
        if (row % 2 === 0 && Math.abs(v - ry) < 0.0018 && u > 0.08 && u < 0.92) {
          ink = Math.max(ink, 0.14);
        }
        // Left column: short shelf-mark ticks & tiny horizontal hashes
        if (u > 0.095 && u < 0.172) {
          const tickMask = Math.sin(u * 135 + row * 1.9) > 0.12 ? 1 : 0;
          const dist = Math.abs(v - (ry + 0.005 + Math.sin(u * 90 + row) * 0.002));
          if (tickMask && dist < 0.0038) ink = Math.max(ink, (1 - dist / 0.0038) * 0.64);
        }
        // Center column: varied multi-word illegible cursive-like stroke clusters w/ ascender/descender cadence
        const endX = Math.min(0.77, 0.215 + lineLens[row] * 0.72);
        if (u > 0.21 && u < endX) {
          const wordGap = Math.sin(u * 26 + row * 3.1) > -0.26 ? 1 : 0;
          const cad = Math.sin(u * 104 + row * 2.3) * 0.0046 + Math.cos(u * 195 + row * 4.1) * 0.0032;
          const asc = Math.sin(u * 47 + row * 1.7) > 0.84 ? 0.005 : 0;
          const desc = Math.sin(u * 53 + row * 2.9) < -0.88 ? -0.004 : 0;
          const dist = Math.abs(v - (ry + 0.0045 + cad + asc + desc));
          if (wordGap && dist < 0.0044) {
            ink = Math.max(ink, (1 - dist / 0.0044) * 0.70);
          }
          // Occasional quiet revision strikethrough
          if (row === 4 && u > 0.31 && u < 0.43 && Math.abs(v - (ry + 0.005)) < 0.0024) {
            ink = Math.max(ink, 0.56);
          }
        }
        // Right column (u in [0.81, 0.90]): tally marks & entry-end ticks visible beneath curling top sheet!
        if (u > 0.81 && u < 0.905) {
          const tallyCount = (row % 3) + 2;
          for (let ti = 0; ti < tallyCount; ti++) {
            const tx = 0.82 + ti * 0.018;
            if (Math.abs(u - tx - (v - ry) * 0.22) < 0.003 && v > ry - 0.001 && v < ry + 0.013) {
              ink = Math.max(ink, 0.66);
            }
          }
          if (row % 2 === 1 && u > 0.82 && u < 0.88 && Math.abs(v - (ry + 0.004)) < 0.0022) {
            ink = Math.max(ink, 0.54);
          }
        }
        // Occasional small marginal grouping brace along right divider
        if (rowHasBrace[row] && Math.abs(u - 0.775) < 0.0025 && Math.abs(v - ry) < 0.015) {
          ink = Math.max(ink, 0.48);
        }
      }

      if (ink > 0) {
        r = r * (1 - ink) + 48 * ink;
        g = g * (1 - ink) + 34 * ink;
        b = b * (1 - ink) + 24 * ink;
      }

      const i = (y * size + x) * 4;
      d[i] = Math.min(255, Math.max(0, Math.round(r)));
      d[i + 1] = Math.min(255, Math.max(0, Math.round(g)));
      d[i + 2] = Math.min(255, Math.max(0, Math.round(b)));
      d[i + 3] = 255;
    }
  }
  return { tex: makeTex(d, size, size, true, true) };
}

/** Crisp angled goose-quill feather barbs (~35 deg from central rachis), natural barbule density
 *  variation, soft warm bone occlusion groove along rachis & 2-3 fine hairline dark separations. */
function genQuillTex(w: number, h: number) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const distAxis = Math.abs(u - 0.5) * 2; // 0 at shaft, 1 at outer vane edge
      const side = u >= 0.5 ? 1 : -1;
      // Angled barbs (~35 deg sweep outward/upward) with subtle organic frequency variation
      const sweep = v * 68 - distAxis * 12.5 + Math.sin(v * 11 + side) * 0.45;
      const barbPrimary = 0.5 + 0.5 * Math.sin(sweep * Math.PI * 2);
      const barbFine = 0.5 + 0.5 * Math.sin((sweep * 2.0 + 0.3) * Math.PI * 2);
      const barb = barbPrimary * 0.72 + barbFine * 0.28;
      const fiberShade = fbm(u * 2.2, v, 8, 821);
      // Warm soft occlusion right along shaft, brighter warm bone toward mid-span, soft edge thinning
      const axisAO = 0.76 + 0.24 * Math.min(1, distAxis * 2.5);
      // 3 delicate natural barb separations matching subtle geometry splits
      const sep1 = side > 0 ? Math.exp(-Math.pow((v - 0.36 - distAxis * 0.08) / 0.0055, 2)) * 0.15 : 0;
      const sep2 = side > 0 ? Math.exp(-Math.pow((v - 0.71 - distAxis * 0.06) / 0.0050, 2)) * 0.12 : 0;
      const sep3 = side < 0 ? Math.exp(-Math.pow((v - 0.56 - distAxis * 0.06) / 0.0050, 2)) * 0.10 : 0;
      const splitDark = Math.max(sep1, sep2, sep3);
      const tone = axisAO * (0.83 + barb * 0.14 + (fiberShade - 0.5) * 0.06) * (1 - splitDark);
      const i = (y * w + x) * 4;
      d[i] = Math.min(255, Math.max(0, Math.round(234 * tone)));
      d[i + 1] = Math.min(255, Math.max(0, Math.round(222 * tone)));
      d[i + 2] = Math.min(255, Math.max(0, Math.round(196 * tone)));
      d[i + 3] = 255;
    }
  }
  return { tex: makeTex(d, w, h, true, true) };
}

/** Smooth soft-feathered corner shadow alpha texture beneath curling top-right sheet corner. */
function genCurlShadowTex(size: number) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1); // 0 = bottom (near), 1 = top (far)
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1); // 0 = left, 1 = right
      // Soft diagonal elliptical penumbra under curled upper-right corner
      const edgeFade =
        Math.sin(Math.min(1, u / 0.96) * Math.PI) * Math.sin(Math.min(1, v / 0.96) * Math.PI);
      const dCore = Math.hypot((u - 0.56) * 1.45, (v - 0.52) * 1.35);
      const a = Math.max(0, Math.min(1, (1 - dCore) * 1.35)) * Math.max(0, edgeFade);
      const i = (y * size + x) * 4;
      d[i] = 32;
      d[i + 1] = 22;
      d[i + 2] = 15;
      d[i + 3] = Math.round(a * a * 210);
    }
  }
  const tex = makeTex(d, size, size, false, false, RepeatWrapping);
  return { tex };
}

/** Soft horizontally-seamless smoke cloud alpha map for exterior window layers. */
function genSmokeTex(size: number, seed: number) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const edgeV = Math.sin(v * Math.PI);
    const fadeV = Math.max(0, edgeV * edgeV);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbm(u, v, 4, seed);
      const density = Math.max(0, Math.min(1, (n - 0.30) * 1.75)) * fadeV;
      const i = (y * size + x) * 4;
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = Math.round(density * 255);
    }
  }
  return { tex: makeTex(d, size, size, false, false) };
}

/** Soft radial contact AO pad texture. */
function genContactAOTex(size: number) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const dy = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      const a = (1 - r * r) * (1 - r * r);
      const i = (y * size + x) * 4;
      d[i] = 16;
      d[i + 1] = 11;
      d[i + 2] = 8;
      d[i + 3] = Math.round(a * 170);
    }
  }
  const tex = makeTex(d, size, size, false, false, RepeatWrapping);
  return { tex };
}

/** Subtle room corner/baseboard AO + optional soft window-mullion cast shadow on floor/rug in morning light! */
function patchFloorAndRugAO(
  mat: MeshStandardMaterial,
  cacheKey: string,
  strength: number,
  sharedDawn: { value: number },
): void {
  mat.customProgramCacheKey = () => `a16_lib_floor_${cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAOStr = { value: strength };
    shader.uniforms.uDawn = sharedDawn;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLibWp;`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvLibWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uAOStr;\nuniform float uDawn;\nvarying vec3 vLibWp;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float dx = max(0.0, ${ROOM_HALF_W.toFixed(2)} - abs(vLibWp.x));
  float dz = max(0.0, ${ROOM_HALF_D.toFixed(2)} - abs(vLibWp.z));
  float dyBot = max(0.0, vLibWp.y);
  float corner = (1.0 - smoothstep(0.0, 0.52, dx)) * (1.0 - smoothstep(0.0, 0.52, dz));
  float edgeBot = (1.0 - smoothstep(0.0, 0.36, dyBot)) * (1.0 - smoothstep(0.0, 0.42, min(dx, dz)));
  float ao = 1.0 - clamp((corner * 0.55 + edgeBot * 0.50) * uAOStr, 0.0, 0.42);

  // Soft French casement window-mullion cast shadow & gentle sunbreak on floor in morning light (uDawn)
  if (vLibWp.y < 0.06 && uDawn > 0.01) {
    // Map floor point back along angled morning sun ray toward window plane z = -2.60
    float tRay = max(0.0, vLibWp.z - (-2.60));
    float wx = vLibWp.x - tRay * 0.20;
    float wy = 0.78 + tRay * 0.52;
    float inWin =
      smoothstep(${(WIN_CX - WIN_W * 0.5 - 0.06).toFixed(2)}, ${(WIN_CX - WIN_W * 0.5 + 0.14).toFixed(2)}, wx) *
      (1.0 - smoothstep(${(WIN_CX + WIN_W * 0.5 - 0.14).toFixed(2)}, ${(WIN_CX + WIN_W * 0.5 + 0.06).toFixed(2)}, wx)) *
      smoothstep(0.72, 0.94, wy) * (1.0 - smoothstep(2.74, 3.00, wy));
    // Vertical center mullion bar + 3 horizontal glazing bars
    float barV = 1.0 - smoothstep(0.04, 0.11, abs(wx - ${WIN_CX.toFixed(2)}));
    float barH1 = 1.0 - smoothstep(0.03, 0.09, abs(wy - 1.32));
    float barH2 = 1.0 - smoothstep(0.03, 0.09, abs(wy - 1.86));
    float barH3 = 1.0 - smoothstep(0.03, 0.09, abs(wy - 2.40));
    float mullion = clamp(max(max(barV, barH1), max(barH2, barH3)), 0.0, 1.0);
    // Soften floor glare under window overall, carve gentle sunlit panes & shaded mullions
    float shade = (1.0 - inWin * 0.22) + inWin * (1.0 - mullion) * 0.26;
    ao *= mix(1.0, shade, uDawn);
  }
  diffuseColor.rgb *= ao;
}`,
      );
  };
}

function patchRoomAO(mat: MeshStandardMaterial, cacheKey: string, strength: number): void {
  mat.customProgramCacheKey = () => `a16_lib_ao_${cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAOStr = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLibWp;`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvLibWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uAOStr;\nvarying vec3 vLibWp;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float dx = max(0.0, ${ROOM_HALF_W.toFixed(2)} - abs(vLibWp.x));
  float dz = max(0.0, ${ROOM_HALF_D.toFixed(2)} - abs(vLibWp.z));
  float dyBot = max(0.0, vLibWp.y);
  float dyTop = max(0.0, ${ROOM_H.toFixed(2)} - vLibWp.y);
  float corner = (1.0 - smoothstep(0.0, 0.52, dx)) * (1.0 - smoothstep(0.0, 0.52, dz));
  float edgeBot = (1.0 - smoothstep(0.0, 0.36, dyBot)) * (1.0 - smoothstep(0.0, 0.42, min(dx, dz)));
  float edgeTop = (1.0 - smoothstep(0.0, 0.36, dyTop)) * (1.0 - smoothstep(0.0, 0.42, min(dx, dz)));
  float ao = 1.0 - clamp((corner * 0.55 + edgeBot * 0.50 + edgeTop * 0.42) * uAOStr, 0.0, 0.42);
  diffuseColor.rgb *= ao;
}`,
      );
  };
}

/** Matte shelf-recess darkening on walnut bookcases so NO phantom specular hotspot appears inside empty shelf gap! */
function patchWalnutMatteRecess(mat: MeshStandardMaterial): void {
  mat.customProgramCacheKey = () => 'a16_lib_walnut_matte_recess';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWalWp;`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvWalWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWalWp;`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float inShelfRecess = smoothstep(2.68, 2.98, abs(vWalWp.x));
roughnessFactor = clamp(roughnessFactor + inShelfRecess * 0.38, 0.0, 1.0);`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float backDark = smoothstep(2.74, 3.06, abs(vWalWp.x)) * smoothstep(0.75, 0.90, vWalWp.y);
diffuseColor.rgb *= (1.0 - backDark * 0.46);`,
      );
  };
}

/** Vertical rim-translucency gradient on emerald oil-lamp shade so warm oil light passes through the thin lower rim! */
function patchLampShadeGlow(mat: MeshStandardMaterial, sharedDawn: { value: number }): void {
  mat.customProgramCacheKey = () => 'a16_lib_lampshade_rim';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDawn = sharedDawn;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying float vShadeY;`)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvShadeY = (modelMatrix * vec4(transformed, 1.0)).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uDawn;\nvarying float vShadeY;`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
// Shade spans y in [1.066, 1.208]; thin lower rim transmits warm golden-emerald light!
float tRim = 1.0 - smoothstep(1.068, 1.195, vShadeY);
float lampPower = 1.0 - 0.55 * uDawn;
totalEmissiveRadiance += mix(vec3(0.08, 0.24, 0.12), vec3(0.55, 0.72, 0.32), tRim * tRim) * lampPower;`,
      );
  };
}

export function paintLibrary(quality: Quality) {
  const high = quality === 'high';
  const parquet = genParquet(high ? 256 : 128, high ? 128 : 64);
  const walnut = genWalnut(high ? 256 : 128, high ? 128 : 64);
  const plaster = genPlaster(high ? 256 : 128, high ? 128 : 64);
  const spine = genSpineLeather(high ? 256 : 128);
  const fabric = genFabric(high ? 128 : 64);
  const topSheet = genTopSheetTex(high ? 256 : 128);
  const catalog = genCatalogTex(high ? 512 : 256);
  const quill = genQuillTex(high ? 256 : 128, high ? 256 : 128);
  const curlShadow = genCurlShadowTex(64);
  const smokeA = genSmokeTex(high ? 128 : 64, 701);
  const smokeB = genSmokeTex(high ? 128 : 64, 907);
  const ao = genContactAOTex(64);

  return [
    parquet.albedo,
    parquet.rough,
    walnut.albedo,
    walnut.rough,
    plaster.albedo,
    plaster.rough,
    spine.albedo,
    spine.rough,
    fabric.tex,
    topSheet.tex,
    catalog.tex,
    quill.tex,
    curlShadow.tex,
    smokeA.tex,
    smokeB.tex,
    ao.tex,
  ];
}

export function createLibraryMaterials(quality: Quality, maps = paintLibrary(quality)): LibraryMaterials {
  const textures = maps.map(realizeTexture);
  const textureBytes = maps.reduce((sum, map) => sum + map.data.byteLength, 0);
  const [
    parquetAlbedo, parquetRough, walnutAlbedo, walnutRough, plasterAlbedo, plasterRough, spineAlbedo, spineRough,
    fabric, topSheet, catalog, quill, curlShadow, smokeA, smokeB, ao,
  ] = textures;
  const skyUniforms = { uDawn: { value: 0.0 } };

  const plasterMat = new MeshStandardMaterial({
    name: 'mat_lib_plaster',
    color: 0xffffff,
    vertexColors: true,
    map: plasterAlbedo,
    roughnessMap: plasterRough,
    roughness: 0.90,
    metalness: 0.0,
    side: FrontSide,
  });
  patchRoomAO(plasterMat, 'plaster', 0.85);

  const parquetMat = new MeshStandardMaterial({
    name: 'mat_lib_parquet',
    color: 0xded2c2,
    vertexColors: true,
    map: parquetAlbedo,
    roughnessMap: parquetRough,
    roughness: 0.78,
    metalness: 0.01,
    side: FrontSide,
  });
  patchFloorAndRugAO(parquetMat, 'parquet', 0.88, skyUniforms.uDawn);

  const walnutMat = new MeshStandardMaterial({
    name: 'mat_lib_walnut',
    color: 0xffffff,
    vertexColors: true,
    map: walnutAlbedo,
    roughnessMap: walnutRough,
    roughness: 0.62,
    metalness: 0.03,
    side: FrontSide,
  });
  patchWalnutMatteRecess(walnutMat);

  const deskWoodMat = new MeshStandardMaterial({
    name: 'mat_lib_desk_wood',
    color: 0xffffff,
    vertexColors: true,
    map: walnutAlbedo,
    roughnessMap: walnutRough,
    roughness: 0.52,
    metalness: 0.04,
    side: FrontSide,
  });

  const stoneMat = new MeshStandardMaterial({
    name: 'mat_lib_stone',
    color: 0xffffff,
    vertexColors: true,
    map: plasterAlbedo,
    roughness: 0.84,
    metalness: 0.0,
    side: FrontSide,
  });

  const bookMat = new MeshStandardMaterial({
    name: 'mat_lib_book_leather',
    color: 0xffffff,
    vertexColors: true,
    map: spineAlbedo,
    roughnessMap: spineRough,
    roughness: 0.72,
    metalness: 0.04,
    side: FrontSide,
  });

  const brassMat = new MeshStandardMaterial({
    name: 'mat_lib_brass',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.86,
    side: FrontSide,
  });

  const rugMat = new MeshStandardMaterial({
    name: 'mat_lib_rug',
    color: 0xffffff,
    vertexColors: true,
    map: fabric,
    roughness: 0.95,
    metalness: 0.0,
    side: FrontSide,
  });
  patchFloorAndRugAO(rugMat, 'rug', 0.45, skyUniforms.uDawn);

  const blotterMat = new MeshStandardMaterial({
    name: 'mat_lib_blotter_fabric',
    color: 0xffffff,
    vertexColors: true,
    map: fabric,
    roughness: 0.88,
    metalness: 0.0,
    side: FrontSide,
  });

  const paperMat = new MeshStandardMaterial({
    name: 'mat_lib_paper',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.0,
    side: FrontSide,
  });

  const topSheetMat = new MeshStandardMaterial({
    name: 'mat_lib_top_sheet',
    color: 0xffffff,
    vertexColors: true,
    map: topSheet,
    roughness: 0.92,
    metalness: 0.0,
    side: FrontSide,
  });

  const catalogMat = new MeshStandardMaterial({
    name: 'mat_lib_catalog_sheet',
    color: 0xffffff,
    vertexColors: true,
    map: catalog,
    roughness: 0.93,
    metalness: 0.0,
    side: FrontSide,
  });

  const curlShadowMat = new MeshBasicMaterial({
    name: 'mat_lib_curl_shadow',
    map: curlShadow,
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const quillMat = new MeshStandardMaterial({
    name: 'mat_lib_quill',
    color: 0xffffff,
    vertexColors: true,
    map: quill,
    roughness: 0.68,
    metalness: 0.0,
    side: FrontSide,
  });

  const inkMat = new MeshStandardMaterial({
    name: 'mat_lib_ink_liquid',
    color: 0x0d0e17,
    roughness: 0.06,
    metalness: 0.16,
    side: FrontSide,
  });

  const lampShadeMat = new MeshStandardMaterial({
    name: 'mat_lib_lamp_shade',
    color: 0x164c32,
    vertexColors: true,
    emissive: 0x2d6e3f,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.06,
    transparent: true,
    opacity: 0.94,
    side: FrontSide,
    forceSinglePass: true,
  });
  patchLampShadeGlow(lampShadeMat, skyUniforms.uDawn);

  const flameMat = new MeshBasicMaterial({
    name: 'mat_lib_lamp_flame',
    color: 0xfff0c2,
    side: FrontSide,
  });

  const glassMat = new MeshStandardMaterial({
    name: 'mat_lib_clear_glass',
    color: 0xdce8e6,
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.40,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const windowGlassMat = new MeshStandardMaterial({
    name: 'mat_lib_window_glass',
    color: 0xbecfd8,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const exteriorMat = new MeshStandardMaterial({
    name: 'mat_lib_exterior',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    side: FrontSide,
  });

  const skyMat = new ShaderMaterial({
    name: 'mat_lib_sky',
    uniforms: skyUniforms,
    vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float uDawn;
varying vec2 vUv;
void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 nightBot = vec3(0.46, 0.22, 0.12);
  vec3 nightMid = vec3(0.16, 0.13, 0.18);
  vec3 nightTop = vec3(0.05, 0.07, 0.13);
  vec3 nightCol = h < 0.36 ? mix(nightBot, nightMid, h / 0.36) : mix(nightMid, nightTop, (h - 0.36) / 0.64);

  vec3 mornBot = vec3(0.84, 0.85, 0.86);
  vec3 mornMid = vec3(0.68, 0.76, 0.84);
  vec3 mornTop = vec3(0.48, 0.60, 0.74);
  vec3 mornCol = h < 0.38 ? mix(mornBot, mornMid, h / 0.38) : mix(mornMid, mornTop, (h - 0.38) / 0.62);

  vec3 col = mix(nightCol, mornCol, uDawn);
  gl_FragColor = vec4(col, 1.0);
}`,
    depthWrite: true,
    side: FrontSide,
  });

  const smokeMatA = new MeshBasicMaterial({
    name: 'mat_lib_smoke_a',
    map: smokeA,
    color: new Color(0x9a6d56),
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const smokeMatB = new MeshBasicMaterial({
    name: 'mat_lib_smoke_b',
    map: smokeB,
    color: new Color(0x6e5954),
    transparent: true,
    opacity: 0.40,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const aoMat = new MeshBasicMaterial({
    name: 'mat_lib_contact_ao',
    map: ao,
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const all: Material[] = [
    plasterMat,
    parquetMat,
    walnutMat,
    deskWoodMat,
    stoneMat,
    bookMat,
    brassMat,
    rugMat,
    blotterMat,
    paperMat,
    topSheetMat,
    catalogMat,
    curlShadowMat,
    quillMat,
    inkMat,
    lampShadeMat,
    flameMat,
    glassMat,
    windowGlassMat,
    exteriorMat,
    skyMat,
    smokeMatA,
    smokeMatB,
    aoMat,
  ];
  for (const m of all) {
    m.userData.evidence = 'estimate';
    m.userData.basis =
      m === exteriorMat || m === skyMat || m === smokeMatA || m === smokeMatB
        ? BASIS_EXT
        : m === plasterMat || m === parquetMat || m === walnutMat || m === stoneMat || m === windowGlassMat
          ? BASIS_ARCH
          : BASIS_PROPS;
  }

  return {
    plasterMat,
    parquetMat,
    walnutMat,
    deskWoodMat,
    stoneMat,
    bookMat,
    brassMat,
    rugMat,
    blotterMat,
    paperMat,
    topSheetMat,
    catalogMat,
    curlShadowMat,
    quillMat,
    inkMat,
    lampShadeMat,
    flameMat,
    glassMat,
    windowGlassMat,
    exteriorMat,
    skyMat,
    smokeMatA,
    smokeMatB,
    aoMat,
    skyUniforms,
    smokeTexA: smokeA,
    smokeTexB: smokeB,
    textureBytes,
    all,
    dispose: () => {
      for (const m of all) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

/** Pure Node-safe procedural DataTextures & material bank for A8 working backstage.
 *  Zero DOM usage, deterministic pixels, max 512px (high) / 256px (low), ZERO text/letters. */
import {
  DataTexture,
  DoubleSide,
  FrontSide,
  LinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import type { Quality } from '../contracts';
import { clamp01, createRng } from './geom';
import {sheetPixels} from '../finish/paintBatch';

export interface BackstageMaterials {
  linenBack: MeshStandardMaterial;
  timber: MeshStandardMaterial;
  hempRope: MeshStandardMaterial;
  paintedPiece: MeshStandardMaterial;
  craftWood: MeshStandardMaterial;
  iron: MeshStandardMaterial;
  textures: DataTexture[];
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function finalizeTexture(
  data: Uint8Array,
  size: number,
  repeatX = 1,
  repeatY = 1,
): DataTexture {
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function drawSoftSegment(
  buf: Float32Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radiusPx: number,
  strength: number,
): void {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - radiusPx - 2));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1) + radiusPx + 2));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - radiusPx - 2));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1) + radiusPx + 2));
  const vx = x1 - x0;
  const vy = y1 - y0;
  const vLen2 = vx * vx + vy * vy || 1e-6;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t = clamp01(((x - x0) * vx + (y - y0) * vy) / vLen2);
      const px = x0 + vx * t;
      const py = y0 + vy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < radiusPx + 1.2) {
        const edge = 1 - clamp01((d - radiusPx * 0.35) / (radiusPx * 0.65 + 1.2));
        // Dusty chalk break-up based on pixel coords
        const grain = 0.58 + 0.42 * Math.sin(x * 1.9 + y * 2.7) * Math.cos(x * 0.7 - y * 1.3);
        const val = strength * edge * edge * grain;
        const idx = y * size + x;
        if (val > buf[idx]) buf[idx] = val;
      }
    }
  }
}

/** Coarse unprimed reverse linen canvas with stitched lap seams (u = 1/3, 2/3),
 *  sizing glue patina, frame edge shadow, and faded non-letter chalk tally marks. */
function buildLinenBackTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const chalk = new Float32Array(size * size);
  const rng = createRng(187381);

  // Faded chalk carpenter marks (STRICTLY non-letter geometry: tally strokes, plumb crosses, circle)
  const r = size / 512;
  // Tally group: 4 vertical strokes + 1 diagonal slash
  const tx0 = size * 0.42;
  const ty0 = size * 0.30;
  for (let i = 0; i < 4; i++) {
    drawSoftSegment(chalk, size, tx0 + i * 16 * r, ty0, tx0 + i * 16 * r + 3 * r, ty0 + 48 * r, 2.8 * r, 0.72);
  }
  drawSoftSegment(chalk, size, tx0 - 8 * r, ty0 + 40 * r, tx0 + 60 * r, ty0 + 10 * r, 2.8 * r, 0.68);

  // Second tally pair lower down
  const tx1 = size * 0.16;
  const ty1 = size * 0.56;
  for (let i = 0; i < 3; i++) {
    drawSoftSegment(chalk, size, tx1 + i * 16 * r, ty1, tx1 + i * 16 * r - 2 * r, ty1 + 40 * r, 2.6 * r, 0.64);
  }

  // Plumb alignment cross-hair + compass arc (no glyphs)
  const cx = size * 0.78;
  const cy = size * 0.44;
  drawSoftSegment(chalk, size, cx - 26 * r, cy, cx + 26 * r, cy, 2.4 * r, 0.62);
  drawSoftSegment(chalk, size, cx, cy - 30 * r, cx, cy + 30 * r, 2.4 * r, 0.62);
  for (let k = 0; k < 16; k++) {
    const a0 = (k / 16) * Math.PI * 2;
    const a1 = ((k + 1) / 16) * Math.PI * 2;
    drawSoftSegment(
      chalk,
      size,
      cx + Math.cos(a0) * 18 * r,
      cy + Math.sin(a0) * 18 * r,
      cx + Math.cos(a1) * 18 * r,
      cy + Math.sin(a1) * 18 * r,
      1.7 * r,
      0.46,
    );
  }

  // Faint horizontal toggle alignment ticks at v = 0.25, 0.50, 0.75
  for (const tv of [0.25, 0.5, 0.75]) {
    drawSoftSegment(chalk, size, size * 0.05, size * tv, size * 0.12, size * tv, 1.8 * r, 0.28);
    drawSoftSegment(chalk, size, size * 0.88, size * tv, size * 0.95, size * tv, 1.8 * r, 0.28);
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Coarse hemp/linen warp & weft weave
      const warp = Math.sin(u * size * 1.95 + Math.sin(v * 22) * 0.3) * 0.5 + 0.5;
      const weft = Math.sin(v * size * 1.95 + Math.cos(u * 18) * 0.3) * 0.5 + 0.5;
      const weave = 0.87 + warp * 0.065 + weft * 0.065;

      // Two stitched vertical lap seams joining 19th-century linen widths
      const dSeam1 = Math.abs(u - 1 / 3);
      const dSeam2 = Math.abs(u - 2 / 3);
      const dSeam = Math.min(dSeam1, dSeam2);
      const seamBand = dSeam < 0.012 ? 0.68 : dSeam < 0.025 ? 0.87 : 1.0;
      const stitchRow = (v * 34) % 1;
      const isStitch = Math.abs(dSeam - 0.009) < 0.004 && stitchRow < 0.48;
      const stitchBoost = isStitch ? 0.24 : 0.0;

      // Damp sizing & glue patina stains
      const stain =
        Math.sin(u * 7.2 + v * 4.5) * Math.cos(v * 6.3 - u * 3.1) * 0.065 +
        Math.exp(-Math.pow((v - 0.08) / 0.16, 2)) * -0.14;

      // Subtle frame shadow along perimeter edges
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const edgeAO = edge < 0.08 ? 0.72 + (edge / 0.08) * 0.28 : 1.0;

      // Faint cross-batten ghost lines (sizing bled where wood touches canvas)
      const toggleDist = Math.min(Math.abs(v - 0.25), Math.abs(v - 0.5), Math.abs(v - 0.75));
      const ghostAO = toggleDist < 0.020 ? 0.86 + (toggleDist / 0.020) * 0.14 : 1.0;

      const n = (rng() - 0.5) * 14;
      const lum = (weave + stain) * seamBand * edgeAO * ghostAO;
      let cr = 172 * lum + n + stitchBoost * 98;
      let cg = 154 * lum + n * 0.9 + stitchBoost * 86;
      let cb = 120 * lum + n * 0.8 + stitchBoost * 66;

      const ch = chalk[y * size + x];
      if (ch > 0.01) {
        cr = cr * (1 - ch) + 238 * ch;
        cg = cg * (1 - ch) + 232 * ch;
        cb = cb * (1 - ch) + 216 * ch;
      }

      const idx = (y * size + x) * 4;
      data[idx] = clampByte(cr);
      data[idx + 1] = clampByte(cg);
      data[idx + 2] = clampByte(cb);
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, 1, 1);
}

/** Rough-sawn 19th-century pine/oak structural timber with saw kerfs & knots. */
function buildTimberTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187382);
  const kx1 = 0.26 + rng() * 0.2;
  const ky1 = 0.22 + rng() * 0.35;
  const kx2 = 0.68 + rng() * 0.18;
  const ky2 = 0.62 + rng() * 0.25;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const d1x = (u - kx1) * 2.5;
      const d1y = (v - ky1) * 0.55;
      const k1 = Math.exp(-(d1x * d1x + d1y * d1y) * 34);
      const d2x = (u - kx2) * 2.8;
      const d2y = (v - ky2) * 0.6;
      const k2 = Math.exp(-(d2x * d2x + d2y * d2y) * 42);
      const knot = Math.min(1, k1 + k2 * 0.85);

      const grain =
        Math.sin((u * 16 + Math.sin(v * Math.PI * 2) * 0.42 + knot * 2.6) * Math.PI) * 0.5 + 0.5;
      const fine = Math.sin((u * 63 + v * 8) * Math.PI) * 0.5 + 0.5;
      const saw = Math.sin(v * size * 0.55) * 0.025;
      const seam = Math.min((u * 3) % 1, 1 - ((u * 3) % 1)) < 0.028 ? 0.68 : 1.0;
      const n = (rng() - 0.5) * 14;
      const lum = (0.72 + grain * 0.20 + fine * 0.08 + saw - knot * 0.28) * seam;

      const idx = (y * size + x) * 4;
      data[idx] = clampByte(206 * lum + n);
      data[idx + 1] = clampByte(184 * lum + n * 0.9);
      data[idx + 2] = clampByte(150 * lum + n * 0.78);
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, 1, 1);
}

/** Twisted 3-strand natural hemp rope texture wrapping along V. */
function buildHempRopeTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187383);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strand = Math.sin((u * 3 + v * 7) * Math.PI * 2);
      const fiber = Math.sin((u * 27 + v * 63) * Math.PI) * 0.08;
      const groove = strand < -0.65 ? 0.68 : 1.0;
      const lum = (0.76 + (strand * 0.5 + 0.5) * 0.22 + fiber) * groove;
      const n = (rng() - 0.5) * 16;
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(198 * lum + n);
      data[idx + 1] = clampByte(168 * lum + n * 0.9);
      data[idx + 2] = clampByte(118 * lum + n * 0.7);
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, 1, 6);
}

/** Original Romantic painted scenic fragment: moonlit stone archivolt, misted lake horizon,
 *  foliage boughs, warm theatrical glaze (matches stage.ts aesthetic, zero lettering). */
function buildPaintedPieceTexture(size: number): DataTexture {
  return finalizeTexture(sheetPixels('drop',size), size, 1, 1);
}

/** Smooth fine-grained beech/boxwood for close-up carpenter tools (plane, template, mallet). */
function buildCraftWoodTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187385);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ray = Math.sin(u * 90 + v * 22) * 0.04;
      const ring = Math.sin((u * 12 + Math.sin(v * Math.PI * 2) * 0.25) * Math.PI) * 0.09;
      const n = (rng() - 0.5) * 8;
      const lum = 0.92 + ring + ray;
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(228 * lum + n);
      data[idx + 1] = clampByte(214 * lum + n);
      data[idx + 2] = clampByte(192 * lum + n * 0.9);
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, 1, 1);
}

export function createBackstageMaterials(quality: Quality): BackstageMaterials {
  const high = quality === 'high';
  const linenTex = buildLinenBackTexture(high ? 512 : 256);
  const timberTex = buildTimberTexture(high ? 256 : 128);
  const hempTex = buildHempRopeTexture(high ? 128 : 64);
  const paintedTex = buildPaintedPieceTexture(high ? 512 : 256);
  const craftTex = buildCraftWoodTexture(high ? 256 : 128);

  const linenBack = new MeshStandardMaterial({
    color: 0xffffff,
    map: linenTex,
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.0,
    side: FrontSide,
  });

  const timber = new MeshStandardMaterial({
    color: 0xffffff,
    map: timberTex,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.03,
  });

  const hempRope = new MeshStandardMaterial({
    color: 0xffffff,
    map: hempTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  const paintedPiece = new MeshStandardMaterial({
    color: 0xffffff,
    map: paintedTex,
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.02,
    side: DoubleSide,
  });

  const craftWood = new MeshStandardMaterial({
    color: 0xffffff,
    map: craftTex,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.06,
  });

  const iron = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.82,
  });

  return {
    linenBack,
    timber,
    hempRope,
    paintedPiece,
    craftWood,
    iron,
    textures: [linenTex, timberTex, hempTex, paintedTex, craftTex],
  };
}

/** Zero-allocation monotonic charring & soot staining driven by effective stage soot [0..1]. */
export function applySootToBackstageMaterials(
  mats: BackstageMaterials,
  rawSoot: number,
): void {
  const s = clamp01(rawSoot);
  const d = 1 - s * 0.87;
  mats.linenBack.color.setRGB(d, d * (1 - s * 0.10), d * (1 - s * 0.18));
  mats.linenBack.roughness = 0.93 + s * 0.06;

  mats.timber.color.setRGB(d, d * (1 - s * 0.11), d * (1 - s * 0.18));
  mats.timber.roughness = 0.85 + s * 0.13;

  mats.hempRope.color.setRGB(d, d * (1 - s * 0.13), d * (1 - s * 0.20));
  mats.hempRope.roughness = 0.92 + s * 0.07;

  mats.paintedPiece.color.setRGB(d, d * (1 - s * 0.13), d * (1 - s * 0.20));
  mats.paintedPiece.roughness = 0.89 + s * 0.10;

  mats.craftWood.color.setRGB(d, d * (1 - s * 0.10), d * (1 - s * 0.17));
  mats.craftWood.roughness = 0.78 + s * 0.20;

  const id = 1 - s * 0.56;
  mats.iron.color.setRGB(id, id * (1 - s * 0.06), id * (1 - s * 0.08));
  mats.iron.roughness = 0.54 + s * 0.34;
}

export function disposeBackstageMaterials(mats: BackstageMaterials): void {
  mats.linenBack.dispose();
  mats.timber.dispose();
  mats.hempRope.dispose();
  mats.paintedPiece.dispose();
  mats.craftWood.dispose();
  mats.iron.dispose();
  for (const t of mats.textures) t.dispose();
}

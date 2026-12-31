/** Pure Node-safe procedural DataTextures & material bank for A7 protection equipment.
 *  Zero DOM/document usage; deterministic pixels; zero text/letters or modern finishes. */
import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import type { Quality } from '../contracts';
import { clamp01, createRng } from './geom';
import {sheetPixels} from '../finish/paintBatch';

export interface ProtectionMaterials {
  oak: MeshStandardMaterial;
  iron: MeshStandardMaterial;
  brass: MeshStandardMaterial;
  mixedMetal: MeshStandardMaterial;
  kinematicMetal: MeshStandardMaterial;
  sceneryFront: MeshStandardMaterial;
  linenBack: MeshStandardMaterial;
  leather: MeshStandardMaterial;
  water: MeshStandardMaterial;
  masonry: MeshStandardMaterial;
  textures: DataTexture[];
}

function finalizeTexture(data: Uint8Array, w: number, h: number, repeatX = 1, repeatY = 1): DataTexture {
  const tex = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/** Sawn 19th-century oak/pine plank grain with soft fibers and knots. */
function buildOakTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187301);
  const knotX = 0.28 + rng() * 0.44;
  const knotY = 0.22 + rng() * 0.56;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dx = (u - knotX) * 2.2;
      const dy = (v - knotY) * 0.55;
      const knot = Math.exp(-(dx * dx + dy * dy) * 32);
      const grain =
        Math.sin((u * 18 + Math.sin(v * Math.PI * 2) * 0.45 + knot * 2.8) * Math.PI) * 0.5 + 0.5;
      const fine = Math.sin((u * 71 + v * 7) * Math.PI) * 0.5 + 0.5;
      const plankEdge = Math.min(u * 4 - Math.floor(u * 4), 1 - (u * 4 - Math.floor(u * 4)));
      const seam = plankEdge < 0.03 ? 0.62 : 1.0;
      const n = (rng() - 0.5) * 14;
      const lum = (0.72 + grain * 0.20 + fine * 0.08 - knot * 0.26) * seam;
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(208 * lum + n);
      data[idx + 1] = clampByte(188 * lum + n);
      data[idx + 2] = clampByte(160 * lum + n * 0.8);
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, size, 1, 1);
}

/** Unprimed woven linen back-of-flat canvas with sizing patina & panel seam. */
function buildLinenTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187302);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = Math.sin(u * size * 1.45) * 0.5 + 0.5;
      const weft = Math.sin(v * size * 1.45) * 0.5 + 0.5;
      const weave = 0.88 + (warp * 0.06 + weft * 0.06);
      const seamDist = Math.abs(u - 0.5);
      const seam = seamDist < 0.012 ? 0.80 : seamDist < 0.02 ? 0.92 : 1.0;
      const stain = Math.sin(u * 9 + v * 5) * Math.cos(v * 7 - u * 4) * 0.05;
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const ao = edge < 0.09 ? 0.82 + (edge / 0.09) * 0.18 : 1.0;
      const n = (rng() - 0.5) * 10;
      const lum = (weave + stain) * seam * ao;
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(198 * lum + n);
      data[idx + 1] = clampByte(184 * lum + n);
      data[idx + 2] = clampByte(154 * lum + n);
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, size, 1, 1);
}

/** A small companion piece to the opera drop. This painted arch is a
 * game prop. The skyline, moonlit lake and gilt stencilling are invented.
 * Linear scan lines keep the painter usable in Node and in file:// builds. */
const paintBank=new Map<number,Uint8Array>();
function paintedSurface(data:Uint8Array,size:number){
  const tex=finalizeTexture(data,size,size);
  tex.generateMipmaps=true;tex.minFilter=LinearMipmapLinearFilter;
  return tex
}
function buildPaintedSceneryTexture(size:number):DataTexture {
  const data=paintBank.get(size)??sheetPixels('arch',size);
  paintBank.set(size,data);
  return paintedSurface(data,size)
}

/** Greased dark leather fire hose with riveted longitudinal brass-stud seam. */
function buildLeatherTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187304);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const seam = Math.abs(v - 0.5) < 0.045;
      const rivetSpacing = (u * 12) - Math.floor(u * 12);
      const isRivet = seam && Math.hypot((rivetSpacing - 0.5) * 0.8, (v - 0.5) * 14) < 0.22;
      const grain = (rng() - 0.5) * 16 + Math.sin(u * 40 + v * 12) * 6;
      const idx = (y * size + x) * 4;
      if (isRivet) {
        data[idx] = 178;
        data[idx + 1] = 138;
        data[idx + 2] = 68;
      } else {
        const s = seam ? 0.82 : 1.0;
        data[idx] = clampByte((82 + grain) * s);
        data[idx + 1] = clampByte((56 + grain * 0.8) * s);
        data[idx + 2] = clampByte((38 + grain * 0.6) * s);
      }
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, size, 3, 1);
}

/** Staggered running-bond 19th-century Parisian masonry with recessed mortar joints. */
function buildMasonryTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187305);
  const courses = 10;
  const cols = 4;
  // Precompute deterministic per-brick shade offsets
  const brickShade = new Float32Array(courses * cols);
  for (let i = 0; i < brickShade.length; i++) brickShade[i] = 0.82 + rng() * 0.30;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * courses);
    const fy = v * courses - row;
    const stagger = (row % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ux = u * cols + stagger;
      const col = Math.floor(ux) % cols;
      const fx = ux - Math.floor(ux);
      const isMortar = fy < 0.095 || fx < 0.032;
      const idx = (y * size + x) * 4;
      if (isMortar) {
        const n = (rng() - 0.5) * 14;
        data[idx] = clampByte(116 + n);
        data[idx + 1] = clampByte(109 + n);
        data[idx + 2] = clampByte(96 + n);
      } else {
        const shade = brickShade[row * cols + col];
        const bevel = Math.min(fx - 0.032, 1 - fx, fy - 0.095, 1 - fy);
        const edgeAO = bevel < 0.05 ? 0.84 + (bevel / 0.05) * 0.16 : 1.0;
        const n = (rng() - 0.5) * 18;
        const damp = 0.94 + Math.sin(u * 14 + v * 9) * 0.06;
        const f = shade * edgeAO * damp;
        data[idx] = clampByte(188 * f + n);
        data[idx + 1] = clampByte(168 * f + n);
        data[idx + 2] = clampByte(142 * f + n);
      }
      data[idx + 3] = 255;
    }
  }
  return finalizeTexture(data, size, size, 2, 2);
}

export function createProtectionMaterials(quality: Quality): ProtectionMaterials {
  const high = quality === 'high';
  const oakTex = buildOakTexture(high ? 128 : 64);
  const linenTex = buildLinenTexture(high ? 128 : 64);
  const sceneryTex = buildPaintedSceneryTexture(high ? 512 : 256);
  const leatherTex = buildLeatherTexture(high ? 128 : 64);
  const masonryTex = buildMasonryTexture(high ? 256 : 128);

  const oak = new MeshStandardMaterial({
    color: 0xffffff,
    map: oakTex,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.04,
  });

  const iron = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.50,
    metalness: 0.82,
  });

  const brass = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.30,
    metalness: 0.90,
  });

  const mixedMetal = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.82,
  });

  const kinematicMetal = new MeshStandardMaterial({
    color: 0xb99a5c,
    roughness: 0.34,
    metalness: 0.88,
  });

  const sceneryFront = new MeshStandardMaterial({
    color: 0xffffff,
    map: sceneryTex,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02,
    side: DoubleSide,
  });

  const linenBack = new MeshStandardMaterial({
    color: 0xffffff,
    map: linenTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    side: DoubleSide,
  });

  const leather = new MeshStandardMaterial({
    color: 0xffffff,
    map: leatherTex,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.14,
  });

  const water = new MeshStandardMaterial({
    color: 0x3b6e7f,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.84,
  });

  const masonry = new MeshStandardMaterial({
    color: 0xffffff,
    map: masonryTex,
    vertexColors: true,
    roughness: 0.91,
    metalness: 0.03,
  });

  return {
    oak,
    iron,
    brass,
    mixedMetal,
    kinematicMetal,
    sceneryFront,
    linenBack,
    leather,
    water,
    masonry,
    textures: [oakTex, linenTex, sceneryTex, leatherTex, masonryTex],
  };
}

/** Zero-allocation soot/charring darkening across stage & attic materials. */
export function applySootToMaterials(
  mats: ProtectionMaterials,
  stageSoot: number,
  roofSoot: number,
): void {
  const s = clamp01(stageSoot);
  const r = clamp01(roofSoot);
  const sDark = 1 - s * 0.78;
  const rDark = 1 - r * 0.76;

  mats.oak.color.setRGB(sDark * 1.0, sDark * (1 - s * 0.08), sDark * (1 - s * 0.14));
  mats.sceneryFront.color.setRGB(sDark, sDark * (1 - s * 0.12), sDark * (1 - s * 0.18));
  mats.linenBack.color.setRGB(sDark, sDark * (1 - s * 0.10), sDark * (1 - s * 0.16));
  mats.leather.color.setRGB(sDark, sDark * (1 - s * 0.10), sDark * (1 - s * 0.14));
  mats.brass.color.setRGB(1 - s * 0.56, 1 - s * 0.62, 1 - s * 0.68);
  mats.iron.color.setRGB(1 - s * 0.42, 1 - s * 0.44, 1 - s * 0.45);
  mats.mixedMetal.color.setRGB(1 - s * 0.50, 1 - s * 0.54, 1 - s * 0.58);
  mats.kinematicMetal.color.setRGB(0.725 * (1 - s * 0.55), 0.604 * (1 - s * 0.60), 0.361 * (1 - s * 0.65));

  mats.masonry.color.setRGB(rDark, rDark * (1 - r * 0.06), rDark * (1 - r * 0.10));
}

export function disposeProtectionMaterials(mats: ProtectionMaterials): void {
  mats.oak.dispose();
  mats.iron.dispose();
  mats.brass.dispose();
  mats.mixedMetal.dispose();
  mats.kinematicMetal.dispose();
  mats.sceneryFront.dispose();
  mats.linenBack.dispose();
  mats.leather.dispose();
  mats.water.dispose();
  mats.masonry.dispose();
  for (const t of mats.textures) t.dispose();
}

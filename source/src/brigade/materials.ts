/** Pure Node-safe procedural DataTextures & wet period PBR materials for A9 street fire brigade.
 *  Zero DOM usage, deterministic PRNG, <= 512px (high) / <= 256px (low), zero text/letters. */
import {
  DataTexture,
  FrontSide,
  LinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import type { Quality } from '../contracts';
import { clamp01, createRng } from './geom';

export interface BrigadeMaterials {
  woodWet: MeshStandardMaterial;
  brassWet: MeshStandardMaterial;
  helmetBrass: MeshStandardMaterial;
  ironWet: MeshStandardMaterial;
  hoseLinen: MeshStandardMaterial;
  woolCloth: MeshStandardMaterial;
  leatherWet: MeshStandardMaterial;
  skinMat: MeshStandardMaterial;
  waterMat: MeshStandardMaterial;
  shadowMat: MeshStandardMaterial;
  textures: DataTexture[];
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function makeTex(
  data: Uint8Array,
  size: number,
  srgb: boolean,
  repeatX = 1,
  repeatY = 1,
  wrap = RepeatWrapping,
): DataTexture {
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.flipY = false;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Wet reddish varnished mahogany/oak + paired wet-streak roughness map. */
function buildWetWoodTextures(size: number): { map: DataTexture; rough: DataTexture } {
  const cData = new Uint8Array(size * size * 4);
  const rData = new Uint8Array(size * size * 4);
  const rng = createRng(187391);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = Math.sin((u * 18 + Math.sin(v * Math.PI * 2) * 0.4) * Math.PI) * 0.5 + 0.5;
      const fine = Math.sin((u * 67 + v * 9) * Math.PI) * 0.5 + 0.5;
      const wetRun = clamp01(Math.sin(u * 11.4 + 0.5) * 0.5 + 0.5 + Math.cos(v * 5.2) * 0.25);
      const isWet = wetRun > 0.58;
      const n = (rng() - 0.5) * 14;
      const lum = (0.76 + grain * 0.18 + fine * 0.06) * (isWet ? 0.86 : 1.0);
      const idx = (y * size + x) * 4;
      cData[idx] = clampByte(226 * lum + n);
      cData[idx + 1] = clampByte(192 * lum + n * 0.85);
      cData[idx + 2] = clampByte(174 * lum + n * 0.78);
      cData[idx + 3] = 255;
      // Wet sheen drops roughness to ~0.22; damp varnish sits ~0.46
      const rVal = clampByte((isWet ? 0.22 : 0.46 - grain * 0.06) * 255);
      rData[idx] = rVal;
      rData[idx + 1] = rVal;
      rData[idx + 2] = rVal;
      rData[idx + 3] = 255;
    }
  }
  return { map: makeTex(cData, size, true), rough: makeTex(rData, size, false) };
}

/** Hammered antique brass subtle roughness variation. */
function buildBrassRoughness(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187392);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const streak = Math.sin(u * 40 + v * 6) * 0.04;
      const peen = (rng() - 0.5) * 0.08;
      const val = clampByte(clamp01(0.24 + streak + peen) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  return makeTex(data, size, false);
}

/** Soaked woven twill linen hose + glistening wet sheen roughness map. */
function buildHoseTextures(size: number): { map: DataTexture; rough: DataTexture } {
  const cData = new Uint8Array(size * size * 4);
  const rData = new Uint8Array(size * size * 4);
  const rng = createRng(187393);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const twill = Math.sin((u * 28 + v * 56) * Math.PI * 2) * 0.5 + 0.5;
      const warp = Math.sin(u * size * 1.6) * 0.5 + 0.5;
      const seam = Math.abs((v % 1) - 0.5) < 0.035 ? 0.72 : 1.0;
      const wetPatch = clamp01(Math.sin(u * 7.5) * Math.cos(v * 9.0) * 0.5 + 0.55);
      const n = (rng() - 0.5) * 14;
      const lum = (0.76 + twill * 0.16 + warp * 0.08) * seam * (1 - wetPatch * 0.18);
      const idx = (y * size + x) * 4;
      cData[idx] = clampByte(192 * lum + n);
      cData[idx + 1] = clampByte(174 * lum + n * 0.9);
      cData[idx + 2] = clampByte(148 * lum + n * 0.8);
      cData[idx + 3] = 255;
      const rVal = clampByte(clamp01(0.68 - wetPatch * 0.34) * 255);
      rData[idx] = rVal;
      rData[idx + 1] = rVal;
      rData[idx + 2] = rVal;
      rData[idx + 3] = 255;
    }
  }
  return {
    map: makeTex(cData, size, true, 6, 1),
    rough: makeTex(rData, size, false, 6, 1),
  };
}

/** Heavy matte 19th-century wool twill weave for firefighter tunics & trousers. */
function buildWoolTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187394);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const diag = Math.sin((u * 32 + v * 32) * Math.PI * 2) * 0.5 + 0.5;
      const cross = Math.sin((u * 32 - v * 32) * Math.PI * 2) * 0.5 + 0.5;
      const n = (rng() - 0.5) * 16;
      const lum = 0.84 + diag * 0.10 + cross * 0.06;
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(242 * lum + n);
      data[idx + 1] = clampByte(242 * lum + n);
      data[idx + 2] = clampByte(244 * lum + n);
      data[idx + 3] = 255;
    }
  }
  return makeTex(data, size, true, 3, 3);
}

/** Soft radial-alpha ground contact shadow texture (zero ground-plane dependency). */
function buildShadowTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const dy = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const r2 = dx * dx + dy * dy;
      const a = r2 >= 1 ? 0 : Math.pow(1 - r2, 1.85) * 0.64;
      const idx = (y * size + x) * 4;
      data[idx] = 8;
      data[idx + 1] = 6;
      data[idx + 2] = 6;
      data[idx + 3] = clampByte(a * 255);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.flipY = false;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createBrigadeMaterials(quality: Quality): BrigadeMaterials {
  const high = quality === 'high';
  const wood = buildWetWoodTextures(high ? 256 : 128);
  const brassRough = buildBrassRoughness(high ? 128 : 64);
  const hose = buildHoseTextures(high ? 256 : 128);
  const woolTex = buildWoolTexture(high ? 128 : 64);
  const shadowTex = buildShadowTexture(high ? 128 : 64);

  const woodWet = new MeshStandardMaterial({
    color: 0xffffff,
    map: wood.map,
    roughnessMap: wood.rough,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.06,
  });

  const brassWet = new MeshStandardMaterial({
    color: 0xffffff,
    roughnessMap: brassRough,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.88,
  });

  const helmetBrass = new MeshStandardMaterial({
    color: 0xffffff,
    roughnessMap: brassRough,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.90,
  });

  const ironWet = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.82,
  });

  const hoseLinen = new MeshStandardMaterial({
    color: 0xffffff,
    map: hose.map,
    roughnessMap: hose.rough,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.04,
  });

  const woolCloth = new MeshStandardMaterial({
    color: 0xffffff,
    map: woolTex,
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.0,
  });

  const leatherWet = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.08,
  });

  const skinMat = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.0,
  });

  const waterMat = new MeshStandardMaterial({
    color: 0x1d3a46,
    roughness: 0.10,
    metalness: 0.28,
    transparent: true,
    opacity: 0.92,
    side: FrontSide,
    forceSinglePass: true,
  });

  const shadowMat = new MeshStandardMaterial({
    color: 0x000000,
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    roughness: 1.0,
    metalness: 0.0,
    side: FrontSide,
    forceSinglePass: true,
  });

  return {
    woodWet,
    brassWet,
    helmetBrass,
    ironWet,
    hoseLinen,
    woolCloth,
    leatherWet,
    skinMat,
    waterMat,
    shadowMat,
    textures: [wood.map, wood.rough, brassRough, hose.map, hose.rough, woolTex, shadowTex],
  };
}

export function disposeBrigadeMaterials(mats: BrigadeMaterials): void {
  mats.woodWet.dispose();
  mats.brassWet.dispose();
  mats.helmetBrass.dispose();
  mats.ironWet.dispose();
  mats.hoseLinen.dispose();
  mats.woolCloth.dispose();
  mats.leatherWet.dispose();
  mats.skinMat.dispose();
  mats.waterMat.dispose();
  mats.shadowMat.dispose();
  for (const t of mats.textures) t.dispose();
}

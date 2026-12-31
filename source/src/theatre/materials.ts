/** Materials & Node-safe procedural CanvasTexture generators for THE THIRD KNOCK (A4).
 *  High-contrast French Second Empire palette with painted faux AO, procedural bump &
 *  roughness micro-detail maps, elevated Romantic moonlit wing-and-drop scenery,
 *  authentic 1821 rough-sawn timber, progressive fire curtain char/ember materials,
 *  vertex-colored 3D vignette material, and zero-allocation updates. */
import {ashWash,exposureLoss} from '../director/afterlight';
import {ruleTexture} from './chalkRule';
import {CLOTH_MATERIAL_SPEC,createProtectiveClothTexture} from '../clothStudy/clothTexture';
import {paintPlafond} from './plafond';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import type { Quality, View, Zone } from '../contracts/index';
import { clamp01 } from './geometry';

export type MaterialZone = Zone | 'global' | 'fixed';

interface MaterialTrack {
  material: MeshStandardMaterial;
  zone: MaterialZone;
  freshColor: Color;
  agedColor: Color;
  charColor: Color;
  freshRoughness: number;
  agedRoughness: number;
  charRoughness: number;
  sootCap: number;
  timberBoost: boolean;
  repairedBoost: boolean;
  baseEmissiveIntensity: number;
  isGasGlobe: boolean;
  isCrystal: boolean;
}

export interface MaterialBank {
  // Auditorium (zone: hall)
  velvetHall: MeshStandardMaterial;
  ivoryRelief: MeshStandardMaterial;
  giltBrass: MeshStandardMaterial;
  darkWood: MeshStandardMaterial;
  parterreFloor: MeshStandardMaterial;
  carpetCrimson: MeshStandardMaterial;
  darkRecess: MeshStandardMaterial;
  boxInteriorMat: MeshStandardMaterial;
  // Hero box notch, repair splice & caught opera silk thread
  heroNotchWood: MeshStandardMaterial;
  repairInlayMat: MeshStandardMaterial;
  silkThreadMat: MeshStandardMaterial;
  // Gaslight fixtures & chandelier
  gasGlobe: MeshStandardMaterial;
  crystal: MeshStandardMaterial;
  // Stage & portal (zone: stage)
  stagePlanks: MeshStandardMaterial;
  stageMasonry: MeshStandardMaterial;
  sceneryCanvas: MeshStandardMaterial;
  sceneryBackdropMat: MeshStandardMaterial;
  curtainCrimson: MeshStandardMaterial;
  portalStone: MeshStandardMaterial;
  // Roof & dome (zone: roof)
  domeFresco: MeshStandardMaterial;
  roofTimber: MeshStandardMaterial;
  // Structural construction & dismantled salvage
  freshTimber: MeshStandardMaterial;
  salvageNumberedMat: MeshStandardMaterial;
  // Destruction matte materials
  charredRuinMat: MeshStandardMaterial;
  ashRubbleMat: MeshStandardMaterial;
  // Marks & alternative protection device
  chalkMark: MeshStandardMaterial;
  chalkRule: MeshStandardMaterial;
  ironDevice: MeshStandardMaterial;
  deviceSheetMat: MeshStandardMaterial;
  deviceRimMat: MeshStandardMaterial;
  defectAccent: MeshStandardMaterial;
  // Vertex-colored 3D vignettes & carpenter tools
  vignetteMat: MeshStandardMaterial;
  // Internal tracking for zero-allocation updates & disposal
  tracks: MaterialTrack[];
  uniqueMaterials: MeshStandardMaterial[];
  uniqueTextures: Texture[];
}

function makeCanvas(w: number, h = w): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  } catch {
    return null;
  }
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** Garnet French Second Empire damask with vertical fold shading, subtle sheen & faux AO. */
function createVelvetTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#5c1218';
  ctx.fillRect(0, 0, size, size);

  const folds = 8;
  for (let i = 0; i < folds; i++) {
    const x0 = (i / folds) * size;
    const g = ctx.createLinearGradient(x0, 0, x0 + size / folds, 0);
    g.addColorStop(0, 'rgba(18, 2, 4, 0.34)');
    g.addColorStop(0.45, 'rgba(190, 50, 54, 0.22)');
    g.addColorStop(1, 'rgba(18, 2, 4, 0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, size / folds, size);
  }

  // Subtle woven pile micro-grain
  for (let i = 0; i < 1200; i++) {
    const px = (i * 73) % size;
    const py = (i * 151) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 88, 72, 0.05)' : 'rgba(12, 2, 4, 0.06)';
    ctx.fillRect(px, py, 2, 4);
  }

  ctx.strokeStyle = 'rgba(162, 46, 44, 0.38)';
  ctx.lineWidth = Math.max(1, size / 110);
  const step = size / 8;
  for (let y = -step; y <= size + step; y += step) {
    for (let x = -step; x <= size + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y - step * 0.44);
      ctx.quadraticCurveTo(x + step * 0.28, y - step * 0.24, x + step * 0.42, y);
      ctx.quadraticCurveTo(x + step * 0.28, y + step * 0.24, x, y + step * 0.44);
      ctx.quadraticCurveTo(x - step * 0.28, y + step * 0.24, x - step * 0.42, y);
      ctx.quadraticCurveTo(x - step * 0.28, y - step * 0.24, x, y - step * 0.44);
      ctx.stroke();

      ctx.fillStyle = 'rgba(202, 124, 62, 0.19)';
      ctx.beginPath();
      ctx.arc(x, y, step * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const aoTop = ctx.createLinearGradient(0, 0, 0, size * 0.18);
  aoTop.addColorStop(0, 'rgba(8, 1, 2, 0.68)');
  aoTop.addColorStop(1, 'rgba(8, 1, 2, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, size, size * 0.18);

  const aoBot = ctx.createLinearGradient(0, size * 0.82, 0, size);
  aoBot.addColorStop(0, 'rgba(8, 1, 2, 0)');
  aoBot.addColorStop(1, 'rgba(8, 1, 2, 0.64)');
  ctx.fillStyle = aoBot;
  ctx.fillRect(0, size * 0.82, size, size * 0.18);

  return finalizeTexture(c, 2, 1);
}

/** Anisotropic-style vertical velvet nap roughness variation (linear space). */
function createVelvetRoughnessTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, size, size);
  const folds = 8;
  for (let i = 0; i < folds; i++) {
    const x0 = (i / folds) * size;
    const g = ctx.createLinearGradient(x0, 0, x0 + size / folds, 0);
    g.addColorStop(0, '#f2f2f2');
    g.addColorStop(0.42, '#a8a8a8'); // velvet crown sheen catches raking light
    g.addColorStop(1, '#f0f0f0');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, size / folds, size);
  }
  return finalizeTexture(c, 2, 1, false);
}

/** Warm antique ivory relief with gilded laurel festoons, plaster veining & faux AO. */
function createTierReliefTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#e2d4ba';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,232,0.07)' : 'rgba(88,68,40,0.05)';
    ctx.fillRect((i * 97) % size, (i * 193) % size, 3, 3);
  }

  // Subtle carved limestone/plaster veining
  ctx.strokeStyle = 'rgba(130, 108, 76, 0.10)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    const y0 = (i / 16) * size;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(size * 0.3, y0 + ((i % 3) - 1) * 14, size * 0.65, y0 - ((i % 2) ? 10 : -10), size, y0 + 4);
    ctx.stroke();
  }

  const pad = size * 0.08;
  ctx.fillStyle = 'rgba(66, 44, 20, 0.18)';
  ctx.fillRect(pad, pad * 1.65, size - pad * 2, size - pad * 3.3);
  ctx.fillStyle = '#e6d9c1';
  ctx.fillRect(pad * 1.25, pad * 1.9, size - pad * 2.5, size - pad * 3.8);

  ctx.strokeStyle = '#c49d46';
  ctx.lineWidth = size * 0.022;
  ctx.strokeRect(pad, pad * 1.65, size - pad * 2, size - pad * 3.3);
  ctx.strokeStyle = '#8b6a2c';
  ctx.lineWidth = size * 0.009;
  ctx.strokeRect(pad * 1.5, pad * 2.15, size - pad * 3.0, size - pad * 4.3);

  ctx.strokeStyle = '#cfa74b';
  ctx.lineWidth = size * 0.024;
  ctx.beginPath();
  ctx.moveTo(pad * 1.8, size * 0.30);
  ctx.quadraticCurveTo(size * 0.5, size * 0.80, size - pad * 1.8, size * 0.30);
  ctx.stroke();

  ctx.fillStyle = '#b48d39';
  for (let i = 1; i < 13; i++) {
    const t = i / 13;
    const x = (1 - t) * (1 - t) * (pad * 1.8) + 2 * (1 - t) * t * (size * 0.5) + t * t * (size - pad * 1.8);
    const y = (1 - t) * (1 - t) * (size * 0.30) + 2 * (1 - t) * t * (size * 0.80) + t * t * (size * 0.30);
    ctx.beginPath();
    ctx.ellipse(x, y - size * 0.022, size * 0.018, size * 0.008, (t - 0.5) * 1.2, 0, Math.PI * 2);
    ctx.ellipse(x, y + size * 0.022, size * 0.018, size * 0.008, -(t - 0.5) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const aoTop = ctx.createLinearGradient(0, 0, 0, size * 0.16);
  aoTop.addColorStop(0, 'rgba(30, 18, 8, 0.50)');
  aoTop.addColorStop(1, 'rgba(30, 18, 8, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, size, size * 0.16);

  const aoBot = ctx.createLinearGradient(0, size * 0.84, 0, size);
  aoBot.addColorStop(0, 'rgba(30, 18, 8, 0)');
  aoBot.addColorStop(1, 'rgba(30, 18, 8, 0.52)');
  ctx.fillStyle = aoBot;
  ctx.fillRect(0, size * 0.84, size, size * 0.16);

  ctx.fillStyle = '#e0bc66';
  const beads = 20;
  for (let i = 0; i <= beads; i++) {
    const bx = (i / beads) * size;
    ctx.beginPath();
    ctx.arc(bx, size * 0.07, size * 0.017, 0, Math.PI * 2);
    ctx.arc(bx, size * 0.93, size * 0.017, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 1, 1);
}

/** Raised plaster molding bump texture paired with ivoryRelief (linear space). */
function createReliefBumpTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, size, size);
  const pad = size * 0.08;
  ctx.fillStyle = '#7e7e7e';
  ctx.fillRect(pad * 1.25, pad * 1.9, size - pad * 2.5, size - pad * 3.8);
  ctx.strokeStyle = '#efefef';
  ctx.lineWidth = size * 0.025;
  ctx.strokeRect(pad, pad * 1.65, size - pad * 2, size - pad * 3.3);
  ctx.beginPath();
  ctx.moveTo(pad * 1.8, size * 0.30);
  ctx.quadraticCurveTo(size * 0.5, size * 0.80, size - pad * 1.8, size * 0.30);
  ctx.stroke();
  return finalizeTexture(c, 1, 1, false);
}

/** Carved limestone ashlar & coffer texture for proscenium stone piers. */
function createStoneTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#d8cbb0';
  ctx.fillRect(0, 0, size, size);
  const courses = 8;
  const ch = size / courses;
  for (let row = 0; row < courses; row++) {
    const shade = (row % 3) * 5 - 5;
    ctx.fillStyle = `rgb(${216 + shade}, ${202 + shade}, ${175 + shade})`;
    ctx.fillRect(0, row * ch, size, ch - 2);
    ctx.fillStyle = 'rgba(72, 58, 38, 0.22)';
    ctx.fillRect(0, (row + 1) * ch - 2, size, 2);
    const offset = (row % 2) * (size * 0.25);
    for (let x = offset; x < size; x += size * 0.5) {
      ctx.fillRect(x, row * ch, 2, ch);
    }
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,238,0.08)' : 'rgba(84,68,46,0.06)';
    ctx.fillRect((i * 113) % size, (i * 227) % size, 3, 2);
  }
  return finalizeTexture(c, 2, 4);
}

/** Subtle brushed patina roughness map for antique bronze-doré giltBrass. */
function createBrassRoughnessTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#525252';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 320; i++) {
    const y = (i / 320) * size;
    const tone = 56 + ((i * 37) % 68);
    ctx.fillStyle = `rgba(${tone},${tone},${tone},0.35)`;
    ctx.fillRect(0, y, size, 2);
  }
  return finalizeTexture(c, 2, 2, false);
}

/** Intimate box interior wallpaper with painted arched rear loge door & deep corner AO. */
function createBoxInteriorTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#52151a';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += size / 16) {
    ctx.fillStyle = x % (size / 8) === 0 ? 'rgba(140, 34, 38, 0.30)' : 'rgba(28, 4, 8, 0.24)';
    ctx.fillRect(x, 0, size / 32, size);
  }

  const dw = size * 0.28;
  const dh = size * 0.64;
  const dx = size * 0.5 - dw * 0.5;
  const dy = size - dh;
  ctx.fillStyle = '#2d0c0f';
  ctx.fillRect(dx, dy + dw * 0.35, dw, dh - dw * 0.35);
  ctx.beginPath();
  ctx.arc(size * 0.5, dy + dw * 0.35, dw * 0.5, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#a8843e';
  ctx.lineWidth = size * 0.014;
  ctx.strokeRect(dx + size * 0.015, dy + dw * 0.36, dw - size * 0.03, dh - dw * 0.42);
  ctx.fillStyle = '#d9b35a';
  ctx.beginPath();
  ctx.arc(dx + dw * 0.78, dy + dh * 0.55, size * 0.015, 0, Math.PI * 2);
  ctx.fill();

  const bounce = ctx.createRadialGradient(size * 0.5, size * 0.28, size * 0.04, size * 0.5, size * 0.34, size * 0.44);
  bounce.addColorStop(0, 'rgba(228, 162, 92, 0.26)');
  bounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(0, 0, size, size);

  const aoTop = ctx.createLinearGradient(0, 0, 0, size * 0.26);
  aoTop.addColorStop(0, 'rgba(8, 2, 3, 0.80)');
  aoTop.addColorStop(1, 'rgba(8, 2, 3, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, size, size * 0.26);

  const aoL = ctx.createLinearGradient(0, 0, size * 0.16, 0);
  aoL.addColorStop(0, 'rgba(8, 2, 3, 0.76)');
  aoL.addColorStop(1, 'rgba(8, 2, 3, 0)');
  ctx.fillStyle = aoL;
  ctx.fillRect(0, 0, size * 0.16, size);

  const aoR = ctx.createLinearGradient(size * 0.84, 0, size, 0);
  aoR.addColorStop(0, 'rgba(8, 2, 3, 0)');
  aoR.addColorStop(1, 'rgba(8, 2, 3, 0.76)');
  ctx.fillStyle = aoR;
  ctx.fillRect(size * 0.84, 0, size * 0.16, size);

  return finalizeTexture(c, 1, 1);
}

/** Rich hand-rubbed mahogany/walnut grain flowing longitudinally with strong raking contrast. */
function createWoodGrainTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#401e12';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    const wave = Math.sin(x * 0.052) * 7 + Math.cos(x * 0.023) * 4;
    const tone = Math.floor(10 + 13 * Math.sin((x + wave) * 0.16));
    const fine = Math.floor(5 * Math.sin((x + wave * 0.4) * 0.65));
    ctx.fillStyle = `rgb(${68 + tone + fine}, ${32 + Math.floor((tone + fine) * 0.54)}, ${18 + Math.floor((tone + fine) * 0.34)})`;
    ctx.fillRect(x, 0, 2, size);
  }
  // Open wood pores & aged hand-rubbed figure
  for (let i = 0; i < 360; i++) {
    const px = (i * 53) % size;
    const py = (i * 89) % size;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(138, 86, 48, 0.18)' : 'rgba(18, 6, 2, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + ((i % 2) ? 1 : -1), py + 22 + (i % 18));
    ctx.stroke();
  }
  return finalizeTexture(c, 1, 1);
}

/** Fine wood-pore bump map paired with darkWood (linear space). */
function createWoodBumpTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 2) {
    const wave = Math.sin(x * 0.052) * 7;
    const v = Math.floor(128 + 34 * Math.sin((x + wave) * 0.16));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, 0, 2, size);
  }
  ctx.strokeStyle = '#383838';
  for (let i = 0; i < 240; i++) {
    const px = (i * 61) % size;
    const py = (i * 97) % size;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 1, py + 18 + (i % 16));
    ctx.stroke();
  }
  return finalizeTexture(c, 1, 1, false);
}

/** Rough-sawn 1821 pine/oak construction timber with saw-kerf stripes & chalk marks. */
function createRawTimberTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#bc8f56';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 3) {
    const v = Math.floor(14 * Math.sin(x * 0.09) + 6 * Math.cos(x * 0.27));
    ctx.fillStyle = `rgb(${188 + v}, ${142 + Math.floor(v * 0.78)}, ${84 + Math.floor(v * 0.56)})`;
    ctx.fillRect(x, 0, 3, size);
  }
  // Subtle cross-grain saw kerf chatter from 1821 pitsaw
  ctx.fillStyle = 'rgba(72, 46, 22, 0.10)';
  for (let y = 0; y < size; y += 14) {
    ctx.fillRect(0, y, size, 2);
  }
  // Faint carpenter knots
  for (const [kx, ky, kr] of [[0.24, 0.32, 0.032], [0.72, 0.68, 0.026]] as const) {
    ctx.fillStyle = 'rgba(84, 52, 24, 0.42)';
    ctx.beginPath();
    ctx.ellipse(size * kx, size * ky, size * kr, size * kr * 1.8, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 1, 2);
}

/** Aged plank flooring with seams, center traffic patina & optional painted trapdoor seams. */
function createPlankTexture(size: number, withTrapOutline = false): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#684c33';
  ctx.fillRect(0, 0, size, size);
  const planks = 10;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const shade = (i % 4) * 7 - 10;
    ctx.fillStyle = `rgb(${108 + shade}, ${78 + shade}, ${52 + shade})`;
    ctx.fillRect(i * pw + 1, 0, pw - 2, size);
    ctx.fillStyle = 'rgba(18, 10, 4, 0.68)';
    ctx.fillRect(i * pw, 0, 2.5, size);
    ctx.strokeStyle = 'rgba(42, 24, 12, 0.22)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 8; g++) {
      const gx = i * pw + ((g + 0.5) / 8) * pw;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx + ((g % 2) * 2 - 1) * 4, size);
      ctx.stroke();
    }
    // Iron nail heads at plank end joints
    ctx.fillStyle = 'rgba(28, 22, 18, 0.55)';
    const jy = ((i * 3) % 5) * (size / 5) + 12;
    ctx.fillRect(i * pw + 8, jy, 3, 3);
    ctx.fillRect((i + 1) * pw - 11, jy, 3, 3);
  }
  if (withTrapOutline) {
    // Subtle dark stage trapdoor seam replacing separate floating trap mesh (0 extra draws!)
    ctx.strokeStyle = 'rgba(24, 14, 8, 0.62)';
    ctx.lineWidth = 4;
    ctx.strokeRect(size * 0.42, size * 0.46, size * 0.16, size * 0.12);
    ctx.fillStyle = 'rgba(56, 38, 22, 0.16)';
    ctx.fillRect(size * 0.42, size * 0.46, size * 0.16, size * 0.12);
  }
  return finalizeTexture(c, withTrapOutline ? 2 : 3, withTrapOutline ? 3 : 4);
}

/** Plank seam bump map (linear space). */
function createPlankBumpTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);
  const planks = 10;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = '#202020';
    ctx.fillRect(i * pw, 0, 3, size);
    const v = 180 + ((i % 3) - 1) * 16;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(i * pw + 3, 0, pw - 3, size);
  }
  return finalizeTexture(c, 2, 3, false);
}

/** Jewel-toned French Second Empire allegorical sky dome with gilded guilloché ribs & faux AO. */
function createDomeFrescoTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  paintPlafond(ctx, size);
  return finalizeTexture(c, 1, 1);
}

/** Elevated Romantic moonlit backdrop: layered perspective colonnade, viaduct, misted hills & shimmering lake. */
function createSceneryBackdropTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const sky = ctx.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0.0, '#0b162c');
  sky.addColorStop(0.28, '#1a3258');
  sky.addColorStop(0.50, '#3e6488');
  sky.addColorStop(0.64, '#7da1b7');
  sky.addColorStop(0.72, '#2d4b66');
  sky.addColorStop(1.0, '#0e1826');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);

  // Subtle layered atmospheric cloud banks
  for (let i = 0; i < 9; i++) {
    const cy = size * (0.10 + i * 0.062);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(162, 194, 224, 0.14)' : 'rgba(18, 32, 56, 0.22)';
    ctx.beginPath();
    ctx.ellipse(size * (0.18 + (i * 0.19) % 0.64), cy, size * (0.22 + (i % 3) * 0.08), size * 0.030, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous full moon with soft silver atmospheric halo
  const mx = size * 0.52;
  const my = size * 0.29;
  const halo = ctx.createRadialGradient(mx, my, size * 0.025, mx, my, size * 0.34);
  halo.addColorStop(0, 'rgba(248, 251, 255, 0.96)');
  halo.addColorStop(0.18, 'rgba(204, 224, 244, 0.52)');
  halo.addColorStop(0.54, 'rgba(104, 148, 190, 0.18)');
  halo.addColorStop(1, 'rgba(104, 148, 190, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#eff5fc';
  ctx.beginPath();
  ctx.arc(mx, my, size * 0.052, 0, Math.PI * 2);
  ctx.fill();

  // Far misted alpine ridge (aerial perspective)
  ctx.fillStyle = 'rgba(54, 86, 114, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.64);
  ctx.lineTo(size * 0.16, size * 0.50);
  ctx.lineTo(size * 0.34, size * 0.57);
  ctx.lineTo(size * 0.54, size * 0.48);
  ctx.lineTo(size * 0.74, size * 0.56);
  ctx.lineTo(size, size * 0.47);
  ctx.lineTo(size, size * 0.68);
  ctx.lineTo(0, size * 0.68);
  ctx.closePath();
  ctx.fill();

  // Midground forested headland & arched classical viaduct bridge
  ctx.fillStyle = '#223a53';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.68);
  ctx.lineTo(size * 0.22, size * 0.57);
  ctx.lineTo(size * 0.40, size * 0.63);
  ctx.lineTo(size * 0.62, size * 0.58);
  ctx.lineTo(size * 0.82, size * 0.61);
  ctx.lineTo(size, size * 0.55);
  ctx.lineTo(size, size * 0.72);
  ctx.lineTo(0, size * 0.72);
  ctx.closePath();
  ctx.fill();

  // Arched viaduct spanning distant bay
  ctx.fillStyle = '#2b4059';
  ctx.fillRect(size * 0.22, size * 0.635, size * 0.56, size * 0.016);
  for (let i = 0; i < 8; i++) {
    const ax = size * (0.24 + i * 0.072);
    ctx.fillRect(ax, size * 0.648, size * 0.018, size * 0.042);
    ctx.fillStyle = 'rgba(252, 212, 134, 0.55)';
    ctx.fillRect(ax + size * 0.005, size * 0.629, size * 0.007, size * 0.006);
    ctx.fillStyle = '#2b4059';
  }

  // Shimmering lake reflection
  const lake = ctx.createLinearGradient(0, size * 0.68, 0, size * 0.85);
  lake.addColorStop(0, '#628aa8');
  lake.addColorStop(0.48, '#26435e');
  lake.addColorStop(1, '#122030');
  ctx.fillStyle = lake;
  ctx.fillRect(0, size * 0.68, size, size * 0.17);

  for (let i = 0; i < 24; i++) {
    const ry = size * (0.69 + i * 0.0062);
    const rw = size * (0.036 + (i % 5) * 0.022) * (0.6 + i * 0.04);
    ctx.fillStyle = `rgba(228, 240, 252, ${0.48 - i * 0.014})`;
    ctx.fillRect(mx - rw * 0.5 + Math.sin(i * 2.1) * size * 0.016, ry, rw, Math.max(1.5, size * 0.0038));
  }

  // Foreground perspective marble colonnade receding toward lake vanishing point
  ctx.fillStyle = '#141f2e';
  ctx.fillRect(0, size * 0.83, size, size * 0.17);
  ctx.fillStyle = '#31465e';
  ctx.fillRect(0, size * 0.805, size, size * 0.028);

  // Tapered colonnade wings left & right creating deep one-point theatrical perspective
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const px = side === -1
        ? size * (0.06 + t * 0.22)
        : size * (0.94 - t * 0.22);
      const colW = size * (0.038 - t * 0.014);
      const topY = size * (0.34 + t * 0.16);
      const botY = size * (0.83 - t * 0.05);
      ctx.fillStyle = '#1a2738';
      ctx.fillRect(px - colW * 0.5, topY, colW, botY - topY);
      // Moonlight rim along inner edge facing the moon
      ctx.fillStyle = 'rgba(196, 222, 246, 0.42)';
      ctx.fillRect(side === -1 ? px + colW * 0.34 : px - colW * 0.5, topY, colW * 0.16, botY - topY);
      // Classical cornice cap & pedestal base
      ctx.fillStyle = '#2c3f57';
      ctx.fillRect(px - colW * 0.72, topY - size * 0.016, colW * 1.44, size * 0.018);
      ctx.fillRect(px - colW * 0.70, botY - size * 0.020, colW * 1.40, size * 0.022);
    }
    // Sloped perspective entablature tying colonnade inward
    ctx.strokeStyle = '#1e2c40';
    ctx.lineWidth = size * 0.032;
    ctx.beginPath();
    if (side === -1) {
      ctx.moveTo(0, size * 0.31);
      ctx.lineTo(size * 0.31, size * 0.50);
    } else {
      ctx.moveTo(size, size * 0.31);
      ctx.lineTo(size * 0.69, size * 0.50);
    }
    ctx.stroke();
  }

  // Tall Romantic cypress silhouettes framing terrace wings
  ctx.fillStyle = '#0b1420';
  for (const [cxp, cyr, rx, ry] of [
    [0.11, 0.55, 0.032, 0.30],
    [0.21, 0.60, 0.024, 0.23],
    [0.79, 0.60, 0.025, 0.24],
    [0.89, 0.55, 0.034, 0.31],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(size * cxp, size * cyr, size * rx, size * ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, 1, 1);
}

/** Layered moonlit classical pilaster, entablature & feathered bough overhang for side wings. */
function createSceneryWingTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, '#101f36');
  g.addColorStop(0.40, '#1b3554');
  g.addColorStop(0.76, '#30506c');
  g.addColorStop(1.0, '#141f2d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Fluted stone pilaster column facing inward with bright moonlight edge highlight
  ctx.fillStyle = '#21344c';
  ctx.fillRect(size * 0.05, size * 0.19, size * 0.42, size * 0.81);
  for (let i = 0; i < 4; i++) {
    const fx = size * (0.10 + i * 0.088);
    ctx.fillStyle = 'rgba(10, 18, 30, 0.36)';
    ctx.fillRect(fx, size * 0.23, size * 0.032, size * 0.72);
    ctx.fillStyle = 'rgba(148, 182, 214, 0.16)';
    ctx.fillRect(fx + size * 0.032, size * 0.23, size * 0.012, size * 0.72);
  }
  ctx.fillStyle = 'rgba(196, 224, 248, 0.42)';
  ctx.fillRect(size * 0.445, size * 0.19, size * 0.025, size * 0.81);
  ctx.fillStyle = '#334d6a';
  ctx.fillRect(0, size * 0.16, size * 0.56, size * 0.055);
  ctx.fillRect(0, size * 0.86, size * 0.58, size * 0.042);

  // Gilded trompe-l'œil frieze medallion painted onto pilaster capital
  ctx.fillStyle = '#b49048';
  ctx.beginPath();
  ctx.arc(size * 0.26, size * 0.27, size * 0.052, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c3d52';
  ctx.beginPath();
  ctx.arc(size * 0.26, size * 0.27, size * 0.028, 0, Math.PI * 2);
  ctx.fill();

  // Layered Prussian/viridian foliage overhang & silhouetted cypress bough
  ctx.fillStyle = '#0d202e';
  for (let i = 0; i < 16; i++) {
    const lx = size * (0.06 + ((i * 0.17) % 0.88));
    const ly = size * (0.05 + (i % 4) * 0.070);
    ctx.beginPath();
    ctx.arc(lx, ly, size * (0.078 + (i % 3) * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(78, 128, 156, 0.40)';
  for (let i = 0; i < 10; i++) {
    const lx = size * (0.14 + ((i * 0.19) % 0.76));
    const ly = size * (0.09 + (i % 3) * 0.058);
    ctx.beginPath();
    ctx.arc(lx, ly, size * 0.048, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#0b1824';
  ctx.beginPath();
  ctx.ellipse(size * 0.74, size * 0.63, size * 0.088, size * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, 1, 1);
}

/** Pale milled salvage timber with authentic 19th-century French carpenter Roman-numeral
 *  & marriage-mark assembly stencils (zero modern brands). */
function createNumberedTimberTexture(size: number): Texture | null {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c8aa78';
  ctx.fillRect(0, 0, size, size);

  const bands = 4;
  const bh = size / bands;
  const labels = ['I · A', 'IV · B', 'VII · C', 'XII · D'];
  const ticks = [1, 3, 2, 4];
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#cba972' : '#bc9862';
    ctx.fillRect(0, i * bh + 2, size, bh - 4);
    ctx.fillStyle = 'rgba(38, 26, 14, 0.56)';
    ctx.fillRect(0, i * bh, size, 3);
    // Faint longitudinal oak grain
    ctx.fillStyle = 'rgba(110, 78, 42, 0.14)';
    ctx.fillRect(0, i * bh + bh * 0.25, size, 3);
    ctx.fillRect(0, i * bh + bh * 0.72, size, 2);
    // Stenciled Roman numeral lot mark
    ctx.fillStyle = '#1f1711';
    ctx.font = `bold ${Math.round(bh * 0.36)}px serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[i], size * 0.08, (i + 0.5) * bh);
    // Chiselled carpenter's marriage tick marks on end section
    ctx.strokeStyle = '#2b2016';
    ctx.lineWidth = Math.max(2, size * 0.009);
    for (let t = 0; t < ticks[i]; t++) {
      const tx = size * 0.68 + t * (size * 0.052);
      ctx.beginPath();
      ctx.moveTo(tx, i * bh + bh * 0.26);
      ctx.lineTo(tx + size * 0.02, i * bh + bh * 0.74);
      ctx.stroke();
    }
    // Diagonal white chalk check slash
    ctx.strokeStyle = 'rgba(246, 240, 224, 0.72)';
    ctx.lineWidth = Math.max(2, size * 0.007);
    ctx.beginPath();
    ctx.moveTo(size * 0.52, i * bh + bh * 0.70);
    ctx.lineTo(size * 0.61, i * bh + bh * 0.30);
    ctx.stroke();
  }
  return finalizeTexture(c, 1, 1);
}

export function createMaterialBank(quality: Quality): MaterialBank {
  const texSize = quality === 'high' ? 1024 : 512;
  const uniqueTextures: Texture[] = [];
  const registerTex = (t: Texture | null): Texture | undefined => {
    if (t) uniqueTextures.push(t);
    return t ?? undefined;
  };

  const velvetTex = registerTex(createVelvetTexture(Math.min(512, texSize)));
  const velvetRoughTex = registerTex(createVelvetRoughnessTexture(Math.min(256, texSize)));
  const reliefTex = registerTex(createTierReliefTexture(Math.min(512, texSize)));
  const reliefBumpTex = registerTex(createReliefBumpTexture(Math.min(256, texSize)));
  const stoneTex = registerTex(createStoneTexture(Math.min(512, texSize)));
  const brassRoughTex = registerTex(createBrassRoughnessTexture(Math.min(256, texSize)));
  const boxIntTex = registerTex(createBoxInteriorTexture(Math.min(512, texSize)));
  const woodTex = registerTex(createWoodGrainTexture(Math.min(512, texSize)));
  const woodBumpTex = registerTex(createWoodBumpTexture(Math.min(256, texSize)));
  const rawTimberTex = registerTex(createRawTimberTexture(Math.min(512, texSize)));
  const plankTex = registerTex(createPlankTexture(Math.min(512, texSize), false));
  const stagePlankTex = registerTex(createPlankTexture(Math.min(512, texSize), true));
  const plankBumpTex = registerTex(createPlankBumpTexture(Math.min(256, texSize)));
  const domeTex = registerTex(createDomeFrescoTexture(texSize));
  const backdropTex = registerTex(createSceneryBackdropTexture(texSize));
  const wingTex = registerTex(createSceneryWingTexture(Math.min(512, texSize)));
  const timberNumTex = registerTex(createNumberedTimberTexture(Math.min(512, texSize)));
  const screenTex = registerTex(createProtectiveClothTexture(Math.min(512, texSize)));

  const tracks: MaterialTrack[] = [];
  const uniqueMaterials: MeshStandardMaterial[] = [];

  const registerMat = (opts: {
    name: string;
    zone: MaterialZone;
    color: string;
    aged?: string;
    char?: string;
    roughness: number;
    agedRoughness?: number;
    charRoughness?: number;
    metalness?: number;
    map?: Texture;
    bumpMap?: Texture;
    bumpScale?: number;
    roughnessMap?: Texture;
    vertexColors?: boolean;
    side?: typeof FrontSide | typeof DoubleSide;
    emissive?: string;
    emissiveIntensity?: number;
    sootCap?: number;
    timberBoost?: boolean;
    repairedBoost?: boolean;
    isGasGlobe?: boolean;
    isCrystal?: boolean;
  }): MeshStandardMaterial => {
    const params: ConstructorParameters<typeof MeshStandardMaterial>[0] = {
      name: opts.name,
      color: new Color(opts.color),
      roughness: opts.roughness,
      metalness: opts.metalness ?? 0,
      side: opts.side ?? FrontSide,
      emissive: opts.emissive ? new Color(opts.emissive) : new Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    };
    if (opts.map) params.map = opts.map;
    if (opts.bumpMap) {
      params.bumpMap = opts.bumpMap;
      params.bumpScale = opts.bumpScale ?? 0.015;
    }
    if (opts.roughnessMap) params.roughnessMap = opts.roughnessMap;
    if (opts.vertexColors) params.vertexColors = true;

    const mat = new MeshStandardMaterial(params);
    uniqueMaterials.push(mat);
    tracks.push({
      material: mat,
      zone: opts.zone,
      freshColor: new Color(opts.color),
      agedColor: new Color(opts.aged ?? opts.color),
      charColor: new Color(opts.char ?? '#1b1816'),
      freshRoughness: opts.roughness,
      agedRoughness: opts.agedRoughness ?? Math.min(1, opts.roughness + 0.08),
      charRoughness: opts.charRoughness ?? 0.96,
      sootCap: opts.sootCap ?? 0.90,
      timberBoost: opts.timberBoost ?? false,
      repairedBoost: opts.repairedBoost ?? false,
      baseEmissiveIntensity: opts.emissiveIntensity ?? 0,
      isGasGlobe: opts.isGasGlobe ?? false,
      isCrystal: opts.isCrystal ?? false,
    });
    return mat;
  };

  const velvetHall = registerMat({
    name: 'mat_velvet_hall',
    zone: 'hall',
    color: velvetTex ? '#d4b4b2' : '#731920',
    aged: velvetTex ? '#a8807c' : '#531418',
    char: '#1e1413',
    roughness: velvetRoughTex ? 0.92 : 0.78,
    agedRoughness: 0.96,
    map: velvetTex,
    roughnessMap: velvetRoughTex,
    repairedBoost: true,
  });

  const ivoryRelief = registerMat({
    name: 'mat_ivory_relief',
    zone: 'hall',
    color: reliefTex ? '#efe4cf' : '#dcd0b4',
    aged: reliefTex ? '#cbb796' : '#b7a07d',
    char: '#2a2521',
    roughness: 0.56,
    agedRoughness: 0.72,
    map: reliefTex,
    bumpMap: reliefBumpTex,
    bumpScale: 0.020,
  });

  const giltBrass = registerMat({
    name: 'mat_gilt_brass',
    zone: 'hall',
    color: '#d4ab4e',
    aged: '#aa8235',
    char: '#32281c',
    roughness: brassRoughTex ? 0.48 : 0.24,
    agedRoughness: 0.62,
    charRoughness: 0.88,
    metalness: 0.90,
    roughnessMap: brassRoughTex,
    sootCap: 0.82,
  });

  const darkWood = registerMat({
    name: 'mat_dark_wood',
    zone: 'hall',
    color: woodTex ? '#dec8b8' : '#422215',
    aged: woodTex ? '#a88d7c' : '#301a11',
    char: '#191512',
    roughness: 0.30,
    agedRoughness: 0.46,
    map: woodTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.012,
    sootCap: 0.80,
  });

  const heroNotchWood = registerMat({
    name: 'mat_hero_notch_wood',
    zone: 'hall',
    color: '#ebcb8c',
    aged: '#d6b06f',
    char: '#8c6f4a',
    roughness: 0.52,
    agedRoughness: 0.64,
    charRoughness: 0.82,
    emissive: '#3a240e',
    emissiveIntensity: 0.14,
    sootCap: 0.30,
  });

  const repairInlayMat = registerMat({
    name: 'mat_repair_inlay',
    zone: 'fixed',
    color: '#e9d6ad',
    aged: '#dfd0a8',
    char: '#b8a682',
    roughness: 0.48,
    sootCap: 0.12,
  });

  const silkThreadMat = registerMat({
    name: 'mat_silk_thread',
    zone: 'fixed',
    color: '#f2ead6',
    aged: '#e6dbc2',
    char: '#786e5e',
    roughness: 0.38,
    emissive: '#dfd2b4',
    emissiveIntensity: 0.16,
    sootCap: 0.25,
  });

  const parterreFloor = registerMat({
    name: 'mat_parterre_floor',
    zone: 'hall',
    color: plankTex ? '#987f68' : '#533c2a',
    aged: plankTex ? '#725d4c' : '#3c2b1e',
    char: '#1a1614',
    roughness: 0.80,
    agedRoughness: 0.92,
    map: plankTex,
    bumpMap: plankBumpTex,
    bumpScale: 0.014,
  });

  const carpetCrimson = registerMat({
    name: 'mat_carpet_crimson',
    zone: 'hall',
    color: '#631d21',
    aged: '#471619',
    char: '#191312',
    roughness: 0.92,
    agedRoughness: 0.97,
  });

  const darkRecess = registerMat({
    name: 'mat_dark_recess',
    zone: 'hall',
    color: '#2c1115',
    aged: '#1f0d10',
    char: '#0f0c0b',
    roughness: 0.95,
  });

  const boxInteriorMat = registerMat({
    name: 'mat_box_interior',
    zone: 'hall',
    color: boxIntTex ? '#cbb2b0' : '#4a1418',
    aged: boxIntTex ? '#9e8482' : '#341013',
    char: '#161110',
    roughness: 0.88,
    map: boxIntTex,
  });

  const gasGlobe = registerMat({
    name: 'mat_gas_globe',
    zone: 'fixed',
    color: '#f8e7c2',
    aged: '#e8d09f',
    char: '#2a2623',
    roughness: 0.22,
    charRoughness: 0.82,
    emissive: '#ffcf86',
    emissiveIntensity: 0.62,
    isGasGlobe: true,
    sootCap: 0.95,
  });

  const crystal = registerMat({
    name: 'mat_crystal',
    zone: 'hall',
    color: '#f2ead9',
    aged: '#dfd6c2',
    char: '#524c45',
    roughness: 0.08,
    agedRoughness: 0.22,
    charRoughness: 0.72,
    metalness: 0.36,
    emissive: '#f9e3b5',
    emissiveIntensity: 0.22,
    sootCap: 0.72,
    isCrystal: true,
  });

  crystal.vertexColors = true;

  const stagePlanks = registerMat({
    name: 'mat_stage_planks',
    zone: 'stage',
    color: stagePlankTex ? '#d4be9f' : '#7b5b3e',
    aged: stagePlankTex ? '#9c8369' : '#58412d',
    char: '#181412',
    roughness: 0.74,
    agedRoughness: 0.88,
    map: stagePlankTex,
    bumpMap: plankBumpTex,
    bumpScale: 0.016,
  });

  const stageMasonry = registerMat({
    name: 'mat_stage_masonry',
    zone: 'stage',
    color: '#5a5149',
    aged: '#433c36',
    char: '#191614',
    roughness: 0.94,
  });

  const sceneryCanvas = registerMat({
    name: 'mat_scenery_wing',
    zone: 'stage',
    color: wingTex ? '#e0ebf5' : '#2a4663',
    aged: wingTex ? '#b5c2cc' : '#243a4f',
    char: '#181614',
    roughness: 0.86,
    map: wingTex,
    side: DoubleSide,
  });

  const sceneryBackdropMat = registerMat({
    name: 'mat_scenery_backdrop',
    zone: 'stage',
    color: backdropTex ? '#eef4fa' : '#243d5e',
    aged: backdropTex ? '#c4d0da' : '#1e324b',
    char: '#181614',
    roughness: 0.88,
    map: backdropTex,
    side: DoubleSide,
  });

  const curtainCrimson = registerMat({
    name: 'mat_curtain_crimson',
    zone: 'stage',
    color: velvetTex ? '#e4bab6' : '#7c1720',
    aged: velvetTex ? '#b3837c' : '#561318',
    char: '#1b1413',
    roughness: velvetRoughTex ? 0.94 : 0.84,
    map: velvetTex,
    roughnessMap: velvetRoughTex,
    side: DoubleSide,
  });

  const portalStone = registerMat({
    name: 'mat_portal_stone',
    zone: 'stage',
    color: stoneTex ? '#ebe0ca' : '#dacdb2',
    aged: stoneTex ? '#c4b192' : '#b6a384',
    char: '#24201c',
    roughness: 0.58,
    agedRoughness: 0.74,
    map: stoneTex,
  });

  const domeFresco = registerMat({
    name: 'mat_dome_fresco',
    zone: 'roof',
    color: domeTex ? '#f5ecd8' : '#5c8399',
    aged: domeTex ? '#ccb998' : '#4a697a',
    char: '#1d1916',
    roughness: 0.72,
    map: domeTex,
  });

  const roofTimber = registerMat({
    name: 'mat_roof_timber',
    zone: 'roof',
    color: rawTimberTex ? '#98724e' : '#7a5638',
    aged: rawTimberTex ? '#684c34' : '#513926',
    char: '#151210',
    roughness: 0.88,
    map: rawTimberTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.018,
    timberBoost: true,
  });

  const freshTimber = registerMat({
    name: 'mat_fresh_timber',
    zone: 'global',
    color: rawTimberTex ? '#dfbe92' : '#c2965e',
    aged: rawTimberTex ? '#ad885b' : '#916d42',
    char: '#201a15',
    roughness: 0.78,
    map: rawTimberTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.020,
    timberBoost: true,
    repairedBoost: true,
  });

  const salvageNumberedMat = registerMat({
    name: 'mat_salvage_numbered',
    zone: 'fixed',
    color: timberNumTex ? '#ebd9b8' : '#c8aa78',
    aged: timberNumTex ? '#d4c19d' : '#b29464',
    char: '#5c4b36',
    roughness: 0.80,
    map: timberNumTex,
    sootCap: 0.15,
  });

  const charredRuinMat = registerMat({
    name: 'mat_charred_ruin',
    zone: 'fixed',
    color: '#1b1715',
    aged: '#171412',
    char: '#110f0e',
    roughness: 0.96,
    sootCap: 0.25,
  });

  const ashRubbleMat = registerMat({
    name: 'mat_ash_rubble',
    zone: 'fixed',
    color: '#4c453e',
    aged: '#403a34',
    char: '#23201d',
    roughness: 0.97,
    sootCap: 0.35,
  });

  const chalkRule = registerMat({
    name: 'mat_carpenter_rule',
    zone: 'stage',
    color: '#eadfcd', aged:'#c7b895', char: '#524336',
    map: registerTex(ruleTexture()),
    roughness: 1, sootCap:.82
  });
  chalkRule.transparent=true;
  chalkRule.depthWrite=false;
  chalkRule.alphaTest=.015;
  chalkRule.polygonOffset=true;
  chalkRule.polygonOffsetFactor=-1;
  chalkRule.polygonOffsetUnits=-1;

  const chalkMark = registerMat({
    name: 'mat_chalk_mark',
    zone: 'fixed',
    color: '#f2eee2',
    aged: '#ebe5d5',
    char: '#c8c2b2',
    roughness: 0.94,
    emissive: '#cfc8b4',
    emissiveIntensity: 0.20,
    sootCap: 0.15,
  });

  const ironDevice = registerMat({
    name: 'mat_iron_device',
    zone: 'stage',
    color: '#484d54',
    aged: '#3a3e44',
    char: '#1c1e21',
    roughness: 0.48,
    agedRoughness: 0.64,
    metalness: 0.78,
    sootCap: 0.50,
  });

  const deviceSheetMat = registerMat({
    name: 'mat_device_sheet',
    zone: 'stage',
    ...CLOTH_MATERIAL_SPEC,
    map: screenTex,
    vertexColors: true,
    side: DoubleSide,
  });

  const deviceRimMat = registerMat({
    name: 'mat_device_breach_rim',
    zone: 'fixed',
    color: '#ffffff',
    aged: '#f0e8e0',
    char: '#201815',
    roughness: 0.90,
    metalness: 0.14,
    vertexColors: true,
    side: DoubleSide,
    emissive: '#e05818',
    emissiveIntensity: 0,
    sootCap: 0.25,
  });

  const defectAccent = registerMat({
    name: 'mat_defect_accent',
    zone: 'fixed',
    color: '#a93a2a',
    aged: '#8d3023',
    char: '#5c261e',
    roughness: 0.58,
    emissive: '#591a10',
    emissiveIntensity: 0.16,
    sootCap: 0.2,
  });

  const vignetteMat = registerMat({
    name: 'mat_vignette_figures',
    zone: 'fixed',
    color: '#ffffff',
    aged: '#f2ead8',
    char: '#4a4038',
    roughness: 0.66,
    metalness: 0.08,
    vertexColors: true,
    side: DoubleSide,
    sootCap: 0.35,
  });

  return {
    velvetHall,
    ivoryRelief,
    giltBrass,
    darkWood,
    parterreFloor,
    carpetCrimson,
    darkRecess,
    boxInteriorMat,
    heroNotchWood,
    repairInlayMat,
    silkThreadMat,
    gasGlobe,
    crystal,
    stagePlanks,
    stageMasonry,
    sceneryCanvas,
    sceneryBackdropMat,
    curtainCrimson,
    portalStone,
    domeFresco,
    roofTimber,
    freshTimber,
    salvageNumberedMat,
    charredRuinMat,
    ashRubbleMat,
    chalkMark,
    chalkRule,
    ironDevice,
    deviceSheetMat,
    deviceRimMat,
    defectAccent,
    vignetteMat,
    tracks,
    uniqueMaterials,
    uniqueTextures,
  };
}

const _tmpColor = new Color();
const _eraTintRuin = new Color('#36302b');
const _eraTintTimber = new Color('#d9be92');
const _deadGlobeColor = new Color('#26221f');
const _unlitGlobeColor = new Color('#5f564a');
const _deadCrystalColor = new Color('#4c4640');

/** Zero-allocation in-place material state update derived strictly from View. */
export function updateMaterials(bank: MaterialBank, view: Readonly<View>): void {
  const age = clamp01(view.age);
  const era = view.era;
  const wash = ashWash(view), lightLoss = exposureLoss(view);
  const sootStage = clamp01(view.soot.stage);
  const sootHall = clamp01(view.soot.hall);
  const sootRoof = clamp01(view.soot.roof);
  const fStage = clamp01(view.fall.stage);
  const fHall = clamp01(view.fall.hall);
  const fRoof = clamp01(view.fall.roof);
  const sootMax = Math.max(sootStage, sootHall, sootRoof);
  const time = Number.isFinite(view.time) ? view.time : 0;

  // Impossible opening (fall.lamp = 1, stage = hall = roof = 0) MUST keep crystals lustrous & gaslights alive!
  const destroyed = era === 'ruin' || era === 'dismantled' || Math.max(fHall, fRoof, fStage) > 0.55;

  const shimmer = Math.sin(time * 4.3) * 0.03 + Math.sin(time * 7.1 + 1.2) * 0.015;
  let gasLevel = 0;
  if (!destroyed) {
    if (era === 'opera') gasLevel = 0.62 + shimmer;
    else if (era === 'night') gasLevel = 0.36 + shimmer * 1.4;
    else if (era === 'repaired') gasLevel = 0.24 + shimmer * 0.4;
  }

  for (let i = 0; i < bank.tracks.length; i++) {
    const t = bank.tracks[i];
    const zoneSoot =
      t.zone === 'stage' ? sootStage
      : t.zone === 'hall' ? sootHall
      : t.zone === 'roof' ? sootRoof
      : t.zone === 'global' ? sootMax
      : sootMax * 0.35;

    const effectiveAge = era === 'timber' ? age * 0.12 : era === 'repaired' ? age * 0.42 : age;
    _tmpColor.copy(t.freshColor).lerp(t.agedColor, effectiveAge);

    if (era === 'timber' && t.timberBoost) {
      _tmpColor.lerp(_eraTintTimber, 0.26);
    } else if (wash > 0) {
      _tmpColor.lerp(_eraTintRuin, wash * (t.isCrystal || t.material === bank.heroNotchWood ? 0.18 : 0.38));
    } else if (era === 'dismantled') {
      _tmpColor.multiplyScalar(0.86);
    } else if (era === 'repaired' && t.repairedBoost) {
      _tmpColor.lerp(t.freshColor, 0.42);
    }

    const charAmount = clamp01(zoneSoot) * t.sootCap;
    _tmpColor.lerp(t.charColor, charAmount);
    t.material.color.copy(_tmpColor);

    const baseRough = t.freshRoughness + (t.agedRoughness - t.freshRoughness) * effectiveAge;
    t.material.roughness = baseRough + (t.charRoughness - baseRough) * charAmount;

    if (t.isGasGlobe) {
      t.material.emissiveIntensity = Math.max(0, gasLevel);
      if (destroyed) {
        t.material.color.copy(_deadGlobeColor);
        t.material.roughness = 0.84;
      } else if (era === 'timber') {
        t.material.color.copy(_unlitGlobeColor);
        t.material.roughness = 0.56;
      }
    } else if (t.isCrystal) {
      if (destroyed) {
        t.material.emissiveIntensity = 0;
        t.material.color.copy(_deadCrystalColor).lerp(t.freshColor, 0.28);
        t.material.roughness = 0.62;
      } else {
        t.material.emissiveIntensity = era === 'timber' ? 0.04 : t.baseEmissiveIntensity;
      }
    } else if (t.baseEmissiveIntensity > 0) {
      const dim = era === 'dismantled' ? 0.32 : era === 'timber' ? 0.58 : 1.0 - 0.68 * lightLoss;
      t.material.emissiveIntensity = t.baseEmissiveIntensity * dim;
    }
  }

  // Dedicated seared ember rim glow for breached protection device (matte soot in ruin)
  const dev = view.device;
  if (dev !== null && (dev.breach ?? 0) > 1e-4 && !destroyed) {
    const b = clamp01(dev.breach ?? 0);
    const ch = clamp01(dev.char ?? 0);
    const flicker = 0.88 + 0.12 * Math.sin(time * 9.3) + 0.06 * Math.sin(time * 17.1 + 0.8);
    bank.deviceRimMat.emissiveIntensity = (0.38 + b * 0.48 + ch * 0.28) * flicker;
  } else {
    bank.deviceRimMat.emissiveIntensity = 0;
  }

  // Surface roughness is reset by the bank above on every seek. The metal
  // guide tracks use their own material. Carbonised cloth stays matte.
  if(dev!==null){
    const sheet=bank.deviceSheetMat;
    sheet.roughness=Math.min(1,sheet.roughness+.04*clamp01(dev.char??0));
  }
}

export function disposeMaterials(bank: MaterialBank): void {
  for (let i = 0; i < bank.uniqueMaterials.length; i++) {
    bank.uniqueMaterials[i].dispose();
  }
  for (let i = 0; i < bank.uniqueTextures.length; i++) {
    bank.uniqueTextures[i].dispose();
  }
}

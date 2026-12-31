import * as T from 'three';
import type { Quality } from '../contracts';
import { GLYPH_SPECS, measureText, sampleGlyphCoverage } from './font';
import { type SignFaceSpec, type SignSpec, type UsherSignPlace, signsForPlace } from './spec';

export interface AtlasBandUV {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

export interface SignAtlas {
  readonly texture: T.DataTexture;
  readonly bands: ReadonlyMap<number, AtlasBandUV>;
  /** Neutral warm-white texel UV used for vertex-colored wooden casing & backplates. */
  readonly solidUV: readonly [number, number];
  readonly rawData: Uint8Array;
  readonly width: number;
  readonly height: number;
}

const BAND_COUNT = 6;

function hash(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

interface PositionedLine {
  readonly text: string;
  readonly scale: number;
  readonly xStart: number;
  readonly yBase: number;
  readonly tracking: number;
}

function layoutLines(
  face: SignFaceSpec,
  aspect: number,
  seed: number,
): PositionedLine[] {
  const { lines, subline } = face;
  // Inner safe region inside the painted double fillet
  const safeX = 0.085;
  const safeY = 0.135;
  const availW = 1 - 2 * safeX;
  const availH = 1 - 2 * safeY;

  const hasTwo = lines.length === 2;
  const tracking = 0.095;
  const weights = hasTwo ? (subline ? [1.0, 0.72] : [0.95, 0.95]) : [1.0];
  const gapFrac = hasTwo ? (subline ? 0.25 : 0.23) : 0;

  // Estimate vertical height limit in aspect-corrected units
  // (unit X = plaque width; unit Y = plaque height = width / aspect)
  const heightSum = weights.reduce((a, b) => a + b, 0) + gapFrac;
  // Allow slight headroom for acute accent on É
  const accentPad = lines.some((l) => l.includes('É')) ? 0.16 : 0;
  let capH = availH / (heightSum + accentPad);

  // Also constrain by horizontal width of each line (converted to Y-units via aspect)
  for (let i = 0; i < lines.length; i++) {
    const lineW = measureText(lines[i], tracking);
    const maxCapByWidth = (availW * aspect) / Math.max(0.5, lineW);
    const allowed = maxCapByWidth / weights[i];
    if (allowed < capH) capH = allowed;
  }

  // Slight classic generous margin for single-line friezes
  capH *= hasTwo ? 0.96 : 0.92;

  const totalH = capH * heightSum;
  let cursorTop = 0.5 + totalH * 0.5 - capH * accentPad * 0.35;

  const out: PositionedLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineCap = capH * weights[i];
    const lineW = measureText(lines[i], tracking) * (lineCap / aspect);
    const yBase = cursorTop - lineCap;
    const xStart = 0.5 - lineW * 0.5 + (seed % 3 - 1) * 0.001;
    out.push({ text: lines[i], scale: lineCap, xStart, yBase, tracking });
    cursorTop = yBase - capH * gapFrac;
  }
  return out;
}

function sampleLineCoverage(line: PositionedLine, u: number, v: number, aspect: number, seed: number): number {
  const { text, scale, xStart, yBase, tracking } = line;
  const gy = (v - yBase) / scale;
  if (gy < -0.18 || gy > 1.38) return 0;

  // Convert plaque U delta into glyph X units using plaque aspect ratio
  let cursorU = xStart;
  const invUnit = aspect / scale;
  let best = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const g = GLYPH_SPECS[ch] ?? GLYPH_SPECS[' '];
    const gx = (u - cursorU) * invUnit;
    if (gx >= -0.22 && gx <= g.width + 0.22) {
      const c = sampleGlyphCoverage(ch, gx, gy, seed + i * 1.37, 0.024);
      if (c > best) best = c;
    }
    cursorU += (g.width + tracking) / invUnit;
  }
  return best;
}

/**
 * Signed distance to a classical double-ruled painted fillet with concave corner notches.
 * All dimensions are normalized in plaque UV with aspect correction.
 */
function filletAlpha(u: number, v: number, aspect: number): number {
  const px = (Math.abs(u - 0.5)) * aspect;
  const py = Math.abs(v - 0.5);
  const hx = 0.5 * aspect;
  const hy = 0.5;

  const outerInset = 0.056;
  const innerInset = 0.098;
  const cornerR = 0.068;

  const lineVal = (inset: number, halfW: number): number => {
    const dx = hx - inset - px;
    const dy = hy - inset - py;
    let dRect: number;
    if (dx < cornerR && dy < cornerR) {
      // Concave Empire corner quadrant
      const distCorner = Math.hypot(hx - inset - px, hy - inset - py);
      dRect = Math.abs(distCorner - cornerR);
    } else {
      dRect = Math.min(Math.abs(dx), Math.abs(dy));
    }
    if (dx < -halfW || dy < -halfW) return 0;
    const t = Math.max(0, Math.min(1, 1 - (dRect - halfW) / 0.009));
    return t * t * (3 - 2 * t);
  };

  return Math.max(lineVal(outerInset, 0.0085), lineVal(innerInset, 0.0042) * 0.72);
}

function clampByte(n: number): number {
  return n <= 0 ? 0 : n >= 255 ? 255 : Math.round(n);
}

function paintFaceBand(
  data: Uint8Array,
  atlasW: number,
  yOffset: number,
  bandH: number,
  spec: SignSpec,
  face: SignFaceSpec,
  seed: number,
): void {
  const pad = 2;
  const innerH = bandH - pad * 2;
  const innerW = atlasW - pad * 2;
  const aspect = spec.width / spec.height;
  const lines = layoutLines(face, aspect, seed);

  // Subtle per-sign pigment variation (deep Empire slate-bronze & warm charcoal-umber)
  const isWarmUmber = spec.place === 'vestibule' ? spec.mount === 'column' : spec.mount !== 'sill';
  const bgR = isWarmUmber ? 38 : 31;
  const bgG = isWarmUmber ? 31 : 36;
  const bgB = isWarmUmber ? 27 : 38;

  // Hand-painted ivory-gilt lettering (bright enough to stay clear under ruin soot)
  const fgR = 247;
  const fgG = 236;
  const fgB = 210;

  // Painted fillet antique gold
  const flR = 208;
  const flG = 171;
  const flB = 108;

  for (let py = 0; py < bandH; py++) {
    // Row 0 is bottom of band (v = 0), row bandH - 1 is top of band (v = 1)
    const vRaw = (py - pad + 0.5) / innerH;
    const v = Math.max(0, Math.min(1, vRaw));
    const rowIdx = (yOffset + py) * atlasW;

    for (let px = 0; px < atlasW; px++) {
      const uRaw = (px - pad + 0.5) / innerW;
      const u = Math.max(0, Math.min(1, uRaw));

      // Analytical AA coverage at pixel centre (smoothstep SDF already anti-aliases cleanly)
      let letter = 0;
      for (let li = 0; li < lines.length; li++) {
        const c = sampleLineCoverage(lines[li], u, v, aspect, seed + li * 11.3);
        if (c > letter) letter = c;
      }
      const fillet = filletAlpha(u, v, aspect);

      // Directional horizontal hand-brush enamel grain & subtle aged vignette
      const grain = vnoise(u * 26 + seed, v * 7.5 + seed * 0.5) * 0.65
        + vnoise(u * 90 + seed * 2, v * 28) * 0.35;
      const vignette = 1 - 0.22 * (Math.pow((u - 0.5) * 2, 2) * 0.5 + Math.pow((v - 0.5) * 2, 2) * 0.7);
      let r = bgR * (0.86 + 0.26 * grain) * vignette;
      let g = bgG * (0.86 + 0.26 * grain) * vignette;
      let b = bgB * (0.86 + 0.26 * grain) * vignette;

      // Subtle hand-rubbed patina near lower edge on eye-level / reachable signs
      if (face.wornEdge) {
        const rub = Math.exp(-Math.pow((v - 0.12) / 0.14, 2)) * Math.exp(-Math.pow((u - 0.5) / 0.38, 2));
        const rubTex = 0.7 + 0.3 * vnoise(u * 18, v * 12);
        r += rub * rubTex * 12;
        g += rub * rubTex * 9;
        b += rub * rubTex * 5;
      }

      // Blend painted fillet
      if (fillet > 0.001) {
        const wear = 0.88 + 0.12 * vnoise(u * 40 + seed, v * 16);
        r = r + (flR * wear - r) * fillet;
        g = g + (flG * wear - g) * fillet;
        b = b + (flB * wear - b) * fillet;
      }

      // Blend hand-painted ivory-gold lettering (tiny brush variation keeps warmth)
      if (letter > 0.001) {
        const brush = 0.92 + 0.08 * vnoise(u * 52 + seed * 1.3, v * 22);
        r = r + (fgR * brush - r) * letter;
        g = g + (fgG * brush - g) * letter;
        b = b + (fgB * brush - b) * letter;
      }

      const idx = (rowIdx + px) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = 255;
    }
  }
}

export function buildSignAtlas(place: UsherSignPlace, quality: Quality): SignAtlas {
  const high = quality === 'high';
  const width = high ? 1024 : 512;
  const height = high ? 1024 : 512;
  const bandH = high ? 164 : 82; // 6 * 164 = 984, leaving 40 px top swatch band (20 px low)
  const data = new Uint8Array(width * height * 4);

  // Fill entire buffer with clean dark walnut-neutral fallback before painting bands
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    data[idx] = 255;
    data[idx + 1] = 255;
    data[idx + 2] = 255;
    data[idx + 3] = 255;
  }

  const bands = new Map<number, AtlasBandUV>();
  const specs = signsForPlace(place);
  let seed = place === 'vestibule' ? 17 : 53;

  for (const spec of specs) {
    const faces: SignFaceSpec[] = spec.back ? [spec.front, spec.back] : [spec.front];
    for (const face of faces) {
      const yOffset = face.band * bandH;
      paintFaceBand(data, width, yOffset, bandH, spec, face, seed);
      seed += 19;

      const pad = 2;
      bands.set(face.band, {
        u0: pad / width,
        u1: (width - pad) / width,
        v0: (yOffset + pad) / height,
        v1: (yOffset + bandH - pad) / height,
      });
    }
  }

  // Top strip [bandCount * bandH .. height) stays pure white (255,255,255,255)
  // so vertex-colored dark walnut casing/backplate quads tint cleanly.
  const solidV = (BAND_COUNT * bandH + (height - BAND_COUNT * bandH) * 0.5) / height;

  const texture = new T.DataTexture(data, width, height, T.RGBAFormat);
  texture.name = `usher_signs_atlas_${place}_${quality}`;
  texture.colorSpace = T.SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = T.ClampToEdgeWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = high ? 4 : 2;
  texture.needsUpdate = true;

  return {
    texture,
    bands,
    solidUV: [0.5, solidV],
    rawData: data,
    width,
    height,
  };
}

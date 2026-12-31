/**
 * Procedural 19th-century French Didone/Empire display capitals for usher signs.
 * Normalized glyph height: baseline at y = 0, cap height at y = 1.
 * All strokes are analytical capsules and elliptical arcs so lettering renders
 * crisply at arbitrary resolutions without external fonts or browser APIs.
 */

export interface SegPrim {
  readonly kind: 'seg';
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly r: number;
}

export interface ArcPrim {
  readonly kind: 'arc';
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly a0: number;
  readonly a1: number;
  readonly r: number;
}

export type GlyphPrim = SegPrim | ArcPrim;

export interface GlyphSpec {
  readonly width: number;
  readonly prims: readonly GlyphPrim[];
}

const W = 0.072; // thick vertical stem half-width
const T = 0.046; // thin horizontal / hairline half-width (stays crisp at 5–8 m & low atlas)
const S = 0.03;  // bracketed serif half-height
const SE = 0.095; // serif overhang

const seg = (x0: number, y0: number, x1: number, y1: number, r = W): SegPrim => ({
  kind: 'seg', x0, y0, x1, y1, r,
});

const arc = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  r = W * 0.85,
): ArcPrim => ({ kind: 'arc', cx, cy, rx, ry, a0, a1, r });

const hSerif = (x: number, y: number, left = SE, right = SE, r = S): SegPrim =>
  seg(x - left, y, x + right, y, r);

const vSerif = (x: number, y: number, up = 0.075, down = 0.075, r = S * 0.9): SegPrim =>
  seg(x, y - down, x, y + up, r);

const PI = Math.PI;

export const GLYPH_SPECS: Readonly<Record<string, GlyphSpec>> = {
  ' ': { width: 0.3, prims: [] },

  '-': {
    width: 0.38,
    prims: [seg(0.05, 0.44, 0.33, 0.44, T * 1.15)],
  },

  '·': {
    width: 0.3,
    prims: [seg(0.15, 0.48, 0.15, 0.48, 0.075)],
  },

  '1': {
    width: 0.42,
    prims: [
      seg(0.22, 0.03, 0.22, 0.97, W),
      seg(0.09, 0.84, 0.22, 0.97, T * 1.05),
      hSerif(0.22, 0.03, 0.13, 0.13, S * 1.1),
    ],
  },

  A: {
    width: 0.72,
    prims: [
      seg(0.09, 0.03, 0.36, 0.97, T * 1.25),
      seg(0.36, 0.97, 0.63, 0.03, W),
      seg(0.19, 0.34, 0.53, 0.34, T * 1.05),
      hSerif(0.09, 0.03, 0.08, 0.08),
      hSerif(0.63, 0.03, 0.08, 0.09),
    ],
  },

  B: {
    width: 0.66,
    prims: [
      seg(0.12, 0.03, 0.12, 0.97, W),
      seg(0.12, 0.97, 0.37, 0.97, T * 1.05),
      seg(0.12, 0.52, 0.39, 0.52, T * 1.05),
      seg(0.12, 0.03, 0.4, 0.03, T * 1.05),
      arc(0.36, 0.745, 0.19, 0.225, -PI * 0.5, PI * 0.5, W * 0.84),
      arc(0.39, 0.275, 0.21, 0.245, -PI * 0.5, PI * 0.5, W * 0.88),
      hSerif(0.12, 0.97, 0.08, 0.04),
      hSerif(0.12, 0.03, 0.08, 0.04),
    ],
  },

  C: {
    width: 0.68,
    prims: [
      arc(0.37, 0.5, 0.27, 0.47, PI * 0.22, PI * 1.78, W * 0.86),
      vSerif(0.578, 0.84, 0.09, 0.06, S * 0.95),
    ],
  },

  E: {
    width: 0.6,
    prims: [
      seg(0.12, 0.03, 0.12, 0.97, W),
      seg(0.12, 0.97, 0.52, 0.97, T * 1.1),
      seg(0.12, 0.51, 0.44, 0.51, T * 1.05),
      seg(0.12, 0.03, 0.53, 0.03, T * 1.1),
      vSerif(0.52, 0.97, 0.01, 0.11, S * 0.95),
      vSerif(0.44, 0.51, 0.08, 0.08, S * 0.9),
      vSerif(0.53, 0.03, 0.12, 0.01, S * 0.95),
      hSerif(0.12, 0.97, 0.08, 0.04),
      hSerif(0.12, 0.03, 0.08, 0.04),
    ],
  },

  'É': {
    width: 0.6,
    prims: [
      seg(0.12, 0.03, 0.12, 0.97, W),
      seg(0.12, 0.97, 0.52, 0.97, T * 1.1),
      seg(0.12, 0.51, 0.44, 0.51, T * 1.05),
      seg(0.12, 0.03, 0.53, 0.03, T * 1.1),
      vSerif(0.52, 0.97, 0.01, 0.11, S * 0.95),
      vSerif(0.44, 0.51, 0.08, 0.08, S * 0.9),
      vSerif(0.53, 0.03, 0.12, 0.01, S * 0.95),
      hSerif(0.12, 0.97, 0.08, 0.04),
      hSerif(0.12, 0.03, 0.08, 0.04),
      // Acute accent (tapered right-upward stroke above cap height)
      seg(0.24, 1.08, 0.42, 1.24, T * 1.12),
    ],
  },

  F: {
    width: 0.58,
    prims: [
      seg(0.12, 0.03, 0.12, 0.97, W),
      seg(0.12, 0.97, 0.51, 0.97, T * 1.1),
      seg(0.12, 0.52, 0.42, 0.52, T * 1.05),
      vSerif(0.51, 0.97, 0.01, 0.11, S * 0.95),
      vSerif(0.42, 0.52, 0.08, 0.08, S * 0.9),
      hSerif(0.12, 0.97, 0.08, 0.04),
      hSerif(0.12, 0.03, 0.09, 0.1),
    ],
  },

  G: {
    width: 0.72,
    prims: [
      arc(0.37, 0.5, 0.27, 0.47, PI * 0.22, PI * 1.82, W * 0.86),
      seg(0.6, 0.43, 0.6, 0.14, W * 0.88),
      seg(0.45, 0.43, 0.65, 0.43, T * 1.05),
      vSerif(0.578, 0.84, 0.09, 0.06, S * 0.95),
    ],
  },

  I: {
    width: 0.3,
    prims: [
      seg(0.15, 0.03, 0.15, 0.97, W),
      hSerif(0.15, 0.97, 0.1, 0.1),
      hSerif(0.15, 0.03, 0.1, 0.1),
    ],
  },

  L: {
    width: 0.56,
    prims: [
      seg(0.13, 0.03, 0.13, 0.97, W),
      seg(0.13, 0.03, 0.5, 0.03, T * 1.15),
      hSerif(0.13, 0.97, 0.09, 0.09),
      hSerif(0.13, 0.03, 0.09, 0.04),
      vSerif(0.5, 0.03, 0.13, 0.01, S * 0.95),
    ],
  },

  O: {
    width: 0.74,
    prims: [
      arc(0.37, 0.5, 0.28, 0.47, 0, PI * 2, W * 0.88),
    ],
  },

  P: {
    width: 0.62,
    prims: [
      seg(0.12, 0.03, 0.12, 0.97, W),
      seg(0.12, 0.97, 0.36, 0.97, T * 1.1),
      seg(0.12, 0.48, 0.36, 0.48, T * 1.05),
      arc(0.36, 0.725, 0.19, 0.245, -PI * 0.5, PI * 0.5, W * 0.85),
      hSerif(0.12, 0.97, 0.08, 0.04),
      hSerif(0.12, 0.03, 0.09, 0.1),
    ],
  },

  R: {
    width: 0.68,
    prims: [
      seg(0.12, 0.03, 0.12, 0.97, W),
      seg(0.12, 0.97, 0.35, 0.97, T * 1.1),
      seg(0.12, 0.5, 0.35, 0.5, T * 1.05),
      arc(0.35, 0.735, 0.19, 0.235, -PI * 0.5, PI * 0.5, W * 0.85),
      seg(0.33, 0.49, 0.56, 0.04, W * 0.96),
      hSerif(0.12, 0.97, 0.08, 0.04),
      hSerif(0.12, 0.03, 0.09, 0.09),
      hSerif(0.56, 0.03, 0.06, 0.09),
    ],
  },

  S: {
    width: 0.58,
    prims: [
      arc(0.29, 0.74, 0.19, 0.23, PI * 0.18, PI * 1.48, W * 0.82),
      arc(0.29, 0.26, 0.2, 0.23, -PI * 0.82, PI * 0.48, W * 0.84),
      seg(0.22, 0.53, 0.36, 0.46, W * 0.78),
      vSerif(0.455, 0.86, 0.08, 0.05, S * 0.88),
      vSerif(0.115, 0.15, 0.06, 0.08, S * 0.88),
    ],
  },

  T: {
    width: 0.64,
    prims: [
      seg(0.32, 0.03, 0.32, 0.97, W),
      seg(0.06, 0.97, 0.58, 0.97, T * 1.1),
      vSerif(0.06, 0.97, 0.01, 0.12, S * 0.95),
      vSerif(0.58, 0.97, 0.01, 0.12, S * 0.95),
      hSerif(0.32, 0.03, 0.11, 0.11),
    ],
  },

  U: {
    width: 0.68,
    prims: [
      seg(0.12, 0.34, 0.12, 0.97, W),
      seg(0.56, 0.34, 0.56, 0.97, T * 1.32),
      arc(0.34, 0.34, 0.22, 0.31, PI, PI * 2, W * 0.84),
      hSerif(0.12, 0.97, 0.08, 0.09),
      hSerif(0.56, 0.97, 0.08, 0.08),
    ],
  },

  V: {
    width: 0.7,
    prims: [
      seg(0.09, 0.97, 0.35, 0.03, W),
      seg(0.61, 0.97, 0.35, 0.03, T * 1.25),
      hSerif(0.09, 0.97, 0.08, 0.09),
      hSerif(0.61, 0.97, 0.08, 0.08),
    ],
  },

  Y: {
    width: 0.66,
    prims: [
      seg(0.08, 0.97, 0.33, 0.48, W * 0.95),
      seg(0.58, 0.97, 0.33, 0.48, T * 1.22),
      seg(0.33, 0.03, 0.33, 0.48, W),
      hSerif(0.08, 0.97, 0.07, 0.08),
      hSerif(0.58, 0.97, 0.08, 0.07),
      hSerif(0.33, 0.03, 0.1, 0.1),
    ],
  },

  // Classical 19th-century Empire directional darts (pointing left, right, up, down)
  '>': {
    width: 0.78,
    prims: [
      seg(0.06, 0.48, 0.62, 0.48, T * 1.2),
      seg(0.42, 0.73, 0.72, 0.48, W * 0.78),
      seg(0.42, 0.23, 0.72, 0.48, W * 0.78),
      seg(0.06, 0.59, 0.14, 0.48, T * 0.95),
      seg(0.06, 0.37, 0.14, 0.48, T * 0.95),
    ],
  },

  '<': {
    width: 0.78,
    prims: [
      seg(0.16, 0.48, 0.72, 0.48, T * 1.2),
      seg(0.36, 0.73, 0.06, 0.48, W * 0.78),
      seg(0.36, 0.23, 0.06, 0.48, W * 0.78),
      seg(0.72, 0.59, 0.64, 0.48, T * 0.95),
      seg(0.72, 0.37, 0.64, 0.48, T * 0.95),
    ],
  },

  '^': {
    width: 0.62,
    prims: [
      seg(0.31, 0.12, 0.31, 0.84, T * 1.22),
      seg(0.1, 0.58, 0.31, 0.92, W * 0.78),
      seg(0.52, 0.58, 0.31, 0.92, W * 0.78),
      seg(0.21, 0.09, 0.31, 0.18, T * 0.9),
      seg(0.41, 0.09, 0.31, 0.18, T * 0.9),
    ],
  },

  v: {
    width: 0.62,
    prims: [
      seg(0.31, 0.14, 0.31, 0.86, T * 1.22),
      seg(0.1, 0.4, 0.31, 0.06, W * 0.78),
      seg(0.52, 0.4, 0.31, 0.06, W * 0.78),
      seg(0.21, 0.89, 0.31, 0.8, T * 0.9),
      seg(0.41, 0.89, 0.31, 0.8, T * 0.9),
    ],
  },
};

export function measureText(text: string, tracking = 0.085): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const g = GLYPH_SPECS[text[i]] ?? GLYPH_SPECS[' '];
    w += g.width;
    if (i < text.length - 1) w += tracking;
  }
  return w;
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface BakedGlyph {
  readonly segs: readonly { x0: number; y0: number; vx: number; vy: number; invL2: number; r: number }[];
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

const BAKED_GLYPHS = new Map<string, BakedGlyph>();

function getBakedGlyph(ch: string): BakedGlyph | null {
  let baked = BAKED_GLYPHS.get(ch);
  if (baked !== undefined) return baked;
  const spec = GLYPH_SPECS[ch];
  if (!spec || spec.prims.length === 0) return null;

  const segs: { x0: number; y0: number; vx: number; vy: number; invL2: number; r: number }[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const pushS = (x0: number, y0: number, x1: number, y1: number, r: number) => {
    const vx = x1 - x0;
    const vy = y1 - y0;
    const l2 = vx * vx + vy * vy;
    segs.push({ x0, y0, vx, vy, invL2: l2 > 1e-8 ? 1 / l2 : 0, r });
    minX = Math.min(minX, x0 - r, x1 - r);
    maxX = Math.max(maxX, x0 + r, x1 + r);
    minY = Math.min(minY, y0 - r, y1 - r);
    maxY = Math.max(maxY, y0 + r, y1 + r);
  };

  for (const p of spec.prims) {
    if (p.kind === 'seg') {
      pushS(p.x0, p.y0, p.x1, p.y1, p.r);
    } else {
      const full = Math.abs(p.a1 - p.a0) >= PI * 1.99;
      const steps = full ? 18 : 12;
      let px0 = p.cx + Math.cos(p.a0) * p.rx;
      let py0 = p.cy + Math.sin(p.a0) * p.ry;
      for (let i = 1; i <= steps; i++) {
        const ang = p.a0 + ((p.a1 - p.a0) * i) / steps;
        const px1 = p.cx + Math.cos(ang) * p.rx;
        const py1 = p.cy + Math.sin(ang) * p.ry;
        const midAng = p.a0 + ((p.a1 - p.a0) * (i - 0.5)) / steps;
        // Didone vertical-stem thickening baked per segment
        const horiz = Math.abs(Math.cos(midAng));
        pushS(px0, py0, px1, py1, p.r * (0.66 + 0.4 * horiz));
        px0 = px1;
        py0 = py1;
      }
    }
  }

  baked = { segs, minX, maxX, minY, maxY };
  BAKED_GLYPHS.set(ch, baked);
  return baked;
}

/**
 * Signed-distance coverage in [0, 1] for a glyph at normalized glyph coordinates
 * (gx in [0, width], gy = 0 baseline, gy = 1 cap height).
 */
export function sampleGlyphCoverage(
  ch: string,
  gx: number,
  gy: number,
  seed: number,
  aa = 0.022,
): number {
  const baked = getBakedGlyph(ch);
  if (!baked) return 0;
  if (gx < baked.minX - aa || gx > baked.maxX + aa || gy < baked.minY - aa || gy > baked.maxY + aa) {
    return 0;
  }

  let d = Infinity;
  const { segs } = baked;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const px = gx - s.x0;
    const py = gy - s.y0;
    const t = s.invL2 > 0 ? Math.max(0, Math.min(1, (px * s.vx + py * s.vy) * s.invL2)) : 0;
    const dx = px - s.vx * t;
    const dy = py - s.vy * t;
    const pd = Math.sqrt(dx * dx + dy * dy) - s.r;
    if (pd < d) d = pd;
  }

  // Gentle deterministic hand-painted brush irregularity (never noisy or illegible)
  const brush = (hash2(Math.floor(gx * 24) + seed * 3.1, Math.floor(gy * 24) + seed * 1.7) - 0.5) * 0.008;
  const x = d + brush;
  if (x >= aa) return 0;
  if (x <= -aa) return 1;
  const u = (aa - x) / (2 * aa);
  return u * u * (3 - 2 * u);
}

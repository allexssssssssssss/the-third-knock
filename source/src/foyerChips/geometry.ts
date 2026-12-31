/** Pure deterministic geometry builder for A36 · Foyer rubble silhouette improvement.
 *  Replaces pointed cone fragments and rectangular "matchbox" rails in the static
 *  `rubble` mesh (`collapse >= 0.92`) with:
 *    - 5 classical stepped cornice rails with chipped lime/bole corona & paired end splinters
 *    - 10 split chamfered oak/timber lath rails with red-ground traces & paired end splinters
 *    - 1 closed molded gilded rosette ring seated flush on the fallen slabs
 *    - detached beveled gilding flakes beside the molded rails and ring
 *    - 216 (High) / 106 (Low) watertight plaster & lath chips from 3 distinct shape families
 *      (stepped two-tier chunks with inner lime rim, thin oblique shards, split timber slivers)
 *
 *  All coordinates are strictly synchronized with `src/annex/foyer.ts` (`cuts[0..32]`, `slab_0..3`).
 *  All vertex colors stay strictly within original `rubble` linear RGB bounds and C52 bands. */
import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from 'three';
import type { Quality } from '../contracts';

export const FOYER_H = 5.95;
export const SLAB_TOP_Y = 0.127;
export const COLLAPSE_THRESHOLD = 0.92;
export const WALK_CLEARANCE = 0.11;

/** Exact landed trace point for `foyer-slab` on Plan 10 (`collapse = 1`). */
export const TRACE_SLAB_0 = Object.freeze([-7.33136, 0.127, -0.5945] as const);
export const TRACE_KEEPOUT_RADIUS = 0.45;

/** Bust pedestal footprint on the north wall (`x = -7.8, z = -1.99`). */
export const BUST_PEDESTAL_BOUNDS = Object.freeze({
  minX: -8.26,
  maxX: -7.34,
  minZ: -2.42,
  maxZ: -1.56,
});

/** Exact C52-compatible palette (linear RGB stays within original `rubble` min/max). */
export const CHIP_PALETTE = Object.freeze({
  GOLD: 0xe6ac4d, // r = 0.7913 >= 0.69 -> C52 gilt band
  LIME_BRIGHT: 0xbcb3a2, // r = 0.5029 -> C52 lime band (fresh broken plaster / gesso apprêt)
  LIME_DUST: 0xa2947d, // r = 0.3613 -> C52 lime band (dusted matte gypsum)
  BOLE: 0x85442f, // r = 0.2346 < 0.30 -> red bol d'Arménie ground remnant
  OAK: 0x753d26, // r = 0.1779 < 0.30 -> exposed split oak
  PLASTER_BACK: 0x756351, // r = 0.1779 < 0.30 -> darkened gypsum backing
  WOOD_DARK: 0x493427, // r = 0.0666 < 0.30 -> heat-darkened timber
  WALNUT: 0x3c211c, // r = 0.0452 < 0.30 -> charred/dark walnut
});

export interface CutSample {
  readonly x: number;
  readonly l: number;
  readonly r: number;
}

export interface SlabFootprint {
  readonly index: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cx: number;
  readonly cz: number;
  readonly dir: 1 | -1;
  readonly ox: number;
  readonly oz: number;
}

export interface BeamSpec {
  readonly index: number;
  readonly cx: number;
  readonly cz: number;
  readonly ry: number;
  readonly isGold: boolean;
}

export interface FragmentPlacement {
  readonly index: number;
  readonly x: number;
  readonly z: number;
  readonly surfaceY: number;
  readonly family: 'stepped' | 'oblique' | 'sliver';
  readonly radius: number;
  readonly height: number;
  readonly yaw: number;
  readonly walkableLow: boolean;
}

export interface BuildStats {
  readonly quality: Quality;
  readonly corniceRails: number;
  readonly timberRails: number;
  readonly railSplinters: number;
  readonly gildingFlakes: number;
  readonly ringSegments: number;
  readonly fragmentsTotal: number;
  readonly fragmentsStepped: number;
  readonly fragmentsOblique: number;
  readonly fragmentsSliver: number;
  readonly fragmentsWalkableLow: number;
  readonly fragmentsSkipped: number;
  readonly placements: readonly FragmentPlacement[];
}

export interface BuildResult {
  readonly geometry: BufferGeometry;
  readonly stats: BuildStats;
}

/** Exact copy of `noise(i)` in `src/annex/kit.ts`. */
export function foyerNoise(i: number): number {
  const v = Math.sin(i * 12.9898 + 23) * 43758.5453;
  return v - Math.floor(v);
}

/** Deterministic PRNG strictly from integer/numeric seed. */
function hash(seed: number): number {
  const v = Math.sin(seed * 91.3458 + 17.71) * 47453.5453;
  return v - Math.floor(v);
}

export const OPENING_CUTS: readonly CutSample[] = Object.freeze(
  Array.from({ length: 33 }, (_, i) => {
    const x = -7.8 + (10.4 * i) / 32;
    const w = 1.37 + 0.9 * Math.sin((Math.PI * i) / 32);
    return Object.freeze({
      x,
      l: -w + 0.51 * foyerNoise(12 * i),
      r: w - 0.48 * foyerNoise(37 + i),
    });
  }),
);

/** Exact landed footprints of `slab_0..3` at `collapse >= 0.92` (`p = 1`). */
export const LANDED_SLABS: readonly SlabFootprint[] = Object.freeze(
  [0, 1, 2, 3].map((j) => {
    const sx = 1 - 0.088;
    const sz = 1 - 0.19;
    const dir: 1 | -1 = j % 2 ? 1 : -1;
    const ox = (-6.5 + j * 2.6) * 0.088 - 0.12;
    const oz = 0.23 * dir;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 8 * j; i <= 8 * j + 8; i++) {
      const c = OPENING_CUTS[i]!;
      const x = c.x * sx + ox;
      const l = c.l * sz + oz;
      const r = c.r * sz + oz;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (l < minZ) minZ = l;
      if (r > maxZ) maxZ = r;
    }
    return Object.freeze({
      index: j,
      minX,
      maxX,
      minZ,
      maxZ,
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      dir,
      ox,
      oz,
    });
  }),
);

/** Exact 15 rail positions/orientations from `src/annex/foyer.ts`. */
export const RAIL_SPECS: readonly BeamSpec[] = Object.freeze(
  Array.from({ length: 15 }, (_, i) =>
    Object.freeze({
      index: i,
      cx: -6.9 + i * 0.597,
      cz: Math.cos(i * 6.7) * 0.68,
      ry: i * 2,
      isGold: i % 3 === 0,
    }),
  ),
);

export const RING_CX = 0.08;
export const RING_CZ = 0;
export const RING_RADIUS = 0.59;
export const RING_TUBE_R = 0.036;

/** Exact local X trims resolving the 5 rail–rail overlaps without shifting any rail axis.
 *  All 5 gilded cornice rails (0,3,6,9,12) and bridge rail #7 remain untouched. */
export const RAIL_TRIM: Readonly<Record<number, readonly [number, number]>> = Object.freeze({
  2: Object.freeze([-0.335, 0.565] as const),
  5: Object.freeze([-0.435, 0.565] as const),
  8: Object.freeze([-0.305, 0.565] as const),
  11: Object.freeze([-0.355, 0.565] as const),
  14: Object.freeze([-0.565, 0.510] as const),
});

export interface RingArcSpec {
  readonly id: number;
  readonly t0: number;
  readonly t1: number;
  readonly segsHigh: number;
  readonly segsLow: number;
}

/** Two closed fractured rosette-ring arcs on the original circle, clearing rails #11 and #12.
 *  Angles use the foyer ring convention: x = cx + r*sin(theta), z = cz + r*cos(theta). */
export const RING_ARCS: readonly RingArcSpec[] = Object.freeze([
  Object.freeze({ id: 0, t0: (-87 * Math.PI) / 180, t1: (22 * Math.PI) / 180, segsHigh: 8, segsLow: 6 }),
  Object.freeze({ id: 1, t0: (45 * Math.PI) / 180, t1: (250 * Math.PI) / 180, segsHigh: 14, segsLow: 10 }),
]);

/** Minimum 2D footprint gap between independent solid bodies (strictly prevents > 2 mm crossings). */
const BODY_CLEAR_M = 0.006;

const BEAM_HW = 1.14 / 2;
const BEAM_HD = 0.106 / 2;
const CLEARANCE_SQ = WALK_CLEARANCE * WALK_CLEARANCE;

interface Poly2D {
  readonly p: readonly number[];
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
}

function makePoly2D(p: readonly number[]): Poly2D {
  let a = Infinity;
  let b = Infinity;
  let c = -Infinity;
  let d = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i]!;
    const z = p[i + 1]!;
    if (x < a) a = x;
    if (x > c) c = x;
    if (z < b) b = z;
    if (z > d) d = z;
  }
  return { p, a: a - WALK_CLEARANCE, b: b - WALK_CLEARANCE, c: c + WALK_CLEARANCE, d: d + WALK_CLEARANCE };
}

function hitPoly2D(piece: Poly2D, x: number, z: number): boolean {
  if (x < piece.a || x > piece.c || z < piece.b || z > piece.d) return false;
  const p = piece.p;
  let inside = false;
  for (let j = p.length - 2, i = 0; i < p.length; j = i, i += 2) {
    const a = p[j]!;
    const b = p[j + 1]!;
    const dx = p[i]! - a;
    const dz = p[i + 1]! - b;
    const u = x - a;
    const v = z - b;
    if ((b > z) !== (p[i + 1]! > z) && u < (dx * v) / dz) inside = !inside;
    const t = Math.max(0, Math.min(1, (u * dx + v * dz) / (dx * dx + dz * dz || 1)));
    const ex = u - t * dx;
    const ez = v - t * dz;
    if (ex * ex + ez * ez <= CLEARANCE_SQ) return true;
  }
  return inside;
}

const SLAB_POLYS: readonly Poly2D[] = LANDED_SLABS.map((s) => {
  const verts: number[] = [];
  const sx = 0.912;
  const sz = 0.81;
  for (let i = 8 * s.index; i <= 8 * s.index + 8; i++) {
    const c = OPENING_CUTS[i]!;
    verts.push(c.x * sx + s.ox, c.l * sz + s.oz);
  }
  for (let i = 8 * s.index + 8; i >= 8 * s.index; i--) {
    const c = OPENING_CUTS[i]!;
    verts.push(c.x * sx + s.ox, c.r * sz + s.oz);
  }
  return makePoly2D(verts);
});

const BEAM_POLYS: readonly Poly2D[] = RAIL_SPECS.map((b) => {
  const c = Math.cos(b.ry);
  const s = Math.sin(b.ry);
  return makePoly2D([
    b.cx - BEAM_HW * c - BEAM_HD * s, b.cz + BEAM_HW * s - BEAM_HD * c,
    b.cx + BEAM_HW * c - BEAM_HD * s, b.cz - BEAM_HW * s - BEAM_HD * c,
    b.cx + BEAM_HW * c + BEAM_HD * s, b.cz - BEAM_HW * s + BEAM_HD * c,
    b.cx - BEAM_HW * c + BEAM_HD * s, b.cz + BEAM_HW * s + BEAM_HD * c,
  ]);
});

/** Exact match to `src/foyerFloor/index.ts` blocked mask at `collapse = 1`. */
export function isBlockedByFoyerMask(x: number, z: number): boolean {
  for (let i = 0; i < SLAB_POLYS.length; i++) {
    if (hitPoly2D(SLAB_POLYS[i]!, x, z)) return true;
  }
  for (let i = 0; i < BEAM_POLYS.length; i++) {
    if (hitPoly2D(BEAM_POLYS[i]!, x, z)) return true;
  }
  const d = Math.hypot(x - RING_CX, z - RING_CZ);
  if (Math.abs(d - RING_RADIUS) <= RING_TUBE_R + WALK_CLEARANCE) return true;
  return false;
}

/** Exact match to `walkable('foyer', x, z)` in `src/app/walk.ts`. */
export function isFoyerWalkZone(x: number, z: number): boolean {
  if (x < -17.12 || x > 17.12 || z < -2.3 || z > 1.78) return false;
  const u = Math.abs(x);
  if (u >= 7.1 && u <= 8.5 && z <= -1.28) return false;
  return !(u >= 11.59 && u <= 14.3 && z <= -1.38);
}

/** Exact point-in-landed-slab test matching `src/annex/foyer.ts` slab projection. */
export function isInsideLandedSlab(x: number, z: number, pad = 0): boolean {
  const sx = 0.912;
  const sz = 0.81;
  for (const s of LANDED_SLABS) {
    if (x < s.minX - pad || x > s.maxX + pad || z < s.minZ - pad || z > s.maxZ + pad) continue;
    const lx = (x - s.ox) / sx;
    const p0 = OPENING_CUTS[8 * s.index]!;
    const p1 = OPENING_CUTS[8 * s.index + 8]!;
    const segSpan = p1.x - p0.x;
    const tRaw = (lx - p0.x) / segSpan;
    if (tRaw < -pad / segSpan || tRaw > 1 + pad / segSpan) continue;
    const tClamped = Math.max(0, Math.min(1, tRaw));
    const idxF = 8 * s.index + tClamped * 8;
    const idx0 = Math.min(31, Math.floor(idxF));
    const f = idxF - idx0;
    const a = OPENING_CUTS[idx0]!;
    const b = OPENING_CUTS[idx0 + 1]!;
    const l = (a.l * (1 - f) + b.l * f) * sz + s.oz - pad;
    const r = (a.r * (1 - f) + b.r * f) * sz + s.oz + pad;
    if (z >= l && z <= r) return true;
  }
  return false;
}

export function supportHeightAt(x: number, z: number): number {
  return isInsideLandedSlab(x, z, 0) ? SLAB_TOP_Y : 0;
}

export function isInsideBustPedestal(x: number, z: number, pad = 0): boolean {
  const b = BUST_PEDESTAL_BOUNDS;
  return x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad;
}

type Vec3 = readonly [number, number, number];

class SolidBuilder {
  xyz: number[] = [];
  rgb: number[] = [];
  uv: number[] = [];
  nrm: number[] = [];
  idx: number[] = [];
  private tmpC = new Color();
  private e1 = new Vector3();
  private e2 = new Vector3();
  private n = new Vector3();

  private pushVert(p: Vec3, nx: number, ny: number, nz: number, hex: number, u: number, v: number): number {
    this.tmpC.setHex(hex);
    this.xyz.push(p[0], p[1], p[2]);
    this.rgb.push(this.tmpC.r, this.tmpC.g, this.tmpC.b);
    this.uv.push(u, v);
    this.nrm.push(nx, ny, nz);
    return this.xyz.length / 3 - 1;
  }

  /** Emit a single flat-faceted triangle with exact outward normal. */
  tri(a: Vec3, b: Vec3, c: Vec3, hex: number, uv0: readonly [number, number] = [0, 0], uv1: readonly [number, number] = [1, 0], uv2: readonly [number, number] = [0.5, 1]): void {
    this.e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    this.n.crossVectors(this.e1, this.e2);
    const len = this.n.length();
    if (len < 1e-6) return;
    this.n.divideScalar(len);
    const i0 = this.pushVert(a, this.n.x, this.n.y, this.n.z, hex, uv0[0], uv0[1]);
    const i1 = this.pushVert(b, this.n.x, this.n.y, this.n.z, hex, uv1[0], uv1[1]);
    const i2 = this.pushVert(c, this.n.x, this.n.y, this.n.z, hex, uv2[0], uv2[1]);
    this.idx.push(i0, i1, i2);
  }

  /** Emit a flat-faceted quad; if `hint` is provided, orient winding to align with it. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, hex: number, hint?: Vec3): void {
    this.e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    this.n.crossVectors(this.e1, this.e2);
    const len = this.n.length();
    if (len < 1e-6) {
      // Fallback for non-planar or pinched vertex trio
      this.e1.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      this.e2.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
      this.n.crossVectors(this.e1, this.e2);
      const len2 = this.n.length();
      if (len2 < 1e-6) return;
      this.n.divideScalar(len2);
    } else {
      this.n.divideScalar(len);
    }
    let p0 = a;
    let p1 = b;
    let p2 = c;
    let p3 = d;
    if (hint) {
      const dot = this.n.x * hint[0] + this.n.y * hint[1] + this.n.z * hint[2];
      if (dot < 0) {
        p1 = d;
        p3 = b;
        this.n.negate();
      }
    }
    const i0 = this.pushVert(p0, this.n.x, this.n.y, this.n.z, hex, 0, 0);
    const i1 = this.pushVert(p1, this.n.x, this.n.y, this.n.z, hex, 1, 0);
    const i2 = this.pushVert(p2, this.n.x, this.n.y, this.n.z, hex, 1, 1);
    const i3 = this.pushVert(p3, this.n.x, this.n.y, this.n.z, hex, 0, 1);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  /** Extrude a quad `(q0, q1, q2, q3)` outward into a 4-sided watertight tapered splinter.
   *  The caller omits the original flat quad so all welded edges remain strictly 2-manifold. */
  splinterCap(q0: Vec3, q1: Vec3, q2: Vec3, q3: Vec3, tip: Vec3, cols: readonly [number, number, number, number], outHint: Vec3): void {
    const mid: Vec3 = [
      (q0[0] + q1[0] + q2[0] + q3[0]) * 0.25,
      (q0[1] + q1[1] + q2[1] + q3[1]) * 0.25,
      (q0[2] + q1[2] + q2[2] + q3[2]) * 0.25,
    ];
    const verts: readonly Vec3[] = [q0, q1, q2, q3];
    for (let i = 0; i < 4; i++) {
      const a = verts[i]!;
      const b = verts[(i + 1) % 4]!;
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
      const e2x = tip[0] - a[0], e2y = tip[1] - a[1], e2z = tip[2] - a[2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      // Outward relative to splinter center (edge midpoint -> away from quad centroid)
      const cx = (a[0] + b[0] + tip[0]) / 3 - mid[0];
      const cy = (a[1] + b[1] + tip[1]) / 3 - mid[1];
      const cz = (a[2] + b[2] + tip[2]) / 3 - mid[2];
      const dot = nx * cx + ny * cy + nz * cz + 0.0001 * (nx * outHint[0] + ny * outHint[1] + nz * outHint[2]);
      if (dot >= 0) this.tri(a, b, tip, cols[i]!);
      else this.tri(b, a, tip, cols[i]!);
    }
  }

  /** Watertight N-gon cap with fan triangulation, oriented by `hint`. */
  polyCap(pts: readonly Vec3[], hex: number, hint: Vec3): void {
    const n = pts.length;
    if (n < 3) return;
    for (let i = 1; i < n - 1; i++) {
      const a = pts[0]!;
      const b = pts[i]!;
      const c = pts[i + 1]!;
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
      const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      if (nx * hint[0] + ny * hint[1] + nz * hint[2] >= 0) this.tri(a, b, c, hex);
      else this.tri(a, c, b, hex);
    }
  }

  finish(): BufferGeometry {
    const vertCount = this.xyz.length / 3;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('normal', new Float32BufferAttribute(this.nrm, 3));
    if (vertCount <= 65535) {
      g.setIndex(new Uint16BufferAttribute(this.idx, 1));
    } else {
      g.setIndex(this.idx);
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Rotate/translate a local point `(lx, ly, lz)` into foyer world space for a rail. */
function railWorld(spec: BeamSpec, lx: number, ly: number, lz: number, mirrorZ: number): Vec3 {
  const c = Math.cos(spec.ry);
  const s = Math.sin(spec.ry);
  const mz = lz * mirrorZ;
  return [
    spec.cx + lx * c + mz * s,
    SLAB_TOP_Y + ly,
    spec.cz - lx * s + mz * c,
  ];
}

/** Build 1 watertight classical gilded cornice rail with chipped corona & 4 paired end splinters. */
function addCorniceRail(sb: SolidBuilder, spec: BeamSpec, high: boolean): void {
  const seed = spec.index * 37.3 + 11.7;
  // Flip molded front so Beam #0 (i=0, ry=0) faces its classical cove toward West entrance
  const mirrorZ = spec.index % 2 === 0 ? -1 : 1;
  const segs = high ? 5 : 3;
  const halfMain = 0.39 + 0.03 * hash(seed + 1);

  // 4-level asymmetric cornice profile (8 verts per cross-section loop, CCW in (Z,Y)):
  //   0: L0 (back base) -> 1: R0 (front base plinth)
  //   2: R1 (front recessed cove) -> 3: R2 (projecting astragal/corona lip)
  //   4: R3 (front top crown) -> 5: L3 (back top crown)
  //   6: L2 (back recessed step) -> 7: L1 (back lower step)
  const baseProfile: readonly (readonly [number, number])[] = [
    [-0.044, 0.0], // 0: L0
    [0.032, 0.0], // 1: R0
    [0.022, 0.056], // 2: R1 (recessed cove neck)
    [0.053, 0.118], // 3: R2 (projecting corona)
    [0.040, 0.180], // 4: R3 (top crown front)
    [-0.042, 0.180], // 5: L3 (top crown back)
    [-0.046, 0.116], // 6: L2 (slight rear taper)
    [-0.045, 0.054], // 7: L1
  ];

  // Choose 1-2 axial segments for chipped plaster/bole breaks along the corona.
  // Keep foreground Beam #0's main western-facing molding continuously gilded with a break on its far eastern end.
  const chipSegA = spec.index === 0 ? segs - 1 : Math.floor(hash(seed + 3) * segs);
  const chipSegB = spec.index === 0 ? -1 : segs >= 5 ? (chipSegA + 2 + Math.floor(hash(seed + 4) * 2)) % segs : -1;

  // Build vertex rings along X
  const rings: Vec3[][] = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const lx = -halfMain + 2 * halfMain * t;
    const chippedHere = s === chipSegA || s === chipSegA + 1 || (chipSegB >= 0 && (s === chipSegB || s === chipSegB + 1));
    const chipPull = chippedHere ? 0.011 + 0.010 * hash(seed + s * 5.1) : 0;
    const chipDrop = chippedHere ? 0.008 + 0.007 * hash(seed + s * 7.3) : 0;
    const wobbleY = s > 0 && s < segs ? (hash(seed + s * 11.7) - 0.5) * 0.004 : 0;

    const ring: Vec3[] = baseProfile.map(([pz, py], k) => {
      let z = pz;
      let y = py;
      if (k === 3 && chippedHere) {
        z -= chipPull;
        y -= chipDrop;
      } else if (k === 4 && chippedHere) {
        z -= chipPull * 0.85;
        y -= chipDrop * 1.15;
      } else if (k === 2 && chippedHere) {
        z -= chipPull * 0.3;
      }
      if (y > 0.001) y = Math.max(0.004, y + wobbleY);
      return railWorld(spec, lx, y, z, mirrorZ);
    });
    rings.push(ring);
  }

  // Side strips (8 quads per axial segment)
  for (let s = 0; s < segs; s++) {
    const rA = rings[s]!;
    const rB = rings[s + 1]!;
    const isChipped = s === chipSegA || s === chipSegB;
    const cx = (rA[0]![0] + rB[4]![0]) * 0.5;
    const cy = SLAB_TOP_Y + 0.09;
    const cz = (rA[0]![2] + rB[4]![2]) * 0.5;

    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      const a = rA[k]!;
      const b = rB[k]!;
      const c = rB[kn]!;
      const d = rA[kn]!;
      const mx = (a[0] + b[0] + c[0] + d[0]) * 0.25 - cx;
      const my = (a[1] + b[1] + c[1] + d[1]) * 0.25 - cy;
      const mz = (a[2] + b[2] + c[2] + d[2]) * 0.25 - cz;

      let hex: number;
      if (k === 0) {
        // Flat base resting on slab
        hex = CHIP_PALETTE.PLASTER_BACK;
      } else if (k === 1 || k === 2 || k === 3) {
        // Molded front faces (plinth->cove->corona->crown)
        if (isChipped && k === 3) hex = CHIP_PALETTE.LIME_BRIGHT;
        else if (isChipped && k === 2) hex = CHIP_PALETTE.BOLE;
        else hex = CHIP_PALETTE.GOLD;
      } else if (k === 4) {
        // Top crown face
        hex = isChipped ? CHIP_PALETTE.LIME_DUST : CHIP_PALETTE.GOLD;
      } else {
        // Rear plaster/oak backing
        hex = k === 5 ? CHIP_PALETTE.BOLE : k === 6 ? CHIP_PALETTE.PLASTER_BACK : CHIP_PALETTE.WOOD_DARK;
      }
      sb.quad(a, b, c, d, hex, [mx, my, mz]);
    }
  }

  // Watertight end caps decomposed into 3 non-overlapping convex quads:
  //   Q0 = [0, 1, 2, 7] (lower) -> EXTRUDE as splinter 1
  //   Q1 = [7, 2, 3, 6] (mid)   -> recessed fractured plaster/bole step
  //   Q2 = [6, 3, 4, 5] (upper) -> EXTRUDE as splinter 2
  for (const endSign of [-1, 1] as const) {
    const r = endSign < 0 ? rings[0]! : rings[segs]!;
    const outHint = railWorld(spec, endSign * 1, 0.09, 0, mirrorZ);
    const cen = railWorld(spec, 0, 0.09, 0, mirrorZ);
    const outDir: Vec3 = [outHint[0] - cen[0], 0, outHint[2] - cen[2]];
    const eSeed = seed + (endSign < 0 ? 101 : 203);

    // Mid recessed fractured quad (kept flat to show stepped break depth between splinters)
    sb.quad(
      r[7]!, r[2]!, r[3]!, r[6]!,
      endSign < 0 ? CHIP_PALETTE.LIME_BRIGHT : CHIP_PALETTE.BOLE,
      outDir,
    );

    // Lower splinter (Q0)
    const lenLow = 0.095 + 0.055 * hash(eSeed + 1);
    const tipLowX = endSign * Math.min(0.562, halfMain + lenLow);
    const tipLowY = 0.012 + 0.032 * hash(eSeed + 2);
    const tipLowZ = -0.022 + 0.018 * hash(eSeed + 3);
    const tipLow = railWorld(spec, tipLowX, tipLowY, tipLowZ, mirrorZ);
    sb.splinterCap(
      r[0]!, r[1]!, r[2]!, r[7]!,
      tipLow,
      [CHIP_PALETTE.PLASTER_BACK, CHIP_PALETTE.OAK, CHIP_PALETTE.LIME_BRIGHT, CHIP_PALETTE.WOOD_DARK],
      outDir,
    );

    // Upper splinter (Q2) — offset opposite in Z for authentic jagged twin-splinter silhouette
    const lenHigh = 0.105 + 0.052 * hash(eSeed + 4);
    const tipHighX = endSign * Math.min(0.562, halfMain + lenHigh);
    const tipHighY = 0.132 + 0.038 * hash(eSeed + 5);
    const tipHighZ = 0.018 + 0.022 * hash(eSeed + 6);
    const tipHigh = railWorld(spec, tipHighX, tipHighY, tipHighZ, mirrorZ);
    sb.splinterCap(
      r[6]!, r[3]!, r[4]!, r[5]!,
      tipHigh,
      [CHIP_PALETTE.LIME_BRIGHT, CHIP_PALETTE.GOLD, CHIP_PALETTE.BOLE, CHIP_PALETTE.LIME_DUST],
      outDir,
    );
  }
}

/** Build 1 watertight chamfered/split oak timber lath rail with 4 paired wood splinters. */
function addTimberRail(sb: SolidBuilder, spec: BeamSpec, high: boolean): void {
  const seed = spec.index * 53.1 + 7.9;
  const mirrorZ = spec.index % 2 === 0 ? 1 : -1;
  const segs = high ? 4 : 2;
  const isBridge = spec.index === 7;
  const trim = RAIL_TRIM[spec.index];
  const minLimit = isBridge ? -0.568 : (trim ? trim[0] : -0.565);
  const maxLimit = isBridge ? 0.568 : (trim ? trim[1] : 0.565);
  const lenLowNeg = isBridge ? 0.032 : 0.095 + 0.055 * hash(seed + 311 + 1);
  const lenHighNeg = isBridge ? 0.033 : 0.105 + 0.052 * hash(seed + 311 + 4);
  const lenLowPos = isBridge ? 0.032 : 0.095 + 0.055 * hash(seed + 419 + 1);
  const lenHighPos = isBridge ? 0.033 : 0.105 + 0.052 * hash(seed + 419 + 4);
  const negSplinterSpan = Math.max(lenLowNeg, lenHighNeg);
  const posSplinterSpan = Math.max(lenLowPos, lenHighPos);
  const negMain = isBridge ? -0.535 : Math.min(-0.18, minLimit + negSplinterSpan);
  const posMain = isBridge ? 0.535 : Math.max(0.18, maxLimit - posSplinterSpan);
  const zEdge = isBridge ? 0.052 : 0.047;
  const xs: number[] = isBridge
    ? (high ? [-0.535, -0.47, -0.15, 0.18, 0.535] : [-0.535, -0.47, 0.535])
    : Array.from({ length: segs + 1 }, (_, s) => negMain + ((posMain - negMain) * s) / segs);
  const ringCount = xs.length - 1;

  // 3-level 6-vertex split/chamfered timber lath profile (CCW in (Z,Y)):
  //   0: L0 (back base) -> 1: R0 (front base)
  //   2: R1 (front mid) -> 3: R2 (front top chamfered inward)
  //   4: L2 (back top)  -> 5: L1 (back mid)
  const baseProfile: readonly (readonly [number, number])[] = [
    [-zEdge, 0.0], // 0: L0
    [zEdge, 0.0], // 1: R0
    [0.048, 0.092], // 2: R1
    [0.031, 0.172], // 3: R2 (chamfered split top)
    [-0.044, 0.168], // 4: L2
    [-0.049, 0.088], // 5: L1
  ];

  const notchSeg = Math.floor(hash(seed + 2) * ringCount);
  const rings: Vec3[][] = [];
  for (let s = 0; s <= ringCount; s++) {
    const lx = xs[s]!;
    const notched = s === notchSeg || s === notchSeg + 1;
    const drop = notched ? 0.009 + 0.008 * hash(seed + s * 6.1) : 0;
    const wobble = s > 0 && s < ringCount ? (hash(seed + s * 9.3) - 0.5) * 0.005 : 0;

    const ring: Vec3[] = baseProfile.map(([pz, py], k) => {
      let z = pz;
      let y = py;
      if ((k === 3 || k === 4) && notched) {
        y -= drop * (k === 3 ? 1.1 : 0.7);
        if (k === 3) z -= 0.007;
      }
      if (y > 0.001) y = Math.max(0.004, y + wobble);
      return railWorld(spec, lx, y, z, mirrorZ);
    });
    rings.push(ring);
  }

  const hasBole = spec.index % 2 === 1;
  for (let s = 0; s < ringCount; s++) {
    const rA = rings[s]!;
    const rB = rings[s + 1]!;
    const isNotch = s === notchSeg;
    const cx = (rA[0]![0] + rB[3]![0]) * 0.5;
    const cy = SLAB_TOP_Y + 0.085;
    const cz = (rA[0]![2] + rB[3]![2]) * 0.5;

    for (let k = 0; k < 6; k++) {
      const kn = (k + 1) % 6;
      const a = rA[k]!;
      const b = rB[k]!;
      const c = rB[kn]!;
      const d = rA[kn]!;
      const mx = (a[0] + b[0] + c[0] + d[0]) * 0.25 - cx;
      const my = (a[1] + b[1] + c[1] + d[1]) * 0.25 - cy;
      const mz = (a[2] + b[2] + c[2] + d[2]) * 0.25 - cz;

      let hex: number;
      if (k === 0) hex = CHIP_PALETTE.WALNUT;
      else if (k === 2 && isNotch) hex = hasBole ? CHIP_PALETTE.BOLE : CHIP_PALETTE.LIME_DUST;
      else if (k === 3) hex = isNotch ? CHIP_PALETTE.LIME_DUST : CHIP_PALETTE.OAK;
      else if (k === 1) hex = s === 0 && hasBole ? CHIP_PALETTE.BOLE : CHIP_PALETTE.OAK;
      else if (k === 4) hex = CHIP_PALETTE.WOOD_DARK;
      else hex = CHIP_PALETTE.WALNUT;

      sb.quad(a, b, c, d, hex, [mx, my, mz]);
    }
  }

  // Paired watertight end splinters on BOTH ends (Q0 = [0,1,2,5], Q1 = [5,2,3,4])
  for (const endSign of [-1, 1] as const) {
    const r = endSign < 0 ? rings[0]! : rings[ringCount]!;
    const outHint = railWorld(spec, endSign * 1, 0.085, 0, mirrorZ);
    const cen = railWorld(spec, 0, 0.085, 0, mirrorZ);
    const outDir: Vec3 = [outHint[0] - cen[0], 0, outHint[2] - cen[2]];
    const eSeed = seed + (endSign < 0 ? 311 : 419);

    // Lower wood splinter — tips strictly bounded within [minLimit, maxLimit]
    const lenLow = endSign < 0 ? lenLowNeg : lenLowPos;
    const tipLowX = endSign < 0 ? Math.max(minLimit, negMain - lenLow) : Math.min(maxLimit, posMain + lenLow);
    const tipLowY = 0.015 + 0.042 * hash(eSeed + 2);
    const tipLowZ = isBridge ? -0.025 + 0.016 * hash(eSeed + 3) : -0.030 + 0.012 * hash(eSeed + 3);
    sb.splinterCap(
      r[0]!, r[1]!, r[2]!, r[5]!,
      railWorld(spec, tipLowX, tipLowY, tipLowZ, mirrorZ),
      [CHIP_PALETTE.WALNUT, CHIP_PALETTE.OAK, CHIP_PALETTE.WOOD_DARK, hasBole ? CHIP_PALETTE.BOLE : CHIP_PALETTE.WALNUT],
      outDir,
    );

    // Upper wood splinter
    const lenHigh = endSign < 0 ? lenHighNeg : lenHighPos;
    const tipHighX = endSign < 0 ? Math.max(minLimit, negMain - lenHigh) : Math.min(maxLimit, posMain + lenHigh);
    const tipHighY = 0.125 + 0.036 * hash(eSeed + 5);
    const tipHighZ = isBridge ? 0.022 + 0.020 * hash(eSeed + 6) : 0.026 + 0.018 * hash(eSeed + 6);
    sb.splinterCap(
      r[5]!, r[2]!, r[3]!, r[4]!,
      railWorld(spec, tipHighX, tipHighY, tipHighZ, mirrorZ),
      [CHIP_PALETTE.WOOD_DARK, CHIP_PALETTE.OAK, CHIP_PALETTE.LIME_DUST, hasBole ? CHIP_PALETTE.BOLE : CHIP_PALETTE.WOOD_DARK],
      outDir,
    );
  }
}

/** Add a small closed beveled gilding flake resting directly on `surfaceY`. */
function addGildingFlake(
  sb: SolidBuilder,
  cx: number,
  cz: number,
  surfaceY: number,
  halfLen: number,
  halfWid: number,
  height: number,
  yaw: number,
  seed: number,
): void {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const sides = 4;
  const bot: Vec3[] = [];
  const top: Vec3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI * 0.25 + (hash(seed + i * 3.7) - 0.5) * 0.28;
    const rad = 0.85 + 0.22 * hash(seed + i * 7.1);
    const lx = Math.cos(a) * halfLen * rad;
    const lz = Math.sin(a) * halfWid * rad;
    bot.push([cx + lx * cy - lz * sy, surfaceY, cz + lx * sy + lz * cy]);
    const tScale = 0.68 + 0.16 * hash(seed + i * 11.3);
    const tlx = lx * tScale;
    const tlz = lz * tScale;
    top.push([cx + tlx * cy - tlz * sy, surfaceY + height * (0.85 + 0.22 * hash(seed + i * 5.9)), cz + tlx * sy + tlz * cy]);
  }
  sb.polyCap(bot, CHIP_PALETTE.LIME_DUST, [0, -1, 0]);
  sb.polyCap(top, CHIP_PALETTE.GOLD, [0, 1, 0]);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const mx = (bot[i]![0] + bot[j]![0] + top[i]![0] + top[j]![0]) * 0.25 - cx;
    const mz = (bot[i]![2] + bot[j]![2] + top[i]![2] + top[j]![2]) * 0.25 - cz;
    const sideHex = i % 2 === 0 ? CHIP_PALETTE.BOLE : CHIP_PALETTE.LIME_BRIGHT;
    sb.quad(bot[i]!, bot[j]!, top[j]!, top[i]!, sideHex, [mx, 0.2, mz]);
  }
}

/** Add closed fractured molded gilded rosette-ring arcs seated flush at `y = SLAB_TOP_Y` (`0.127`). */
function addRosetteRingArcs(sb: SolidBuilder, high: boolean): number {
  const sec: readonly (readonly [number, number])[] = high
    ? [
        [-0.024, 0.0], // flat inner bottom
        [0.024, 0.0], // flat outer bottom
        [0.036, 0.026], // outer lower bead
        [0.026, 0.062], // outer molded cove
        [0.0, 0.072], // crest
        [-0.032, 0.036], // inner bevel
      ]
    : [
        [-0.026, 0.0],
        [0.026, 0.0],
        [0.034, 0.044],
        [0.0, 0.072],
      ];
  const m = sec.length;
  let totalSegs = 0;

  for (const arc of RING_ARCS) {
    const segs = high ? arc.segsHigh : arc.segsLow;
    totalSegs += segs;
    const rings: Vec3[][] = [];
    for (let i = 0; i <= segs; i++) {
      const theta = arc.t0 + ((arc.t1 - arc.t0) * i) / segs;
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      rings.push(
        sec.map(([dr, dy]) => [
          RING_CX + (RING_RADIUS + dr) * st,
          SLAB_TOP_Y + dy,
          RING_CZ + (RING_RADIUS + dr) * ct,
        ]),
      );
    }

    for (let i = 0; i < segs; i++) {
      const rA = rings[i]!;
      const rB = rings[i + 1]!;
      const thetaMid = arc.t0 + ((arc.t1 - arc.t0) * (i + 0.5)) / segs;
      const cMidX = RING_CX + RING_RADIUS * Math.sin(thetaMid);
      const cMidZ = RING_CZ + RING_RADIUS * Math.cos(thetaMid);
      const cMidY = SLAB_TOP_Y + 0.034;
      const isChip = (i === 1 && arc.id === 1) || (i === Math.floor(segs * 0.55));

      for (let k = 0; k < m; k++) {
        const kn = (k + 1) % m;
        const a = rA[k]!;
        const b = rB[k]!;
        const c = rB[kn]!;
        const d = rA[kn]!;
        const mx = (a[0] + b[0] + c[0] + d[0]) * 0.25 - cMidX;
        const my = (a[1] + b[1] + c[1] + d[1]) * 0.25 - cMidY;
        const mz = (a[2] + b[2] + c[2] + d[2]) * 0.25 - cMidZ;

        let hex: number;
        if (k === 0) hex = CHIP_PALETTE.LIME_DUST;
        else if (isChip && k === 2) hex = CHIP_PALETTE.BOLE;
        else if (isChip && k === 3) hex = CHIP_PALETTE.LIME_BRIGHT;
        else hex = CHIP_PALETTE.GOLD;

        sb.quad(a, b, c, d, hex, [mx, my, mz]);
      }
    }

    // Watertight fractured end caps oriented strictly along outward arc tangents
    // d(sin(t), cos(t))/dt = (cos(t), -sin(t))
    const startOut: Vec3 = [-Math.cos(arc.t0), 0, Math.sin(arc.t0)];
    const endOut: Vec3 = [Math.cos(arc.t1), 0, -Math.sin(arc.t1)];
    sb.polyCap(rings[0]!, arc.id === 0 ? CHIP_PALETTE.LIME_BRIGHT : CHIP_PALETTE.BOLE, startOut);
    sb.polyCap(rings[segs]!, arc.id === 0 ? CHIP_PALETTE.BOLE : CHIP_PALETTE.LIME_BRIGHT, endOut);
  }
  return totalSegs;
}

/** Family A: Watertight stepped two-tier plaster chunk with inner lime fracture rim. */
function addSteppedChunk(
  sb: SolidBuilder,
  cx: number,
  cz: number,
  surfaceY: number,
  radius: number,
  height: number,
  yaw: number,
  sides: number,
  seed: number,
): void {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const aspect = 0.72 + 0.56 * hash(seed + 1);
  const rx = radius * Math.sqrt(aspect);
  const rz = radius / Math.sqrt(aspect);
  const h1 = height * (0.46 + 0.16 * hash(seed + 2));
  const stepScale = 0.55 + 0.18 * hash(seed + 3);
  const offX = (hash(seed + 4) - 0.5) * radius * 0.18;
  const offZ = (hash(seed + 5) - 0.5) * radius * 0.18;
  const tiltX = (hash(seed + 6) - 0.5) * 0.14;
  const tiltZ = (hash(seed + 7) - 0.5) * 0.14;

  const bot: Vec3[] = [];
  const midOut: Vec3[] = [];
  const midIn: Vec3[] = [];
  const top: Vec3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + (hash(seed + 10 + i * 5.3) - 0.5) * 0.34;
    const rad = 0.76 + 0.34 * hash(seed + 20 + i * 7.1);
    const lx = Math.cos(a) * rx * rad;
    const lz = Math.sin(a) * rz * rad;
    const wx = cx + lx * cy - lz * sy;
    const wz = cz + lx * sy + lz * cy;
    bot.push([wx, surfaceY, wz]);
    const h1Local = h1 * (0.90 + 0.18 * hash(seed + 30 + i * 3.1));
    midOut.push([wx, surfaceY + h1Local, wz]);

    const ilx = lx * stepScale + offX;
    const ilz = lz * stepScale + offZ;
    const iwx = cx + ilx * cy - ilz * sy;
    const iwz = cz + ilx * sy + ilz * cy;
    midIn.push([iwx, surfaceY + h1Local, iwz]);

    const topY = Math.min(
      surfaceY + height,
      Math.max(surfaceY + h1Local + 0.008, surfaceY + height * 0.96 + ilx * tiltX + ilz * tiltZ),
    );
    top.push([iwx, topY, iwz]);
  }

  const backUp = hash(seed + 8) > 0.52;
  const outerCol = backUp ? CHIP_PALETTE.PLASTER_BACK : CHIP_PALETTE.LIME_DUST;
  const topCol = backUp ? CHIP_PALETTE.LIME_DUST : CHIP_PALETTE.PLASTER_BACK;
  const baseCol = CHIP_PALETTE.WOOD_DARK;

  sb.polyCap(bot, baseCol, [0, -1, 0]);
  sb.polyCap(top, topCol, [0, 1, 0]);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const mx1 = (bot[i]![0] + bot[j]![0] + midOut[i]![0] + midOut[j]![0]) * 0.25 - cx;
    const mz1 = (bot[i]![2] + bot[j]![2] + midOut[i]![2] + midOut[j]![2]) * 0.25 - cz;
    sb.quad(bot[i]!, bot[j]!, midOut[j]!, midOut[i]!, i % 2 === 0 ? CHIP_PALETTE.LIME_BRIGHT : outerCol, [mx1, 0.05, mz1]);
    // Stepped inner horizontal lime fracture ledge
    sb.quad(midOut[i]!, midOut[j]!, midIn[j]!, midIn[i]!, CHIP_PALETTE.LIME_BRIGHT, [0, 1, 0]);
    const mx2 = (midIn[i]![0] + midIn[j]![0] + top[i]![0] + top[j]![0]) * 0.25 - cx;
    const mz2 = (midIn[i]![2] + midIn[j]![2] + top[i]![2] + top[j]![2]) * 0.25 - cz;
    sb.quad(midIn[i]!, midIn[j]!, top[j]!, top[i]!, i % 3 === 0 ? CHIP_PALETTE.LIME_DUST : CHIP_PALETTE.LIME_BRIGHT, [mx2, 0.1, mz2]);
  }
}

/** Family B: Watertight thin oblique plaster shard / bevel-cut plate. */
function addObliqueShard(
  sb: SolidBuilder,
  cx: number,
  cz: number,
  surfaceY: number,
  radius: number,
  height: number,
  yaw: number,
  sides: number,
  seed: number,
): void {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const aspect = 1.38 + 0.85 * hash(seed + 1);
  const rx = radius * Math.sqrt(aspect) * 0.92;
  const rz = (radius / Math.sqrt(aspect)) * 0.92;
  const bevelScale = 0.72 + 0.18 * hash(seed + 2);
  const slopeDir = hash(seed + 3) * Math.PI * 2;
  const sdx = Math.cos(slopeDir);
  const sdz = Math.sin(slopeDir);

  const bot: Vec3[] = [];
  const top: Vec3[] = [];
  const midRing: Vec3[] = [];
  const hasBevel = true;

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + (hash(seed + 11 + i * 4.7) - 0.5) * 0.38;
    const rad = 0.78 + 0.32 * hash(seed + 19 + i * 6.3);
    const lx = Math.cos(a) * rx * rad;
    const lz = Math.sin(a) * rz * rad;
    const wx = cx + lx * cy - lz * sy;
    const wz = cz + lx * sy + lz * cy;
    bot.push([wx, surfaceY, wz]);

    const slope = ((lx * sdx + lz * sdz) / Math.max(0.01, radius)) * 0.34;
    const yMid = surfaceY + Math.max(0.008, height * (0.58 + slope * 0.5));
    midRing.push([wx, yMid, wz]);

    const blx = lx * bevelScale;
    const blz = lz * bevelScale;
    const bwx = cx + blx * cy - blz * sy;
    const bwz = cz + blx * sy + blz * cy;
    const yTop = Math.min(surfaceY + height, Math.max(surfaceY + 0.013, surfaceY + height * (0.94 + slope * 0.6)));
    top.push([bwx, yTop, bwz]);
  }

  const faceCol = hash(seed + 4) > 0.45 ? CHIP_PALETTE.LIME_DUST : CHIP_PALETTE.PLASTER_BACK;
  sb.polyCap(bot, CHIP_PALETTE.WOOD_DARK, [0, -1, 0]);
  sb.polyCap(top, faceCol, [0, 1, 0]);

  if (hasBevel) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const mx = (bot[i]![0] + bot[j]![0] + midRing[i]![0] + midRing[j]![0]) * 0.25 - cx;
      const mz = (bot[i]![2] + bot[j]![2] + midRing[i]![2] + midRing[j]![2]) * 0.25 - cz;
      sb.quad(bot[i]!, bot[j]!, midRing[j]!, midRing[i]!, CHIP_PALETTE.PLASTER_BACK, [mx, 0, mz]);
      sb.quad(midRing[i]!, midRing[j]!, top[j]!, top[i]!, CHIP_PALETTE.LIME_BRIGHT, [mx, 0.7, mz]);
    }
  }
}

/** Family C: Watertight split timber/lath sliver resting flat on `surfaceY`. */
function addTimberSliver(
  sb: SolidBuilder,
  cx: number,
  cz: number,
  surfaceY: number,
  halfLen: number,
  halfWid: number,
  height: number,
  yaw: number,
  high: boolean,
  seed: number,
): void {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const pt = (lx: number, ly: number, lz: number): Vec3 => [
    cx + lx * cy - lz * sy,
    surfaceY + ly,
    cz + lx * sy + lz * cy,
  ];
  const hasBole = hash(seed + 1) > 0.58;
  const hasLime = hash(seed + 2) > 0.45;
  const bodyHex = hash(seed + 3) > 0.5 ? CHIP_PALETTE.OAK : CHIP_PALETTE.WOOD_DARK;
  const topHex = hasBole ? CHIP_PALETTE.BOLE : hasLime ? CHIP_PALETTE.LIME_DUST : CHIP_PALETTE.OAK;

  if (!high) {
    // 4-sided beveled chisel-ended sliver (12 tris)
    const bot: Vec3[] = [
      pt(-halfLen, 0, -halfWid * 0.85),
      pt(halfLen, 0, -halfWid),
      pt(halfLen * 0.92, 0, halfWid * 0.88),
      pt(-halfLen * 0.88, 0, halfWid),
    ];
    const top: Vec3[] = [
      pt(-halfLen * 0.78, height * 0.88, -halfWid * 0.62),
      pt(halfLen * 0.82, height, -halfWid * 0.72),
      pt(halfLen * 0.74, height * 0.94, halfWid * 0.66),
      pt(-halfLen * 0.72, height * 0.82, halfWid * 0.74),
    ];
    sb.polyCap(bot, CHIP_PALETTE.WALNUT, [0, -1, 0]);
    sb.polyCap(top, topHex, [0, 1, 0]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const mx = (bot[i]![0] + bot[j]![0] + top[i]![0] + top[j]![0]) * 0.25 - cx;
      const mz = (bot[i]![2] + bot[j]![2] + top[i]![2] + top[j]![2]) * 0.25 - cz;
      sb.quad(bot[i]!, bot[j]!, top[j]!, top[i]!, i === 1 && hasLime ? CHIP_PALETTE.LIME_BRIGHT : bodyHex, [mx, 0.25, mz]);
    }
    return;
  }

  // High: 6-sided split plank with tapered splintered ends (20 tris)
  const bot: Vec3[] = [
    pt(-halfLen, 0, 0),
    pt(-halfLen * 0.58, 0, -halfWid),
    pt(halfLen * 0.56, 0, -halfWid * 0.92),
    pt(halfLen, 0, halfWid * 0.08),
    pt(halfLen * 0.52, 0, halfWid),
    pt(-halfLen * 0.55, 0, halfWid * 0.9),
  ];
  const top: Vec3[] = [
    pt(-halfLen * 0.84, height * 0.68, 0),
    pt(-halfLen * 0.46, height * 0.96, -halfWid * 0.72),
    pt(halfLen * 0.46, height, -halfWid * 0.68),
    pt(halfLen * 0.82, height * 0.72, halfWid * 0.05),
    pt(halfLen * 0.44, height * 0.92, halfWid * 0.72),
    pt(-halfLen * 0.44, height * 0.88, halfWid * 0.68),
  ];
  sb.polyCap(bot, CHIP_PALETTE.WALNUT, [0, -1, 0]);
  sb.polyCap(top, topHex, [0, 1, 0]);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const mx = (bot[i]![0] + bot[j]![0] + top[i]![0] + top[j]![0]) * 0.25 - cx;
    const mz = (bot[i]![2] + bot[j]![2] + top[i]![2] + top[j]![2]) * 0.25 - cz;
    const hex = i === 0 || i === 3 ? (hasLime ? CHIP_PALETTE.LIME_BRIGHT : CHIP_PALETTE.OAK) : i === 2 && hasBole ? CHIP_PALETTE.BOLE : bodyHex;
    sb.quad(bot[i]!, bot[j]!, top[j]!, top[i]!, hex, [mx, 0.2, mz]);
  }
}

/** 2D oriented bounding box with explicit local unit axes (ux,uz) and (vx,vz). */
interface OBB2D {
  readonly cx: number;
  readonly cz: number;
  readonly ux: number;
  readonly uz: number;
  readonly vx: number;
  readonly vz: number;
  readonly halfU: number;
  readonly halfV: number;
  readonly boundR: number;
}

function makeOBB(
  ox: number,
  oz: number,
  ux: number,
  uz: number,
  vx: number,
  vz: number,
  minU: number,
  maxU: number,
  halfV: number,
): OBB2D {
  const midU = (minU + maxU) * 0.5;
  const halfU = (maxU - minU) * 0.5;
  return {
    cx: ox + midU * ux,
    cz: oz + midU * uz,
    ux,
    uz,
    vx,
    vz,
    halfU,
    halfV,
    boundR: Math.hypot(halfU, halfV),
  };
}

function railOBB(spec: BeamSpec): OBB2D {
  const c = Math.cos(spec.ry);
  const s = Math.sin(spec.ry);
  const isBridge = spec.index === 7;
  const trim = RAIL_TRIM[spec.index];
  const minU = isBridge ? -0.569 : (trim ? trim[0] : -0.566);
  const maxU = isBridge ? 0.569 : (trim ? trim[1] : 0.566);
  const halfV = spec.isGold ? 0.056 : 0.054;
  // railWorld: wx = cx + lx*c + mz*s, wz = cz - lx*s + mz*c
  return makeOBB(spec.cx, spec.cz, c, -s, s, c, minU, maxU, halfV);
}

function yawOBB(cx: number, cz: number, yaw: number, halfU: number, halfV: number): OBB2D {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // chip transforms: wx = cx + lx*cy - lz*sy, wz = cz + lx*sy + lz*cy
  return makeOBB(cx, cz, cy, sy, -sy, cy, -halfU, halfU, halfV);
}

function fragmentHalfExtents(family: 'stepped' | 'oblique' | 'sliver', radius: number, seed: number): readonly [number, number] {
  if (family === 'stepped') {
    const aspect = 0.72 + 0.56 * hash(seed + 1);
    return [radius * Math.sqrt(aspect) * 1.11, (radius / Math.sqrt(aspect)) * 1.11];
  }
  if (family === 'oblique') {
    const aspect = 1.38 + 0.85 * hash(seed + 1);
    return [radius * Math.sqrt(aspect) * 0.92 * 1.11, (radius / Math.sqrt(aspect)) * 0.92 * 1.11];
  }
  const halfLen = Math.min(0.18, radius * 0.98);
  const halfWid = Math.max(0.018, halfLen * (0.20 + 0.12 * hash(seed + 8)));
  return [halfLen * 1.01, halfWid * 1.01];
}

function obbOverlap(a: OBB2D, b: OBB2D, pad: number): boolean {
  const dx = b.cx - a.cx;
  const dz = b.cz - a.cz;
  const maxD = a.boundR + b.boundR + pad;
  if (dx * dx + dz * dz > maxD * maxD) return false;

  // Test all 4 separating axes
  const axes: readonly (readonly [number, number])[] = [
    [a.ux, a.uz],
    [a.vx, a.vz],
    [b.ux, b.uz],
    [b.vx, b.vz],
  ];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = axes[i]!;
    const dist = Math.abs(dx * ax + dz * az);
    const projA = a.halfU * Math.abs(a.ux * ax + a.uz * az) + a.halfV * Math.abs(a.vx * ax + a.vz * az);
    const projB = b.halfU * Math.abs(b.ux * ax + b.uz * az) + b.halfV * Math.abs(b.vx * ax + b.vz * az);
    if (dist > projA + projB + pad) return false;
  }
  return true;
}

function pointToOBBDistSq(obb: OBB2D, px: number, pz: number): number {
  const dx = px - obb.cx;
  const dz = pz - obb.cz;
  const lu = dx * obb.ux + dz * obb.uz;
  const lv = dx * obb.vx + dz * obb.vz;
  const cu = Math.max(-obb.halfU, Math.min(obb.halfU, lu));
  const cv = Math.max(-obb.halfV, Math.min(obb.halfV, lv));
  const du = lu - cu;
  const dv = lv - cv;
  return du * du + dv * dv;
}

function angleInArc(theta: number, t0: number, t1: number, angPad: number): boolean {
  const span = t1 - t0;
  let rel = (theta - t0) % (Math.PI * 2);
  if (rel < -Math.PI) rel += Math.PI * 2;
  if (rel < 0) rel += Math.PI * 2;
  return rel <= span + angPad || rel >= Math.PI * 2 - angPad;
}

function pointHitsRingArc(px: number, pz: number, arc: RingArcSpec, pad: number): boolean {
  const dx = px - RING_CX;
  const dz = pz - RING_CZ;
  const d = Math.hypot(dx, dz);
  const tubePad = RING_TUBE_R + pad;
  if (Math.abs(d - RING_RADIUS) > tubePad) return false;
  const theta = Math.atan2(dx, dz);
  const angPad = Math.asin(Math.min(1, tubePad / Math.max(0.01, RING_RADIUS)));
  return angleInArc(theta, arc.t0, arc.t1, angPad);
}

function obbOverlapsAnyRingArc(obb: OBB2D, pad: number): boolean {
  const dc = Math.hypot(obb.cx - RING_CX, obb.cz - RING_CZ);
  const maxReach = RING_RADIUS + RING_TUBE_R + pad + obb.boundR;
  const minReach = Math.max(0, RING_RADIUS - RING_TUBE_R - pad - obb.boundR);
  if (dc > maxReach || dc < minReach) return false;

  const tubePad = RING_TUBE_R + pad;
  const tubePadSq = tubePad * tubePad;
  for (const arc of RING_ARCS) {
    // Check both arc endpoints against the OBB
    const p0x = RING_CX + RING_RADIUS * Math.sin(arc.t0);
    const p0z = RING_CZ + RING_RADIUS * Math.cos(arc.t0);
    if (pointToOBBDistSq(obb, p0x, p0z) <= tubePadSq) return true;
    const p1x = RING_CX + RING_RADIUS * Math.sin(arc.t1);
    const p1z = RING_CZ + RING_RADIUS * Math.cos(arc.t1);
    if (pointToOBBDistSq(obb, p1x, p1z) <= tubePadSq) return true;
    // Check OBB center
    if (pointHitsRingArc(obb.cx, obb.cz, arc, pad)) return true;
  }

  // Sample all 4 OBB edges densely (~1.5 cm step, well below 8.4 cm tube diameter)
  const c0x = obb.cx - obb.halfU * obb.ux - obb.halfV * obb.vx;
  const c0z = obb.cz - obb.halfU * obb.uz - obb.halfV * obb.vz;
  const c1x = obb.cx + obb.halfU * obb.ux - obb.halfV * obb.vx;
  const c1z = obb.cz + obb.halfU * obb.uz - obb.halfV * obb.vz;
  const c2x = obb.cx + obb.halfU * obb.ux + obb.halfV * obb.vx;
  const c2z = obb.cz + obb.halfU * obb.uz + obb.halfV * obb.vz;
  const c3x = obb.cx - obb.halfU * obb.ux + obb.halfV * obb.vx;
  const c3z = obb.cz - obb.halfU * obb.uz + obb.halfV * obb.vz;
  const edges: readonly (readonly [number, number, number, number])[] = [
    [c0x, c0z, c1x, c1z],
    [c1x, c1z, c2x, c2z],
    [c2x, c2z, c3x, c3z],
    [c3x, c3z, c0x, c0z],
  ];
  for (const [ax, az, bx, bz] of edges) {
    const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.015));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      for (const arc of RING_ARCS) {
        if (pointHitsRingArc(px, pz, arc, pad)) return true;
      }
    }
  }
  return false;
}

function obbHitsAny(obb: OBB2D, others: readonly OBB2D[], pad: number): boolean {
  for (let i = 0; i < others.length; i++) {
    if (obbOverlap(obb, others[i]!, pad)) return true;
  }
  return false;
}

function obbTouchesWalkableFloor(obb: OBB2D): boolean {
  const c0 = [obb.cx - obb.halfU * obb.ux - obb.halfV * obb.vx, obb.cz - obb.halfU * obb.uz - obb.halfV * obb.vz] as const;
  const c1 = [obb.cx + obb.halfU * obb.ux - obb.halfV * obb.vx, obb.cz + obb.halfU * obb.uz - obb.halfV * obb.vz] as const;
  const c2 = [obb.cx + obb.halfU * obb.ux + obb.halfV * obb.vx, obb.cz + obb.halfU * obb.uz + obb.halfV * obb.vz] as const;
  const c3 = [obb.cx - obb.halfU * obb.ux + obb.halfV * obb.vx, obb.cz - obb.halfU * obb.uz + obb.halfV * obb.vz] as const;
  const pts: readonly (readonly [number, number])[] = [
    [obb.cx, obb.cz],
    c0, c1, c2, c3,
    [(c0[0] + c1[0]) * 0.5, (c0[1] + c1[1]) * 0.5],
    [(c1[0] + c2[0]) * 0.5, (c1[1] + c2[1]) * 0.5],
    [(c2[0] + c3[0]) * 0.5, (c2[1] + c3[1]) * 0.5],
    [(c3[0] + c0[0]) * 0.5, (c3[1] + c0[1]) * 0.5],
  ];
  for (const [px, pz] of pts) {
    if (isFoyerWalkZone(px, pz) && !isBlockedByFoyerMask(px, pz)) return true;
  }
  return false;
}

/** Check if every point in a ring of radius `r` around `(x, z)` lies on the same support height. */
function isUniformSupport(x: number, z: number, r: number): number | null {
  const s0 = supportHeightAt(x, z);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    if (supportHeightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) !== s0) return null;
  }
  return s0;
}

function insideEnvelopeAndKeepouts(x: number, z: number, r: number): boolean {
  if (x - r < -7.58 || x + r > 2.18 || z - r < -2.18 || z + r > 2.08) return false;
  if (Math.hypot(x - TRACE_SLAB_0[0], z - TRACE_SLAB_0[2]) < TRACE_KEEPOUT_RADIUS + r) return false;
  if (isInsideBustPedestal(x, z, 0.06 + r)) return false;
  return true;
}

interface PlacedFlake {
  readonly cx: number;
  readonly cz: number;
  readonly halfLen: number;
  readonly halfWid: number;
  readonly height: number;
  readonly yaw: number;
  readonly seed: number;
  readonly obb: OBB2D;
}

/** Place one gilding flake beside its parent gilded rail or ring arc, strictly clear of all obstacles. */
function tryPlaceFlake(
  candidates: readonly (readonly [number, number, number])[],
  halfLen: number,
  halfWid: number,
  height: number,
  seed: number,
  obstacles: OBB2D[],
): PlacedFlake | null {
  const rCheck = Math.hypot(halfLen, halfWid) * 1.15;
  for (const [fx, fz, yaw] of candidates) {
    if (!insideEnvelopeAndKeepouts(fx, fz, rCheck)) continue;
    if (isUniformSupport(fx, fz, rCheck) !== SLAB_TOP_Y) continue;
    if (!isBlockedByFoyerMask(fx, fz)) continue;
    const obb = yawOBB(fx, fz, yaw, halfLen * 1.08, halfWid * 1.08);
    if (obbOverlapsAnyRingArc(obb, BODY_CLEAR_M)) continue;
    if (obbHitsAny(obb, obstacles, BODY_CLEAR_M)) continue;
    obstacles.push(obb);
    return { cx: fx, cz: fz, halfLen, halfWid, height, yaw, seed, obb };
  }
  return null;
}

function railFlakeSpec(spec: BeamSpec, f: number): { candidates: Array<readonly [number, number, number]>; halfLen: number; halfWid: number; height: number; seed: number } {
  const fSeed = spec.index * 97 + f * 31 + 17;
  const mirrorZ = spec.index % 2 === 0 ? -1 : 1;
  const baseLx = -0.32 + f * 0.31 + (hash(fSeed) - 0.5) * 0.09;
  const sideSign = f % 2 === 0 ? 1 : -1;
  const baseLz = (spec.index === 0 && f === 0 ? 0.088 : 0.082 + 0.018 * hash(fSeed + 1)) * sideSign;
  const halfLen = 0.028 + 0.020 * hash(fSeed + 2);
  const halfWid = 0.011 + 0.007 * hash(fSeed + 3);
  const height = 0.011 + 0.008 * hash(fSeed + 4);
  const yawBase = spec.ry + (hash(fSeed + 5) - 0.5) * 0.7;

  const candidates: Array<readonly [number, number, number]> = [];
  for (const dzOff of [0, 0.018, 0.036, -0.018]) {
    for (const dxOff of [0, -0.08, 0.08, -0.16, 0.16]) {
      const sgn = dzOff < 0 ? -sideSign : sideSign;
      const lx = Math.max(-0.46, Math.min(0.46, baseLx + dxOff));
      const lz = Math.abs(baseLz) + Math.abs(dzOff);
      const wp = railWorld(spec, lx, 0, lz * sgn, mirrorZ);
      candidates.push([wp[0], wp[2], yawBase]);
    }
  }
  return { candidates, halfLen, halfWid, height, seed: fSeed };
}

function ringFlakeSpec(f: number): { candidates: Array<readonly [number, number, number]>; halfLen: number; halfWid: number; height: number; seed: number } {
  const baseTheta = f === 0 ? 1.15 : 2.25;
  const seed = 900 + f * 17;
  const candidates: Array<readonly [number, number, number]> = [];
  for (const dt of [0, 0.12, -0.12, 0.24, -0.24]) {
    for (const dr of [0.064, 0.082, -0.064, 0.100]) {
      const th = baseTheta + dt;
      candidates.push([
        RING_CX + (RING_RADIUS + dr) * Math.sin(th),
        RING_CZ + (RING_RADIUS + dr) * Math.cos(th),
        th + 0.4,
      ]);
    }
  }
  return { candidates, halfLen: 0.024, halfWid: 0.014, height: 0.011, seed };
}

/** Place a range of fragments `[startIdx, endIdx)` deterministically clear of all obstacles. */
function placeFragmentRange(
  startIdx: number,
  endIdx: number,
  obstacles: OBB2D[],
  out: FragmentPlacement[],
): number {
  let skipped = 0;
  const goldenAngle = 2.399963229728653;

  for (let i = startIdx; i < endIdx; i++) {
    const x0 = -7.1 + 9 * foyerNoise(i);
    const z0 = 3.86 * (foyerNoise(i * 7) - 0.5);
    const wRaw = 0.07 + foyerNoise(i * 3) * 0.50;
    const hRaw = 0.03 + 0.25 * foyerNoise(i * 9);
    const pick = hash(i * 19.7 + 3.3);
    const family: 'stepped' | 'oblique' | 'sliver' = pick < 0.45 ? 'stepped' : pick < 0.80 ? 'oblique' : 'sliver';
    const yaw = hash(i * 23.1 + 5.7) * Math.PI * 2;
    const seed = i * 73.1 + 19.3;

    const baseRadius = family === 'sliver'
      ? Math.min(0.175, Math.max(0.080, wRaw * 0.37))
      : family === 'oblique'
        ? Math.min(0.140, Math.max(0.055, wRaw * 0.31))
        : Math.min(0.132, Math.max(0.052, wRaw * 0.29));

    const prefSurfaceY = supportHeightAt(x0, z0);

    const tryCandidate = (cx: number, cz: number, r: number, requireY: number | null): { surfaceY: number; obb: OBB2D } | null => {
      const rp = r * 1.48;
      if (!insideEnvelopeAndKeepouts(cx, cz, rp)) return null;
      const sy = isUniformSupport(cx, cz, rp);
      if (sy === null) return null;
      if (requireY !== null && sy !== requireY) return null;
      const [halfU, halfV] = fragmentHalfExtents(family, r, seed);
      const obb = yawOBB(cx, cz, yaw, halfU, halfV);
      if (obbOverlapsAnyRingArc(obb, BODY_CLEAR_M)) return null;
      if (obbHitsAny(obb, obstacles, BODY_CLEAR_M)) return null;
      return { surfaceY: sy, obb };
    };

    const searchPass = (r: number, requireY: number | null, maxSteps: number): { x: number; z: number; surfaceY: number; radius: number; obb: OBB2D } | null => {
      // Exact original spot first
      const exact = tryCandidate(x0, z0, r, requireY);
      if (exact) return { x: x0, z: z0, surfaceY: exact.surfaceY, radius: r, obb: exact.obb };

      // Slight inward steps toward nearest slab center if originally near a slab edge
      const slabBias = LANDED_SLABS.reduce((best, s) => {
        const d = Math.hypot(x0 - s.cx, z0 - s.cz);
        return d < best.d ? { d, s } : best;
      }, { d: Infinity, s: LANDED_SLABS[0]! }).s;
      for (let t = 1; t <= 4; t++) {
        const k = t * 0.08;
        const cx = x0 + (slabBias.cx - x0) * k;
        const cz = z0 + (slabBias.cz - z0) * k;
        const hit = tryCandidate(cx, cz, r, requireY);
        if (hit) return { x: cx, z: cz, surfaceY: hit.surfaceY, radius: r, obb: hit.obb };
      }

      // Deterministic local golden-angle spiral (keeps fragments tightly grouped near original area)
      const angle0 = i * 0.713;
      for (let s = 1; s <= maxSteps; s++) {
        const dist = 0.075 + Math.sqrt(s) * 0.095;
        const ang = angle0 + s * goldenAngle;
        const cx = x0 + Math.cos(ang) * dist;
        const cz = z0 + Math.sin(ang) * dist;
        const hit = tryCandidate(cx, cz, r, requireY);
        if (hit) return { x: cx, z: cz, surfaceY: hit.surfaceY, radius: r, obb: hit.obb };
      }
      return null;
    };

    const chosen =
      searchPass(baseRadius, prefSurfaceY, 120) ??
      searchPass(Math.max(0.048, baseRadius * 0.84), prefSurfaceY, 140) ??
      searchPass(Math.max(0.048, baseRadius * 0.84), null, 180) ??
      searchPass(Math.max(0.044, baseRadius * 0.68), null, 240);

    if (!chosen) {
      skipped++;
      continue;
    }

    obstacles.push(chosen.obb);
    const walkableLow = chosen.surfaceY < 0.01 && obbTouchesWalkableFloor(chosen.obb);

    let height: number;
    if (family === 'stepped') {
      height = 0.032 + Math.min(0.088, hRaw * 0.34);
    } else if (family === 'oblique') {
      height = 0.018 + Math.min(0.026, hRaw * 0.11);
    } else {
      height = 0.015 + Math.min(0.023, hRaw * 0.09);
    }

    const maxNonConeH = (chosen.radius * 2) / 1.95;
    height = Math.min(height, maxNonConeH);
    if (walkableLow) height = Math.min(height, 0.038);
    height = Math.max(0.014, height);

    out.push({
      index: i,
      x: chosen.x,
      z: chosen.z,
      surfaceY: chosen.surfaceY,
      family,
      radius: chosen.radius,
      height,
      yaw,
      walkableLow,
    });
  }

  return skipped;
}

/** Build the complete crossing-free watertight `rubble` BufferGeometry for High or Low quality.
 *  Shared sequence guarantees Low's 106 fragments and 6 primary flakes match High exactly. */
export function buildFoyerChips(quality: Quality): BuildResult {
  const high = quality === 'high';
  const sb = new SolidBuilder();
  const obstacles: OBB2D[] = [];

  // 1) Register all 15 rail OBBs
  for (const spec of RAIL_SPECS) obstacles.push(railOBB(spec));

  // 2) Place 6 shared primary gilding flakes (1 per gilded rail + 1 near ring)
  const flakes: PlacedFlake[] = [];
  for (const spec of RAIL_SPECS) {
    if (!spec.isGold) continue;
    const fs = railFlakeSpec(spec, 0);
    const placed = tryPlaceFlake(fs.candidates, fs.halfLen, fs.halfWid, fs.height, fs.seed, obstacles);
    if (placed) flakes.push(placed);
  }
  {
    const fs = ringFlakeSpec(0);
    const placed = tryPlaceFlake(fs.candidates, fs.halfLen, fs.halfWid, fs.height, fs.seed, obstacles);
    if (placed) flakes.push(placed);
  }

  // 3) Place 106 shared primary fragments (identical in BOTH High and Low!)
  const placements: FragmentPlacement[] = [];
  let skipped = placeFragmentRange(0, 106, obstacles, placements);

  // 4) High only: place secondary gilding flakes + fragments 106..215
  if (high) {
    for (const spec of RAIL_SPECS) {
      if (!spec.isGold) continue;
      for (const f of [1, 2]) {
        const fs = railFlakeSpec(spec, f);
        const placed = tryPlaceFlake(fs.candidates, fs.halfLen, fs.halfWid, fs.height, fs.seed, obstacles);
        if (placed) flakes.push(placed);
      }
    }
    {
      const fs = ringFlakeSpec(1);
      const placed = tryPlaceFlake(fs.candidates, fs.halfLen, fs.halfWid, fs.height, fs.seed, obstacles);
      if (placed) flakes.push(placed);
    }
    skipped += placeFragmentRange(106, 216, obstacles, placements);
  }

  // 5) Emit geometry in canonical order: rails -> ring arcs -> flakes -> fragments
  let corniceRails = 0;
  let timberRails = 0;
  for (const spec of RAIL_SPECS) {
    if (spec.isGold) {
      addCorniceRail(sb, spec, high);
      corniceRails++;
    } else {
      addTimberRail(sb, spec, high);
      timberRails++;
    }
  }

  const ringSegments = addRosetteRingArcs(sb, high);

  for (const fl of flakes) {
    addGildingFlake(sb, fl.cx, fl.cz, SLAB_TOP_Y, fl.halfLen, fl.halfWid, fl.height, fl.yaw, fl.seed);
  }

  let fragmentsStepped = 0;
  let fragmentsOblique = 0;
  let fragmentsSliver = 0;
  let fragmentsWalkableLow = 0;
  const polySides = high ? 5 : 4;
  for (const p of placements) {
    const seed = p.index * 73.1 + 19.3;
    if (p.walkableLow) fragmentsWalkableLow++;
    if (p.family === 'stepped') {
      addSteppedChunk(sb, p.x, p.z, p.surfaceY, p.radius, p.height, p.yaw, polySides, seed);
      fragmentsStepped++;
    } else if (p.family === 'oblique') {
      addObliqueShard(sb, p.x, p.z, p.surfaceY, p.radius, p.height, p.yaw, polySides, seed);
      fragmentsOblique++;
    } else {
      const halfLen = Math.min(0.18, p.radius * 0.98);
      const halfWid = Math.max(0.018, halfLen * (0.20 + 0.12 * hash(seed + 8)));
      addTimberSliver(sb, p.x, p.z, p.surfaceY, halfLen, halfWid, p.height, p.yaw, high, seed);
      fragmentsSliver++;
    }
  }

  return {
    geometry: sb.finish(),
    stats: {
      quality,
      corniceRails,
      timberRails,
      railSplinters: (corniceRails + timberRails) * 4,
      gildingFlakes: flakes.length,
      ringSegments,
      fragmentsTotal: placements.length,
      fragmentsStepped,
      fragmentsOblique,
      fragmentsSliver,
      fragmentsWalkableLow,
      fragmentsSkipped: skipped,
      placements,
    },
  };
}

export function buildFoyerChipsGeometry(quality: Quality): BufferGeometry {
  return buildFoyerChips(quality).geometry;
}

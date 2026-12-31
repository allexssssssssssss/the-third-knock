/** Pure deterministic geometry builders for A35 · Foyer ceiling breach & floor rubble contact.
 *  - Exact coordinates synchronized with `src/annex/foyer.ts` (`slab_0..3`, `cuts[0..32]`).
 *  - Artistic hypothesis only (`evidence: 'invented'`).
 *  - Exactly 2 merged BufferGeometries:
 *      1) `buildSolidRubbleGeometry(q)` — jagged 3-layer ceiling fracture collar, tapered wooden
 *         lath splinters, recessed charred attic cavity & broken rafters (open top to morning sky),
 *         and low-profile floor plaster crumbs / wood slivers around slab bases.
 *      2) `buildDepositGeometry(q)` — conformal subdivided floor mesh at y = 0.0025 for the
 *         procedural matte soot/ash + plaster-dust contact layer. */
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import type { Quality } from '../contracts';

export const FOYER_X = 18.2;
export const FOYER_Z = 2.9;
export const FOYER_H = 5.95;
export const COLLAPSE_THRESHOLD = 0.92;

/** Exact landed trace point for `foyer-slab` on Plan 10 (collapse = 1). */
export const TRACE_SLAB_0 = [-7.33136, 0.127, -0.5945] as const;
export const TRACE_KEEPOUT_RADIUS = 0.85;

/** Bust pedestal footprint on the north wall (`x = -7.8, z = -1.99`). */
export const BUST_PEDESTAL_BOUNDS = {
  minX: -8.26,
  maxX: -7.34,
  minZ: -2.42,
  maxZ: -1.56,
} as const;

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
  readonly halfW: number;
  readonly halfD: number;
  readonly dir: 1 | -1;
  readonly oz: number;
  readonly ox: number;
  readonly points: readonly CutSample[];
}

/** Exact copy of `noise(i)` in `src/annex/kit.ts`. */
export function foyerNoise(i: number): number {
  const v = Math.sin(i * 12.9898 + 23) * 43758.5453;
  return v - Math.floor(v);
}

/** Deterministic PRNG strictly from integer seed. */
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
    const pts: CutSample[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 8 * j; i <= 8 * j + 8; i++) {
      const c = OPENING_CUTS[i]!;
      const x = c.x * sx + ox;
      const l = c.l * sz + oz;
      const r = c.r * sz + oz;
      pts.push(Object.freeze({ x, l, r }));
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
      halfW: (maxX - minX) * 0.5,
      halfD: (maxZ - minZ) * 0.5,
      dir,
      oz,
      ox,
      points: Object.freeze(pts),
    });
  }),
);

export function isFoyerRubbleActive(cold: boolean, collapse: number): boolean {
  return cold === true && Number.isFinite(collapse) && collapse >= COLLAPSE_THRESHOLD;
}

export function clampSoot(soot: number): number {
  return Number.isFinite(soot) ? Math.max(0, Math.min(1, soot)) : 0;
}

/** Exact point-in-landed-slab test (matches `src/annex/foyer.ts` slab projection). */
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

export function isInsideBustPedestal(x: number, z: number, pad = 0): boolean {
  const b = BUST_PEDESTAL_BOUNDS;
  return x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad;
}

/** Sample `OPENING_CUTS` continuously at `u ∈ [0, 32]`. */
function sampleCut(u: number): CutSample {
  const c = Math.max(0, Math.min(32, u));
  const i = Math.min(31, Math.floor(c));
  const f = c - i;
  const a = OPENING_CUTS[i]!;
  const b = OPENING_CUTS[i + 1]!;
  return {
    x: a.x + (b.x - a.x) * f,
    l: a.l + (b.l - a.l) * f,
    r: a.r + (b.r - a.r) * f,
  };
}

class MeshBuilder {
  pos: number[] = [];
  norm: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  private tmpC = new Color();
  private e1 = new Vector3();
  private e2 = new Vector3();
  private n = new Vector3();

  private pushVert(x: number, y: number, z: number, nx: number, ny: number, nz: number, hex: number, shade = 1, u = 0, v = 0): number {
    this.tmpC.setHex(hex);
    this.pos.push(x, y, z);
    this.norm.push(nx, ny, nz);
    this.col.push(this.tmpC.r * shade, this.tmpC.g * shade, this.tmpC.b * shade);
    this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }

  /** Flat-shaded triangle with exact outward normal computed from winding. */
  tri(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    hex: number,
    shade = 1,
  ) {
    this.e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    this.n.crossVectors(this.e1, this.e2);
    const len = this.n.length();
    if (len < 1e-7) return;
    this.n.divideScalar(len);
    const i0 = this.pushVert(a[0], a[1], a[2], this.n.x, this.n.y, this.n.z, hex, shade, 0, 0);
    const i1 = this.pushVert(b[0], b[1], b[2], this.n.x, this.n.y, this.n.z, hex, shade, 1, 0);
    const i2 = this.pushVert(c[0], c[1], c[2], this.n.x, this.n.y, this.n.z, hex, shade, 0.5, 1);
    this.idx.push(i0, i1, i2);
  }

  /** Flat-shaded quad; if `hintNormal` is given, auto-orients winding to match it. */
  quad(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    d: readonly [number, number, number],
    hex: number,
    shade = 1,
    hintNormal?: readonly [number, number, number],
  ) {
    this.e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    this.n.crossVectors(this.e1, this.e2);
    const len = this.n.length();
    if (len < 1e-7) return;
    this.n.divideScalar(len);
    let p0 = a;
    let p1 = b;
    let p2 = c;
    let p3 = d;
    if (hintNormal) {
      const dot = this.n.x * hintNormal[0] + this.n.y * hintNormal[1] + this.n.z * hintNormal[2];
      if (dot < 0) {
        p1 = d;
        p3 = b;
        this.n.negate();
      }
    }
    const i0 = this.pushVert(p0[0], p0[1], p0[2], this.n.x, this.n.y, this.n.z, hex, shade, 0, 0);
    const i1 = this.pushVert(p1[0], p1[1], p1[2], this.n.x, this.n.y, this.n.z, hex, shade, 1, 0);
    const i2 = this.pushVert(p2[0], p2[1], p2[2], this.n.x, this.n.y, this.n.z, hex, shade, 1, 1);
    const i3 = this.pushVert(p3[0], p3[1], p3[2], this.n.x, this.n.y, this.n.z, hex, shade, 0, 1);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  /** Tapered 4-sided splinter wedge from base `origin` along unit direction `dir`. */
  splinter(
    origin: readonly [number, number, number],
    dir: readonly [number, number, number],
    length: number,
    baseHalfW: number,
    baseHalfH: number,
    hexBase: number,
    hexTip: number,
    roll: number,
  ) {
    const d = new Vector3(dir[0], dir[1], dir[2]).normalize();
    const ref = Math.abs(d.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const right = new Vector3().crossVectors(ref, d).normalize();
    const up = new Vector3().crossVectors(d, right).normalize();
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const r = right.clone().multiplyScalar(cr).addScaledVector(up, sr);
    const u = up.clone().multiplyScalar(cr).addScaledVector(right, -sr);

    const o = new Vector3(...origin);
    const b0 = o.clone().addScaledVector(r, -baseHalfW).addScaledVector(u, -baseHalfH).toArray() as [number, number, number];
    const b1 = o.clone().addScaledVector(r, baseHalfW).addScaledVector(u, -baseHalfH).toArray() as [number, number, number];
    const b2 = o.clone().addScaledVector(r, baseHalfW).addScaledVector(u, baseHalfH).toArray() as [number, number, number];
    const b3 = o.clone().addScaledVector(r, -baseHalfW).addScaledVector(u, baseHalfH).toArray() as [number, number, number];
    const tip = o.clone().addScaledVector(d, length).toArray() as [number, number, number];

    this.tri(b0, b1, tip, hexTip, 0.92);
    this.tri(b1, b2, tip, hexBase, 1.04);
    this.tri(b2, b3, tip, hexBase, 0.78);
    this.tri(b3, b0, tip, hexTip, 0.86);
  }

  /** Axis-aligned or oriented 6-face rectangular beam (no bottom face if `skipBottom`). */
  beam(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    halfW: number,
    halfH: number,
    hexTop: number,
    hexSide: number,
    hexEnd = hexSide,
  ) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    if (len < 1e-4) return;
    d.divideScalar(len);
    const ref = Math.abs(d.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const r = new Vector3().crossVectors(ref, d).normalize();
    const u = new Vector3().crossVectors(d, r).normalize();
    const va = new Vector3(...a);
    const vb = new Vector3(...b);
    const pt = (v: Vector3, sr: number, su: number): [number, number, number] => [
      v.x + r.x * sr * halfW + u.x * su * halfH,
      v.y + r.y * sr * halfW + u.y * su * halfH,
      v.z + r.z * sr * halfW + u.z * su * halfH,
    ];
    const a0 = pt(va, -1, -1), a1 = pt(va, 1, -1), a2 = pt(va, 1, 1), a3 = pt(va, -1, 1);
    const b0 = pt(vb, -1, -1), b1 = pt(vb, 1, -1), b2 = pt(vb, 1, 1), b3 = pt(vb, -1, 1);
    const negD: [number, number, number] = [-d.x, -d.y, -d.z];
    const posD: [number, number, number] = [d.x, d.y, d.z];
    const posR: [number, number, number] = [r.x, r.y, r.z];
    const negR: [number, number, number] = [-r.x, -r.y, -r.z];
    const posU: [number, number, number] = [u.x, u.y, u.z];
    const negU: [number, number, number] = [-u.x, -u.y, -u.z];

    this.quad(a0, a1, b1, b0, hexSide, 0.72, negU);
    this.quad(a2, a3, b3, b2, hexTop, 1.0, posU);
    this.quad(a1, a2, b2, b1, hexSide, 0.94, posR);
    this.quad(a3, a0, b0, b3, hexSide, 0.86, negR);
    this.quad(a0, a3, a2, a1, hexEnd, 0.9, negD);
    this.quad(b0, b1, b2, b3, hexEnd, 0.95, posD);
  }

  /** Flat irregular polygon chip resting directly on `y = 0` (`maxH ∈ [0.008, 0.030]`). */
  chip(
    cx: number,
    cz: number,
    radiusX: number,
    radiusZ: number,
    height: number,
    yaw: number,
    sides: number,
    seed: number,
    hexTop: number,
    hexSide: number,
  ) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const bot: [number, number, number][] = [];
    const top: [number, number, number][] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + (hash(seed + i * 7.1) - 0.5) * 0.45;
      const rad = 0.68 + 0.46 * hash(seed + i * 13.3);
      const lx = Math.cos(a) * radiusX * rad;
      const lz = Math.sin(a) * radiusZ * rad;
      const wx = cx + lx * cy - lz * sy;
      const wz = cz + lx * sy + lz * cy;
      bot.push([wx, 0.0, wz]);
      const tScale = 0.62 + 0.26 * hash(seed + i * 5.7);
      const tx = cx + (lx * cy - lz * sy) * tScale;
      const tz = cz + (lx * sy + lz * cy) * tScale;
      const ty = height * (0.72 + 0.34 * hash(seed + i * 19.1));
      top.push([tx, ty, tz]);
    }
    const centerTop: [number, number, number] = [cx, height * 1.04, cz];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.quad(bot[i]!, bot[j]!, top[j]!, top[i]!, hexSide, 0.78 + 0.2 * hash(seed + i));
      this.tri(top[i]!, top[j]!, centerTop, hexTop, 0.92 + 0.14 * hash(seed + i * 3));
    }
  }

  finish(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.norm, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

interface RimPoint {
  x: number;
  zInner: number;
  zOuter: number;
  yLip: number;
  yMid: number;
  yTop: number;
}

/** 1) Build single merged solid geometry (Draw Call 1).
 *  Target budget: <= 5,500 tris High, <= 2,750 tris Low. */
export function buildSolidRubbleGeometry(quality: Quality): BufferGeometry {
  const high = quality === 'high';
  const mb = new MeshBuilder();

  // Pass 2 palette: cool charcoal/ash synced to burnt foyer ceiling + desaturated pine/lime plaster
  const PLASTER_SNAP = 0xc2b9aa; // freshly broken dusty lime plaster core (not chalky white)
  const PLASTER_SNAP_DIM = 0x8e867a; // shadowed fractured plaster facet
  const PLASTER_SOOT = 0x2c2b2c; // cool soot-charred underside matching foyer ceiling
  const PLASTER_DEEP = 0x222021; // recessed dark mortar/char ledge
  const LATH_RAW = 0x7c6a53; // weathered split pine/oak (desaturated, no bright orange)
  const LATH_SCORCH = 0x3a322d; // cool heat-darkened wood
  const CHAR = 0x181718; // blackened attic char

  const subSteps = high ? 3 : 2;
  const totalSamples = 32 * subSteps;

  // ── A. Jagged 3-layer ceiling fracture collar along North (l) and South (r) edges ──
  const buildSideCollar = (side: -1 | 1) => {
    const pts: RimPoint[] = [];
    for (let s = 0; s <= totalSamples; s++) {
      const u = s / subSteps;
      const cut = sampleCut(u);
      const baseZ = side < 0 ? cut.l : cut.r;
      const endFade = Math.sin((Math.PI * s) / totalSamples);
      // Push ragged fracture lip slightly inward (-side) so it swallows the rectilinear cut
      const jagged = (hash(s * 3.7 + (side < 0 ? 11 : 107)) - 0.34) * 0.28 * (0.35 + 0.65 * endFade);
      const micro = Math.sin(s * 2.3 + side) * 0.065;
      const zInner = baseZ - side * (0.06 + Math.max(-0.06, jagged + micro));
      const zOuter = baseZ + side * (0.28 + 0.16 * hash(s * 5.1 + (side < 0 ? 23 : 211)));
      const yLip = FOYER_H - 0.022 - 0.05 * hash(s * 7.3 + (side < 0 ? 31 : 307));
      const yMid = FOYER_H + 0.115 + 0.045 * hash(s * 9.7 + (side < 0 ? 41 : 401));
      const yTop = FOYER_H + 0.27 + 0.055 * hash(s * 11.3 + (side < 0 ? 53 : 503));
      pts.push({ x: cut.x, zInner, zOuter, yLip, yMid, yTop });
    }

    for (let s = 0; s < totalSamples; s++) {
      const a = pts[s]!;
      const b = pts[s + 1]!;
      const inwardN: [number, number, number] = [0, -0.18, -side];
      const downN: [number, number, number] = [0, -1, 0];

      // Layer 1: torn underside lip (slightly below H = 5.95 to mask crisp straight seam)
      mb.quad(
        [a.x, a.yLip, a.zOuter],
        [b.x, b.yLip, b.zOuter],
        [b.x, a.yLip * 0.5 + b.yLip * 0.5 - 0.008, b.zInner],
        [a.x, a.yLip - 0.008, a.zInner],
        PLASTER_SOOT,
        0.82 + 0.18 * hash(s * 2.1 + side),
        downN,
      );

      // Layer 2: dusty lime plaster fracture thickness (varied light/shadow facets)
      mb.quad(
        [a.x, a.yLip - 0.008, a.zInner],
        [b.x, b.yLip - 0.008, b.zInner],
        [b.x, b.yMid, b.zInner + side * 0.055],
        [a.x, a.yMid, a.zInner + side * 0.055],
        hash(s * 5.9 + side * 17) > 0.42 ? PLASTER_SNAP : PLASTER_SNAP_DIM,
        0.72 + 0.26 * hash(s * 4.3 + side * 9),
        inwardN,
      );

      // Layer 3: recessed cool scorched mortar/lath upper ledge transitioning into attic void
      mb.quad(
        [a.x, a.yMid, a.zInner + side * 0.055],
        [b.x, b.yMid, b.zInner + side * 0.055],
        [b.x, b.yTop, b.zOuter + side * 0.1],
        [a.x, a.yTop, a.zOuter + side * 0.1],
        PLASTER_DEEP,
        0.78 + 0.22 * hash(s * 6.7 + side * 13),
        inwardN,
      );
    }
  };
  buildSideCollar(-1);
  buildSideCollar(1);

  // ── B. Jagged end-cap fracture tabs at West (x = -7.8) and East (x = +2.6) ends ──
  const buildEndCollar = (endX: number, dirX: -1 | 1) => {
    const cut = endX < -2 ? OPENING_CUTS[0]! : OPENING_CUTS[32]!;
    const segs = high ? 12 : 8;
    const pts: Array<{ z: number; xIn: number; xOut: number; yLip: number; yMid: number; yTop: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const z = cut.l + (cut.r - cut.l) * f;
      const midBoost = Math.sin(Math.PI * f);
      const tear = (0.08 + 0.28 * hash(i * 13.7 + endX * 5)) * (0.3 + 0.7 * midBoost);
      const xIn = endX - dirX * tear;
      const xOut = endX + dirX * 0.28;
      pts.push({
        z,
        xIn,
        xOut,
        yLip: FOYER_H - 0.028 - 0.05 * hash(i * 5.3 + endX),
        yMid: FOYER_H + 0.12 + 0.04 * hash(i * 7.9 + endX),
        yTop: FOYER_H + 0.29 + 0.05 * hash(i * 3.1 + endX),
      });
    }
    for (let i = 0; i < segs; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const inwardN: [number, number, number] = [-dirX, -0.15, 0];
      mb.quad(
        [a.xOut, a.yLip, a.z],
        [b.xOut, b.yLip, b.z],
        [b.xIn, b.yLip - 0.01, b.z],
        [a.xIn, a.yLip - 0.01, a.z],
        PLASTER_SOOT,
        0.84,
        [0, -1, 0],
      );
      mb.quad(
        [a.xIn, a.yLip - 0.01, a.z],
        [b.xIn, b.yLip - 0.01, b.z],
        [b.xIn + dirX * 0.055, b.yMid, b.z],
        [a.xIn + dirX * 0.055, a.yMid, a.z],
        hash(i * 9.3 + endX) > 0.45 ? PLASTER_SNAP : PLASTER_SNAP_DIM,
        0.74 + 0.22 * hash(i * 8.1 + endX),
        inwardN,
      );
      mb.quad(
        [a.xIn + dirX * 0.055, a.yMid, a.z],
        [b.xIn + dirX * 0.055, b.yMid, b.z],
        [b.xOut + dirX * 0.1, b.yTop, b.z],
        [a.xOut + dirX * 0.1, a.yTop, a.z],
        PLASTER_DEEP,
        0.8,
        inwardN,
      );
    }
  };
  buildEndCollar(-7.8, -1);
  buildEndCollar(2.6, 1);

  // ── C. Splintered wooden laths & snapped joist stubs jutting into the opening ──
  const splintersPerSide = high ? 48 : 24;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < splintersPerSide; i++) {
      const seed = i * 19.3 + (side < 0 ? 7 : 313);
      const u = 0.5 + ((i + 0.12 + 0.76 * hash(seed)) / splintersPerSide) * 31.0;
      const cut = sampleCut(u);
      const zRoot = (side < 0 ? cut.l : cut.r) + side * (0.08 + 0.08 * hash(seed + 1));
      const yRoot = FOYER_H + 0.03 + 0.17 * hash(seed + 2);
      const len = 0.36 + 0.68 * hash(seed + 3);
      const pitchDown = -0.05 - 0.29 * hash(seed + 4);
      const yawSplay = (hash(seed + 5) - 0.5) * 0.72;
      const dirX = Math.sin(yawSplay);
      const dirZ = -side * Math.cos(yawSplay);
      const dirY = Math.sin(pitchDown);
      const baseW = 0.022 + 0.038 * hash(seed + 6);
      const baseH = 0.011 + 0.02 * hash(seed + 7);
      const hexBase = hash(seed + 8) > 0.4 ? LATH_SCORCH : CHAR;
      const tipPick = hash(seed + 9);
      const hexTip = tipPick > 0.5 ? LATH_RAW : tipPick > 0.2 ? PLASTER_SNAP_DIM : LATH_SCORCH;
      mb.splinter(
        [cut.x, yRoot, zRoot],
        [dirX, dirY, dirZ],
        len,
        baseW,
        baseH,
        hexBase,
        hexTip,
        (hash(seed + 10) - 0.5) * 0.95,
      );
    }
  }

  // Extra jagged splinters along West and East ends
  const endSplinters = high ? 10 : 6;
  for (const [endX, dirX] of [
    [-7.8, -1],
    [2.6, 1],
  ] as const) {
    const cut = endX < -2 ? OPENING_CUTS[0]! : OPENING_CUTS[32]!;
    for (let i = 0; i < endSplinters; i++) {
      const seed = i * 29.1 + endX * 11;
      const f = 0.12 + 0.76 * ((i + 0.5 * hash(seed)) / endSplinters);
      const z = cut.l + (cut.r - cut.l) * f;
      const len = 0.32 + 0.48 * hash(seed + 2);
      const pitch = -0.09 - 0.25 * hash(seed + 3);
      const splay = (hash(seed + 4) - 0.5) * 0.55;
      mb.splinter(
        [endX + dirX * 0.06, FOYER_H + 0.05 + 0.14 * hash(seed + 1), z],
        [-dirX * Math.cos(splay), Math.sin(pitch), Math.sin(splay)],
        len,
        0.028 + 0.028 * hash(seed + 5),
        0.014 + 0.016 * hash(seed + 6),
        LATH_SCORCH,
        LATH_RAW,
        (hash(seed + 7) - 0.5) * 0.6,
      );
    }
  }

  // Fractured diagonal-snap joist stubs lining up with `foyer.ts` beams (-7.8, -4.25, 1.13, 2.6)
  const joists = [-7.1, -4.25, -1.65, 1.13];
  for (const [ji, jx] of joists.entries()) {
    const u = ((jx + 7.8) / 10.4) * 32;
    const cut = sampleCut(u);
    for (const side of [-1, 1] as const) {
      const zWall = side < 0 ? Math.min(cut.l - 0.18, -2.55) : Math.max(cut.r + 0.18, 2.55);
      const zBreak = (side < 0 ? cut.l : cut.r) - side * (0.22 + 0.28 * hash(ji * 13 + side * 7));
      const yBeam = FOYER_H + 0.33;
      mb.beam(
        [jx, yBeam, zWall],
        [jx + (hash(ji * 7 + side) - 0.5) * 0.09, yBeam - 0.05 - 0.08 * hash(ji * 17 + side), zBreak],
        0.088,
        0.125,
        CHAR,
        LATH_SCORCH,
        LATH_RAW,
      );
      // Multi-pronged jagged splinter cap to hide blunt squared joist end
      for (let sp = -1; sp <= 1; sp++) {
        mb.splinter(
          [jx + sp * 0.042, yBeam - 0.06 + sp * 0.02, zBreak],
          [(hash(ji * 23 + side + sp * 5) - 0.5) * 0.32, -0.14 - 0.1 * Math.abs(sp), -side],
          0.22 + 0.28 * hash(ji * 31 + side + sp * 9),
          0.036,
          0.028,
          LATH_SCORCH,
          sp === 0 ? LATH_RAW : PLASTER_SNAP_DIM,
          sp * 0.35,
        );
      }
    }
  }

  // ── D. Recessed charred attic cavity & broken roof framing (open top to morning sky) ──
  const yCavBot = FOYER_H + 0.24;
  const yCavTop = 7.42;
  const xMinB = -8.25;
  const xMaxB = 3.25;
  const zMinB = -2.68;
  const zMaxB = 2.68;
  const xMinT = -7.05;
  const xMaxT = 1.95;
  const zMinT = -1.52;
  const zMaxT = 1.52;

  // Four sloped inward-facing charred attic cavity walls (top stays OPEN to sky!)
  mb.quad([xMinB, yCavBot, zMinB], [xMaxB, yCavBot, zMinB], [xMaxT, yCavTop, zMinT], [xMinT, yCavTop, zMinT], CHAR, 0.88, [0, -0.35, 1]);
  mb.quad([xMaxB, yCavBot, zMaxB], [xMinB, yCavBot, zMaxB], [xMinT, yCavTop, zMaxT], [xMaxT, yCavTop, zMaxT], CHAR, 0.82, [0, -0.35, -1]);
  mb.quad([xMinB, yCavBot, zMaxB], [xMinB, yCavBot, zMinB], [xMinT, yCavTop, zMinT], [xMinT, yCavTop, zMaxT], CHAR, 0.92, [1, -0.35, 0]);
  mb.quad([xMaxB, yCavBot, zMinB], [xMaxB, yCavBot, zMaxB], [xMaxT, yCavTop, zMaxT], [xMaxT, yCavTop, zMinT], CHAR, 0.78, [-1, -0.35, 0]);

  // Ragged roof-sheathing eaves around the sky opening (silhouette framing from below)
  const eaveSegs = high ? 12 : 8;
  for (const side of [-1, 1] as const) {
    const zEdge = side < 0 ? zMinT : zMaxT;
    for (let i = 0; i < eaveSegs; i++) {
      const x0 = xMinT + ((xMaxT - xMinT) * i) / eaveSegs;
      const x1 = xMinT + ((xMaxT - xMinT) * (i + 1)) / eaveSegs;
      const j0 = (0.05 + 0.34 * hash(i * 17.3 + side * 41));
      const j1 = (0.05 + 0.34 * hash((i + 1) * 17.3 + side * 41));
      mb.quad(
        [x0, yCavTop - 0.02, zEdge],
        [x1, yCavTop - 0.02, zEdge],
        [x1, yCavTop - 0.07, zEdge - side * j1],
        [x0, yCavTop - 0.07, zEdge - side * j0],
        CHAR,
        0.72,
        [0, -1, 0],
      );
    }
  }

  // Charred overhead pitched roof rafters crossing the cavity (jagged splintered break ends)
  const rafterXs = high ? [-6.35, -4.85, -3.15, -1.55, 0.05, 1.35] : [-5.8, -3.5, -1.2, 0.9];
  for (const [ri, rx] of rafterXs.entries()) {
    const intact = ri === 1 || ri === rafterXs.length - 1;
    if (intact) {
      mb.beam([rx, 7.12, zMinT - 0.35], [rx + 0.03, 7.56, 0.0], 0.072, 0.105, CHAR, LATH_SCORCH, CHAR);
      mb.beam([rx + 0.03, 7.56, 0.0], [rx, 7.12, zMaxT + 0.35], 0.072, 0.105, CHAR, LATH_SCORCH, CHAR);
    } else {
      // Snapped opposing rafters with tapered splinter tips silhouetted against morning sky
      const gapL = 0.24 + 0.56 * hash(ri * 23 + 3);
      const gapR = 0.24 + 0.56 * hash(ri * 23 + 9);
      const yEndL = 7.36 - 0.16 * hash(ri);
      const yEndR = 7.34 - 0.18 * hash(ri + 5);
      const xSkewL = rx + (hash(ri * 11) - 0.5) * 0.18;
      const xSkewR = rx + (hash(ri * 19) - 0.5) * 0.18;
      mb.beam([rx, 7.04, zMinT - 0.45], [xSkewL, yEndL, -gapL], 0.074, 0.105, CHAR, LATH_SCORCH, CHAR);
      mb.beam([rx, 7.04, zMaxT + 0.45], [xSkewR, yEndR, gapR], 0.074, 0.105, CHAR, LATH_SCORCH, CHAR);
      mb.splinter([xSkewL, yEndL, -gapL], [(hash(ri * 3) - 0.5) * 0.24, -0.22, 1], 0.34, 0.056, 0.052, CHAR, LATH_RAW, 0.25);
      mb.splinter([xSkewR, yEndR, gapR], [(hash(ri * 7) - 0.5) * 0.24, -0.20, -1], 0.36, 0.056, 0.052, CHAR, LATH_RAW, -0.2);
    }
  }

  // Broken sagging purlin stubs (irregular, not ruler-straight ladder bars)
  mb.beam([xMinT - 0.25, 7.24, -0.86], [-3.75, 7.06, -0.70], 0.058, 0.075, CHAR, LATH_SCORCH, CHAR);
  mb.splinter([-3.75, 7.06, -0.70], [1, -0.26, 0.18], 0.42, 0.048, 0.044, CHAR, LATH_RAW, 0.18);
  mb.beam([-0.85, 7.12, 0.72], [xMaxT + 0.22, 7.25, 0.88], 0.058, 0.075, CHAR, LATH_SCORCH, CHAR);
  mb.splinter([-0.85, 7.12, 0.72], [-1, -0.22, -0.15], 0.38, 0.048, 0.044, CHAR, LATH_RAW, -0.22);

  // ── E. Low-profile floor plaster crumbs & split wood slivers seated on y = 0 ──
  const targetChips = high ? 112 : 54;
  let placed = 0;
  let attempt = 0;
  while (placed < targetChips && attempt < targetChips * 16) {
    attempt++;
    const seed = attempt * 37.9 + 5.1;
    // Scatter preferentially near the perimeter of the 4 landed slabs
    const slabIdx = Math.floor(hash(seed) * 4);
    const s = LANDED_SLABS[slabIdx]!;
    const sidePick = hash(seed + 1);
    let x: number;
    let z: number;
    if (sidePick < 0.28) {
      // Entry-side apron (West of slab_0 or between slabs) — key sightline from entrance
      x = slabIdx === 0 ? s.minX - 0.08 - 0.72 * hash(seed + 2) : s.minX - 0.12 + 0.34 * hash(seed + 2);
      z = s.minZ - 0.25 + (s.maxZ - s.minZ + 0.5) * hash(seed + 3);
    } else if (sidePick < 0.64) {
      // North perimeter edge
      x = s.minX - 0.22 + (s.maxX - s.minX + 0.44) * hash(seed + 2);
      z = s.minZ - 0.07 - 0.58 * hash(seed + 3);
    } else if (sidePick < 0.94) {
      // South perimeter edge
      x = s.minX - 0.22 + (s.maxX - s.minX + 0.44) * hash(seed + 2);
      z = s.maxZ + 0.07 + 0.58 * hash(seed + 3);
    } else {
      // East tail edge past slab_3
      x = LANDED_SLABS[3]!.maxX + 0.08 + 0.55 * hash(seed + 2);
      z = -1.25 + 2.5 * hash(seed + 3);
    }

    const isWood = hash(seed + 4) > 0.72;
    const rx = isWood ? 0.075 + 0.11 * hash(seed + 5) : 0.032 + 0.068 * hash(seed + 5);
    const rz = isWood ? 0.015 + 0.02 * hash(seed + 6) : 0.028 + 0.056 * hash(seed + 6);
    const h = isWood ? 0.01 + 0.015 * hash(seed + 7) : 0.009 + 0.019 * hash(seed + 7);
    const maxR = Math.max(rx, rz) * 1.15;

    // Strict bounds & keep-outs including outer chip radius so no vertex protrudes
    if (x - maxR < -8.65 || x + maxR > 3.05 || z - maxR < -2.36 || z + maxR > 2.22) continue;
    if (isInsideLandedSlab(x, z, 0.04 + maxR)) continue;
    if (isInsideBustPedestal(x, z, 0.08 + maxR)) continue;
    const dTrace = Math.hypot(x - TRACE_SLAB_0[0], z - TRACE_SLAB_0[2]);
    if (dTrace <= TRACE_KEEPOUT_RADIUS + maxR) continue;

    const yaw = hash(seed + 8) * Math.PI * 2;
    const hexTop = isWood
      ? hash(seed + 9) > 0.4 ? LATH_SCORCH : LATH_RAW
      : hash(seed + 9) > 0.45 ? 0xd2c8b6 : 0xb3a896;
    const hexSide = isWood ? CHAR : 0x70655b;
    mb.chip(x, z, rx, rz, h, yaw, high ? (isWood ? 4 : 5) : 4, seed + 10, hexTop, hexSide);
    placed++;
  }

  return mb.finish();
}

/** 2) Build conformal subdivided floor plane at y = 0.0025 (Draw Call 2).
 *  High: 16x8 = 256 tris, Low: 10x6 = 120 tris. */
export function buildDepositGeometry(quality: Quality): BufferGeometry {
  const high = quality === 'high';
  const nx = high ? 16 : 10;
  const nz = high ? 8 : 6;
  const x0 = -9.25;
  const x1 = 3.65;
  const z0 = -2.48;
  const z1 = 2.38;
  const y = 0.0025;

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let j = 0; j <= nz; j++) {
    const v = j / nz;
    const z = z0 + (z1 - z0) * v;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const x = x0 + (x1 - x0) * u;
      pos.push(x, y, z);
      norm.push(0, 1, 0);
      uv.push(u, v);
    }
  }

  const stride = nx + 1;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      // Upward normal (0, +1, 0): (d - a) x (b - a) = (0,0,+) x (+,0,0) = (0,+,0)
      idx.push(a, d, b, b, d, c);
    }
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

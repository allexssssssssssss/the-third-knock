import {LAST_TICK, type Run} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {getRunTelemetry} from '../sim/telemetry';

/**
 * Pure 2D plan-footprint collision mask at character height for the foyer
 * after ceiling collapse (`src/annex/foyer.ts`, `src/sim/galleries.ts`).
 * Zero DOM, zero Three.js, zero `simulate()`, zero mutation of `Run`.
 *
 * Caller retains the usual static `walkable('foyer', x, z)` test.
 * When the foyer ceiling has not begun entering walking height (or telemetry
 * is unavailable), `foyerAllows` always returns `true` for finite coordinates.
 */

const H = 5.95;
const SLAB_THICK = 0.127;
const EYE_HI = 1.81;
const CLEARANCE = 0.11;
const CLEARANCE_SQ = CLEARANCE * CLEARANCE;

// Foyer chandelier (falling_lustre / falling_lights) bottom bound from createAnnex('foyer').
const LUSTRE_BASE_BOT_Y = 3.316;
const LUSTRE_DROP_Y = 3.27;
const LUSTRE_RADIUS = 0.892;
const LUSTRE_R_SQ = (LUSTRE_RADIUS + CLEARANCE) ** 2;

// 15 oak/gilded beams + 1 gilded ring in `wreck` (collapse >= 0.92).
// LOD-dependent loose splinter rods (216 high / 106 low) remain underfoot,
// matching the plaster flake policy in `src/afterFloor/index.ts`.
const BEAM_HW = 1.14 / 2;
const BEAM_HD = 0.106 / 2;
const RING_CX = 0.08;
const RING_CZ = 0;
const RING_RADIUS = 0.59;
const RING_SPAN = 0.036 + CLEARANCE;

// Mirrors `noise` in `src/annex/kit.ts` and `cuts` in `src/annex/foyer.ts`.
const noise = (i: number): number => {
  const v = Math.sin(i * 12.9898 + 23) * 43758.5453;
  return v - Math.floor(v);
};
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth01 = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

interface CutSample {
  readonly x: number;
  readonly l: number;
  readonly r: number;
}

const CUTS: readonly CutSample[] = Array.from({length: 33}, (_, i) => {
  const x = -7.8 + (10.4 * i) / 32;
  const w = 1.37 + 0.9 * Math.sin((Math.PI * i) / 32);
  return {
    x,
    l: -w + 0.51 * noise(12 * i),
    r: w - 0.48 * noise(37 + i),
  };
});

interface PolyShape {
  readonly p: readonly number[];
  readonly r2: number;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
}

interface CircleShape {
  readonly cx: number;
  readonly cz: number;
  readonly r2: number;
}

interface RingShape {
  readonly cx: number;
  readonly cz: number;
  readonly rad: number;
  readonly span: number;
}

interface FoyerMask {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
  readonly polys: readonly PolyShape[];
  readonly lustre: CircleShape | null;
  readonly ring: RingShape | null;
}

function makePoly(p: readonly number[], r = CLEARANCE, r2 = CLEARANCE_SQ): PolyShape {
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
  return {p, r2, a: a - r, b: b - r, c: c + r, d: d + r};
}

function hitPoly(piece: PolyShape, x: number, z: number): boolean {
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
    if (ex * ex + ez * ez <= piece.r2) return true;
  }
  return inside;
}

type Vec3 = readonly [number, number, number];

function clipY(poly: readonly Vec3[], fn: (v: Vec3) => number): Vec3[] {
  if (!poly.length) return [];
  const out: Vec3[] = [];
  let prev = poly[poly.length - 1]!;
  let pv = fn(prev);
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i]!;
    const cv = fn(curr);
    if ((cv >= 0) !== (pv >= 0)) {
      const t = pv / (pv - cv);
      out.push([
        prev[0] + (curr[0] - prev[0]) * t,
        prev[1] + (curr[1] - prev[1]) * t,
        prev[2] + (curr[2] - prev[2]) * t,
      ]);
    }
    if (cv >= 0) out.push(curr);
    prev = curr;
    pv = cv;
  }
  return out;
}

function buildMask(collapse: number): FoyerMask | null {
  if (!Number.isFinite(collapse) || collapse <= 0.26) return null;

  const polys: PolyShape[] = [];
  let lustre: CircleShape | null = null;
  let ring: RingShape | null = null;

  // 1) Falling chandelier (`falling_lustre` / `falling_lights`), visible for collapse < 0.49.
  if (collapse < 0.49) {
    const dy = -LUSTRE_DROP_Y * smooth01((collapse - 0.26) / 0.23);
    if (LUSTRE_BASE_BOT_Y + dy <= EYE_HI) {
      lustre = {cx: 0, cz: 0, r2: LUSTRE_R_SQ};
    }
  }

  // 2) Four ceiling panels (`slab_0..3`), identical across High and Low LODs.
  for (let j = 0; j < 4; j++) {
    const q = clamp01((collapse - 0.28 - 0.11 * j) / 0.31);
    const p = q * q;
    if (p <= 0) continue;

    const dir = j % 2 ? 1 : -1;
    const tilt = dir * 0.32 * Math.sin(Math.PI * p);
    const sx = 1 - 0.088 * p;
    const sz = 1 - 0.19 * p;
    const tx = ((-6.5 + j * 2.6) * 0.088 - 0.12) * p;
    const tz = 0.23 * p * dir;

    if (p === 1) {
      // Settled flat on parquet: y in [0, 0.127]. Exact 18-vertex outline.
      const verts: number[] = [];
      for (let i = 8 * j; i <= 8 * j + 8; i++) {
        const c = CUTS[i]!;
        verts.push(c.x * sx + tx, c.l * sz + tz);
      }
      for (let i = 8 * j + 8; i >= 8 * j; i--) {
        const c = CUTS[i]!;
        verts.push(c.x * sx + tx, c.r * sz + tz);
      }
      polys.push(makePoly(verts));
      continue;
    }

    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const yBase = H * (1 - p);

    // Quick vertical rejection when entire tilted panel stays above eye height.
    if (yBase - sz * 2.35 * Math.abs(st) > EYE_HI + 0.05) continue;

    // General mid-fall path: clip each quad on both underside (d=0) and top (d=SLAB_THICK)
    // against walking height [0, EYE_HI] before projecting onto the XZ plane.
    for (let i = 8 * j; i < 8 * j + 8; i++) {
      const a = CUTS[i]!;
      const b = CUTS[i + 1]!;
      const x0 = a.x * sx + tx;
      const x1 = b.x * sx + tx;
      for (let f = 0; f < 2; f++) {
        const d = f === 0 ? 0 : SLAB_THICK;
        const yOff = yBase + d * ct;
        const zOff = tz + d * st;
        const quad: Vec3[] = [
          [x0, yOff - sz * st * a.l, sz * ct * a.l + zOff],
          [x1, yOff - sz * st * b.l, sz * ct * b.l + zOff],
          [x1, yOff - sz * st * b.r, sz * ct * b.r + zOff],
          [x0, yOff - sz * st * a.r, sz * ct * a.r + zOff],
        ];
        const minY = Math.min(quad[0]![1], quad[1]![1], quad[2]![1], quad[3]![1]);
        const maxY = Math.max(quad[0]![1], quad[1]![1], quad[2]![1], quad[3]![1]);
        if (minY > EYE_HI || maxY < 0) continue;
        let clipped = minY < 0 ? clipY(quad, v => v[1]) : quad;
        if (clipped.length && maxY > EYE_HI) clipped = clipY(clipped, v => EYE_HI - v[1]);
        if (clipped.length < 3) continue;
        const flat: number[] = [];
        for (let k = 0; k < clipped.length; k++) {
          flat.push(clipped[k]![0], clipped[k]![2]);
        }
        polys.push(makePoly(flat));
      }
    }
  }

  // 3) Structural rubble elements (`wreck`): 15 beams + gilded ring (collapse >= 0.92).
  if (collapse >= 0.92) {
    for (let i = 0; i < 15; i++) {
      const cx = -6.9 + i * 0.597;
      const cz = Math.cos(i * 6.7) * 0.68;
      const ry = i * 2;
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      polys.push(
        makePoly([
          cx - BEAM_HW * c - BEAM_HD * s,
          cz + BEAM_HW * s - BEAM_HD * c,
          cx + BEAM_HW * c - BEAM_HD * s,
          cz - BEAM_HW * s - BEAM_HD * c,
          cx + BEAM_HW * c + BEAM_HD * s,
          cz - BEAM_HW * s + BEAM_HD * c,
          cx - BEAM_HW * c + BEAM_HD * s,
          cz + BEAM_HW * s + BEAM_HD * c,
        ]),
      );
    }
    ring = {cx: RING_CX, cz: RING_CZ, rad: RING_RADIUS, span: RING_SPAN};
  }

  if (!polys.length && !lustre && !ring) return null;

  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < polys.length; i++) {
    const s = polys[i]!;
    if (s.a < minX) minX = s.a;
    if (s.b < minZ) minZ = s.b;
    if (s.c > maxX) maxX = s.c;
    if (s.d > maxZ) maxZ = s.d;
  }
  if (lustre) {
    const rr = LUSTRE_RADIUS + CLEARANCE;
    if (lustre.cx - rr < minX) minX = lustre.cx - rr;
    if (lustre.cz - rr < minZ) minZ = lustre.cz - rr;
    if (lustre.cx + rr > maxX) maxX = lustre.cx + rr;
    if (lustre.cz + rr > maxZ) maxZ = lustre.cz + rr;
  }
  if (ring) {
    const rr = ring.rad + ring.span;
    if (ring.cx - rr < minX) minX = ring.cx - rr;
    if (ring.cz - rr < minZ) minZ = ring.cz - rr;
    if (ring.cx + rr > maxX) maxX = ring.cx + rr;
    if (ring.cz + rr > maxZ) maxZ = ring.cz + rr;
  }

  return {minX, minZ, maxX, maxZ, polys, lustre, ring};
}

function maskAllows(mask: FoyerMask | null, x: number, z: number): boolean {
  if (!mask) return true;
  if (x < mask.minX || x > mask.maxX || z < mask.minZ || z > mask.maxZ) return true;
  if (mask.lustre) {
    const dx = x - mask.lustre.cx;
    const dz = z - mask.lustre.cz;
    if (dx * dx + dz * dz <= mask.lustre.r2) return false;
  }
  const polys = mask.polys;
  for (let i = 0; i < polys.length; i++) {
    if (hitPoly(polys[i]!, x, z)) return false;
  }
  if (mask.ring) {
    const d = Math.hypot(x - mask.ring.cx, z - mask.ring.cz);
    if (Math.abs(d - mask.ring.rad) <= mask.ring.span) return false;
  }
  return true;
}

const FULL_MASK = buildMask(1)!;
const maskCache = new WeakMap<Run, FoyerMask | null>();

function maskForRun(run: Run): FoyerMask | null {
  const known = maskCache.get(run);
  if (known !== undefined) return known;
  if (!getRunTelemetry(run)) {
    maskCache.set(run, null);
    return null;
  }
  const collapse = galleryAt(run, 'foyer', LAST_TICK).collapse;
  const mask = collapse >= 1 ? FULL_MASK : buildMask(collapse);
  maskCache.set(run, mask);
  return mask;
}

/**
 * Additional obstruction test only for the foyer after collapse at `LAST_TICK`.
 * Always returns `true` for finite coordinates when no collapse reaches walking height.
 */
export function foyerAllows(run: Run, x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  return maskAllows(maskForRun(run), x, z);
}

/**
 * Pure geometry test at an arbitrary `collapse` fraction in `[0, 1]`.
 * Intended for narrow geometry audits and intermediate-state verification.
 */
export function foyerAllowsAtCollapse(collapse: number, x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (!Number.isFinite(collapse) || collapse <= 0.26) return true;
  return maskAllows(collapse >= 1 ? FULL_MASK : buildMask(collapse), x, z);
}

/** Mirrors `walkable('foyer', x, z)` from `src/app/walk.ts` without importing Three.js. */
function defaultFoyerWalkable(x: number, z: number): boolean {
  if (x < -17.12 || x > 17.12 || z < -2.3 || z > 1.78) return false;
  const u = Math.abs(x);
  if (u >= 7.1 && u <= 8.5 && z <= -1.28) return false;
  return !(u >= 11.59 && u <= 14.3 && z <= -1.38);
}

// Lazy BFS reachability grid for FULL_MASK to reject sealed pockets (e.g. the
// isolated +Z pocket north of slab_2) when switching from intact to collapsed.
const GRID_X0 = -8.5;
const GRID_X1 = 3.0;
const GRID_Z0 = -2.3;
const GRID_Z1 = 1.78;
const GRID_STEP = 0.05;
const GRID_NX = 231; // -8.50 .. +3.00 inclusive
const GRID_NZ = 82; // -2.30 .. +1.75 inclusive
const WEST_FALLBACK = Object.freeze({x: -8.51, z: -0.812});
const EAST_FALLBACK = Object.freeze({x: 2.8, z: 0});

let fullReachGrid: Uint8Array | null = null;

function getFullReachGrid(): Uint8Array {
  if (fullReachGrid) return fullReachGrid;
  const labels = new Uint8Array(GRID_NX * GRID_NZ);
  const queue = new Int32Array(GRID_NX * GRID_NZ);

  const seed = (sx: number, sz: number, tag: number) => {
    const si = Math.max(0, Math.min(GRID_NX - 1, Math.round((sx - GRID_X0) / GRID_STEP)));
    const sj = Math.max(0, Math.min(GRID_NZ - 1, Math.round((sz - GRID_Z0) / GRID_STEP)));
    const start = si + sj * GRID_NX;
    if (labels[start]) return;
    const gx = GRID_X0 + si * GRID_STEP;
    const gz = GRID_Z0 + sj * GRID_STEP;
    if (!defaultFoyerWalkable(gx, gz) || !maskAllows(FULL_MASK, gx, gz)) return;
    let head = 0;
    let tail = 1;
    labels[start] = tag;
    queue[0] = start;
    while (head < tail) {
      const k = queue[head++]!;
      const i = k % GRID_NX;
      const j = (k - i) / GRID_NX;
      const tryPush = (ni: number, nj: number) => {
        if (ni < 0 || ni >= GRID_NX || nj < 0 || nj >= GRID_NZ) return;
        const nk = ni + nj * GRID_NX;
        if (labels[nk]) return;
        const x = GRID_X0 + ni * GRID_STEP;
        const z = GRID_Z0 + nj * GRID_STEP;
        if (!defaultFoyerWalkable(x, z) || !maskAllows(FULL_MASK, x, z)) return;
        labels[nk] = tag;
        queue[tail++] = nk;
      };
      tryPush(i - 1, j);
      tryPush(i + 1, j);
      tryPush(i, j - 1);
      tryPush(i, j + 1);
    }
  };

  seed(-8.4, 0, 1);
  seed(2.9, 0, 2);
  fullReachGrid = labels;
  return labels;
}

function inMainComponent(labels: Uint8Array, x: number, z: number): boolean {
  if (x < GRID_X0 || x > GRID_X1) return true;
  const i = Math.round((x - GRID_X0) / GRID_STEP);
  const j = Math.round((z - GRID_Z0) / GRID_STEP);
  if (i < 0 || i >= GRID_NX) return true;
  if (j < 0 || j >= GRID_NZ) return false;
  return labels[i + j * GRID_NX]! > 0;
}

/**
 * Local anti-trap placement for entering the foyer or switching between intact
 * and collapsed states (`before -> after`). Never teleports across the collapse
 * when the route is cut; evacuates sealed pockets back to the nearer main half.
 */
export function nearestFoyerFree(
  run: Run,
  x: number,
  z: number,
  canStand?: (x: number, z: number) => boolean,
): {x: number; z: number} | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const stand = canStand ?? defaultFoyerWalkable;
  const mask = maskForRun(run);
  if (!mask) return stand(x, z) ? {x, z} : null;

  const useGrid = mask === FULL_MASK && !canStand;
  const labels = useGrid ? getFullReachGrid() : null;

  const hasStepRoom = (u: number, v: number): boolean =>
    (stand(u + 0.08, v) && maskAllows(mask, u + 0.08, v)) ||
    (stand(u - 0.08, v) && maskAllows(mask, u - 0.08, v)) ||
    (stand(u, v + 0.08) && maskAllows(mask, u, v + 0.08)) ||
    (stand(u, v - 0.08) && maskAllows(mask, u, v - 0.08));

  const openPoint = (u: number, v: number): boolean => {
    if (!stand(u, v) || !maskAllows(mask, u, v)) return false;
    if (labels && !inMainComponent(labels, u, v)) return false;
    return hasStepRoom(u, v);
  };

  if (openPoint(x, z)) return {x, z};

  let bestD2 = Infinity;
  let best: {x: number; z: number} | null = null;
  for (let dj = -72; dj <= 72; dj++) {
    for (let di = -72; di <= 72; di++) {
      const d2 = di * di + dj * dj;
      if (d2 >= bestD2 || d2 > 5184) continue;
      const u = x + di * GRID_STEP;
      const v = z + dj * GRID_STEP;
      if (!openPoint(u, v)) continue;
      bestD2 = d2;
      best = {x: u, z: v};
    }
  }
  if (best) return best;

  const dWest = Math.hypot(x - WEST_FALLBACK.x, z - WEST_FALLBACK.z);
  const dEast = Math.hypot(x - EAST_FALLBACK.x, z - EAST_FALLBACK.z);
  const primary = dWest <= dEast ? WEST_FALLBACK : EAST_FALLBACK;
  const secondary = dWest <= dEast ? EAST_FALLBACK : WEST_FALLBACK;
  if (openPoint(primary.x, primary.z)) return {x: primary.x, z: primary.z};
  if (openPoint(secondary.x, secondary.z)) return {x: secondary.x, z: secondary.z};
  return null;
}

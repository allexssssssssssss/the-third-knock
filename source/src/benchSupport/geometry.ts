/** Zero-allocation BufferGeometry builder & updater for A37 (`src/benchSupport/geometry.ts`).
 *
 *  Layout of `bench_body` vertices in `src/backstage/bench.ts` (900 verts = 300 tris, non-indexed):
 *    0..107    topSlab, frontApron, rearApron (rigidly copied)
 *    108..143  leg_LL (-0.82, -0.25)
 *    144..179  leg_LF (-0.82, +0.25)
 *    180..215  stretcher_L (rigidly copied)
 *    216..251  leg_RL (+0.82, -0.25)
 *    252..287  leg_RF (+0.82, +0.25)
 *    288..323  stretcher_R
 *    324..719  shelf, offcuts, viseJaw, viseScrew, viseHandle, dogPeg (rigidly copied)
 *    720..899  saw-horse: shBeam + sh_00, sh_01, sh_10, sh_11 (independently grounded in world space)
 *
 *  Triangle totals:
 *    Original: 300 tris (low & high)
 *    Low:      348 tris (+48 <= +220)
 *    High:     372 tris (+72 <= +400) */
import { Box3, BufferAttribute, BufferGeometry, Color, Sphere } from 'three';
import type { Quality } from '../contracts';
import {
  BENCH_ANCHOR_YAW,
  BENCH_D,
  BENCH_TOP_H,
  BENCH_TOP_THICK,
  BENCH_W,
  benchFloorLinearCoeffs,
  benchLocalFloorY0,
  benchSmooth,
} from './offset';

const TOP_BOT_Y = BENCH_TOP_H - BENCH_TOP_THICK; // 0.782 m
const LEG_HW = 0.095 * 0.5;                      // 0.0475 m
const LEG_LX_L = -BENCH_W * 0.5 + 0.14;          // -0.82 m
const LEG_LX_R = BENCH_W * 0.5 - 0.14;           // +0.82 m
const LEG_LZ_R = -BENCH_D * 0.5 + 0.11;          // -0.25 m
const LEG_LZ_F = BENCH_D * 0.5 - 0.11;           // +0.25 m

const SHEAR_GAP = 0.0004;
const NOTCH_W = 0.030;
const NOTCH_H = 0.036;
const UV_INV = 1 / 1.1; // matches applyMetricBoxUVs(geo, 1.1) in src/backstage/geom.ts

const OAK_DARK = 0x5c3e24;
const OAK_MID = 0x7c5534;
const OAK_SLAB = 0x9b7246;
const BEECH = 0xc39962;

const ORIG_SH_START = 720;
const ORIG_SH_COUNT = 180;

// Rigid slices copied verbatim from originalGeo (total = 180 tris = 540 verts)
const RIGID_SLICES: ReadonlyArray<readonly [number, number]> = [
  [0, 108],   // topSlab, frontApron, rearApron
  [180, 36],  // stretcher_L
  [324, 396], // shelf, offcut1, offcut2, viseJaw, viseScrew, viseHandle, dogPeg
];
const RIGID_VERT_COUNT = 540; // 108 + 36 + 396 = 540 verts (180 tris)

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexRGB(hex: number): RGB {
  const c = new Color().setHex(hex);
  return { r: c.r, g: c.g, b: c.b };
}

export interface BenchSupportGeometry {
  readonly geometry: BufferGeometry;
  readonly triangleCount: number;
  readonly baseTriangleCount: number;
  readonly triangleDelta: number;
  updatePose(fall: number, rx: number, ry: number, rz: number, netY: number): void;
  dispose(): void;
}

interface WriterCursor {
  vi: number;
  pos: Float32Array;
  nrm: Float32Array;
  uv: Float32Array;
  col: Float32Array;
}

function writeTri(
  w: WriterCursor,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  c: RGB,
): void {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len > 1e-12) {
    const inv = 1 / len;
    nx *= inv;
    ny *= inv;
    nz *= inv;
  } else {
    nx = 0;
    ny = 1;
    nz = 0;
  }

  const axN = Math.abs(nx);
  const ayN = Math.abs(ny);
  const azN = Math.abs(nz);
  const useXY = azN >= axN && azN >= ayN;
  const useZY = !useXY && axN >= ayN && axN >= azN;

  const { pos, nrm, uv, col } = w;
  let i = w.vi;
  let i3 = i * 3;
  let i2 = i * 2;

  // Vertex A
  pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
  nrm[i3] = nx; nrm[i3 + 1] = ny; nrm[i3 + 2] = nz;
  col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
  if (useXY) { uv[i2] = ax * UV_INV; uv[i2 + 1] = ay * UV_INV; }
  else if (useZY) { uv[i2] = az * UV_INV; uv[i2 + 1] = ay * UV_INV; }
  else { uv[i2] = ax * UV_INV; uv[i2 + 1] = az * UV_INV; }

  // Vertex B
  i++; i3 += 3; i2 += 2;
  pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
  nrm[i3] = nx; nrm[i3 + 1] = ny; nrm[i3 + 2] = nz;
  col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
  if (useXY) { uv[i2] = bx * UV_INV; uv[i2 + 1] = by * UV_INV; }
  else if (useZY) { uv[i2] = bz * UV_INV; uv[i2 + 1] = by * UV_INV; }
  else { uv[i2] = bx * UV_INV; uv[i2 + 1] = bz * UV_INV; }

  // Vertex C
  i++; i3 += 3; i2 += 2;
  pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
  nrm[i3] = nx; nrm[i3 + 1] = ny; nrm[i3 + 2] = nz;
  col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
  if (useXY) { uv[i2] = cx * UV_INV; uv[i2 + 1] = cy * UV_INV; }
  else if (useZY) { uv[i2] = cz * UV_INV; uv[i2 + 1] = cy * UV_INV; }
  else { uv[i2] = cx * UV_INV; uv[i2 + 1] = cz * UV_INV; }

  w.vi = i + 1;
}

/** Write a closed convex prism with outward CCW winding.
 *  Ring points `bx/by/bz` (bottom) and `tx/ty/tz` (top) are ordered CW when viewed from +Y
 *  (i.e. increasing `atan2(z - cz, x - cx)`), starting at index 0.
 *  Produces `(4 * n - 4)` triangles: `n=3 -> 8`, `n=4 -> 12`, `n=5 -> 16`. */
function writePrism(
  w: WriterCursor,
  n: number,
  bx: Float64Array, by: Float64Array, bz: Float64Array,
  tx: Float64Array, ty: Float64Array, tz: Float64Array,
  sideColor: RGB,
  topColor: RGB,
  botColor: RGB,
  specialSideIdx = -1,
  specialSideColor: RGB = sideColor,
): void {
  // Sides
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const sc = i === specialSideIdx ? specialSideColor : sideColor;
    writeTri(w, bx[j], by[j], bz[j], bx[i], by[i], bz[i], tx[i], ty[i], tz[i], sc);
    writeTri(w, bx[j], by[j], bz[j], tx[i], ty[i], tz[i], tx[j], ty[j], tz[j], sc);
  }
  // Bottom (-Y)
  for (let i = 1; i < n - 1; i++) {
    writeTri(w, bx[0], by[0], bz[0], bx[i], by[i], bz[i], bx[i + 1], by[i + 1], bz[i + 1], botColor);
  }
  // Top (+Y)
  for (let i = 1; i < n - 1; i++) {
    writeTri(w, tx[0], ty[0], tz[0], tx[i + 1], ty[i + 1], tz[i + 1], tx[i], ty[i], tz[i], topColor);
  }
}

function setQuadXZ(
  ox: Float64Array, oz: Float64Array,
  x0: number, z0: number,
  x1: number, z1: number,
): void {
  // CW from +Y: (-,-), (+,-), (+,+), (-,+)
  ox[0] = x0; oz[0] = z0;
  ox[1] = x1; oz[1] = z0;
  ox[2] = x1; oz[2] = z1;
  ox[3] = x0; oz[3] = z1;
}

/** Oblique separating shear planes matching the plan. */
function planeRF(x: number, z: number): number {
  return 0.37 - 0.45 * (x - LEG_LX_R) - 0.12 * (z - LEG_LZ_F);
}
function planeRL(x: number, z: number): number {
  return 0.39 - 0.38 * (x - LEG_LX_R) + 0.10 * (z - LEG_LZ_R);
}

/** Precompute rest-pose saw-horse geometry (world-relative to `anchorY` at `f = 0`)
 *  with all 4 strut feet bevelled flush onto `stageFloorY(z)`. */
function buildGroundedSawHorseRest(origPos: Float32Array): { pos: Float32Array; nrm: Float32Array } {
  const pos = new Float32Array(ORIG_SH_COUNT * 3);
  const nrm = new Float32Array(ORIG_SH_COUNT * 3);

  for (let i = 0; i < ORIG_SH_COUNT; i++) {
    const src = (ORIG_SH_START + i) * 3;
    const dst = i * 3;
    const lx = origPos[src];
    let ly = origPos[src + 1];
    const lz = origPos[src + 2];

    // Saw-horse beam is verts 0..35; legs are 36..179.
    // Snap only the lower foot cap vertices (ly < 0.20) to exact local floor height.
    if (i >= 36 && ly < 0.20) {
      ly = benchLocalFloorY0(lx, lz);
    }

    pos[dst] = lx;
    pos[dst + 1] = ly;
    pos[dst + 2] = lz;
  }

  // Recompute exact unit face normals per triangle (non-indexed)
  for (let t = 0; t < ORIG_SH_COUNT; t += 3) {
    const a = t * 3;
    const b = (t + 1) * 3;
    const c = (t + 2) * 3;
    const ux = pos[b] - pos[a];
    const uy = pos[b + 1] - pos[a + 1];
    const uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a];
    const vy = pos[c + 1] - pos[a + 1];
    const vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    nrm[a] = nx; nrm[a + 1] = ny; nrm[a + 2] = nz;
    nrm[b] = nx; nrm[b + 1] = ny; nrm[b + 2] = nz;
    nrm[c] = nx; nrm[c + 1] = ny; nrm[c + 2] = nz;
  }

  return { pos, nrm };
}

export function createBenchSupportGeometry(
  originalGeo: BufferGeometry,
  quality: Quality,
): BenchSupportGeometry {
  const high = quality === 'high';
  const origPosAttr = originalGeo.getAttribute('position') as BufferAttribute;
  const origNrmAttr = originalGeo.getAttribute('normal') as BufferAttribute;
  const origUvAttr = originalGeo.getAttribute('uv') as BufferAttribute;
  const origColAttr = originalGeo.getAttribute('color') as BufferAttribute;
  const origPos = origPosAttr.array as Float32Array;
  const origNrm = origNrmAttr.array as Float32Array;
  const origUv = origUvAttr.array as Float32Array;
  const origCol = origColAttr.array as Float32Array;

  if (origPosAttr.count !== 900) {
    throw new Error(`Unexpected bench_body vertex count: ${origPosAttr.count} (expected 900)`);
  }

  const baseTriangleCount = origPosAttr.count / 3; // 300
  const dynLegVerts = high
    ? 36 + 36 + 36 + (36 + 36 + 48 + 24) + (36 + 36 + 48 + 24) // 396 verts = 132 tris (total 372)
    : 36 + 36 + 36 + (36 + 36 + 48 + 24) + (36 + 36);           // 324 verts = 108 tris (total 348)
  const shVertStart = RIGID_VERT_COUNT;
  const legVertStart = shVertStart + ORIG_SH_COUNT;
  const totalVerts = legVertStart + dynLegVerts;
  const triangleCount = totalVerts / 3;

  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = new Float32Array(totalVerts * 3);

  // 1. Copy rigid bench parts verbatim
  let dstV = 0;
  for (const [start, count] of RIGID_SLICES) {
    pos.set(origPos.subarray(start * 3, (start + count) * 3), dstV * 3);
    nrm.set(origNrm.subarray(start * 3, (start + count) * 3), dstV * 3);
    uv.set(origUv.subarray(start * 2, (start + count) * 2), dstV * 2);
    col.set(origCol.subarray(start * 3, (start + count) * 3), dstV * 3);
    dstV += count;
  }

  // 2. Copy static saw-horse UV & vertex color verbatim; precompute grounded rest pos/nrm
  uv.set(origUv.subarray(ORIG_SH_START * 2, (ORIG_SH_START + ORIG_SH_COUNT) * 2), shVertStart * 2);
  col.set(origCol.subarray(ORIG_SH_START * 3, (ORIG_SH_START + ORIG_SH_COUNT) * 3), shVertStart * 3);
  const shRest = buildGroundedSawHorseRest(origPos);

  const geometry = new BufferGeometry();
  const posAttr = new BufferAttribute(pos, 3);
  const nrmAttr = new BufferAttribute(nrm, 3);
  const uvAttr = new BufferAttribute(uv, 2);
  const colAttr = new BufferAttribute(col, 3);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('normal', nrmAttr);
  geometry.setAttribute('uv', uvAttr);
  geometry.setAttribute('color', colAttr);
  geometry.boundingBox = new Box3();
  geometry.boundingSphere = new Sphere();

  // Pre-allocated color constants & scratch arrays for zero-allocation updatePose()
  const cDark = hexRGB(OAK_DARK);
  const cMid = hexRGB(OAK_MID);
  const cSlab = hexRGB(OAK_SLAB);
  const cBeech = hexRGB(BEECH);

  const phi = { phi0: 0, phi1: 1, phi2: 0 };
  const bx = new Float64Array(5);
  const by = new Float64Array(5);
  const bz = new Float64Array(5);
  const tx = new Float64Array(5);
  const ty = new Float64Array(5);
  const tz = new Float64Array(5);
  const rfX0 = LEG_LX_R - LEG_HW;
  const rfX1 = LEG_LX_R + LEG_HW;
  const rfZ0 = LEG_LZ_F - LEG_HW;
  const rfZ1 = LEG_LZ_F + LEG_HW;
  const rlX0 = LEG_LX_R - LEG_HW;
  const rlX1 = LEG_LX_R + LEG_HW;
  const rlZ0 = LEG_LZ_R - LEG_HW;
  const rlZ1 = LEG_LZ_R + LEG_HW;
  const srfCx = rfX0 + NOTCH_W / 3;
  const srfCz = rfZ0 + NOTCH_W / 3;
  const srfOx = new Float64Array([rfX0 - srfCx, rfX0 + NOTCH_W - srfCx, rfX0 - srfCx]);
  const srfOz = new Float64Array([rfZ0 - srfCz, rfZ0 - srfCz, rfZ0 + NOTCH_W - srfCz]);
  const srlCx = rlX0 + NOTCH_W / 3;
  const srlCz = rlZ1 - NOTCH_W / 3;
  const srlOx = new Float64Array([rlX0 - srlCx, rlX0 + NOTCH_W - srlCx, rlX0 - srlCx]);
  const srlOz = new Float64Array([rlZ1 - NOTCH_W - srlCz, rlZ1 - srlCz, rlZ1 - srlCz]);
  const cursor: WriterCursor = { vi: legVertStart, pos, nrm, uv, col };

  // Precomputed rest rotation R0 = Ry(BENCH_ANCHOR_YAW)
  const cosY0 = Math.cos(BENCH_ANCHOR_YAW);
  const sinY0 = Math.sin(BENCH_ANCHOR_YAW);

  // Module-hoisted work helpers share pre-allocated state (zero per-frame closures/objects)
  const state: BenchSupportState = {
    high,
    shVertStart,
    legVertStart,
    pos,
    nrm,
    posAttr,
    nrmAttr,
    geometry,
    shRestPos: shRest.pos,
    shRestNrm: shRest.nrm,
    cDark,
    cMid,
    cSlab,
    cBeech,
    phi,
    bx,
    by,
    bz,
    tx,
    ty,
    tz,
    rfX0,
    rfX1,
    rfZ0,
    rfZ1,
    rlX0,
    rlX1,
    rlZ0,
    rlZ1,
    srfCx,
    srfCz,
    srfOx,
    srfOz,
    srlCx,
    srlCz,
    srlOx,
    srlOz,
    cursor,
    cosY0,
    sinY0,
  };

  // Seed initial f=0 pose once so buffers & bounds are valid immediately (version === 1)
  updateBenchSupportState(state, 0, 0, BENCH_ANCHOR_YAW, 0, 0);

  return {
    geometry,
    triangleCount,
    baseTriangleCount,
    triangleDelta: triangleCount - baseTriangleCount,
    updatePose: (fall: number, rx: number, ry: number, rz: number, netY: number): void => {
      updateBenchSupportState(state, fall, rx, ry, rz, netY);
    },
    dispose: () => {
      geometry.dispose();
    },
  };
}

// Precomputed constant right-stretcher rest endpoints (match bench.ts fy0/fy1 + 0.22)
const STR_HW = 0.034; // 0.068 / 2
const STR_HH = 0.041; // 0.082 / 2
const STR_Y0 = benchLocalFloorY0(LEG_LX_R, LEG_LZ_R) + 0.22;
const STR_Y1 = benchLocalFloorY0(LEG_LX_R, LEG_LZ_F) + 0.22;
const STR_Z0 = LEG_LZ_R - 0.002;
const STR_Z1 = LEG_LZ_F + 0.002;
const STR_DY_Z = (STR_Y1 - STR_Y0) / (LEG_LZ_F - LEG_LZ_R);

interface BenchSupportState {
  readonly high: boolean;
  readonly shVertStart: number;
  readonly legVertStart: number;
  readonly pos: Float32Array;
  readonly nrm: Float32Array;
  readonly posAttr: BufferAttribute;
  readonly nrmAttr: BufferAttribute;
  readonly geometry: BufferGeometry;
  readonly shRestPos: Float32Array;
  readonly shRestNrm: Float32Array;
  readonly cDark: RGB;
  readonly cMid: RGB;
  readonly cSlab: RGB;
  readonly cBeech: RGB;
  readonly phi: { phi0: number; phi1: number; phi2: number };
  readonly bx: Float64Array;
  readonly by: Float64Array;
  readonly bz: Float64Array;
  readonly tx: Float64Array;
  readonly ty: Float64Array;
  readonly tz: Float64Array;
  readonly rfX0: number;
  readonly rfX1: number;
  readonly rfZ0: number;
  readonly rfZ1: number;
  readonly rlX0: number;
  readonly rlX1: number;
  readonly rlZ0: number;
  readonly rlZ1: number;
  readonly srfCx: number;
  readonly srfCz: number;
  readonly srfOx: Float64Array;
  readonly srfOz: Float64Array;
  readonly srlCx: number;
  readonly srlCz: number;
  readonly srlOx: Float64Array;
  readonly srlOz: Float64Array;
  readonly cursor: WriterCursor;
  readonly cosY0: number;
  readonly sinY0: number;
}

function floorYLocal(
  phi: { phi0: number; phi1: number; phi2: number },
  lx: number,
  lz: number,
  netY: number,
): number {
  return (-netY - phi.phi0 * lx - phi.phi2 * lz) / phi.phi1;
}

function updateSawHorse(s: BenchSupportState, rx: number, ry: number, rz: number, netY: number): void {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  const r00 = cy * cz;
  const r01 = -cy * sz;
  const r02 = sy;
  const r10 = cx * sz + sx * sy * cz;
  const r11 = cx * cz - sx * sy * sz;
  const r12 = -sx * cy;
  const r20 = sx * sz - cx * sy * cz;
  const r21 = sx * cz + cx * sy * sz;
  const r22 = cx * cy;

  const { cosY0, sinY0 } = s;
  const q00 = r00 * cosY0 - r20 * sinY0;
  const q01 = r10;
  const q02 = r00 * sinY0 + r20 * cosY0;
  const q10 = r01 * cosY0 - r21 * sinY0;
  const q11 = r11;
  const q12 = r01 * sinY0 + r21 * cosY0;
  const q20 = r02 * cosY0 - r22 * sinY0;
  const q21 = r12;
  const q22 = r02 * sinY0 + r22 * cosY0;

  const dx = -r10 * netY;
  const dy = -r11 * netY;
  const dz = -r12 * netY;

  const srcP = s.shRestPos;
  const srcN = s.shRestNrm;
  const pos = s.pos;
  const nrm = s.nrm;
  const base = s.shVertStart * 3;
  for (let i = 0; i < ORIG_SH_COUNT * 3; i += 3) {
    const px = srcP[i], py = srcP[i + 1], pz = srcP[i + 2];
    pos[base + i] = q00 * px + q01 * py + q02 * pz + dx;
    pos[base + i + 1] = q10 * px + q11 * py + q12 * pz + dy;
    pos[base + i + 2] = q20 * px + q21 * py + q22 * pz + dz;

    const nx = srcN[i], ny = srcN[i + 1], nz = srcN[i + 2];
    nrm[base + i] = q00 * nx + q01 * ny + q02 * nz;
    nrm[base + i + 1] = q10 * nx + q11 * ny + q12 * nz;
    nrm[base + i + 2] = q20 * nx + q21 * ny + q22 * nz;
  }
}

function updateBoundsInPlace(s: BenchSupportState): void {
  const pos = s.pos;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const bb = s.geometry.boundingBox!;
  bb.min.set(minX, minY, minZ);
  bb.max.set(maxX, maxY, maxZ);

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  let maxR2 = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const dx = pos[i] - cx;
    const dy = pos[i + 1] - cy;
    const dz = pos[i + 2] - cz;
    const r2 = dx * dx + dy * dy + dz * dz;
    if (r2 > maxR2) maxR2 = r2;
  }
  const bs = s.geometry.boundingSphere!;
  bs.center.set(cx, cy, cz);
  bs.radius = Math.sqrt(maxR2);
}

function updateBenchSupportState(
  s: BenchSupportState,
  fall: number,
  rx: number,
  ry: number,
  rz: number,
  netY: number,
): void {
  const k = benchSmooth(fall);
  const { phi, bx, by, bz, tx, ty, tz, cursor, cDark, cMid, cSlab, cBeech } = s;
  benchFloorLinearCoeffs(fall, phi);

  // 1. Independently grounded saw-horse
  updateSawHorse(s, rx, ry, rz, netY);

  // 2. Dynamic workbench legs & stretcher_R
  cursor.vi = s.legVertStart;

  // 2a. Intact leg_LL (-0.82, -0.25)
  setQuadXZ(bx, bz, LEG_LX_L - LEG_HW, LEG_LZ_R - LEG_HW, LEG_LX_L + LEG_HW, LEG_LZ_R + LEG_HW);
  setQuadXZ(tx, tz, LEG_LX_L - LEG_HW, LEG_LZ_R - LEG_HW, LEG_LX_L + LEG_HW, LEG_LZ_R + LEG_HW);
  for (let i = 0; i < 4; i++) {
    by[i] = floorYLocal(phi, bx[i], bz[i], netY);
    ty[i] = TOP_BOT_Y;
  }
  writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cDark, cDark);

  // 2b. Intact leg_LF (-0.82, +0.25)
  setQuadXZ(bx, bz, LEG_LX_L - LEG_HW, LEG_LZ_F - LEG_HW, LEG_LX_L + LEG_HW, LEG_LZ_F + LEG_HW);
  setQuadXZ(tx, tz, LEG_LX_L - LEG_HW, LEG_LZ_F - LEG_HW, LEG_LX_L + LEG_HW, LEG_LZ_F + LEG_HW);
  for (let i = 0; i < 4; i++) {
    by[i] = floorYLocal(phi, bx[i], bz[i], netY);
    ty[i] = TOP_BOT_Y;
  }
  writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cDark, cDark);

  // 2c. leg_RF (+0.82, +0.25) — snapped foreground post
  const rfDxTop = -0.020 * k;
  const rfDzTop = -0.007 * k;
  const rfDxMid = -0.025 * k;
  const rfDzMid = -0.009 * k;
  const rfDxBot = -0.028 * k;
  const rfDzBot = -0.010 * k;
  const { rfX0, rfX1, rfZ0, rfZ1, srfCx, srfCz, srfOx, srfOz } = s;

  setQuadXZ(bx, bz, rfX0, rfZ0, rfX1, rfZ1);
  setQuadXZ(tx, tz, rfX0, rfZ0, rfX1, rfZ1);
  for (let i = 0; i < 4; i++) {
    by[i] = planeRF(bx[i], bz[i]);
    ty[i] = TOP_BOT_Y;
  }
  writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cDark, cSlab);

  setQuadXZ(bx, bz, rfX0 + rfDxMid, rfZ0 + rfDzMid, rfX1 + rfDxMid, rfZ1 + rfDzMid);
  setQuadXZ(tx, tz, rfX0 + rfDxTop, rfZ0 + rfDzTop, rfX1 + rfDxTop, rfZ1 + rfDzTop);
  for (let i = 0; i < 4; i++) {
    by[i] = floorYLocal(phi, bx[i], bz[i], netY) + NOTCH_H;
    ty[i] = planeRF(tx[i], tz[i]) - SHEAR_GAP * k;
  }
  writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark);

  const rffX0 = rfX0 + rfDxBot;
  const rffX1 = rfX1 + rfDxBot;
  const rffZ0 = rfZ0 + rfDzBot;
  const rffZ1 = rfZ1 + rfDzBot;
  bx[0] = rffX0;           bz[0] = rffZ0 + NOTCH_W;
  bx[1] = rffX0 + NOTCH_W; bz[1] = rffZ0;
  bx[2] = rffX1;           bz[2] = rffZ0;
  bx[3] = rffX1;           bz[3] = rffZ1;
  bx[4] = rffX0;           bz[4] = rffZ1;
  for (let i = 0; i < 5; i++) {
    by[i] = floorYLocal(phi, bx[i], bz[i], netY);
    tx[i] = bx[i];
    tz[i] = bz[i];
    ty[i] = by[i] + NOTCH_H;
  }
  writePrism(cursor, 5, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark, 0, cBeech);

  const srfYaw = 0.35 * k;
  const srfCos = Math.cos(srfYaw);
  const srfSin = Math.sin(srfYaw);
  const srfDx = -0.095 * k;
  const srfDz = -0.045 * k;
  for (let i = 0; i < 3; i++) {
    const rxp = srfOx[i] * srfCos - srfOz[i] * srfSin;
    const rzp = srfOx[i] * srfSin + srfOz[i] * srfCos;
    bx[i] = srfCx + srfDx + rxp;
    bz[i] = srfCz + srfDz + rzp;
    by[i] = floorYLocal(phi, bx[i], bz[i], netY);
    tx[i] = bx[i];
    tz[i] = bz[i];
    ty[i] = by[i] + NOTCH_H;
  }
  writePrism(cursor, 3, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark, 1, cBeech);

  // 2d. leg_RL (+0.82, -0.25) — companion buckled post
  const rlDxTop = -0.012 * k;
  const rlDzTop = 0.004 * k;
  const rlDxMid = -0.015 * k;
  const rlDzMid = 0.005 * k;
  const rlDxBot = -0.018 * k;
  const rlDzBot = 0.006 * k;
  const { rlX0, rlX1, rlZ0, rlZ1, srlCx, srlCz, srlOx, srlOz } = s;

  setQuadXZ(bx, bz, rlX0, rlZ0, rlX1, rlZ1);
  setQuadXZ(tx, tz, rlX0, rlZ0, rlX1, rlZ1);
  for (let i = 0; i < 4; i++) {
    by[i] = planeRL(bx[i], bz[i]);
    ty[i] = TOP_BOT_Y;
  }
  writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cDark, cSlab);

  if (s.high) {
    setQuadXZ(bx, bz, rlX0 + rlDxMid, rlZ0 + rlDzMid, rlX1 + rlDxMid, rlZ1 + rlDzMid);
    setQuadXZ(tx, tz, rlX0 + rlDxTop, rlZ0 + rlDzTop, rlX1 + rlDxTop, rlZ1 + rlDzTop);
    for (let i = 0; i < 4; i++) {
      by[i] = floorYLocal(phi, bx[i], bz[i], netY) + NOTCH_H;
      ty[i] = planeRL(tx[i], tz[i]) - SHEAR_GAP * k;
    }
    writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark);

    const rlfX0 = rlX0 + rlDxBot;
    const rlfX1 = rlX1 + rlDxBot;
    const rlfZ0 = rlZ0 + rlDzBot;
    const rlfZ1 = rlZ1 + rlDzBot;
    bx[0] = rlfX0;           bz[0] = rlfZ0;
    bx[1] = rlfX1;           bz[1] = rlfZ0;
    bx[2] = rlfX1;           bz[2] = rlfZ1;
    bx[3] = rlfX0 + NOTCH_W; bz[3] = rlfZ1;
    bx[4] = rlfX0;           bz[4] = rlfZ1 - NOTCH_W;
    for (let i = 0; i < 5; i++) {
      by[i] = floorYLocal(phi, bx[i], bz[i], netY);
      tx[i] = bx[i];
      tz[i] = bz[i];
      ty[i] = by[i] + NOTCH_H;
    }
    writePrism(cursor, 5, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark, 3, cBeech);

    const srlYaw = -0.28 * k;
    const srlCos = Math.cos(srlYaw);
    const srlSin = Math.sin(srlYaw);
    const srlDx = -0.075 * k;
    const srlDz = 0.035 * k;
    for (let i = 0; i < 3; i++) {
      const rxp = srlOx[i] * srlCos - srlOz[i] * srlSin;
      const rzp = srlOx[i] * srlSin + srlOz[i] * srlCos;
      bx[i] = srlCx + srlDx + rxp;
      bz[i] = srlCz + srlDz + rzp;
      by[i] = floorYLocal(phi, bx[i], bz[i], netY);
      tx[i] = bx[i];
      tz[i] = bz[i];
      ty[i] = by[i] + NOTCH_H;
    }
    writePrism(cursor, 3, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark, 0, cBeech);
  } else {
    setQuadXZ(bx, bz, rlX0 + rlDxBot, rlZ0 + rlDzBot, rlX1 + rlDxBot, rlZ1 + rlDzBot);
    setQuadXZ(tx, tz, rlX0 + rlDxTop, rlZ0 + rlDzTop, rlX1 + rlDxTop, rlZ1 + rlDzTop);
    for (let i = 0; i < 4; i++) {
      by[i] = floorYLocal(phi, bx[i], bz[i], netY);
      ty[i] = planeRL(tx[i], tz[i]) - SHEAR_GAP * k;
    }
    writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cDark, cBeech, cDark);
  }

  // 2e. stretcher_R connecting buckled lower stubs
  const sDx0 = -0.016 * k;
  const sDx1 = -0.024 * k;
  const sDy0 = 0.022 * k;
  const sDy1 = 0.028 * k;
  const yStr0 = STR_Y0 + STR_DY_Z * (STR_Z0 - LEG_LZ_R) + sDy0;
  const yStr1 = STR_Y1 + STR_DY_Z * (STR_Z1 - LEG_LZ_F) + sDy1;
  bx[0] = LEG_LX_R - STR_HW + sDx0; bz[0] = STR_Z0; by[0] = yStr0 - STR_HH;
  bx[1] = LEG_LX_R + STR_HW + sDx0; bz[1] = STR_Z0; by[1] = yStr0 - STR_HH;
  bx[2] = LEG_LX_R + STR_HW + sDx1; bz[2] = STR_Z1; by[2] = yStr1 - STR_HH;
  bx[3] = LEG_LX_R - STR_HW + sDx1; bz[3] = STR_Z1; by[3] = yStr1 - STR_HH;
  for (let i = 0; i < 4; i++) {
    tx[i] = bx[i];
    tz[i] = bz[i];
    ty[i] = by[i] + STR_HH * 2;
  }
  writePrism(cursor, 4, bx, by, bz, tx, ty, tz, cMid, cMid, cMid);

  s.posAttr.needsUpdate = true;
  s.nrmAttr.needsUpdate = true;
  updateBoundsInPlace(s);
}

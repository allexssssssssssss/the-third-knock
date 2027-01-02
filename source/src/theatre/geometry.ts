/** Core parametric geometry helpers for Salle Le Peletier (A2 rework).
 *  Pure Three.js r180, zero DOM, longitudinal rail UVs, narrow oblique notch,
 *  French Second Empire ornament, crystal festoon chandelier, and destruction shapes. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  OctahedronGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../contracts/index';
import { createPendant } from '../glasswork';
import { createLampLinks } from '../lampLinks';
import { hangingDrops } from './chandelierDrops';

export interface Point2D {
  readonly x: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly u: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function nz(value: number): number {
  return value === 0 ? 0 : value;
}

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeGeometry(raw: BufferGeometry): BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      geo.deleteAttribute(name);
    }
  }
  const pos = geo.getAttribute('position') as BufferAttribute | undefined;
  if (!pos || pos.count === 0) {
    geo.dispose();
    throw new Error('normalizeGeometry: empty position attribute');
  }
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  if (!geo.getAttribute('uv')) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25;
    }
    geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  }
  const nrm = geo.getAttribute('normal') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      geo.dispose();
      throw new Error(`normalizeGeometry: non-finite vertex at index ${i}`);
    }
    let nx = nrm.getX(i), ny = nrm.getY(i), nzVal = nrm.getZ(i);
    const len = Math.hypot(nx, ny, nzVal);
    if (!Number.isFinite(len) || len < 1e-6) {
      nx = 0; ny = 1; nzVal = 0;
    } else if (Math.abs(len - 1) > 1e-4) {
      const inv = 1 / len;
      nx *= inv; ny *= inv; nzVal *= inv;
    }
    nrm.setXYZ(i, nx, ny, nzVal);
  }
  return geo;
}

export function mergeNormalized(geoms: BufferGeometry[]): BufferGeometry {
  if (geoms.length === 0) {
    throw new Error('mergeNormalized: cannot merge empty geometry array');
  }
  const normalized: BufferGeometry[] = [];
  for (const g of geoms) {
    normalized.push(normalizeGeometry(g));
    g.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error('mergeNormalized: mergeGeometries returned null');
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function createBoxGeometryAt(
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  return g;
}

/** Recessed ends of the orchestra barrier. The bow follows the stand
 * positions, with the same mitres for oak, velvet and the padded cap.
 * This is clearance in the reconstruction, not an archival measurement. */
export const orchestraReturnZ = 3.19;
export function orchestraRail(w:number,h:number,d:number,y:number,z:number):BufferGeometry[] {
  const shoulder = 4.35;
  const parts = [createBoxGeometryAt(2*shoulder,h,d,0,y,z)];
  for(const side of [-1,1]){
    const panel = createBoxGeometryAt(w*.5-shoulder,h,d,side*(w*.5+shoulder)*.5,y,z);
    const p = panel.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const dx = Math.max(0,Math.abs(p.getX(i))-shoulder);
      p.setZ(i,p.getZ(i)-dx*(3.85-orchestraReturnZ)/(5.8-shoulder));
    }
    panel.computeVertexNormals();
    parts.push(panel);
  }
  return parts;
}

/** Timber beam with diagonal jagged sheared ends for fire collapse / ruin piles. */
export function createShearedBeamGeometry(
  length: number,
  w: number,
  h: number,
  cx: number,
  cy: number,
  cz: number,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  const g = new BoxGeometry(length, h, w, 4, 1, 1);
  const pos = g.getAttribute('position') as BufferAttribute;
  const halfL = length * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (Math.abs(Math.abs(x) - halfL) < 0.01) {
      const sign = Math.sign(x);
      const jag = (y > 0 ? 0.22 : -0.14) * sign + (z > 0 ? 0.16 : -0.11);
      pos.setX(i, x + jag);
      pos.setY(i, y * 0.72);
    }
  }
  g.computeVertexNormals();
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  return g;
}

/** Faceted irregular masonry/ash rubble heap grounded strictly at y = baseFloor. */
export function createRubbleMoundGeometry(
  seed: number,
  centers: ReadonlyArray<{ x: number; z: number; rx: number; rz: number; h: number }>,
  baseFloor: number,
  chunkCount: number,
): BufferGeometry {
  const rng = createRng(seed);
  const parts: BufferGeometry[] = [];
  for (const c of centers) {
    const mound = new CylinderGeometry(c.rx * 0.35, c.rx, c.h, 8);
    mound.scale(1, 1, c.rz / Math.max(0.1, c.rx));
    mound.translate(c.x, baseFloor + c.h * 0.45, c.z);
    parts.push(mound);

    for (let i = 0; i < chunkCount; i++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * c.rx * 0.85;
      const bw = 0.24 + rng() * 0.56;
      const bh = 0.14 + rng() * 0.36;
      const bd = 0.22 + rng() * 0.52;
      const px = c.x + Math.cos(a) * dist;
      const pz = c.z + Math.sin(a) * dist * (c.rz / Math.max(0.1, c.rx));
      const py = baseFloor + bh * 0.38 + (1 - dist / Math.max(0.2, c.rx)) * c.h * 0.58;
      parts.push(
        createBoxGeometryAt(
          bw, bh, bd, px, py, pz,
          (rng() - 0.5) * 0.65, rng() * Math.PI, (rng() - 0.5) * 0.65,
        ),
      );
    }
  }
  return mergeNormalized(parts);
}

export const HALL_PLAN = {
  baseHalfWidth: 7.22,
  centerZ: 10.3,
  rearRadiusZ: 8.6,
  flankStartZ: 3.6,
  avantStartZ: 0.85,
  avantHalfWidth: 6.46,
  heroZStart: 3.6,
  heroZEnd: 6.9,
} as const;

export function horseshoeRightX(z: number, offset: number): number {
  const rx = HALL_PLAN.baseHalfWidth + offset;
  if (z >= HALL_PLAN.flankStartZ) return rx;
  const t = clamp01((z - HALL_PLAN.avantStartZ) / (HALL_PLAN.flankStartZ - HALL_PLAN.avantStartZ));
  const smooth = t * t * (3 - 2 * t);
  return lerp(HALL_PLAN.avantHalfWidth + offset * 0.65, rx, smooth);
}

export function buildPolyline(rawPoints: ReadonlyArray<{ x: number; z: number }>): Point2D[] {
  const out: Point2D[] = [];
  let acc = 0;
  const n = rawPoints.length;
  for (let i = 0; i < n; i++) {
    const p = rawPoints[i];
    if (i > 0) acc += Math.hypot(p.x - rawPoints[i - 1].x, p.z - rawPoints[i - 1].z);
    const prev = rawPoints[Math.max(0, i - 1)];
    const next = rawPoints[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    let nx = -tz / tlen;
    let nzVal = tx / tlen;
    if (nx * -p.x + nzVal * (HALL_PLAN.centerZ - p.z) < 0) {
      nx = -nx;
      nzVal = -nzVal;
    }
    out.push({ x: p.x, z: p.z, nx, nz: nzVal, u: acc });
  }
  return out;
}

export function sampleHorseshoeArc(
  offset: number,
  options: {
    zStartRight?: number;
    zEndLeft?: number;
    thetaStart?: number;
    thetaEnd?: number;
    includeRightFlank?: boolean;
    includeLeftFlank?: boolean;
    arcSteps?: number;
    flankSteps?: number;
  } = {},
): Point2D[] {
  const {
    zStartRight = HALL_PLAN.flankStartZ,
    zEndLeft = HALL_PLAN.flankStartZ,
    thetaStart = 0,
    thetaEnd = Math.PI,
    includeRightFlank = true,
    includeLeftFlank = true,
    arcSteps = 24,
    flankSteps = 6,
  } = options;
  const rx = HALL_PLAN.baseHalfWidth + offset;
  const rz = HALL_PLAN.rearRadiusZ + offset;
  const pts: Array<{ x: number; z: number }> = [];

  if (includeRightFlank && thetaStart <= 1e-4) {
    for (let i = 0; i < flankSteps; i++) {
      const z = lerp(zStartRight, HALL_PLAN.centerZ, i / flankSteps);
      pts.push({ x: horseshoeRightX(z, offset), z });
    }
  }
  const steps = Math.max(2, Math.round((arcSteps * Math.abs(thetaEnd - thetaStart)) / Math.PI));
  for (let i = 0; i <= steps; i++) {
    const th = lerp(thetaStart, thetaEnd, i / steps);
    pts.push({ x: rx * Math.cos(th), z: HALL_PLAN.centerZ + rz * Math.sin(th) });
  }
  if (includeLeftFlank && thetaEnd >= Math.PI - 1e-4) {
    for (let i = 1; i <= flankSteps; i++) {
      const z = lerp(HALL_PLAN.centerZ, zEndLeft, i / flankSteps);
      pts.push({ x: -horseshoeRightX(z, offset), z });
    }
  }
  return buildPolyline(pts);
}

export function sampleFlank(
  side: 1 | -1,
  zFrom: number,
  zTo: number,
  offset = 0,
  steps = 4,
): Point2D[] {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const z = lerp(zFrom, zTo, i / steps);
    pts.push({ x: side * horseshoeRightX(z, offset), z });
  }
  return buildPolyline(pts);
}

export function createRibbonStrip(
  points: ReadonlyArray<Point2D>,
  yBottom: number,
  yTop: number,
  faceInward: boolean,
  uvScaleX = 0.35,
  uvScaleY = 0.5,
  scallopAmp = 0,
  scallopCount = 0,
): BufferGeometry {
  const n = points.length;
  const positions = new Float32Array((n - 1) * 6 * 3);
  const normals = new Float32Array((n - 1) * 6 * 3);
  const uvs = new Float32Array((n - 1) * 6 * 2);
  const totalU = points[n - 1].u || 1;
  const evalOffset = (u: number): number =>
    scallopAmp === 0 || scallopCount === 0 ? 0 : -scallopAmp * Math.abs(Math.sin((u / totalU) * Math.PI * scallopCount));

  let pIdx = 0;
  let uIdx = 0;
  const sign = faceInward ? 1 : -1;

  for (let i = 0; i < n - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const da = evalOffset(a.u);
    const db = evalOffset(b.u);
    const ax = a.x + a.nx * da, az = a.z + a.nz * da;
    const bx = b.x + b.nx * db, bz = b.z + b.nz * db;
    const ex = bx - ax, ez = bz - az;
    const segLen = Math.hypot(ex, ez) || 1;
    let fnx = (-ez / segLen) * sign;
    let fnz = (ex / segLen) * sign;
    const refNx = (a.nx + b.nx) * 0.5 * sign;
    const refNz = (a.nz + b.nz) * 0.5 * sign;
    if (fnx * refNx + fnz * refNz < 0) {
      fnx = -fnx;
      fnz = -fnz;
    }

    const v0: [number, number, number] = [ax, yBottom, az];
    const v1: [number, number, number] = [bx, yBottom, bz];
    const v2: [number, number, number] = [bx, yTop, bz];
    const v3: [number, number, number] = [ax, yTop, az];
    const uv0: [number, number] = [a.u * uvScaleX, 0];
    const uv1: [number, number] = [b.u * uvScaleX, 0];
    const uv2: [number, number] = [b.u * uvScaleX, (yTop - yBottom) * uvScaleY];
    const uv3: [number, number] = [a.u * uvScaleX, (yTop - yBottom) * uvScaleY];

    const cx = -(v2[1] - v0[1]) * (v1[2] - v0[2]);
    const cz = (v1[0] - v0[0]) * (v2[1] - v0[1]);
    const dot = cx * fnx + cz * fnz;
    const verts = dot >= 0 ? [v0, v1, v2, v0, v2, v3] : [v0, v2, v1, v0, v3, v2];
    const tex = dot >= 0 ? [uv0, uv1, uv2, uv0, uv2, uv3] : [uv0, uv2, uv1, uv0, uv3, uv2];

    for (let k = 0; k < 6; k++) {
      positions[pIdx] = verts[k][0];
      positions[pIdx + 1] = verts[k][1];
      positions[pIdx + 2] = verts[k][2];
      normals[pIdx] = fnx;
      normals[pIdx + 1] = 0;
      normals[pIdx + 2] = fnz;
      uvs[uIdx] = tex[k][0];
      uvs[uIdx + 1] = tex[k][1];
      pIdx += 3;
      uIdx += 2;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geo;
}

export function createAnnularFloor(
  innerPts: ReadonlyArray<Point2D>,
  outerPts: ReadonlyArray<Point2D>,
  y: number,
  faceUp: boolean,
): BufferGeometry {
  const n = Math.min(innerPts.length, outerPts.length);
  const positions = new Float32Array((n - 1) * 6 * 3);
  const normals = new Float32Array((n - 1) * 6 * 3);
  const uvs = new Float32Array((n - 1) * 6 * 2);
  const ny = faceUp ? 1 : -1;
  let pIdx = 0;
  let uIdx = 0;

  for (let i = 0; i < n - 1; i++) {
    const i0 = innerPts[i], i1 = innerPts[i + 1];
    const o0 = outerPts[i], o1 = outerPts[i + 1];
    const v0: [number, number, number] = [i0.x, y, i0.z];
    const v1: [number, number, number] = [i1.x, y, i1.z];
    const v2: [number, number, number] = [o1.x, y, o1.z];
    const v3: [number, number, number] = [o0.x, y, o0.z];
    const crossY = (v1[2] - v0[2]) * (v2[0] - v0[0]) - (v1[0] - v0[0]) * (v2[2] - v0[2]);
    const positive = (crossY >= 0) === faceUp;
    const verts = positive ? [v0, v1, v2, v0, v2, v3] : [v0, v2, v1, v0, v3, v2];
    const tex: Array<[number, number]> = positive
      ? [[i0.u * 0.25, 0], [i1.u * 0.25, 0], [o1.u * 0.25, 1], [i0.u * 0.25, 0], [o1.u * 0.25, 1], [o0.u * 0.25, 1]]
      : [[i0.u * 0.25, 0], [o1.u * 0.25, 1], [i1.u * 0.25, 0], [i0.u * 0.25, 0], [o0.u * 0.25, 1], [o1.u * 0.25, 1]];

    for (let k = 0; k < 6; k++) {
      positions[pIdx] = verts[k][0];
      positions[pIdx + 1] = verts[k][1];
      positions[pIdx + 2] = verts[k][2];
      normals[pIdx] = 0;
      normals[pIdx + 1] = ny;
      normals[pIdx + 2] = 0;
      uvs[uIdx] = tex[k][0];
      uvs[uIdx + 1] = tex[k][1];
      pIdx += 3;
      uIdx += 2;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geo;
}

/** Smooth upholstered velvet parapet bolster with subtle forearm/elbow compression
 *  indentation near zNotch and corded lower piping (no boxy rectangle). */
export function createHeroVelvetPadGeometry(
  z0: number,
  z1: number,
  xRail: number,
  yRail: number,
  zNotch: number,
  quality: Quality,
): BufferGeometry {
  const segZ = quality === 'high' ? 32 : 18;
  const segC = quality === 'high' ? 10 : 7;
  const len = (z1 - z0) - 0.16;
  const zStart = z0 + 0.08;
  const padGeo = new CylinderGeometry(0.072, 0.072, len, segC, segZ, false);
  padGeo.rotateX(Math.PI * 0.5);
  padGeo.scale(1.12, 0.86, 1.0);
  padGeo.translate(xRail - 0.026, yRail - 0.155, zStart + len * 0.5);

  const pos = padGeo.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const d = Math.abs(pz - zNotch);
    if (d < 0.42 && py > yRail - 0.16) {
      // Gentle compressed velvet forearm wear near the scar
      const w = 0.5 + 0.5 * Math.cos((d / 0.42) * Math.PI);
      const topBias = clamp01((py - (yRail - 0.16)) / 0.065);
      pos.setY(i, py - w * topBias * 0.018);
      pos.setX(i, px + w * topBias * 0.008);
    }
  }
  padGeo.computeVertexNormals();

  // Subtle lower corded piping seam running full bolster width
  const cord = new CylinderGeometry(0.014, 0.014, len, 6, 1);
  cord.rotateX(Math.PI * 0.5);
  cord.translate(xRail - 0.088, yRail - 0.212, zStart + len * 0.5);
  return mergeNormalized([padGeo, cord]);
}

/** Tiny (~1.8 cm) curved ivory silk filament caught on the inner bevel edge of hero_notch
 *  in 'opera' (matching the patron's glove). Positioned cleanly off the boxEye->notch ray. */
export function createCaughtThreadGeometry(
  xRail: number,
  yRail: number,
  zNotch: number,
): BufferGeometry {
  const parts: BufferGeometry[] = [
    createBoxGeometryAt(0.004, 0.003, 0.010, xRail - 0.052, yRail - 0.010, zNotch + 0.024, 0.35, 0.52, -0.25),
    createBoxGeometryAt(0.003, 0.003, 0.009, xRail - 0.059, yRail - 0.014, zNotch + 0.031, 0.55, 0.28, -0.45),
    createBoxGeometryAt(0.0025, 0.0025, 0.007, xRail - 0.065, yRail - 0.019, zNotch + 0.036, 0.72, -0.10, -0.30),
  ];
  return mergeNormalized(parts);
}

/** Pale maple repair dutchman inlay seated visibly into the carved notch during era === 'repaired'. */
export function createRepairInlayGeometry(
  xCenter: number,
  yTop: number,
  zCenter: number,
): BufferGeometry {
  const parts: BufferGeometry[] = [
    createBoxGeometryAt(0.088, 0.024, 0.036, xCenter - 0.024, yTop - 0.002, zCenter, 0, 0.42, 0.10),
    createBoxGeometryAt(0.078, 0.012, 0.032, xCenter - 0.014, yTop + 0.005, zCenter, 0, 0.42, 0.06),
  ];
  return mergeNormalized(parts);
}

/** Sculpted French Second Empire S-scroll acanthus/palm corbel (local forward +Z). */
export function createCorbelGeometry(quality: Quality): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0, -0.44);
  shape.quadraticCurveTo(0.07, -0.39, 0.09, -0.27);
  shape.quadraticCurveTo(0.20, -0.22, 0.25, -0.09);
  shape.quadraticCurveTo(0.30, -0.04, 0.30, 0);
  shape.closePath();

  const extrude = new ExtrudeGeometry(shape, {
    depth: 0.15,
    bevelEnabled: quality === 'high',
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: quality === 'high' ? 2 : 0,
    curveSegments: quality === 'high' ? 10 : 5,
  });
  extrude.translate(-0.15, 0.22, -0.075);
  extrude.rotateY(Math.PI * 0.5);
  const cap = createBoxGeometryAt(0.22, 0.055, 0.33, 0, 0.22, 0.02);
  return mergeNormalized([extrude, cap]);
}

/** Ornate multi-layered gilded foliate cartouche medallion (local forward +Z). */
export function createMedallionGeometry(quality: Quality): BufferGeometry {
  const seg = quality === 'high' ? 20 : 12;
  const parts: BufferGeometry[] = [];
  const outer = new TorusGeometry(0.28, 0.058, quality === 'high' ? 8 : 5, seg);
  outer.scale(1.22, 0.84, 0.58);
  parts.push(outer);
  const innerRing = new TorusGeometry(0.18, 0.026, 6, seg);
  innerRing.scale(1.18, 0.82, 0.55);
  innerRing.translate(0, 0, 0.025);
  parts.push(innerRing);
  const innerBoss = new SphereGeometry(0.14, quality === 'high' ? 12 : 8, quality === 'high' ? 8 : 5);
  innerBoss.scale(1.28, 0.80, 0.36);
  innerBoss.translate(0, 0, 0.02);
  parts.push(innerBoss);
  const crest = new OctahedronGeometry(0.10, 0);
  crest.scale(1.35, 0.85, 0.46);
  crest.translate(0, 0.29, 0.025);
  parts.push(crest);
  const drop = new OctahedronGeometry(0.08, 0);
  drop.scale(0.95, 1.2, 0.46);
  drop.translate(0, -0.28, 0.025);
  parts.push(drop);
  const volL = new OctahedronGeometry(0.068, 0);
  volL.scale(0.9, 1.35, 0.42);
  volL.translate(-0.34, 0, 0.015);
  parts.push(volL);
  const volR = volL.clone();
  volR.translate(0.68, 0, 0);
  parts.push(volR);
  return mergeNormalized(parts);
}

/** Sculpted draped crimson velvet box swag valance with flanking folds (local forward +Z). */
export function createBoxSwagGeometry(quality: Quality): BufferGeometry {
  const seg = quality === 'high' ? 12 : 7;
  const parts: BufferGeometry[] = [];
  const arc = new TorusGeometry(0.62, 0.11, 6, seg, Math.PI);
  arc.rotateZ(Math.PI);
  arc.scale(1.35, 0.52, 0.55);
  arc.translate(0, 0.02, 0.04);
  parts.push(arc);
  const legL = new CylinderGeometry(0.12, 0.09, 1.15, 6);
  legL.scale(0.85, 1.0, 0.55);
  legL.translate(-0.82, -0.58, 0.03);
  parts.push(legL);
  const legR = legL.clone();
  legR.translate(1.64, 0, 0);
  parts.push(legR);
  return mergeNormalized(parts);
}

export function createFlutedColumnGeometry(radius: number, height: number, quality: Quality): BufferGeometry {
  const seg = quality === 'high' ? 16 : 8;
  const parts: BufferGeometry[] = [];
  const baseH = height * 0.08;
  const capH = height * 0.11;
  const shaftH = height - baseH - capH;

  parts.push(createBoxGeometryAt(radius * 2.6, baseH * 0.45, radius * 2.6, 0, baseH * 0.225, 0));
  const torusBase = new TorusGeometry(radius * 1.12, radius * 0.21, 6, seg);
  torusBase.rotateX(Math.PI * 0.5);
  torusBase.translate(0, baseH * 0.68, 0);
  parts.push(torusBase);

  const shaft = new CylinderGeometry(radius * 0.88, radius * 1.0, shaftH, seg, 1, false);
  shaft.translate(0, baseH + shaftH * 0.5, 0);
  parts.push(shaft);

  const neck = new TorusGeometry(radius * 0.96, radius * 0.12, 5, seg);
  neck.rotateX(Math.PI * 0.5);
  neck.translate(0, baseH + shaftH, 0);
  parts.push(neck);

  const bell = new CylinderGeometry(radius * 1.36, radius * 0.92, capH * 0.68, seg, 1, false);
  bell.translate(0, baseH + shaftH + capH * 0.34, 0);
  parts.push(bell);

  parts.push(createBoxGeometryAt(radius * 2.75, capH * 0.32, radius * 2.75, 0, height - capH * 0.16, 0));
  return mergeNormalized(parts);
}

export function createOperaSeatGeometries(quality: Quality): {
  frameGeo: BufferGeometry;
  cushionGeo: BufferGeometry;
} {
  const frameParts: BufferGeometry[] = [
    createBoxGeometryAt(0.045, 0.44, 0.045, -0.22, 0.22, -0.18),
    createBoxGeometryAt(0.045, 0.44, 0.045, 0.22, 0.22, -0.18),
    createBoxGeometryAt(0.045, 0.42, 0.045, -0.22, 0.21, 0.18),
    createBoxGeometryAt(0.045, 0.42, 0.045, 0.22, 0.21, 0.18),
    createBoxGeometryAt(0.055, 0.04, 0.42, -0.24, 0.62, 0.0),
    createBoxGeometryAt(0.055, 0.04, 0.42, 0.24, 0.62, 0.0),
    createBoxGeometryAt(0.04, 0.20, 0.04, -0.24, 0.50, -0.16),
    createBoxGeometryAt(0.04, 0.20, 0.04, 0.24, 0.50, -0.16),
    createBoxGeometryAt(0.50, 0.06, 0.045, 0, 0.90, 0.21),
    createBoxGeometryAt(0.045, 0.46, 0.045, -0.23, 0.66, 0.20),
    createBoxGeometryAt(0.045, 0.46, 0.045, 0.23, 0.66, 0.20),
  ];
  const cushionParts: BufferGeometry[] = [
    createBoxGeometryAt(0.46, 0.09, 0.42, 0, 0.45, -0.01),
    createBoxGeometryAt(0.44, 0.44, 0.08, 0, 0.68, 0.19, 0.08),
  ];
  if (quality === 'high') {
    const crestCap = new CylinderGeometry(0.16, 0.18, 0.055, 8);
    crestCap.rotateX(Math.PI * 0.5);
    crestCap.translate(0, 0.91, 0.21);
    frameParts.push(crestCap);
  }
  return { frameGeo: mergeNormalized(frameParts), cushionGeo: mergeNormalized(cushionParts) };
}

export function createSconceGeometries(quality: Quality): {
  bracketGeo: BufferGeometry;
  globeGeo: BufferGeometry;
} {
  const seg = quality === 'high' ? 8 : 5;
  const plate = new CylinderGeometry(0.095, 0.11, 0.04, seg);
  plate.rotateX(Math.PI * 0.5);
  plate.scale(0.85, 1.55, 1);
  const bParts: BufferGeometry[] = [
    plate,
    createBoxGeometryAt(0.036, 0.036, 0.19, 0, 0.0, 0.095),
    createBoxGeometryAt(0.32, 0.028, 0.028, 0, 0.0, 0.19),
    createBoxGeometryAt(0.026, 0.09, 0.026, -0.155, 0.055, 0.19),
    createBoxGeometryAt(0.026, 0.09, 0.026, 0.155, 0.055, 0.19),
  ];
  const cupL = new CylinderGeometry(0.052, 0.026, 0.032, seg);
  cupL.translate(-0.155, 0.105, 0.19);
  bParts.push(cupL);
  const cupR = new CylinderGeometry(0.052, 0.026, 0.032, seg);
  cupR.translate(0.155, 0.105, 0.19);
  bParts.push(cupR);

  const gL = new SphereGeometry(0.072, seg, seg);
  gL.scale(1, 1.12, 1);
  gL.translate(-0.155, 0.185, 0.19);
  const gR = new SphereGeometry(0.072, seg, seg);
  gR.scale(1, 1.12, 1);
  gR.translate(0.155, 0.185, 0.19);
  return { bracketGeo: mergeNormalized(bParts), globeGeo: mergeNormalized([gL, gR]) };
}

/** Upgraded sparkling multi-tiered bronze-doré & crystal chandelier with festoon drapes. */
export function createChandelierGeometries(quality: Quality, includeLinks = true): {
  frameGeo: BufferGeometry;
  prismMatrices: Matrix4[];
  globeMatrices: Matrix4[];
  prismGeo: BufferGeometry;
  globeGeo: BufferGeometry;
  chainsGeo: BufferGeometry;
  crownLocalY: number;
} {
  const crownLocalY = 3.15;
  const seg = quality === 'high' ? 30 : 18;
  const tubeSeg = quality === 'high' ? 8 : 5;
  const frameParts: BufferGeometry[] = [];

  const stemProfile = [
    new Vector2(0.01, 0.14),
    new Vector2(0.12, 0.28),
    new Vector2(0.08, 0.55),
    new Vector2(0.22, 0.92),
    new Vector2(0.14, 1.32),
    new Vector2(0.28, 1.65),
    new Vector2(0.15, 2.08),
    new Vector2(0.32, 2.52),
    new Vector2(0.18, 2.86),
    new Vector2(0.38, 3.06),
    new Vector2(0.24, crownLocalY),
  ];
  frameParts.push(new LatheGeometry(stemProfile, quality === 'high' ? 14 : 8));

  const tiers: Array<{ y: number; r: number; tube: number; arms: number }> = [
    { y: 0.62, r: 0.72, tube: 0.056, arms: 0 },
    { y: 1.24, r: 1.88, tube: 0.090, arms: quality === 'high' ? 24 : 12 },
    { y: 1.82, r: 1.46, tube: 0.070, arms: quality === 'high' ? 12 : 6 },
    { y: 2.38, r: 0.98, tube: 0.054, arms: 0 },
    { y: 2.88, r: 0.56, tube: 0.044, arms: 0 },
  ];

  const globeMatrices: Matrix4[] = [];
  const pos = new Vector3();

  for (const tier of tiers) {
    const hoop = new TorusGeometry(tier.r, tier.tube, tubeSeg, seg);
    hoop.rotateX(Math.PI * 0.5);
    hoop.translate(0, tier.y, 0);
    frameParts.push(hoop);

    const spokeCount = tier.r > 1.2 ? 8 : 4;
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      const spoke = new BoxGeometry(0.045, 0.05, tier.r - 0.14);
      spoke.translate(0, tier.y, (tier.r + 0.12) * 0.5);
      spoke.rotateY(a);
      frameParts.push(spoke);
    }

    for (let i = 0; i < tier.arms; i++) {
      const a = (i / tier.arms) * Math.PI * 2;
      const armLen = tier.r > 1.6 ? 0.36 : 0.25;
      const arm = new BoxGeometry(0.032, 0.032, armLen);
      arm.translate(0, tier.y + 0.06, tier.r + armLen * 0.45);
      arm.rotateY(a);
      frameParts.push(arm);
      const cup = new CylinderGeometry(0.058, 0.025, 0.05, 6);
      cup.translate(0, tier.y + 0.11, tier.r + armLen * 0.85);
      cup.rotateY(a);
      frameParts.push(cup);
      pos.set(Math.sin(a) * (tier.r + armLen * 0.85), tier.y + 0.22, Math.cos(a) * (tier.r + armLen * 0.85));
      globeMatrices.push(new Matrix4().makeTranslation(pos.x, pos.y, pos.z));
    }
  }

  const mainBand = new CylinderGeometry(1.90, 1.84, 0.20, seg, 1, true);
  mainBand.translate(0, 1.32, 0);
  frameParts.push(mainBand);

  const upperRibCount = quality === 'high' ? 12 : 8;
  for (let i = 0; i < upperRibCount; i++) {
    const a = (i / upperRibCount) * Math.PI * 2;
    const dx = 1.88 - 0.56;
    const dy = 2.88 - 1.24;
    const rib = new CylinderGeometry(0.018, 0.022, Math.hypot(dx, dy), 5);
    rib.rotateZ(Math.atan2(dx, dy));
    rib.translate((1.88 + 0.56) * 0.5, (1.24 + 2.88) * 0.5, 0);
    rib.rotateY(a);
    frameParts.push(rib);
  }

  const prismMatrices = hangingDrops(quality, tiers, seg, tubeSeg);
  // The fixture uses one draw, including every clasp and foot. The
  // bare frame is available for independent triangle-level joint tests.
  if (includeLinks) frameParts.push(createLampLinks(quality, prismMatrices, globeMatrices));

  const chainParts: BufferGeometry[] = [];
  const chainR = 0.22;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const rod = new CylinderGeometry(0.026, 0.026, 1.0, quality === 'high' ? 8 : 5);
    rod.translate(Math.cos(a) * chainR, -0.5, Math.sin(a) * chainR);
    chainParts.push(rod);
  }
  const centerCable = new CylinderGeometry(0.032, 0.032, 1.0, quality === 'high' ? 8 : 5);
  centerCable.translate(0, -0.5, 0);
  chainParts.push(centerCable);

  // Blown glass shades. Seat the lower neck inside the 52.5 mm burner
  // collar. The returned lip leaves the top open, with a thin inner skin.
  // Same mounts, centre and clearance as the earlier round globes.
  const blown = [[.042,-.091],[.045,-.082],[.046,-.069],[.061,-.056],
    [.077,-.031],[.0818,-.009],[.081,.012],[.074,.033],[.061,.05],
    [.058,.065],[.064,.079],[.071,.084],[.072,.089],[.069,.091],
    [.065,.09],[.064,.086],[.057,.078],[.054,.063],[.056,.048],
    [.07,.029],[.078,.009],[.077,-.021],[.06,-.051],[.042,-.069],[.04,-.091]];
  const neck = quality === 'high' ? blown : blown.filter((_,i)=>i%2===0 || i===13);
  const globeGeo = new LatheGeometry(neck.map(([r,y])=>new Vector2(r,y)),quality==='high'?20:12);

  return {
    frameGeo: mergeNormalized(frameParts),
    prismMatrices,
    globeMatrices,
    prismGeo: createPendant(quality),
    globeGeo: normalizeGeometry(globeGeo),
    chainsGeo: mergeNormalized(chainParts),
    crownLocalY,
  };
}

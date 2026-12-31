/** Exact 3D triangle-level geometry integrity & quill-to-tray contact audit (`tools/libraryroom/quillAudit.ts`).
 *  Shared by both `tests/libraryroom/libraryroom.test.ts` and the internal showcase.
 *  Zero DOM, pure Three.js. */
import { Box3, Mesh, Triangle, Vector3, type Object3D } from 'three';
import { DESK_H } from '../../src/libraryroom/layout';
import {
  TRAY_BASE_Y,
  TRAY_LENGTH,
  TRAY_WIDTH,
  TRAY_X,
  TRAY_YAW,
  TRAY_Z,
} from '../../src/libraryroom/props';

export interface MeshIntegrityResult {
  meshCount: number;
  totalTris: number;
  fractionalMeshes: string[];
  nonFinitePositions: string[];
  badNormals: string[];
  nonFiniteUVs: string[];
}

export interface QuillContactAudit {
  quillTriCount: number;
  trayTriCount: number;
  deskTriCount: number;
  trayIntersections: number;
  deskIntersections: number;
  firstIntersection: string | null;
  overallMinDistMm: number;
  zone1FrontMinDistMm: number;
  zone2SternMinDistMm: number;
  midArchMinDistMm: number;
  nibMinDistMm: number;
  nibMinLocalY: number;
  nibMaxAbsLocalX: number;
  nibMaxLocalZ: number;
  quillMinY: number;
  quillMaxY: number;
  trayMinY: number;
  trayMaxY: number;
  trayToBlotterGapMm: number;
  aoPadFound: boolean;
  aoPadMinY: number;
  aoPadToBlotterGapMm: number;
  aoPadToTrayGapMm: number;
}

interface TriRec {
  tri: Triangle;
  box: Box3;
  minLz: number;
  maxLz: number;
  centLz: number;
}

const _e1 = new Vector3();
const _e2 = new Vector3();
const _dir = new Vector3();
const _pvec = new Vector3();
const _tvec = new Vector3();
const _qvec = new Vector3();
const _closest = new Vector3();

function segTriIntersect(p0: Vector3, p1: Vector3, a: Vector3, b: Vector3, c: Vector3): boolean {
  _dir.subVectors(p1, p0);
  _e1.subVectors(b, a);
  _e2.subVectors(c, a);
  _pvec.crossVectors(_dir, _e2);
  const det = _e1.dot(_pvec);
  if (Math.abs(det) < 1e-12) return false;
  const invDet = 1 / det;
  _tvec.subVectors(p0, a);
  const u = _tvec.dot(_pvec) * invDet;
  if (u < -1e-7 || u > 1 + 1e-7) return false;
  _qvec.crossVectors(_tvec, _e1);
  const v = _dir.dot(_qvec) * invDet;
  if (v < -1e-7 || u + v > 1 + 1e-7) return false;
  const t = _e2.dot(_qvec) * invDet;
  return t >= -1e-7 && t <= 1 + 1e-7;
}

function pointInTri2D(px: number, py: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): boolean {
  const s1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const s2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
  const s3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
  const hasNeg = s1 < -1e-9 || s2 < -1e-9 || s3 < -1e-9;
  const hasPos = s1 > 1e-9 || s2 > 1e-9 || s3 > 1e-9;
  return !(hasNeg && hasPos);
}

function segSeg2D(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const o1 = o(ax, ay, bx, by, cx, cy);
  const o2 = o(ax, ay, bx, by, dx, dy);
  const o3 = o(cx, cy, dx, dy, ax, ay);
  const o4 = o(cx, cy, dx, dy, bx, by);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return true;
  }
  return false;
}

function triTriIntersect(ta: Triangle, boxA: Box3, tb: Triangle, boxB: Box3): boolean {
  if (!boxA.intersectsBox(boxB)) return false;

  if (segTriIntersect(ta.a, ta.b, tb.a, tb.b, tb.c)) return true;
  if (segTriIntersect(ta.b, ta.c, tb.a, tb.b, tb.c)) return true;
  if (segTriIntersect(ta.c, ta.a, tb.a, tb.b, tb.c)) return true;

  if (segTriIntersect(tb.a, tb.b, ta.a, ta.b, ta.c)) return true;
  if (segTriIntersect(tb.b, tb.c, ta.a, ta.b, ta.c)) return true;
  if (segTriIntersect(tb.c, tb.a, ta.a, ta.b, ta.c)) return true;

  // Coplanar fallback
  const nA = new Vector3().subVectors(ta.b, ta.a).cross(new Vector3().subVectors(ta.c, ta.a));
  const nLen = nA.length();
  if (nLen < 1e-12) return false;
  nA.multiplyScalar(1 / nLen);
  const d0 = Math.abs(new Vector3().subVectors(tb.a, ta.a).dot(nA));
  const d1 = Math.abs(new Vector3().subVectors(tb.b, ta.a).dot(nA));
  const d2 = Math.abs(new Vector3().subVectors(tb.c, ta.a).dot(nA));
  if (d0 < 1e-7 && d1 < 1e-7 && d2 < 1e-7) {
    const ax = Math.abs(nA.x);
    const ay = Math.abs(nA.y);
    const az = Math.abs(nA.z);
    const p2 = (v: Vector3): [number, number] =>
      ax >= ay && ax >= az ? [v.y, v.z] : ay >= az ? [v.x, v.z] : [v.x, v.y];
    const [a0x, a0y] = p2(ta.a);
    const [a1x, a1y] = p2(ta.b);
    const [a2x, a2y] = p2(ta.c);
    const [b0x, b0y] = p2(tb.a);
    const [b1x, b1y] = p2(tb.b);
    const [b2x, b2y] = p2(tb.c);
    if (
      pointInTri2D(a0x, a0y, b0x, b0y, b1x, b1y, b2x, b2y) ||
      pointInTri2D(b0x, b0y, a0x, a0y, a1x, a1y, a2x, a2y)
    ) {
      return true;
    }
    const ea: [number, number, number, number][] = [
      [a0x, a0y, a1x, a1y],
      [a1x, a1y, a2x, a2y],
      [a2x, a2y, a0x, a0y],
    ];
    const eb: [number, number, number, number][] = [
      [b0x, b0y, b1x, b1y],
      [b1x, b1y, b2x, b2y],
      [b2x, b2y, b0x, b0y],
    ];
    for (const s1 of ea) {
      for (const s2 of eb) {
        if (segSeg2D(s1[0], s1[1], s1[2], s1[3], s2[0], s2[1], s2[2], s2[3])) return true;
      }
    }
  }
  return false;
}

function segSegDistSq(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s = 0;
  let t = 0;
  const EPS = 1e-12;
  if (a <= EPS && e <= EPS) {
    return rx * rx + ry * ry + rz * rz;
  }
  if (a <= EPS) {
    t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= EPS) {
      s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom !== 0 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }
  const cx = p1.x + d1x * s - (p2.x + d2x * t);
  const cy = p1.y + d1y * s - (p2.y + d2y * t);
  const cz = p1.z + d1z * s - (p2.z + d2z * t);
  return cx * cx + cy * cy + cz * cz;
}

function boxBoxMinDistSq(a: Box3, b: Box3): number {
  const dx = a.max.x < b.min.x ? b.min.x - a.max.x : b.max.x < a.min.x ? a.min.x - b.max.x : 0;
  const dy = a.max.y < b.min.y ? b.min.y - a.max.y : b.max.y < a.min.y ? a.min.y - b.max.y : 0;
  const dz = a.max.z < b.min.z ? b.min.z - a.max.z : b.max.z < a.min.z ? a.min.z - b.max.z : 0;
  return dx * dx + dy * dy + dz * dz;
}

function triTriMinDistSq(ta: Triangle, tb: Triangle): number {
  let best = Infinity;
  const vertsA = [ta.a, ta.b, ta.c];
  const vertsB = [tb.a, tb.b, tb.c];
  for (const v of vertsA) {
    tb.closestPointToPoint(v, _closest);
    const d = v.distanceToSquared(_closest);
    if (d < best) best = d;
  }
  for (const v of vertsB) {
    ta.closestPointToPoint(v, _closest);
    const d = v.distanceToSquared(_closest);
    if (d < best) best = d;
  }
  const ea: [Vector3, Vector3][] = [[ta.a, ta.b], [ta.b, ta.c], [ta.c, ta.a]];
  const eb: [Vector3, Vector3][] = [[tb.a, tb.b], [tb.b, tb.c], [tb.c, tb.a]];
  for (const [p1, q1] of ea) {
    for (const [p2, q2] of eb) {
      const d = segSegDistSq(p1, q1, p2, q2);
      if (d < best) best = d;
    }
  }
  return best;
}

export function auditMeshIntegrity(root: Object3D): MeshIntegrityResult {
  let meshCount = 0;
  let totalTris = 0;
  const fractionalMeshes: string[] = [];
  const nonFinitePositions: string[] = [];
  const badNormals: string[] = [];
  const nonFiniteUVs: string[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    meshCount++;
    const label = obj.name || obj.type;
    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    const nrm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const idx = geo.getIndex();
    const elemCount = idx ? idx.count : pos.count;
    if (elemCount <= 0 || elemCount % 3 !== 0) {
      fractionalMeshes.push(`${label}:${elemCount / 3}`);
    }
    totalTris += elemCount / 3;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        nonFinitePositions.push(`${label}@${i}`);
        break;
      }
    }

    if (!nrm || nrm.count !== pos.count) {
      badNormals.push(`${label}:missing`);
    } else {
      for (let i = 0; i < nrm.count; i++) {
        const nx = nrm.getX(i);
        const ny = nrm.getY(i);
        const nz = nrm.getZ(i);
        const len = Math.hypot(nx, ny, nz);
        if (!Number.isFinite(len) || Math.abs(len - 1) > 0.06) {
          badNormals.push(`${label}@${i}:${len.toFixed(3)}`);
          break;
        }
      }
    }

    if (!uv || uv.count !== pos.count) {
      nonFiniteUVs.push(`${label}:missing`);
    } else {
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i);
        const v = uv.getY(i);
        if (!Number.isFinite(u) || !Number.isFinite(v)) {
          nonFiniteUVs.push(`${label}@${i}`);
          break;
        }
      }
    }
  });

  return { meshCount, totalTris, fractionalMeshes, nonFinitePositions, badNormals, nonFiniteUVs };
}

function toTrayLocal(wx: number, wy: number, wz: number): [number, number, number] {
  const cY = Math.cos(TRAY_YAW);
  const sY = Math.sin(TRAY_YAW);
  const dx = wx - TRAY_X;
  const dz = wz - TRAY_Z;
  // Inverse of: dx = lx*cY + lz*sY, dz = -lx*sY + lz*cY
  const lx = dx * cY - dz * sY;
  const lz = dx * sY + dz * cY;
  const ly = wy - TRAY_BASE_Y;
  return [lx, ly, lz];
}

export function auditQuillContact(root: Object3D): QuillContactAudit {
  root.updateMatrixWorld(true);

  const quillTris: TriRec[] = [];
  const trayTris: TriRec[] = [];
  const deskTris: TriRec[] = [];

  let quillMinY = Infinity;
  let quillMaxY = -Infinity;
  let trayMinY = Infinity;
  let trayMaxY = -Infinity;
  let aoPadFound = false;
  let aoPadMinY = Infinity;
  let aoPadMaxY = -Infinity;
  let nibMinLocalY = Infinity;
  let nibMaxAbsLocalX = 0;
  let nibMaxLocalZ = -Infinity;

  const pushTri = (list: TriRec[], a: Vector3, b: Vector3, c: Vector3) => {
    const [, , lzA] = toTrayLocal(a.x, a.y, a.z);
    const [, , lzB] = toTrayLocal(b.x, b.y, b.z);
    const [, , lzC] = toTrayLocal(c.x, c.y, c.z);
    list.push({
      tri: new Triangle(a, b, c),
      box: new Box3().setFromPoints([a, b, c]),
      minLz: Math.min(lzA, lzB, lzC),
      maxLz: Math.max(lzA, lzB, lzC),
      centLz: (lzA + lzB + lzC) / 3,
    });
  };

  const skipDeskNames = new Set([
    'lib_quill_pen',
    'lib_brass_hardware',
    'lib_contact_ao',
    'lib_lamp_shade',
    'lib_lamp_flame',
    'lib_clear_glass',
    'lib_window_glass',
    'exterior_paris_silhouettes',
    'exterior_sky_backdrop',
    'exterior_smoke_layer_a',
    'exterior_smoke_layer_b',
  ]);

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const pos = obj.geometry.getAttribute('position');
    const idx = obj.geometry.getIndex()?.array;
    const count = idx ? idx.length : pos.count;

    if (obj.name === 'lib_quill_pen') {
      for (let i = 0; i < count; i += 3) {
        const a = new Vector3().fromBufferAttribute(pos, idx ? idx[i] : i).applyMatrix4(obj.matrixWorld);
        const b = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 1] : i + 1).applyMatrix4(obj.matrixWorld);
        const c = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 2] : i + 2).applyMatrix4(obj.matrixWorld);
        for (const v of [a, b, c]) {
          if (v.y < quillMinY) quillMinY = v.y;
          if (v.y > quillMaxY) quillMaxY = v.y;
          const [lx, ly, lz] = toTrayLocal(v.x, v.y, v.z);
          if (lz > 0.082) {
            if (ly < nibMinLocalY) nibMinLocalY = ly;
            if (Math.abs(lx) > nibMaxAbsLocalX) nibMaxAbsLocalX = Math.abs(lx);
            if (lz > nibMaxLocalZ) nibMaxLocalZ = lz;
          }
        }
        pushTri(quillTris, a, b, c);
      }
      return;
    }

    if (obj.name === 'lib_brass_hardware') {
      for (let i = 0; i < count; i += 3) {
        const a = new Vector3().fromBufferAttribute(pos, idx ? idx[i] : i).applyMatrix4(obj.matrixWorld);
        const b = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 1] : i + 1).applyMatrix4(obj.matrixWorld);
        const c = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 2] : i + 2).applyMatrix4(obj.matrixWorld);
        const cx = (a.x + b.x + c.x) / 3;
        const cy = (a.y + b.y + c.y) / 3;
        const cz = (a.z + b.z + c.z) / 3;
        const [lx, , lz] = toTrayLocal(cx, cy, cz);
        if (
          Math.abs(lx) <= TRAY_WIDTH * 0.72 &&
          Math.abs(lz) <= TRAY_LENGTH * 0.56 &&
          cy >= TRAY_BASE_Y - 0.004 &&
          cy <= TRAY_BASE_Y + 0.036
        ) {
          for (const v of [a, b, c]) {
            if (v.y < trayMinY) trayMinY = v.y;
            if (v.y > trayMaxY) trayMaxY = v.y;
          }
          pushTri(trayTris, a, b, c);
        }
      }
      return;
    }

    if (obj.name === 'lib_contact_ao') {
      for (let i = 0; i < count; i += 3) {
        const a = new Vector3().fromBufferAttribute(pos, idx ? idx[i] : i).applyMatrix4(obj.matrixWorld);
        const b = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 1] : i + 1).applyMatrix4(obj.matrixWorld);
        const c = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 2] : i + 2).applyMatrix4(obj.matrixWorld);
        const cx = (a.x + b.x + c.x) / 3;
        const cy = (a.y + b.y + c.y) / 3;
        const cz = (a.z + b.z + c.z) / 3;
        if (Math.hypot(cx - TRAY_X, cz - TRAY_Z) < 0.05 && cy > DESK_H && cy < DESK_H + 0.006) {
          aoPadFound = true;
          for (const v of [a, b, c]) {
            if (v.y < aoPadMinY) aoPadMinY = v.y;
            if (v.y > aoPadMaxY) aoPadMaxY = v.y;
          }
        }
      }
      return;
    }

    if (skipDeskNames.has(obj.name)) return;
    for (let i = 0; i < count; i += 3) {
      const a = new Vector3().fromBufferAttribute(pos, idx ? idx[i] : i).applyMatrix4(obj.matrixWorld);
      const b = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 1] : i + 1).applyMatrix4(obj.matrixWorld);
      const c = new Vector3().fromBufferAttribute(pos, idx ? idx[i + 2] : i + 2).applyMatrix4(obj.matrixWorld);
      const box = new Box3().setFromPoints([a, b, c]);
      if (
        box.max.x < TRAY_X - 0.30 || box.min.x > TRAY_X + 0.30 ||
        box.max.z < TRAY_Z - 0.32 || box.min.z > TRAY_Z + 0.32 ||
        box.max.y < DESK_H - 0.05 || box.min.y > DESK_H + 0.16
      ) {
        continue;
      }
      pushTri(deskTris, a, b, c);
    }
  });

  // Exact triangle-vs-triangle intersections & zone distances
  let trayIntersections = 0;
  let deskIntersections = 0;
  let firstIntersection: string | null = null;
  let overallMinDistSq = Infinity;
  let zone1MinDistSq = Infinity;
  let zone2MinDistSq = Infinity;
  let midArchMinDistSq = Infinity;
  let nibMinDistSq = Infinity;

  for (const qt of quillTris) {
    const inZone1 = qt.centLz >= 0.015 && qt.centLz <= 0.075;
    const inZone2 = qt.centLz >= -0.125 && qt.centLz <= -0.088;
    const inMid = qt.centLz >= -0.050 && qt.centLz <= -0.005;
    const inNib = qt.centLz > 0.082;

    for (const tt of trayTris) {
      if (triTriIntersect(qt.tri, qt.box, tt.tri, tt.box)) {
        trayIntersections++;
        if (!firstIntersection) {
          firstIntersection = `tray@lz=${qt.centLz.toFixed(4)} y=[${qt.box.min.y.toFixed(4)},${qt.box.max.y.toFixed(4)}]`;
        }
      }
      const lb = boxBoxMinDistSq(qt.box, tt.box);
      const needsOverall = lb < overallMinDistSq;
      const needsZ1 = inZone1 && lb < zone1MinDistSq;
      const needsZ2 = inZone2 && lb < zone2MinDistSq;
      const needsMid = inMid && lb < midArchMinDistSq;
      const needsNib = inNib && lb < nibMinDistSq;
      if (!needsOverall && !needsZ1 && !needsZ2 && !needsMid && !needsNib) continue;

      const d2 = triTriMinDistSq(qt.tri, tt.tri);
      if (d2 < overallMinDistSq) overallMinDistSq = d2;
      if (inZone1 && d2 < zone1MinDistSq) zone1MinDistSq = d2;
      if (inZone2 && d2 < zone2MinDistSq) zone2MinDistSq = d2;
      if (inMid && d2 < midArchMinDistSq) midArchMinDistSq = d2;
      if (inNib && d2 < nibMinDistSq) nibMinDistSq = d2;
    }

    for (const dt of deskTris) {
      if (triTriIntersect(qt.tri, qt.box, dt.tri, dt.box)) {
        deskIntersections++;
        if (!firstIntersection) {
          firstIntersection = `desk@lz=${qt.centLz.toFixed(4)} y=[${qt.box.min.y.toFixed(4)},${qt.box.max.y.toFixed(4)}]`;
        }
      }
    }
  }

  const blotterTop = DESK_H + 0.003;
  return {
    quillTriCount: quillTris.length,
    trayTriCount: trayTris.length,
    deskTriCount: deskTris.length,
    trayIntersections,
    deskIntersections,
    firstIntersection,
    overallMinDistMm: +(Math.sqrt(overallMinDistSq) * 1000).toFixed(3),
    zone1FrontMinDistMm: +(Math.sqrt(zone1MinDistSq) * 1000).toFixed(3),
    zone2SternMinDistMm: +(Math.sqrt(zone2MinDistSq) * 1000).toFixed(3),
    midArchMinDistMm: +(Math.sqrt(midArchMinDistSq) * 1000).toFixed(3),
    nibMinDistMm: +(Math.sqrt(nibMinDistSq) * 1000).toFixed(3),
    nibMinLocalY: +nibMinLocalY.toFixed(5),
    nibMaxAbsLocalX: +nibMaxAbsLocalX.toFixed(5),
    nibMaxLocalZ: +nibMaxLocalZ.toFixed(5),
    quillMinY: +quillMinY.toFixed(5),
    quillMaxY: +quillMaxY.toFixed(5),
    trayMinY: +trayMinY.toFixed(5),
    trayMaxY: +trayMaxY.toFixed(5),
    trayToBlotterGapMm: +((trayMinY - blotterTop) * 1000).toFixed(3),
    aoPadFound,
    aoPadMinY: +aoPadMinY.toFixed(5),
    aoPadToBlotterGapMm: +((aoPadMinY - blotterTop) * 1000).toFixed(3),
    aoPadToTrayGapMm: +((trayMinY - aoPadMaxY) * 1000).toFixed(3),
  };
}

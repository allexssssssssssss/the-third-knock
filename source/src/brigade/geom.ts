/** Shared pure-Three.js geometry & IK helpers for A9 1873 street fire brigade (`src/brigade`).
 *  Zero DOM, zero external imports beyond three, zero Math.random/Date.now. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';

export interface RingPoint {
  x: number;
  y: number;
  z: number;
}

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v <= lo ? lo : v >= hi ? hi : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

/** Deterministic mulberry32 PRNG. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tag an object tree with required A9 evidence metadata ('invented'). */
export function tagEvidence(root: Object3D, basis: string): void {
  root.traverse((obj) => {
    obj.userData.evidence = 'invented';
    obj.userData.basis = basis;
  });
}

const _tmpColor = new Color();

/** Convert geometry to non-indexed, ensure finite unit normals & UVs, and fill vertex color. */
export function colorizeGeo(raw: BufferGeometry, colorHex: number): BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position');
  const count = pos.count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
  }
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) {
    const nx = nrm.getX(i);
    const ny = nrm.getY(i);
    const nz = nrm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      nrm.setXYZ(i, nx / len, ny / len, nz / len);
    } else {
      nrm.setXYZ(i, 0, 1, 0);
    }
  }
  _tmpColor.setHex(colorHex);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = _tmpColor.r;
    cols[i * 3 + 1] = _tmpColor.g;
    cols[i * 3 + 2] = _tmpColor.b;
  }
  g.setAttribute('color', new BufferAttribute(cols, 3));
  return g;
}

/** Merge vertex-colored non-indexed geometries and dispose inputs. */
export function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  let totalVerts = 0;
  for (const p of parts) totalVerts += p.getAttribute('position').count;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const p of parts) {
    const pos = p.getAttribute('position');
    const nrm = p.getAttribute('normal');
    const uv = p.getAttribute('uv');
    const col = p.getAttribute('color');
    const count = pos.count;
    for (let i = 0; i < count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      if (nrm) {
        const nx = nrm.getX(i);
        const ny = nrm.getY(i);
        const nz = nrm.getZ(i);
        const len = Math.hypot(nx, ny, nz) || 1;
        normals[i3] = nx / len;
        normals[i3 + 1] = ny / len;
        normals[i3 + 2] = nz / len;
      } else {
        normals[i3 + 1] = 1;
      }
      if (uv) {
        uvs[i2] = uv.getX(i);
        uvs[i2 + 1] = uv.getY(i);
      }
      if (col) {
        colors[i3] = col.getX(i);
        colors[i3 + 1] = col.getY(i);
        colors[i3 + 2] = col.getZ(i);
      } else {
        colors[i3] = 1;
        colors[i3 + 1] = 1;
        colors[i3 + 2] = 1;
      }
    }
    offset += count;
    p.dispose();
  }

  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(positions, 3));
  out.setAttribute('normal', new BufferAttribute(normals, 3));
  out.setAttribute('uv', new BufferAttribute(uvs, 2));
  out.setAttribute('color', new BufferAttribute(colors, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/** Build a smooth outward-normal lofted BufferGeometry from cross-section rings, vertex-colored. */
export function createLoftedGeo(
  rings: RingPoint[][],
  colorHex: number,
  capStart = true,
  capEnd = true,
  uvRepeatU = 1,
  uvRepeatV = 1,
): BufferGeometry {
  const numRings = rings.length;
  const segs = rings[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < numRings; r++) {
    const v = numRings > 1 ? (r / (numRings - 1)) * uvRepeatV : 0;
    const ring = rings[r];
    for (let s = 0; s <= segs; s++) {
      const p = ring[s % segs];
      positions.push(p.x, p.y, p.z);
      uvs.push((s / segs) * uvRepeatU, v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < numRings - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capStart) {
    let cx = 0, cy = 0, cz = 0;
    for (const p of rings[0]) { cx += p.x; cy += p.y; cz += p.z; }
    cx /= segs; cy /= segs; cz /= segs;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0);
    for (let s = 0; s < segs; s++) indices.push(centerIdx, s, s + 1);
  }

  if (capEnd) {
    const last = rings[numRings - 1];
    let cx = 0, cy = 0, cz = 0;
    for (const p of last) { cx += p.x; cy += p.y; cz += p.z; }
    cx /= segs; cy /= segs; cz /= segs;
    const centerIdx = positions.length / 3;
    const base = (numRings - 1) * stride;
    positions.push(cx, cy, cz);
    uvs.push(0.5, uvRepeatV);
    for (let s = 0; s < segs; s++) indices.push(centerIdx, base + s + 1, base + s);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Verify outward normal orientation on mid ring
  const midRing = Math.floor(numRings * 0.5);
  let cx = 0, cy = 0, cz = 0;
  for (const p of rings[midRing]) { cx += p.x; cy += p.y; cz += p.z; }
  cx /= segs; cy /= segs; cz /= segs;
  const tv = rings[midRing][0];
  const nrm = geo.getAttribute('normal') as BufferAttribute;
  const idx = midRing * stride;
  const dot = (tv.x - cx) * nrm.getX(idx) + (tv.y - cy) * nrm.getY(idx) + (tv.z - cz) * nrm.getZ(idx);
  if (dot < 0) {
    const ix = geo.getIndex()!;
    for (let i = 0; i < ix.count; i += 3) {
      const tmp = ix.getX(i + 1);
      ix.setX(i + 1, ix.getX(i + 2));
      ix.setX(i + 2, tmp);
    }
    ix.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return colorizeGeo(geo, colorHex);
}

/** Generate an elliptical cross-section ring around Y axis. */
export function ellipseRing(
  segs: number,
  y: number,
  rx: number,
  rz: number,
  ox = 0,
  oz = 0,
): RingPoint[] {
  const ring: RingPoint[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ring.push({ x: Math.cos(a) * rx + ox, y, z: Math.sin(a) * rz + oz });
  }
  return ring;
}

export function makeBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return colorizeGeo(g, colorHex);
}

export function makeStrut(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  w: number,
  d: number,
  colorHex: number,
): BufferGeometry {
  const a = new Vector3(ax, ay, az);
  const b = new Vector3(bx, by, bz);
  const dir = new Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new BoxGeometry(w, Math.max(0.002, len), d);
  if (len > 1e-6) {
    const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
    g.applyQuaternion(quat);
  }
  g.translate((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  return colorizeGeo(g, colorHex);
}

export function makeCyl(
  rTop: number,
  rBot: number,
  h: number,
  radialSegments: number,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  rx = 0,
  ry = 0,
  rz = 0,
  openEnded = false,
): BufferGeometry {
  const g = new CylinderGeometry(rTop, rBot, h, radialSegments, 1, openEnded);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return colorizeGeo(g, colorHex);
}

export function makeSphere(
  radius: number,
  wSeg: number,
  hSeg: number,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  sx = 1,
  sy = 1,
  sz = 1,
): BufferGeometry {
  const g = new SphereGeometry(radius, wSeg, hSeg);
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return colorizeGeo(g, colorHex);
}

export function makeLathe(
  profile: ReadonlyArray<readonly [number, number]>,
  segments: number,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  const pts = profile.map(([r, py]) => new Vector2(r, py));
  const g = new LatheGeometry(pts, segments);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return colorizeGeo(g, colorHex);
}

export function makeTube(
  points: ReadonlyArray<readonly [number, number, number]>,
  tubularSegments: number,
  radius: number,
  radialSegments: number,
  colorHex: number,
  closed = false,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    points.map(([px, py, pz]) => new Vector3(px, py, pz)),
    closed,
    'centripetal',
  );
  const g = new TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
  return colorizeGeo(g, colorHex);
}

export function applyMetricBoxUVs(geo: BufferGeometry, tileMeters = 1.0): BufferGeometry {
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  if (!pos || !nrm || !uv) return geo;
  const inv = 1 / Math.max(0.05, tileMeters);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (az >= ax && az >= ay) uv.setXY(i, x * inv, y * inv);
    else if (ax >= ay && ax >= az) uv.setXY(i, z * inv, y * inv);
    else uv.setXY(i, x * inv, z * inv);
  }
  uv.needsUpdate = true;
  return geo;
}

// Scratch math objects for zero-allocation IK
const _ikDir = new Vector3();
const _ikPole = new Vector3();
const _ikRight = new Vector3();
const _ikUp = new Vector3();
const _ikBasis = new Matrix4();

/** Exact zero-allocation two-bone analytic IK solver (law of cosines).
 *  Writes the mid-joint (elbow or knee) position into outMid. */
export function solveTwoBoneIK(
  rootPos: Vector3,
  targetPos: Vector3,
  poleDir: Vector3,
  len1: number,
  len2: number,
  outMid: Vector3,
): void {
  _ikDir.subVectors(targetPos, rootPos);
  const rawDist = _ikDir.length();
  const minDist = Math.abs(len1 - len2) + 0.015;
  const maxDist = (len1 + len2) * 0.996;
  const dist = clamp(rawDist, minDist, maxDist);
  if (rawDist > 1e-6) _ikDir.multiplyScalar(1 / rawDist);
  else _ikDir.set(0, -1, 0);

  // Project pole direction perpendicular to root->target ray
  _ikPole.copy(poleDir).addScaledVector(_ikDir, -poleDir.dot(_ikDir));
  if (_ikPole.lengthSq() < 1e-8) {
    _ikPole.set(0, 0, 1).addScaledVector(_ikDir, -_ikDir.z);
    if (_ikPole.lengthSq() < 1e-8) _ikPole.set(1, 0, 0);
  }
  _ikPole.normalize();

  const cosA = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const along = len1 * cosA;
  const perp = Math.sqrt(Math.max(0, len1 * len1 - along * along));

  outMid.copy(rootPos).addScaledVector(_ikDir, along).addScaledVector(_ikPole, perp);
}

/** Orient an object whose local +Y runs from origin (0,0,0) to (0,1,0) along segment a -> b.
 *  Uses refDir as stable bend-plane hint to prevent roll-flipping. */
export function orientLimbBetween(
  obj: Object3D,
  a: Vector3,
  b: Vector3,
  refDir: Vector3,
): void {
  obj.position.copy(a);
  _ikUp.subVectors(b, a);
  const len = _ikUp.length();
  if (len < 1e-6) return;
  _ikUp.multiplyScalar(1 / len);

  // Make X perpendicular to Y using refDir
  _ikRight.crossVectors(_ikUp, refDir);
  if (_ikRight.lengthSq() < 1e-8) {
    _ikRight.set(1, 0, 0).addScaledVector(_ikUp, -_ikUp.x);
  }
  _ikRight.normalize();
  _ikPole.crossVectors(_ikRight, _ikUp).normalize();
  _ikBasis.makeBasis(_ikRight, _ikUp, _ikPole);
  obj.quaternion.setFromRotationMatrix(_ikBasis);
}

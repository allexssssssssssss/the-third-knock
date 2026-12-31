/** Shared pure-Three.js geometry helpers for A8 working backstage (`src/backstage`).
 *  Zero DOM, zero external imports beyond three, zero Math.random/Date.now. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';

/** Moynet 1/24 stage rake angle (radians). Positive +X rotation raises -Z (upstage). */
export const RAKE_ANGLE = Math.atan(1 / 24);

/** Stage floor height in world metres at depth z (<= 0). Matches src/theatre/stage.ts. */
export function stageFloorY(z: number): number {
  return -z / 24;
}

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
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

/** Tag an object tree with required evidence metadata. */
export function tagEvidence(
  root: Object3D,
  evidence: 'invented' | 'estimate',
  basis: string,
): void {
  root.traverse((obj) => {
    obj.userData.evidence = evidence;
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

/** Create a transformed vertex-colored box. */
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

/** Create a strut connecting point a -> b with rectangular cross-section (w, d). */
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
    const up = new Vector3(0, 1, 0);
    const axis = dir.clone().normalize();
    const quat = new Quaternion().setFromUnitVectors(up, axis);
    g.applyQuaternion(quat);
  }
  g.translate((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  return colorizeGeo(g, colorHex);
}

/** Create a transformed vertex-colored cylinder. */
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

/** Create a transformed vertex-colored sphere. */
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

/** Create a transformed vertex-colored LatheGeometry from [r, y] profile pairs. */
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

/** Create a vertex-colored TubeGeometry along a smooth Catmull-Rom curve. */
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

/** Re-project box/triplanar UVs at uniform metric scale to prevent stretching. */
export function applyMetricBoxUVs(geo: BufferGeometry, tileMeters = 1.6): BufferGeometry {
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
    if (az >= ax && az >= ay) {
      uv.setXY(i, x * inv, y * inv);
    } else if (ax >= ay && ax >= az) {
      uv.setXY(i, z * inv, y * inv);
    } else {
      uv.setXY(i, x * inv, z * inv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** Create a planar UV-mapped quad facing +Z (front / auditorium side). */
export function makeCanvasQuad(
  w: number,
  h: number,
  cx: number,
  cy: number,
  cz: number,
  u0 = 0,
  v0 = 0,
  u1 = 1,
  v1 = 1,
  colorHex = 0xffffff,
): BufferGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pos = new Float32Array([
    cx - hw, cy - hh, cz,
    cx + hw, cy - hh, cz,
    cx + hw, cy + hh, cz,
    cx - hw, cy - hh, cz,
    cx + hw, cy + hh, cz,
    cx - hw, cy + hh, cz,
  ]);
  const nrm = new Float32Array([
    0, 0, 1,  0, 0, 1,  0, 0, 1,
    0, 0, 1,  0, 0, 1,  0, 0, 1,
  ]);
  const uv = new Float32Array([
    u0, v0,
    u1, v0,
    u1, v1,
    u0, v0,
    u1, v1,
    u0, v1,
  ]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nrm, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return colorizeGeo(g, colorHex);
}

/** Create a planar UV-mapped quad facing -Z (reverse / backstage side).
 *  Front-face winding points strictly toward -Z so it never renders from the hall side. */
export function makeBackCanvasQuad(
  w: number,
  h: number,
  cx: number,
  cy: number,
  cz: number,
  u0 = 0,
  v0 = 0,
  u1 = 1,
  v1 = 1,
  colorHex = 0xffffff,
): BufferGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pos = new Float32Array([
    cx + hw, cy - hh, cz,
    cx - hw, cy - hh, cz,
    cx - hw, cy + hh, cz,
    cx + hw, cy - hh, cz,
    cx - hw, cy + hh, cz,
    cx + hw, cy + hh, cz,
  ]);
  const nrm = new Float32Array([
    0, 0, -1,  0, 0, -1,  0, 0, -1,
    0, 0, -1,  0, 0, -1,  0, 0, -1,
  ]);
  const uv = new Float32Array([
    u0, v0,
    u1, v0,
    u1, v1,
    u0, v0,
    u1, v1,
    u0, v1,
  ]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nrm, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return colorizeGeo(g, colorHex);
}

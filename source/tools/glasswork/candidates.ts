/** A18 — Faceted crystal pendant candidates & geometric/photometric study helpers (`tools/glasswork/candidates.ts`).
 *  Compares:
 *    - `orig`: exact replica of `src/theatre/geometry.ts` OctahedronGeometry(0.11, 0) scaled (0.65, 1, 0.65)
 *    - `cutA`: French staggered-facet pear-drop (*pendeloque à facettes décalées*) — 60 tris high / 24 low
 *    - `cutB`: Parisian flattened almond drop (*amande / poire aplatie*) — 48 tris high / 24 low
 *  All candidates return closed, non-indexed, outward-oriented 2-manifold BufferGeometries with
 *  exact anchors [0,0,0] and [0,0.22,0], max horizontal radius <= 0.0715 m, flat normals, UV & linear RGB color. */
import { BufferAttribute, BufferGeometry, OctahedronGeometry, Vector3 } from 'three';
import type { Quality } from '../../src/contracts';

export type VariantId = 'orig' | 'cutA' | 'cutB';

export interface RingSpec {
  readonly y: number;
  readonly rx: number;
  readonly rz: number;
  readonly phase: number;
  /** Optical crystal mass/thickness base color in linear RGB [0..1] (orientation-independent!). */
  readonly color: readonly [number, number, number];
}

export interface PendantSpec {
  readonly id: VariantId;
  readonly label: string;
  readonly segments: number;
  readonly bottomColor: readonly [number, number, number];
  readonly topColor: readonly [number, number, number];
  readonly rings: readonly RingSpec[];
}

export interface PendantMetrics {
  id: VariantId;
  quality: Quality;
  triangles: number;
  maxRadius: number;
  minY: number;
  maxY: number;
  signedVolumeCm3: number;
  silhouetteAreaMin: number;
  silhouetteAreaMean: number;
  silhouetteAreaMax: number;
  silhouetteDeltaMeanPct: number;
  silhouetteDeltaMinPct: number;
  avgVisibleFrontFacets: number;
  avgSpecularFacets: number;
  glintPeakRatio: number;
  glintCoveragePct: number;
}

export interface ConvexityAudit {
  uniqueVerts: number;
  undirectedEdges: number;
  faces: number;
  euler: number;
  signedVolume: number;
  openEdges: number;
  duplicateDirectedEdges: number;
  maxHalfSpaceDot: number;
  badHalfSpaceFaces: number;
  concaveEdges: number;
  maxConcaveDeg: number;
}

/** Pure 3D convexity, half-space, adjacent-edge dihedral & 2-manifold audit. */
export function auditConvexity(geo: BufferGeometry): ConvexityAudit {
  const pos = geo.getAttribute('position');
  const vKey = (x: number, y: number, z: number): string =>
    `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;

  const vertMap = new Map<string, number>();
  const uniqueVerts: Vector3[] = [];
  const getVid = (v: Vector3): number => {
    const k = vKey(v.x, v.y, v.z);
    let id = vertMap.get(k);
    if (id === undefined) {
      id = uniqueVerts.length;
      vertMap.set(k, id);
      uniqueVerts.push(v.clone());
    }
    return id;
  };

  const triCount = pos.count / 3;
  const tris: [number, number, number][] = [];
  const normals: Vector3[] = [];
  const edgeFace = new Map<string, number>();
  const undirSet = new Set<string>();
  let duplicateDirectedEdges = 0;
  let signedVolume = 0;

  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const ia = getVid(a);
    const ib = getVid(b);
    const ic = getVid(c);
    tris.push([ia, ib, ic]);

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    const n = new Vector3().crossVectors(ab, ac).normalize();
    normals.push(n);
    signedVolume += a.dot(new Vector3().crossVectors(b, c)) / 6;

    for (const [u, w] of [[ia, ib], [ib, ic], [ic, ia]] as const) {
      const dk = `${u}->${w}`;
      if (edgeFace.has(dk)) duplicateDirectedEdges++;
      edgeFace.set(dk, tris.length - 1);
      undirSet.add(u < w ? `${u}|${w}` : `${w}|${u}`);
    }
  }

  // Half-space check: for EVERY triangle face and EVERY vertex v, dot(n, v - a) <= 1e-6
  let maxHalfSpaceDot = -Infinity;
  let badHalfSpaceFaces = 0;
  const dTmp = new Vector3();
  for (let ti = 0; ti < tris.length; ti++) {
    const aV = uniqueVerts[tris[ti][0]];
    const n = normals[ti];
    let faceMax = -Infinity;
    for (let vi = 0; vi < uniqueVerts.length; vi++) {
      const d = dTmp.subVectors(uniqueVerts[vi], aV).dot(n);
      if (d > faceMax) faceMax = d;
    }
    if (faceMax > maxHalfSpaceDot) maxHalfSpaceDot = faceMax;
    if (faceMax > 1e-6) badHalfSpaceFaces++;
  }

  // Adjacent-edge dihedral check
  let openEdges = 0;
  let concaveEdges = 0;
  let maxConcaveDeg = 0;
  const edgeDir = new Vector3();
  const cN = new Vector3();
  for (const [dk, t1] of edgeFace.entries()) {
    const [uStr, wStr] = dk.split('->');
    const u = Number(uStr);
    const w = Number(wStr);
    const t2 = edgeFace.get(`${w}->${u}`);
    if (t2 === undefined) {
      openEdges++;
      continue;
    }
    if (u > w) continue;
    const n1 = normals[t1];
    const n2 = normals[t2];
    edgeDir.subVectors(uniqueVerts[w], uniqueVerts[u]).normalize();
    cN.crossVectors(n1, n2);
    const s = cN.dot(edgeDir);
    const dotN = Math.max(-1, Math.min(1, n1.dot(n2)));
    const angDeg = (Math.acos(dotN) * 180) / Math.PI;
    if (s < -1e-6 && angDeg > 1e-4) {
      concaveEdges++;
      if (angDeg > maxConcaveDeg) maxConcaveDeg = angDeg;
    }
  }

  return {
    uniqueVerts: uniqueVerts.length,
    undirectedEdges: undirSet.size,
    faces: triCount,
    euler: uniqueVerts.length - undirSet.size + triCount,
    signedVolume: +signedVolume.toFixed(9),
    openEdges,
    duplicateDirectedEdges,
    maxHalfSpaceDot: +maxHalfSpaceDot.toFixed(8),
    badHalfSpaceFaces,
    concaveEdges,
    maxConcaveDeg: +maxConcaveDeg.toFixed(4),
  };
}

/** Exact archive of the delivered A18 pendant (for A19 regression & visual comparison). */
export function createA18Pendant(quality: Quality): BufferGeometry {
  if (quality === 'high') {
    return buildFacetedPendant(
      6,
      [
        { y: 0.048, rx: 0.0560, rz: 0.0560, phase: 0, color: [0.85, 0.85, 0.84] },
        { y: 0.092, rx: 0.0712, rz: 0.0712, phase: Math.PI / 6, color: [0.89, 0.89, 0.88] },
        { y: 0.138, rx: 0.0595, rz: 0.0595, phase: 0, color: [0.93, 0.93, 0.92] },
        { y: 0.172, rx: 0.0420, rz: 0.0420, phase: Math.PI / 6, color: [0.96, 0.96, 0.95] },
        { y: 0.198, rx: 0.0205, rz: 0.0205, phase: 0, color: [0.99, 0.99, 0.98] },
      ],
      [0.83, 0.83, 0.82],
      [0.99, 0.99, 0.98],
      'Archived A18 pendant baseline (has concave edges at upper staggered rings)',
    );
  }
  return buildFacetedPendant(
    4,
    [
      { y: 0.076, rx: 0.0712, rz: 0.0712, phase: 0, color: [0.86, 0.86, 0.85] },
      { y: 0.148, rx: 0.0520, rz: 0.0520, phase: Math.PI / 4, color: [0.93, 0.93, 0.92] },
      { y: 0.190, rx: 0.0240, rz: 0.0240, phase: 0, color: [0.98, 0.98, 0.97] },
    ],
    [0.83, 0.83, 0.82],
    [0.99, 0.99, 0.98],
    'Archived A18 pendant baseline (low, has concave edges at .148 and .190)',
  );
}

const _ab = new Vector3();
const _ac = new Vector3();
const _n = new Vector3();
const _cent = new Vector3();
const _ref = new Vector3(0, 0.11, 0);

/** Pure manifold builder generating a closed, non-indexed, outward flat-shaded pendant. */
export function buildFacetedPendant(
  segments: number,
  rings: readonly RingSpec[],
  bottomColor: readonly [number, number, number],
  topColor: readonly [number, number, number],
  basis: string,
): BufferGeometry {
  const N = segments;
  const ringPts: Vector3[][] = rings.map((r) => {
    const pts: Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + r.phase;
      pts.push(new Vector3(Math.sin(a) * r.rx, r.y, Math.cos(a) * r.rz));
    }
    return pts;
  });

  const bottom = new Vector3(0, 0, 0);
  const top = new Vector3(0, 0.22, 0);

  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  let triIdx = 0;

  const pushTri = (
    a: Vector3,
    b: Vector3,
    c: Vector3,
    ca: readonly [number, number, number],
    cb: readonly [number, number, number],
    cc: readonly [number, number, number],
  ) => {
    // Guarantee outward orientation against drop interior centroid [0, 0.11, 0]
    _ab.subVectors(b, a);
    _ac.subVectors(c, a);
    _n.crossVectors(_ab, _ac);
    _cent.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(_ref);
    let v0 = a, v1 = b, v2 = c;
    let c0 = ca, c1 = cb, c2 = cc;
    if (_n.dot(_cent) < 0) {
      v1 = c;
      v2 = b;
      c1 = cc;
      c2 = cb;
      _ab.subVectors(v1, v0);
      _ac.subVectors(v2, v0);
      _n.crossVectors(_ab, _ac);
    }
    _n.normalize();

    // Subtle orientation-independent optical clarity jitter (+-0.018), linear RGB clamped [0.78, 1.0]
    const h = Math.sin(triIdx * 12.9898 + 4.1414) * 43758.5453;
    const jitter = ((h - Math.floor(h)) - 0.5) * 0.036;
    triIdx++;

    const verts = [v0, v1, v2];
    const cols = [c0, c1, c2];
    for (let k = 0; k < 3; k++) {
      const v = verts[k];
      pos.push(v.x, v.y, v.z);
      nrm.push(_n.x, _n.y, _n.z);
      const u = Math.atan2(v.x, v.z) / (Math.PI * 2) + 0.5;
      uv.push(u, v.y / 0.22);
      col.push(
        Math.min(1, Math.max(0.78, cols[k][0] + jitter)),
        Math.min(1, Math.max(0.78, cols[k][1] + jitter)),
        Math.min(1, Math.max(0.78, cols[k][2] + jitter)),
      );
    }
  };

  // Bottom pavilion fan (anchored exactly at [0, 0, 0])
  const first = ringPts[0];
  const firstC = rings[0].color;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    pushTri(bottom, first[j], first[i], bottomColor, firstC, firstC);
  }

  // Intermediate staggered facet bands (flip diagonal with phase sign so staggered rings stay strictly convex!)
  for (let r = 0; r < rings.length - 1; r++) {
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    const loC = rings[r].color;
    const hiC = rings[r + 1].color;
    const dPh = rings[r + 1].phase - rings[r].phase;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (dPh >= -1e-6) {
        pushTri(lo[i], lo[j], hi[i], loC, loC, hiC);
        pushTri(lo[j], hi[j], hi[i], loC, hiC, hiC);
      } else {
        pushTri(lo[i], lo[j], hi[j], loC, loC, hiC);
        pushTri(lo[i], hi[j], hi[i], loC, hiC, hiC);
      }
    }
  }

  // Top bevel crown fan (anchored exactly at [0, 0.22, 0])
  const last = ringPts[rings.length - 1];
  const lastC = rings[rings.length - 1].color;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    pushTri(top, last[i], last[j], topColor, lastC, lastC);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.userData = { evidence: 'invented', basis };
  return geo;
}

/** Exact replica of `src/theatre/geometry.ts` octahedral drop (8 triangles). */
export function createOriginalOctahedron(): BufferGeometry {
  const raw = new OctahedronGeometry(0.11, 0);
  raw.scale(0.65, 1.0, 0.65);
  raw.translate(0, 0.11, 0);
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  // Ensure flat face normals match normalizeGeometry behavior
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(pos, i);
    const b = new Vector3().fromBufferAttribute(pos, i + 1);
    const c = new Vector3().fromBufferAttribute(pos, i + 2);
    const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
    nrm.setXYZ(i, n.x, n.y, n.z);
    nrm.setXYZ(i + 1, n.x, n.y, n.z);
    nrm.setXYZ(i + 2, n.x, n.y, n.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData = { evidence: 'invented', basis: 'Baseline replica of existing chandelier octahedron drop' };
  return g;
}

/** Candidate A: Classic 1873 French staggered-facet pear-drop (*pendeloque à facettes décalées*). */
export function createCutAPendeloque(quality: Quality): BufferGeometry {
  if (quality === 'high') {
    return buildFacetedPendant(
      6,
      [
        { y: 0.048, rx: 0.0560, rz: 0.0560, phase: 0, color: [0.85, 0.85, 0.84] },
        { y: 0.092, rx: 0.0712, rz: 0.0712, phase: Math.PI / 6, color: [0.89, 0.89, 0.88] },
        { y: 0.138, rx: 0.0595, rz: 0.0595, phase: 0, color: [0.93, 0.93, 0.92] },
        { y: 0.172, rx: 0.0420, rz: 0.0420, phase: Math.PI / 6, color: [0.96, 0.96, 0.95] },
        { y: 0.198, rx: 0.0205, rz: 0.0205, phase: 0, color: [0.99, 0.99, 0.98] },
      ],
      [0.83, 0.83, 0.82],
      [0.99, 0.99, 0.98],
      'Artistic reconstruction of 1873 French staggered-facet crystal pendeloque (high: 60 tris)',
    );
  }
  return buildFacetedPendant(
    4,
    [
      { y: 0.076, rx: 0.0712, rz: 0.0712, phase: 0, color: [0.86, 0.86, 0.85] },
      { y: 0.148, rx: 0.0520, rz: 0.0520, phase: Math.PI / 4, color: [0.93, 0.93, 0.92] },
      { y: 0.190, rx: 0.0240, rz: 0.0240, phase: 0, color: [0.98, 0.98, 0.97] },
    ],
    [0.83, 0.83, 0.82],
    [0.99, 0.99, 0.98],
    'Artistic reconstruction of 1873 French staggered-facet crystal pendeloque (low: 24 tris)',
  );
}

/** Candidate B: Parisian flattened almond drop (*amande / poire aplatie*) with broad tables & side chamfers. */
export function createCutBAlmond(quality: Quality): BufferGeometry {
  if (quality === 'high') {
    return buildFacetedPendant(
      8,
      [
        { y: 0.068, rx: 0.0712, rz: 0.0500, phase: Math.PI / 8, color: [0.87, 0.87, 0.86] },
        { y: 0.146, rx: 0.0540, rz: 0.0380, phase: Math.PI / 8, color: [0.93, 0.93, 0.92] },
        { y: 0.186, rx: 0.0270, rz: 0.0200, phase: Math.PI / 8, color: [0.98, 0.98, 0.97] },
      ],
      [0.84, 0.84, 0.83],
      [0.98, 0.98, 0.97],
      'Artistic reconstruction of Parisian flattened almond crystal drop (high: 48 tris)',
    );
  }
  return buildFacetedPendant(
    4,
    [
      { y: 0.070, rx: 0.0712, rz: 0.0500, phase: 0, color: [0.86, 0.86, 0.85] },
      { y: 0.148, rx: 0.0520, rz: 0.0370, phase: Math.PI / 4, color: [0.93, 0.93, 0.92] },
      { y: 0.188, rx: 0.0250, rz: 0.0190, phase: 0, color: [0.98, 0.98, 0.97] },
    ],
    [0.84, 0.84, 0.83],
    [0.98, 0.98, 0.97],
    'Artistic reconstruction of Parisian flattened almond crystal drop (low: 24 tris)',
  );
}

/** Rasterized exact orthographic side silhouette area over [-0.08..0.08] x [0..0.22]. */
export function measureSilhouetteAreaAtAzimuth(geo: BufferGeometry, azRad: number, res = 160): number {
  const pos = geo.getAttribute('position');
  const c = Math.cos(azRad);
  const s = Math.sin(azRad);
  const xMin = -0.08;
  const xSpan = 0.16;
  const ySpan = 0.22;
  const w = res;
  const h = Math.round(res * (ySpan / xSpan));
  const mask = new Uint8Array(w * h);

  const edge = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
    (px - ax) * (by - ay) - (py - ay) * (bx - ax);

  for (let i = 0; i < pos.count; i += 3) {
    const x0 = pos.getX(i) * c + pos.getZ(i) * s;
    const y0 = pos.getY(i);
    const x1 = pos.getX(i + 1) * c + pos.getZ(i + 1) * s;
    const y1 = pos.getY(i + 1);
    const x2 = pos.getX(i + 2) * c + pos.getZ(i + 2) * s;
    const y2 = pos.getY(i + 2);
    const area2 = edge(x0, y0, x1, y1, x2, y2);
    if (Math.abs(area2) < 1e-12) continue;

    const minX = Math.max(0, Math.floor(((Math.min(x0, x1, x2) - xMin) / xSpan) * w));
    const maxX = Math.min(w - 1, Math.ceil(((Math.max(x0, x1, x2) - xMin) / xSpan) * w));
    const minY = Math.max(0, Math.floor((Math.min(y0, y1, y2) / ySpan) * h));
    const maxY = Math.min(h - 1, Math.ceil((Math.max(y0, y1, y2) / ySpan) * h));
    const sgn = area2 > 0 ? 1 : -1;

    for (let py = minY; py <= maxY; py++) {
      const wy = ((py + 0.5) / h) * ySpan;
      for (let px = minX; px <= maxX; px++) {
        const idx = py * w + px;
        if (mask[idx]) continue;
        const wx = xMin + ((px + 0.5) / w) * xSpan;
        if (
          edge(x0, y0, x1, y1, wx, wy) * sgn >= -1e-9 &&
          edge(x1, y1, x2, y2, wx, wy) * sgn >= -1e-9 &&
          edge(x2, y2, x0, y0, wx, wy) * sgn >= -1e-9
        ) {
          mask[idx] = 1;
        }
      }
    }
  }
  let filled = 0;
  for (let i = 0; i < mask.length; i++) filled += mask[i];
  return (filled / (w * h)) * (xSpan * ySpan);
}

/** Comprehensive pure geometry & oblique glint-sweep analysis comparing any candidate vs `orig`. */
export function analyzePendant(
  id: VariantId,
  quality: Quality,
  geo: BufferGeometry,
  origMeanArea: number,
  origMinArea: number,
): PendantMetrics {
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  const triCount = pos.count / 3;

  let minY = Infinity;
  let maxY = -Infinity;
  let maxR = 0;
  let vol = 0;

  const faceNormals: Vector3[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(pos, i);
    const b = new Vector3().fromBufferAttribute(pos, i + 1);
    const c = new Vector3().fromBufferAttribute(pos, i + 2);
    for (const v of [a, b, c]) {
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      const r = Math.hypot(v.x, v.z);
      if (r > maxR) maxR = r;
    }
    vol += a.dot(new Vector3().crossVectors(b, c)) / 6;
    faceNormals.push(new Vector3().fromBufferAttribute(nrm, i).normalize());
  }

  // Projected silhouette area across azimuths 0..165 deg (step 15 deg)
  let sMin = Infinity;
  let sMax = -Infinity;
  let sSum = 0;
  const azCount = 12;
  for (let k = 0; k < azCount; k++) {
    const a = measureSilhouetteAreaAtAzimuth(geo, (k / azCount) * Math.PI, 140);
    if (a < sMin) sMin = a;
    if (a > sMax) sMax = a;
    sSum += a;
  }
  const sMean = sSum / azCount;

  // Oblique visible front facets & GGX-like specular sweep across 0..180 deg in 5 deg steps
  const viewDir = new Vector3(0, 0.25, 1).normalize();
  const lightDir = new Vector3(-0.45, 0.62, 0.64).normalize();
  const halfVec = new Vector3().addVectors(viewDir, lightDir).normalize();
  const sweepSteps = 36;
  let visSum = 0;
  let specSum = 0;
  let maxSpec = 0;
  let activeBins = 0;
  const pitch = 0.22; // oblique pitch ~12.6 deg
  const cP = Math.cos(pitch);
  const sP = Math.sin(pitch);

  for (let k = 0; k < sweepSteps; k++) {
    const yaw = (k / sweepSteps) * Math.PI;
    const cY = Math.cos(yaw);
    const sY = Math.sin(yaw);
    let vis = 0;
    let spec = 0;
    let binBest = 0;
    for (const fn of faceNormals) {
      // Rotate Y then X
      const rx = fn.x * cY + fn.z * sY;
      const rz0 = -fn.x * sY + fn.z * cY;
      const ry = fn.y * cP - rz0 * sP;
      const rz = fn.y * sP + rz0 * cP;
      const ndv = rx * viewDir.x + ry * viewDir.y + rz * viewDir.z;
      if (ndv > 0.02) {
        vis++;
        const ndh = rx * halfVec.x + ry * halfVec.y + rz * halfVec.z;
        const g = ndh > 0 ? Math.pow(ndh, 28) : 0;
        if (g > 0.12) spec++;
        if (g > binBest) binBest = g;
      }
    }
    visSum += vis;
    specSum += spec;
    if (binBest > maxSpec) maxSpec = binBest;
    if (binBest > 0.18) activeBins++;
  }

  return {
    id,
    quality,
    triangles: triCount,
    maxRadius: +maxR.toFixed(6),
    minY: +minY.toFixed(6),
    maxY: +maxY.toFixed(6),
    signedVolumeCm3: +(vol * 1e6).toFixed(3),
    silhouetteAreaMin: +sMin.toFixed(6),
    silhouetteAreaMean: +sMean.toFixed(6),
    silhouetteAreaMax: +sMax.toFixed(6),
    silhouetteDeltaMeanPct: +(((sMean - origMeanArea) / origMeanArea) * 100).toFixed(2),
    silhouetteDeltaMinPct: +(((sMin - origMinArea) / origMinArea) * 100).toFixed(2),
    avgVisibleFrontFacets: +(visSum / sweepSteps).toFixed(2),
    avgSpecularFacets: +(specSum / sweepSteps).toFixed(2),
    glintPeakRatio: +maxSpec.toFixed(3),
    glintCoveragePct: +((activeBins / sweepSteps) * 100).toFixed(1),
  };
}

/** A19 — Strictly convex faceted cut-crystal chandelier pendant (`src/glasswork/index.ts`).
 *  Artistic reconstruction (`evidence = 'invented'`, no historical original claim).
 *  Replaces bare octahedral drops and fixes A18's concave staggered edges so EVERY face
 *  satisfies the global half-space inequality `dot(n, v - a) <= 1e-6` with 0 concave edges:
 *    - `high`: 6-sided, 5 rings (aligned upper shoulder/bevel) → 60 triangles (budget <= 60)
 *    - `low`:  6-sided, 2 staggered rings → 24 triangles (budget <= 24)
 *  Non-indexed closed oriented 2-manifold (`V - E + F = 2`), exact anchors [0,0,0] and [0,0.22,0],
 *  max horizontal radius 0.0712 m (<= 0.0715 m), flat outward normals, finite UVs, and linear RGB
 *  `color` encoding optical glass mass/thickness only (no baked directional lighting).
 *  Zero extra draw calls, zero groups, zero external imports beyond `three`. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Quality } from '../contracts';

interface RingDef {
  readonly y: number;
  readonly r: number;
  readonly phase: number;
  readonly c: readonly [number, number, number];
}

const HIGH_RINGS: readonly RingDef[] = [
  { y: 0.044, r: 0.0565, phase: 0,           c: [0.85, 0.85, 0.84] }, // steep heavy lower pavilion
  { y: 0.092, r: 0.0712, phase: Math.PI / 6, c: [0.89, 0.89, 0.88] }, // staggered widest lower belly
  { y: 0.146, r: 0.0550, phase: 0,           c: [0.93, 0.93, 0.92] }, // distinct faceted shoulder
  { y: 0.186, r: 0.0285, phase: 0,           c: [0.96, 0.96, 0.95] }, // aligned planar bevel skirt
  { y: 0.205, r: 0.0135, phase: 0,           c: [0.99, 0.99, 0.98] }, // small crisp upper chamfer
];

const LOW_RINGS: readonly RingDef[] = [
  { y: 0.078, r: 0.0712, phase: 0,           c: [0.86, 0.86, 0.85] }, // heavy 6-sided lower belly
  { y: 0.164, r: 0.0440, phase: Math.PI / 6, c: [0.95, 0.95, 0.94] }, // staggered shoulder & crown
];

const BOTTOM_COLOR: readonly [number, number, number] = [0.83, 0.83, 0.82];
const TOP_COLOR: readonly [number, number, number] = [0.99, 0.99, 0.98];

/** Build an independent, closed, non-indexed, flat-shaded cut-crystal chandelier pendant. */
export function createPendant(quality: Quality): BufferGeometry {
  const high = quality === 'high';
  const N = 6;
  const rings = high ? HIGH_RINGS : LOW_RINGS;

  const ringPts: Vector3[][] = rings.map((ring) => {
    const pts: Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + ring.phase;
      pts.push(new Vector3(Math.sin(a) * ring.r, ring.y, Math.cos(a) * ring.r));
    }
    return pts;
  });

  const bottom = new Vector3(0, 0, 0);
  const top = new Vector3(0, 0.22, 0);
  const ref = new Vector3(0, 0.11, 0);
  const ab = new Vector3();
  const ac = new Vector3();
  const nrm = new Vector3();
  const cent = new Vector3();

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  let triIdx = 0;

  const pushTri = (
    a: Vector3,
    b: Vector3,
    c: Vector3,
    ca: readonly [number, number, number],
    cb: readonly [number, number, number],
    cc: readonly [number, number, number],
  ) => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    nrm.crossVectors(ab, ac);
    cent.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(ref);
    let v1 = b;
    let v2 = c;
    let c1 = cb;
    let c2 = cc;
    if (nrm.dot(cent) < 0) {
      v1 = c;
      v2 = b;
      c1 = cc;
      c2 = cb;
      ab.subVectors(v1, a);
      ac.subVectors(v2, a);
      nrm.crossVectors(ab, ac);
    }
    nrm.normalize();

    // Subtle orientation-independent optical clarity variation (linear RGB clamped [0.78, 1.0])
    const h = Math.sin(triIdx * 12.9898 + 4.1414) * 43758.5453;
    const jitter = (h - Math.floor(h) - 0.5) * 0.044;
    triIdx++;

    const verts = [a, v1, v2];
    const cols = [ca, c1, c2];
    for (let k = 0; k < 3; k++) {
      const v = verts[k];
      positions.push(v.x, v.y, v.z);
      normals.push(nrm.x, nrm.y, nrm.z);
      uvs.push(Math.atan2(v.x, v.z) / (Math.PI * 2) + 0.5, v.y / 0.22);
      colors.push(
        Math.min(1, Math.max(0.78, cols[k][0] + jitter)),
        Math.min(1, Math.max(0.78, cols[k][1] + jitter)),
        Math.min(1, Math.max(0.78, cols[k][2] + jitter)),
      );
    }
  };

  // Bottom pavilion fan (exact anchor [0, 0, 0])
  const first = ringPts[0];
  const firstC = rings[0].c;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    pushTri(bottom, first[j], first[i], BOTTOM_COLOR, firstC, firstC);
  }

  // Symmetric convex facet bands (aligned rings form exact coplanar trapezoids;
  // staggered rings flip diagonal with phase sign so every edge stays strictly convex).
  for (let r = 0; r < rings.length - 1; r++) {
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    const loC = rings[r].c;
    const hiC = rings[r + 1].c;
    const dPh = rings[r + 1].phase - rings[r].phase;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (dPh > 1e-6) {
        pushTri(lo[i], lo[j], hi[i], loC, loC, hiC);
        pushTri(lo[j], hi[j], hi[i], loC, hiC, hiC);
      } else {
        pushTri(lo[i], lo[j], hi[j], loC, loC, hiC);
        pushTri(lo[i], hi[j], hi[i], loC, hiC, hiC);
      }
    }
  }

  // Top bevel crown fan (exact anchor [0, 0.22, 0])
  const last = ringPts[rings.length - 1];
  const lastC = rings[rings.length - 1].c;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    pushTri(top, last[i], last[j], TOP_COLOR, lastC, lastC);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.userData = {
    evidence: 'invented',
    basis: `Invented strictly convex faceted crystal pendant (${high ? '60' : '24'} tris, closed flat-shaded 2-manifold, 0 concave edges, linear RGB optical thickness tint; no historical original claim)`,
  };
  return geo;
}

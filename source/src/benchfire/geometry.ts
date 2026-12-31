/** A23 — Sculpted 3D non-billboard flame-tuft geometries (`src/benchfire/geometry.ts`).
 *  Every base vertex sits at `y = 0, aHeight = 0` inside the normalized sole `|x| <= 1, |z| <= 1`
 *  so per-instance `aSole` keeps 100% of the bottom contour strictly inside the live rail/plank/cushion.
 *  The first body billows over a broad, asymmetric foot. Its tapered
 *  central streamer can grow to twice the height of the secondary lick.
 *  Triangle counts:
 *    - `high` primary tuft:   24 tris (3-sided 3-band curved spire 15 + angled split lick 9)
 *    - `high` secondary lick: 15 tris (3-sided 3-band curling edge lick)
 *    - `low`  tuft:           12 tris (3-sided 2-band curved spire 9 + angled 3D split fin 3) */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

interface Ring {
  readonly y: number;
  readonly rx: number;
  readonly rz: number;
  readonly cx: number;
  readonly cz: number;
  readonly phase: number;
}

class FlameMeshBuilder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly height: number[] = [];
  private readonly lobe: number[] = [];
  // The other two points of the same horizontal cut. Projecting the
  // three points lets the shader soften the true contour of even a
  // three-sided streamer without camera-facing sheets.
  private readonly rim: number[] = [];
  private readonly rings = new Map<Vector3, readonly Vector3[]>();

  private remember(ring: Vector3[]) {
    for (const p of ring) this.rings.set(p, ring.filter(q => q !== p));
    return ring;
  }

  private pushVert(p: Vector3, n: Vector3, h: number, l: number): void {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    this.height.push(h);
    this.lobe.push(l);
    const others = this.rings.get(p);
    if (others) this.rim.push(others[0].x, others[0].z, others[1].x, others[1].z);
    else this.rim.push(p.x, p.z, p.x, p.z);
  }

  private triSmooth(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    na: Vector3,
    nb: Vector3,
    nc: Vector3,
    ha: number,
    hb: number,
    hc: number,
    l: number,
  ): void {
    this.pushVert(a, na, ha, l);
    this.pushVert(b, nb, hb, l);
    this.pushVert(c, nc, hc, l);
  }

  addSpire(rings: readonly Ring[], tip: Vector3, maxH: number, lobeId: number): void {
    const N = 3;
    const pts = rings.map((r) => {
      const arr: Vector3[] = [];
      for (let i = 0; i < N; i++) {
        const a = r.phase + (i / N) * Math.PI * 2;
        arr.push(new Vector3(r.cx + Math.cos(a) * r.rx, r.y, r.cz + Math.sin(a) * r.rz));
      }
      return this.remember(arr);
    });
    // Smooth outward radial normals eliminate hard polygon facet creases in fragment Fresnel
    const nrms = rings.map((r) => {
      const arr: Vector3[] = [];
      for (let i = 0; i < N; i++) {
        const a = r.phase + (i / N) * Math.PI * 2;
        arr.push(new Vector3(Math.cos(a) / r.rx, 0.22, Math.sin(a) / r.rz).normalize());
      }
      return arr;
    });
    const tipNrm = new Vector3(0, 1, 0);

    for (let k = 0; k < rings.length - 1; k++) {
      const lo = pts[k];
      const hi = pts[k + 1];
      const loN = nrms[k];
      const hiN = nrms[k + 1];
      const h0 = rings[k].y / maxH;
      const h1 = rings[k + 1].y / maxH;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        this.triSmooth(lo[i], lo[j], hi[j], loN[i], loN[j], hiN[j], h0, h0, h1, lobeId);
        this.triSmooth(lo[i], hi[j], hi[i], loN[i], hiN[j], hiN[i], h0, h1, h1, lobeId);
      }
    }

    const last = pts[pts.length - 1];
    const lastN = nrms[nrms.length - 1];
    const hLast = rings[rings.length - 1].y / maxH;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      this.triSmooth(last[i], last[j], tip, lastN[i], lastN[j], tipNrm, hLast, hLast, 1.0, lobeId);
    }
  }

  /** Compact 3-sided 3D fin rooted on the same burning crease (3 tris). */
  addFin(baseCenterX: number, baseCenterZ: number, rx: number, rz: number, tip: Vector3, lobeId: number): void {
    const b0 = new Vector3(baseCenterX - rx, 0, baseCenterZ - rz * 0.45);
    const b1 = new Vector3(baseCenterX + rx * 0.9, 0, baseCenterZ - rz * 0.2);
    const b2 = new Vector3(baseCenterX - rx * 0.1, 0, baseCenterZ + rz);
    this.remember([b0, b1, b2]);
    const n0 = new Vector3(-0.85, 0.2, -0.45).normalize();
    const n1 = new Vector3(0.85, 0.2, -0.3).normalize();
    const n2 = new Vector3(0.0, 0.2, 0.95).normalize();
    const nt = new Vector3(0, 1, 0);
    this.triSmooth(b0, b1, tip, n0, n1, nt, 0, 0, 1.0, lobeId);
    this.triSmooth(b1, b2, tip, n1, n2, nt, 0, 0, 1.0, lobeId);
    this.triSmooth(b2, b0, tip, n2, n0, nt, 0, 0, 1.0, lobeId);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3));
    g.setAttribute('aHeight', new BufferAttribute(new Float32Array(this.height), 1));
    g.setAttribute('aLobe', new BufferAttribute(new Float32Array(this.lobe), 1));
    g.setAttribute('aRim', new BufferAttribute(new Float32Array(this.rim), 4));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** 24 triangles: main curved 3-band 3D flame spire + angled split side-lick.
 *  Every base vertex (y = 0, aHeight = 0) lies strictly inside |x| <= 1, |z| <= 1. */
export function createPrimaryHighGeometry(): BufferGeometry {
  const b = new FlameMeshBuilder();
  b.addSpire(
    [
      { y: 0.0,  rx: 0.72, rz: 0.80, cx: -0.10, cz:  0.02, phase: 0.15 },
      { y: 0.48, rx: 0.69, rz: 0.52, cx:  0.11, cz:  0.08, phase: 0.72 },
      { y: 1.08, rx: 0.32, rz: 0.26, cx: -0.12, cz:  0.16, phase: 1.28 },
    ],
    new Vector3(0.16, 1.94, 0.21),
    1.94,
    0.0,
  );
  b.addSpire(
    [
      { y: 0.0,  rx: 0.50, rz: 0.58, cx: 0.36, cz: -0.08, phase: 2.05 },
      { y: 0.35, rx: 0.39, rz: 0.29, cx: 0.55, cz:  0.05, phase: 2.68 },
    ],
    new Vector3(1.03, 0.94, 0.21),
    0.94,
    1.0,
  );
  return b.build();
}

/** 15 triangles: shorter curling 3D secondary edge-lick.
 *  Every base vertex (y = 0, aHeight = 0) lies strictly inside |x| <= 1, |z| <= 1. */
export function createSecondaryHighGeometry(): BufferGeometry {
  const b = new FlameMeshBuilder();
  b.addSpire(
    [
      { y: 0.0,  rx: 0.78, rz: 0.82, cx:  0.02, cz:  0.0,  phase: 0.85 },
      { y: 0.26, rx: 0.52, rz: 0.44, cx: -0.12, cz:  0.09, phase: 1.48 },
      { y: 0.58, rx: 0.24, rz: 0.20, cx:  0.10, cz:  0.19, phase: 2.08 },
    ],
    new Vector3(-0.08, 0.88, 0.28),
    0.88,
    0.5,
  );
  return b.build();
}

/** 12 triangles: genuine 3D low-quality flame spire + angled split fin.
 *  Every base vertex (y = 0, aHeight = 0) lies strictly inside |x| <= 1, |z| <= 1. */
export function createLowGeometry(): BufferGeometry {
  const b = new FlameMeshBuilder();
  b.addSpire(
    [
      { y: 0.0,  rx: 0.74, rz: 0.82, cx: -0.10, cz:  0.02, phase: 0.22 },
      { y: 0.67, rx: 0.56, rz: 0.44, cx:  0.11, cz:  0.11, phase: 1.02 },
    ],
    new Vector3(-0.22, 1.94, 0.24),
    1.94,
    0.0,
  );
  b.addFin(0.28, -0.06, 0.52, 0.58, new Vector3(1.04, 0.91, 0.16), 1.0);
  return b.build();
}

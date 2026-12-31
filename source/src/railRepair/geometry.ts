/** Watertight, FrontSide-only, outward-wound conforming cabinetmaker's restoration
 *  geometry anchored to `SITE.notch` (exact `src/finish/chisel.ts` coordinates). */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Quality } from '../contracts';
import {
  CROWN_HALF_W,
  NOTCH_ORIGIN,
  PIN_ANCHORS,
  SCAR_SLOPE,
  sampleRailProfile,
  scarfZBack,
  scarfZFront,
  evalRailAtX,
  type ProfilePoint,
} from './profile';

type V3 = [number, number, number];

interface GeoBuilder {
  pos: number[];
  nrm: number[];
  uv: number[];
  col?: number[];
}

function makeBuilder(withColor = false): GeoBuilder {
  return { pos: [], nrm: [], uv: [], col: withColor ? [] : undefined };
}

const _ab = new Vector3();
const _ac = new Vector3();
const _fn = new Vector3();

function pushTri(
  b: GeoBuilder,
  a: V3,
  p: V3,
  c: V3,
  outDir: V3,
  uvA: [number, number],
  uvP: [number, number],
  uvC: [number, number],
  color?: [number, number, number],
  smoothNormals?: [V3, V3, V3],
): void {
  _ab.set(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
  _ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  _fn.crossVectors(_ab, _ac);
  const lenSq = _fn.lengthSq();
  if (lenSq < 1e-22) return;
  let v1 = p;
  let v2 = c;
  let u1 = uvP;
  let u2 = uvC;
  let sn1 = smoothNormals?.[1];
  let sn2 = smoothNormals?.[2];
  if (_fn.x * outDir[0] + _fn.y * outDir[1] + _fn.z * outDir[2] < 0) {
    v1 = c;
    v2 = p;
    u1 = uvC;
    u2 = uvP;
    sn1 = smoothNormals?.[2];
    sn2 = smoothNormals?.[1];
    _fn.negate();
  }
  _fn.multiplyScalar(1 / Math.sqrt(lenSq));

  const verts = [a, v1, v2] as const;
  const uvs = [uvA, u1, u2] as const;
  const norms = smoothNormals ? [smoothNormals[0], sn1!, sn2!] : [_fn.toArray() as V3, _fn.toArray() as V3, _fn.toArray() as V3];

  for (let i = 0; i < 3; i++) {
    const v = verts[i];
    b.pos.push(v[0] + NOTCH_ORIGIN[0], v[1] + NOTCH_ORIGIN[1], v[2] + NOTCH_ORIGIN[2]);
    const n = norms[i];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    b.nrm.push(n[0] / nl, n[1] / nl, n[2] / nl);
    b.uv.push(uvs[i][0], uvs[i][1]);
    if (b.col && color) b.col.push(color[0], color[1], color[2]);
  }
}

function pushQuad(
  b: GeoBuilder,
  p00: V3,
  p10: V3,
  p11: V3,
  p01: V3,
  outDir: V3,
  uv00: [number, number],
  uv10: [number, number],
  uv11: [number, number],
  uv01: [number, number],
  color?: [number, number, number],
  smoothNormals?: [V3, V3, V3, V3],
): void {
  pushTri(
    b,
    p00,
    p10,
    p11,
    outDir,
    uv00,
    uv10,
    uv11,
    color,
    smoothNormals ? [smoothNormals[0], smoothNormals[1], smoothNormals[2]] : undefined,
  );
  pushTri(
    b,
    p00,
    p11,
    p01,
    outDir,
    uv00,
    uv11,
    uv01,
    color,
    smoothNormals ? [smoothNormals[0], smoothNormals[2], smoothNormals[3]] : undefined,
  );
}

function finalize(b: GeoBuilder): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(b.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(b.nrm), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(b.uv), 2));
  if (b.col) g.setAttribute('color', new BufferAttribute(new Float32Array(b.col), 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Shared proud normal height & tucked skirt depth of the mahogany scarf splice. */
export const SCARF_TOP_OFFSET = 0.00075; // +0.75 mm proud hand-planed surface (0 z-fighting)
export const SCARF_BASE_OFFSET = -0.00055; // -0.55 mm tucked inside real rail envelope (0 air gap)
export const SCARF_BEVEL_WIDTH = 0.0028; // 2.8 mm softened chamfered perimeter lip

/** Evaluates a point offset along the rail profile normal, clamping `s` smoothly. */
function scarfSurfacePoint(s: number, v: number, nOff: number): { p: V3; prof: ProfilePoint; z: number } {
  const prof = sampleRailProfile(s);
  const z0 = scarfZBack(prof.x);
  const z1 = scarfZFront(prof.x);
  const z = z0 + v * (z1 - z0);
  return {
    p: [prof.x + prof.nx * nOff, prof.y + prof.ny * nOff, z],
    prof,
    z,
  };
}

/** Smooth raised height profile with chamfered perimeter bevel. */
function scarfHeight(s: number, v: number): number {
  const edgeS = Math.min(s, 1 - s) * 0.127; // ~profile arc width
  const edgeV = Math.min(v, 1 - v) * 0.090; // ~rail Z length
  const d = Math.min(edgeS, edgeV);
  if (d >= SCARF_BEVEL_WIDTH) return SCARF_TOP_OFFSET;
  const k = Math.max(0, d / SCARF_BEVEL_WIDTH);
  // Crisp curved hand-planed edge bevel dipping smoothly into the rail surface.
  const smooth = k * (2 - k);
  return SCARF_BASE_OFFSET + (SCARF_TOP_OFFSET - SCARF_BASE_OFFSET) * smooth;
}

/** Watertight curved mahogany scarf splice (`enture`) conforming to the real crown
 *  and outer rolled shoulder of `hero_box_remnant`. */
export function buildScarfInlayGeometry(q: Quality): BufferGeometry {
  const ns = q === 'high' ? 24 : 13;
  const nv = q === 'high' ? 18 : 10;
  // Non-uniform spacing concentrating extra rings along the perimeter bevel.
  const makeStops = (count: number, spanM: number): number[] => {
    const bw = Math.min(0.18, SCARF_BEVEL_WIDTH / spanM);
    const out: number[] = [0, bw * 0.48, bw];
    const inner = Math.max(2, count - 6);
    for (let i = 1; i < inner; i++) out.push(bw + (1 - 2 * bw) * (i / inner));
    out.push(1 - bw, 1 - bw * 0.48, 1);
    return out;
  };
  const sStops = makeStops(ns, 0.127);
  const vStops = makeStops(nv, 0.090);

  const b = makeBuilder(false);
  const nS = sStops.length - 1;
  const nV = vStops.length - 1;

  // Exposed curved top surface (with perimeter chamfer dipping into the rail body).
  for (let i = 0; i < nS; i++) {
    const s0 = sStops[i];
    const s1 = sStops[i + 1];
    for (let j = 0; j < nV; j++) {
      const v0 = vStops[j];
      const v1 = vStops[j + 1];
      const a00 = scarfSurfacePoint(s0, v0, scarfHeight(s0, v0));
      const a10 = scarfSurfacePoint(s1, v0, scarfHeight(s1, v0));
      const a11 = scarfSurfacePoint(s1, v1, scarfHeight(s1, v1));
      const a01 = scarfSurfacePoint(s0, v1, scarfHeight(s0, v1));
      const outDir: V3 = [
        a00.prof.nx + a10.prof.nx + a11.prof.nx + a01.prof.nx,
        a00.prof.ny + a10.prof.ny + a11.prof.ny + a01.prof.ny,
        0,
      ];
      // Use smooth outward profile normals for the flat crown/shoulder, flat bevel normals on edges.
      const isBevel = i < 2 || i >= nS - 2 || j < 2 || j >= nV - 2;
      const uv = (u: number, z: number): [number, number] => [u * 1.4, z * 10.5];
      pushQuad(
        b,
        a00.p,
        a10.p,
        a11.p,
        a01.p,
        outDir,
        uv(s0, a00.z),
        uv(s1, a10.z),
        uv(s1, a11.z),
        uv(s0, a01.z),
        undefined,
        isBevel
          ? undefined
          : [
              [a00.prof.nx, a00.prof.ny, 0],
              [a10.prof.nx, a10.prof.ny, 0],
              [a11.prof.nx, a11.prof.ny, 0],
              [a01.prof.nx, a01.prof.ny, 0],
            ],
      );
    }
  }

  // Watertight underside cap strictly inside the rail envelope (`SCARF_BASE_OFFSET`),
  // guaranteeing positive closed volume and zero backfaces.
  for (let i = 0; i < nS; i++) {
    const s0 = sStops[i];
    const s1 = sStops[i + 1];
    const a00 = scarfSurfacePoint(s0, 0, SCARF_BASE_OFFSET);
    const a10 = scarfSurfacePoint(s1, 0, SCARF_BASE_OFFSET);
    const a11 = scarfSurfacePoint(s1, 1, SCARF_BASE_OFFSET);
    const a01 = scarfSurfacePoint(s0, 1, SCARF_BASE_OFFSET);
    const inDir: V3 = [
      -(a00.prof.nx + a10.prof.nx + a11.prof.nx + a01.prof.nx),
      -(a00.prof.ny + a10.prof.ny + a11.prof.ny + a01.prof.ny),
      0,
    ];
    pushQuad(b, a00.p, a01.p, a11.p, a10.p, inDir, [0, 0], [0, 1], [1, 1], [1, 0]);
  }

  return finalize(b);
}

/** Appends a watertight curved perimeter hide-glue kerf fillet (`#2d160b` vertex color)
 *  hugging the exact oblique scarf perimeter inside the rail body. */
function appendKerfFillet(b: GeoBuilder, q: Quality): void {
  const kerfHalfW = 0.00075; // 1.5 mm total width dark hide-glue line
  const kerfTop = 0.00038;   // +0.38 mm above rail (clean shadow seat along bevel toe)
  const kerfBase = -0.00050; // -0.50 mm tucked inside rail body
  const col: [number, number, number] = [0.24, 0.14, 0.09]; // dark hide-glue umber (multiplied by cross-grain tex)

  const loop: Array<{ s: number; v: number }> = [];
  const stepS = q === 'high' ? 18 : 10;
  const stepV = q === 'high' ? 12 : 7;
  for (let i = 0; i < stepS; i++) loop.push({ s: i / stepS, v: 0 });
  for (let j = 0; j < stepV; j++) loop.push({ s: 1, v: j / stepV });
  for (let i = stepS; i > 0; i--) loop.push({ s: i / stepS, v: 1 });
  for (let j = stepV; j > 0; j--) loop.push({ s: 0, v: j / stepV });

  const n = loop.length;
  const railPts = loop.map(({ s, v }) => {
    const prof = sampleRailProfile(s);
    const z0 = scarfZBack(prof.x);
    const z1 = scarfZFront(prof.x);
    const z = z0 + v * (z1 - z0);
    return { x: prof.x, y: prof.y, z, nx: prof.nx, ny: prof.ny };
  });

  // Compute outward tangent-normal offset around perimeter in the rail surface plane.
  const rings = railPts.map((pt, idx) => {
    const prev = railPts[(idx - 1 + n) % n];
    const next = railPts[(idx + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tz = next.z - prev.z;
    // Cross(N, T) points consistently inward/outward around the closed loop.
    let ox = pt.ny * tz - 0 * ty;
    let oy = 0 * tx - pt.nx * tz;
    let oz = pt.nx * ty - pt.ny * tx;
    const olen = Math.hypot(ox, oy, oz) || 1;
    ox /= olen;
    oy /= olen;
    oz /= olen;

    // Ensure (ox, oy, oz) points outward from the scarf center (approx x = -0.015, z = -0.064).
    const dx = pt.x - -0.015;
    const dz = pt.z - (SCAR_SLOPE * -0.015 - 0.069);
    if (ox * dx + oz * dz < 0) {
      ox = -ox;
      oy = -oy;
      oz = -oz;
    }

    const mk = (side: number, h: number): V3 => [
      pt.x + ox * side + pt.nx * h,
      pt.y + oy * side + pt.ny * h,
      pt.z + oz * side,
    ];
    return {
      outDir: [ox, oy, oz] as V3,
      upDir: [pt.nx, pt.ny, 0] as V3,
      iBase: mk(-kerfHalfW * 0.4, kerfBase),
      iTop: mk(-kerfHalfW * 0.1, kerfTop),
      oTop: mk(kerfHalfW * 1.15, kerfTop * 0.72),
      oBase: mk(kerfHalfW * 1.65, kerfBase),
    };
  });

  for (let i = 0; i < n; i++) {
    const a = rings[i];
    const c = rings[(i + 1) % n];
    const v0 = i * 0.2;
    const v1 = (i + 1) * 0.2;
    pushQuad(b, a.iTop, a.oTop, c.oTop, c.iTop, a.upDir, [0, v0], [1, v0], [1, v1], [0, v1], col);
    pushQuad(b, a.oTop, a.oBase, c.oBase, c.oTop, a.outDir, [0, v0], [1, v0], [1, v1], [0, v1], col);
    const inDir: V3 = [-a.outDir[0], -a.outDir[1], -a.outDir[2]];
    pushQuad(b, a.iBase, a.iTop, c.iTop, c.iBase, inDir, [0, v0], [1, v0], [1, v1], [0, v1], col);
    const downDir: V3 = [-a.upDir[0], -a.upDir[1], -a.upDir[2]];
    pushQuad(b, a.oBase, a.iBase, c.iBase, c.oBase, downDir, [0, v0], [1, v0], [1, v1], [0, v1], col);
  }
}

/** Appends a single museum-grade double-dovetail butterfly key (`papillon`) straddling
 *  the rear oblique scarf joint on the rail crown with contrasting cross-grain color. */
function appendButterflyKey(b: GeoBuilder, q: Quality): void {
  // Centered right on the rear oblique joint near x = -0.010 m.
  const cx = -0.010;
  const cz = scarfZBack(cx);
  // Orient key axis perpendicular to the oblique joint (`tangent = (1, SCAR_SLOPE)`).
  const tLen = Math.hypot(1, SCAR_SLOPE);
  const ux = -SCAR_SLOPE / tLen; // across joint (into +Z/-Z)
  const uz = 1 / tLen;
  const vx = 1 / tLen;           // along joint
  const vz = SCAR_SLOPE / tLen;

  const halfLen = 0.0175; // 35 mm total span across the joint
  const waistW = 0.0044;  // 8.8 mm narrow waist right at joint seam
  const flareW = 0.0102;  // 20.4 mm flared dovetail ends
  const topOff = 0.00096; // +0.21 mm flush proudness above scarf top (0 z-fighting, true inlay)
  const baseOff = -0.00050;
  const col: [number, number, number] = [0.68, 0.49, 0.34]; // warm contrasting aged French walnut/oak
  const bevCol: [number, number, number] = [0.30, 0.19, 0.12];

  const nu = q === 'high' ? 12 : 8;
  const nv = q === 'high' ? 6 : 4;

  // Bowtie half-width along key axis u ∈ [-1, 1] with tiny waist fillet.
  const widthAt = (u: number): number => {
    const a = Math.abs(u);
    return waistW + (flareW - waistW) * Math.pow(a, 1.35);
  };

  const toWorld = (u: number, wFrac: number, scale: number, h: number): { p: V3; nx: number; ny: number } => {
    const du = u * halfLen * scale;
    const dv = wFrac * widthAt(u) * scale;
    let x = cx + du * ux + dv * vx;
    const z = cz + du * uz + dv * vz;
    if (x > CROWN_HALF_W - 0.002) x = CROWN_HALF_W - 0.002;
    const r = evalRailAtX(x);
    return { p: [x + r.nx * h, r.y + r.ny * h, z], nx: r.nx, ny: r.ny };
  };

  // Top face grid (smoothly following rail crown curvature).
  for (let i = 0; i < nu; i++) {
    const u0 = -1 + (2 * i) / nu;
    const u1 = -1 + (2 * (i + 1)) / nu;
    for (let j = 0; j < nv; j++) {
      const w0 = -1 + (2 * j) / nv;
      const w1 = -1 + (2 * (j + 1)) / nv;
      const p00 = toWorld(u0, w0, 0.94, topOff);
      const p10 = toWorld(u1, w0, 0.94, topOff);
      const p11 = toWorld(u1, w1, 0.94, topOff);
      const p01 = toWorld(u0, w1, 0.94, topOff);
      const up: V3 = [p00.nx, p00.ny, 0];
      pushQuad(
        b,
        p00.p,
        p10.p,
        p11.p,
        p01.p,
        up,
        [w0 * 0.5 + 0.5, u0 * 0.5 + 0.5],
        [w0 * 0.5 + 0.5, u1 * 0.5 + 0.5],
        [w1 * 0.5 + 0.5, u1 * 0.5 + 0.5],
        [w1 * 0.5 + 0.5, u0 * 0.5 + 0.5],
        col,
        [
          [p00.nx, p00.ny, 0],
          [p10.nx, p10.ny, 0],
          [p11.nx, p11.ny, 0],
          [p01.nx, p01.ny, 0],
        ],
      );
    }
  }

  // Closed bevel skirt wrapping perimeter down to baseOff inside the wood.
  const perim: Array<{ u: number; w: number }> = [];
  for (let i = 0; i < nu; i++) perim.push({ u: -1 + (2 * i) / nu, w: -1 });
  for (let j = 0; j < nv; j++) perim.push({ u: 1, w: -1 + (2 * j) / nv });
  for (let i = nu; i > 0; i--) perim.push({ u: -1 + (2 * i) / nu, w: 1 });
  for (let j = nv; j > 0; j--) perim.push({ u: -1, w: -1 + (2 * j) / nv });

  const np = perim.length;
  for (let i = 0; i < np; i++) {
    const a = perim[i];
    const c = perim[(i + 1) % np];
    const at = toWorld(a.u, a.w, 0.94, topOff);
    const ab = toWorld(a.u, a.w, 1.0, baseOff);
    const ct = toWorld(c.u, c.w, 0.94, topOff);
    const cb = toWorld(c.u, c.w, 1.0, baseOff);
    const outDir: V3 = [ab.p[0] - at.p[0], 0.2 * (ab.ny), ab.p[2] - at.p[2]];
    pushQuad(b, at.p, ab.p, cb.p, ct.p, outDir, [0, 0], [0, 1], [1, 1], [1, 0], bevCol);
  }

  // Underside cap strictly inside rail envelope.
  for (let i = 0; i < nu; i++) {
    const u0 = -1 + (2 * i) / nu;
    const u1 = -1 + (2 * (i + 1)) / nu;
    const p00 = toWorld(u0, -1, 1.0, baseOff);
    const p10 = toWorld(u1, -1, 1.0, baseOff);
    const p11 = toWorld(u1, 1, 1.0, baseOff);
    const p01 = toWorld(u0, 1, 1.0, baseOff);
    const dn: V3 = [-p00.nx, -p00.ny, 0];
    pushQuad(b, p00.p, p01.p, p11.p, p10.p, dn, [0, 0], [0, 1], [1, 1], [1, 0], bevCol);
  }
}

/** Single draw call holding the darkened hide-glue kerf seam + inlaid butterfly key. */
export function buildKerfAndButterflyGeometry(q: Quality): BufferGeometry {
  const b = makeBuilder(true);
  appendKerfFillet(b, q);
  appendButterflyKey(b, q);
  return finalize(b);
}

/** Four turned, flush-domed aged brass conservation pinning dowels (`Ø 3.2 mm`),
 *  seated strictly normal to the real handrail crown at the four scarf corners. */
export function buildBrassPinsGeometry(q: Quality): BufferGeometry {
  const radial = q === 'high' ? 16 : 10;
  // Turned profile in local pin frame: `(radius, height along rail normal)`.
  // Base embedded -0.75 mm; flush collar at +0.75 mm (scarf top); soft dome peak +1.14 mm.
  const rings: readonly [number, number][] =
    q === 'high'
      ? [
          [0.00145, -0.00075],
          [0.00162, 0.00072],
          [0.00150, 0.00088],
          [0.00112, 0.00104],
          [0.00058, 0.00112],
        ]
      : [
          [0.00145, -0.00075],
          [0.00162, 0.00072],
          [0.00128, 0.00099],
          [0.00062, 0.00112],
        ];
  const apexH = 0.00115;
  const baseH = -0.00075;

  const b = makeBuilder(false);
  for (const anchor of PIN_ANCHORS) {
    const r = evalRailAtX(anchor.x);
    // Orthonormal pin basis: T1 across rail tangent, N outward normal, T2 along +Z.
    const n: V3 = [r.nx, r.ny, 0];
    const t1: V3 = [r.ny, -r.nx, 0];
    const t2: V3 = [0, 0, 1];
    const place = (rad: number, ang: number, h: number): V3 => {
      const ca = Math.cos(ang) * rad;
      const sa = Math.sin(ang) * rad;
      return [
        anchor.x + n[0] * h + t1[0] * ca + t2[0] * sa,
        r.y + n[1] * h + t1[1] * ca + t2[1] * sa,
        anchor.z + n[2] * h + t1[2] * ca + t2[2] * sa,
      ];
    };
    const radDir = (ang: number): V3 => [
      t1[0] * Math.cos(ang) + t2[0] * Math.sin(ang),
      t1[1] * Math.cos(ang) + t2[1] * Math.sin(ang),
      t1[2] * Math.cos(ang) + t2[2] * Math.sin(ang),
    ];

    for (let k = 0; k < rings.length - 1; k++) {
      const [r0, h0] = rings[k];
      const [r1, h1] = rings[k + 1];
      for (let i = 0; i < radial; i++) {
        const a0 = (i / radial) * Math.PI * 2;
        const a1 = ((i + 1) / radial) * Math.PI * 2;
        const d0 = radDir(a0);
        const d1 = radDir(a1);
        const outDir: V3 = [d0[0] + d1[0] + n[0] * 0.25, d0[1] + d1[1] + n[1] * 0.25, d0[2] + d1[2]];
        pushQuad(
          b,
          place(r0, a0, h0),
          place(r0, a1, h0),
          place(r1, a1, h1),
          place(r1, a0, h1),
          outDir,
          [0.5 + 0.5 * Math.cos(a0), 0.5 + 0.5 * Math.sin(a0)],
          [0.5 + 0.5 * Math.cos(a1), 0.5 + 0.5 * Math.sin(a1)],
          [0.5 + 0.4 * Math.cos(a1), 0.5 + 0.4 * Math.sin(a1)],
          [0.5 + 0.4 * Math.cos(a0), 0.5 + 0.4 * Math.sin(a0)],
        );
      }
    }

    // Dome top cap
    const [rTop, hTop] = rings[rings.length - 1];
    const apex = place(0, 0, apexH);
    for (let i = 0; i < radial; i++) {
      const a0 = (i / radial) * Math.PI * 2;
      const a1 = ((i + 1) / radial) * Math.PI * 2;
      pushTri(
        b,
        place(rTop, a0, hTop),
        place(rTop, a1, hTop),
        apex,
        n,
        [0.5 + 0.2 * Math.cos(a0), 0.5 + 0.2 * Math.sin(a0)],
        [0.5 + 0.2 * Math.cos(a1), 0.5 + 0.2 * Math.sin(a1)],
        [0.5, 0.5],
      );
    }

    // Closed underside cap inside rail
    const [rBot] = rings[0];
    const baseC = place(0, 0, baseH);
    const dn: V3 = [-n[0], -n[1], -n[2]];
    for (let i = 0; i < radial; i++) {
      const a0 = (i / radial) * Math.PI * 2;
      const a1 = ((i + 1) / radial) * Math.PI * 2;
      pushTri(b, place(rBot, a1, baseH), place(rBot, a0, baseH), baseC, dn, [0, 0], [1, 0], [0.5, 0.5]);
    }
  }

  return finalize(b);
}

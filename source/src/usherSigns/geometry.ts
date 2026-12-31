import * as T from 'three';
import type { Quality } from '../contracts';
import type { AtlasBandUV, SignAtlas } from './atlas';
import { type SignSpec, type UsherSignPlace, columnShaftRadius, signsForPlace } from './spec';

interface RawBatch {
  pos: number[];
  col: number[];
  uv: number[];
  idx: number[];
}

const createBatch = (): RawBatch => ({ pos: [], col: [], uv: [], idx: [] });

const WALNUT = 0x3b2319;
const WALNUT_DARK = 0x2a1811;
const WALNUT_BACK = 0x24140e;
const BRASS = 0xd2a458;
const BRASS_LITE = 0xe7c17a;
const BRASS_AGED = 0x9b7438;
const IRON_BRONZE = 0x3f3428;

const tmpColor = new T.Color();
const tmpA = new T.Vector3();
const tmpB = new T.Vector3();
const tmpC = new T.Vector3();
const tmpN = new T.Vector3();
const tmpRight = new T.Vector3();
const tmpUp = new T.Vector3();
const tmpDir = new T.Vector3();
const tmpQuat = new T.Quaternion();
const tmpV = new T.Vector3();
const Y_AXIS = new T.Vector3(0, 1, 0);

function pushVertex(
  batch: RawBatch,
  x: number,
  y: number,
  z: number,
  hex: number,
  u: number,
  v: number,
  shade = 1,
): number {
  tmpColor.setHex(hex);
  const idx = batch.pos.length / 3;
  batch.pos.push(x, y, z);
  batch.col.push(tmpColor.r * shade, tmpColor.g * shade, tmpColor.b * shade);
  batch.uv.push(u, v);
  return idx;
}

/** Outward CCW quad (p0 -> p1 -> p2 -> p3). */
function pushQuad(
  batch: RawBatch,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number],
  hex: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  shade = 1,
): void {
  const i0 = pushVertex(batch, p0[0], p0[1], p0[2], hex, u0, v0, shade);
  const i1 = pushVertex(batch, p1[0], p1[1], p1[2], hex, u1, v0, shade);
  const i2 = pushVertex(batch, p2[0], p2[1], p2[2], hex, u1, v1, shade);
  const i3 = pushVertex(batch, p3[0], p3[1], p3[2], hex, u0, v1, shade);
  batch.idx.push(i0, i1, i2, i0, i2, i3);
}

/** Axis-aligned box in local plaque frame (cx, cy, cz, right, up, normal). */
function pushOrientedBox(
  batch: RawBatch,
  cx: number,
  cy: number,
  cz: number,
  rAxis: T.Vector3,
  uAxis: T.Vector3,
  nAxis: T.Vector3,
  w: number,
  h: number,
  d: number,
  hex: number,
  solidUV: readonly [number, number],
  shade = 1,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const [su, sv] = solidUV;

  const pt = (sx: number, sy: number, sz: number): [number, number, number] => [
    cx + rAxis.x * sx * hw + uAxis.x * sy * hh + nAxis.x * sz * hd,
    cy + rAxis.y * sx * hw + uAxis.y * sy * hh + nAxis.y * sz * hd,
    cz + rAxis.z * sx * hw + uAxis.z * sy * hh + nAxis.z * sz * hd,
  ];

  // +N front
  pushQuad(batch, pt(-1, -1, 1), pt(1, -1, 1), pt(1, 1, 1), pt(-1, 1, 1), hex, su, sv, su, sv, shade);
  // -N back
  pushQuad(batch, pt(1, -1, -1), pt(-1, -1, -1), pt(-1, 1, -1), pt(1, 1, -1), hex, su, sv, su, sv, shade * 0.78);
  // +R right
  pushQuad(batch, pt(1, -1, 1), pt(1, -1, -1), pt(1, 1, -1), pt(1, 1, 1), hex, su, sv, su, sv, shade * 0.88);
  // -R left
  pushQuad(batch, pt(-1, -1, -1), pt(-1, -1, 1), pt(-1, 1, 1), pt(-1, 1, -1), hex, su, sv, su, sv, shade * 0.88);
  // +U top
  pushQuad(batch, pt(-1, 1, 1), pt(1, 1, 1), pt(1, 1, -1), pt(-1, 1, -1), hex, su, sv, su, sv, shade * 1.06);
  // -U bottom
  pushQuad(batch, pt(-1, -1, -1), pt(1, -1, -1), pt(1, -1, 1), pt(-1, -1, 1), hex, su, sv, su, sv, shade * 0.7);
}

const WORLD_R = new T.Vector3(1, 0, 0);
const WORLD_U = new T.Vector3(0, 1, 0);
const WORLD_N = new T.Vector3(0, 0, 1);

function pushWorldBox(
  batch: RawBatch,
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  hex: number,
  solidUV: readonly [number, number],
  shade = 1,
): void {
  pushOrientedBox(batch, cx, cy, cz, WORLD_R, WORLD_U, WORLD_N, w, h, d, hex, solidUV, shade);
}

/** Tapered cylinder between world points a and b. */
function pushTube(
  batch: RawBatch,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  rBottom: number,
  rTop: number,
  segs: number,
  hex: number,
  solidUV: readonly [number, number],
  capBottom = true,
  capTop = true,
): void {
  tmpDir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = tmpDir.length();
  if (len < 1e-6) return;
  tmpDir.divideScalar(len);
  tmpQuat.setFromUnitVectors(Y_AXIS, tmpDir);

  const [su, sv] = solidUV;
  const baseIdx = batch.pos.length / 3;

  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const shade = 0.86 + 0.14 * ca;

    tmpV.set(ca * rBottom, 0, sa * rBottom).applyQuaternion(tmpQuat);
    pushVertex(batch, a[0] + tmpV.x, a[1] + tmpV.y, a[2] + tmpV.z, hex, su, sv, shade);

    tmpV.set(ca * rTop, len, sa * rTop).applyQuaternion(tmpQuat);
    pushVertex(batch, a[0] + tmpV.x, a[1] + tmpV.y, a[2] + tmpV.z, hex, su, sv, shade * 1.04);
  }

  for (let i = 0; i < segs; i++) {
    const i0 = baseIdx + i * 2;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const i3 = i0 + 3;
    // Outward winding around +Y axis: (bottom0, bottom1, top1, top0)
    batch.idx.push(i0, i2, i3, i0, i3, i1);
  }

  if (capBottom && rBottom > 1e-5) {
    const cIdx = pushVertex(batch, a[0], a[1], a[2], hex, su, sv, 0.78);
    for (let i = 0; i < segs; i++) {
      batch.idx.push(cIdx, baseIdx + (i + 1) * 2, baseIdx + i * 2);
    }
  }
  if (capTop && rTop > 1e-5) {
    const cIdx = pushVertex(batch, b[0], b[1], b[2], hex, su, sv, 1.08);
    for (let i = 0; i < segs; i++) {
      batch.idx.push(cIdx, baseIdx + i * 2 + 1, baseIdx + (i + 1) * 2 + 1);
    }
  }
}

/** Smooth hollow collar hugging a vertical tapered column shaft. */
function pushColumnCollar(
  batch: RawBatch,
  colX: number,
  colZ: number,
  yCenter: number,
  bandH: number,
  segs: number,
  hex: number,
  solidUV: readonly [number, number],
): void {
  const y0 = yCenter - bandH * 0.5;
  const y1 = yCenter + bandH * 0.5;
  const rIn0 = columnShaftRadius(y0) - 0.005;
  const rIn1 = columnShaftRadius(y1) - 0.005;
  const rOut0 = columnShaftRadius(y0) + 0.015;
  const rOut1 = columnShaftRadius(y1) + 0.015;
  const [su, sv] = solidUV;

  const base = batch.pos.length / 3;
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const shade = 0.85 + 0.15 * sa;
    // Outer bottom, outer top, inner top, inner bottom
    pushVertex(batch, colX + ca * rOut0, y0, colZ + sa * rOut0, hex, su, sv, shade);
    pushVertex(batch, colX + ca * rOut1, y1, colZ + sa * rOut1, hex, su, sv, shade * 1.05);
    pushVertex(batch, colX + ca * rIn1, y1, colZ + sa * rIn1, hex, su, sv, shade * 0.9);
    pushVertex(batch, colX + ca * rIn0, y0, colZ + sa * rIn0, hex, su, sv, shade * 0.72);
  }

  for (let i = 0; i < segs; i++) {
    const a = base + i * 4;
    const b = base + (i + 1) * 4;
    // Outer ring (CCW seen from outside)
    batch.idx.push(a, b, b + 1, a, b + 1, a + 1);
    // Top bevel cap
    batch.idx.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
    // Bottom cap
    batch.idx.push(a + 3, b + 3, b, a + 3, b, a);
  }
}

/** Small domed rivet / rosette boss pointing along normal axis nAxis. */
function pushBoss(
  batch: RawBatch,
  cx: number,
  cy: number,
  cz: number,
  nAxis: T.Vector3,
  radius: number,
  height: number,
  segs: number,
  hex: number,
  solidUV: readonly [number, number],
): void {
  const tip: [number, number, number] = [
    cx + nAxis.x * height,
    cy + nAxis.y * height,
    cz + nAxis.z * height,
  ];
  pushTube(batch, [cx, cy, cz], tip, radius, radius * 0.56, segs, hex, solidUV, false, true);
}

/** Polyline decorative forged scrollwork along world-space points. */
function pushScroll(
  batch: RawBatch,
  pts: readonly (readonly [number, number, number])[],
  r: number,
  segs: number,
  hex: number,
  solidUV: readonly [number, number],
): void {
  for (let i = 0; i < pts.length - 1; i++) {
    pushTube(batch, pts[i], pts[i + 1], r, r, segs, hex, solidUV, i === 0, i === pts.length - 2);
  }
}

/** Orthonormal plaque basis: right = up × normal so text always reads left-to-right. */
function plaqueBasis(normal: readonly [number, number, number]): { r: T.Vector3; u: T.Vector3; n: T.Vector3 } {
  const n = tmpN.set(normal[0], normal[1], normal[2]).normalize();
  const u = tmpUp.set(0, 1, 0);
  const r = tmpRight.crossVectors(u, n).normalize();
  return { r: r.clone(), u: u.clone(), n: n.clone() };
}

function addPlaqueFaceQuad(
  batch: RawBatch,
  cx: number,
  cy: number,
  cz: number,
  rAxis: T.Vector3,
  uAxis: T.Vector3,
  nAxis: T.Vector3,
  w: number,
  h: number,
  band: AtlasBandUV,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pt = (sx: number, sy: number): [number, number, number] => [
    cx + rAxis.x * sx * hw + uAxis.x * sy * hh,
    cy + rAxis.y * sx * hw + uAxis.y * sy * hh,
    cz + rAxis.z * sx * hw + uAxis.z * sy * hh,
  ];
  // p0 = bottom-left (u0, v0), p1 = bottom-right (u1, v0), p2 = top-right (u1, v1), p3 = top-left (u0, v1)
  pushQuad(batch, pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), 0xffffff, band.u0, band.v0, band.u1, band.v1, 1);
}

function addPlaqueBodyAndFrame(
  boards: RawBatch,
  brass: RawBatch,
  spec: SignSpec,
  atlas: SignAtlas,
  high: boolean,
): void {
  const [cx, cy, cz] = spec.center;
  const { r, u, n } = plaqueBasis(spec.normal);
  const { width: w, height: h, depth: d } = spec;
  const solid = atlas.solidUV;
  const rimT = 0.022;
  const rimD = d + 0.012;
  const bossSegs = high ? 8 : 5;

  // Dark walnut body casing (slightly recessed behind brass outer lip)
  pushOrientedBox(boards, cx, cy, cz, r, u, n, w - 0.008, h - 0.008, d, WALNUT, solid, 0.96);

  // Thin shadow-gap rear backplate ONLY for single-sided signs (never cover double-sided console back!)
  if (!spec.back) {
    pushOrientedBox(
      boards,
      cx - n.x * (d * 0.5 + 0.005),
      cy - n.y * (d * 0.5 + 0.005),
      cz - n.z * (d * 0.5 + 0.005),
      r, u, n,
      w + 0.018, h + 0.018, 0.009,
      WALNUT_BACK,
      solid,
      0.88,
    );
  }

  // Front painted enamel face quad
  const faceW = w - rimT * 1.45;
  const faceH = h - rimT * 1.45;
  const frontBand = atlas.bands.get(spec.front.band)!;
  const frontOffset = d * 0.5 + 0.0018;
  addPlaqueFaceQuad(
    boards,
    cx + n.x * frontOffset,
    cy + n.y * frontOffset,
    cz + n.z * frontOffset,
    r, u, n,
    faceW, faceH,
    frontBand,
  );

  // Optional back face (for double-sided hanging console)
  if (spec.back) {
    const negN = n.clone().negate();
    const negR = r.clone().negate();
    const backBand = atlas.bands.get(spec.back.band)!;
    addPlaqueFaceQuad(
      boards,
      cx + negN.x * frontOffset,
      cy + negN.y * frontOffset,
      cz + negN.z * frontOffset,
      negR, u, negN,
      faceW, faceH,
      backBand,
    );
  }

  // Moulded brass outer frame (4 rails around perimeter)
  for (const s of [-1, 1]) {
    // Top / bottom horizontal brass bars
    pushOrientedBox(
      brass,
      cx + u.x * s * (h * 0.5 - rimT * 0.35),
      cy + u.y * s * (h * 0.5 - rimT * 0.35),
      cz + u.z * s * (h * 0.5 - rimT * 0.35),
      r, u, n,
      w + 0.012, rimT, rimD,
      s > 0 ? BRASS_LITE : BRASS_AGED,
      solid,
      s > 0 ? 1.05 : 0.88,
    );
    // Left / right vertical brass bars
    pushOrientedBox(
      brass,
      cx + r.x * s * (w * 0.5 - rimT * 0.35),
      cy + r.y * s * (w * 0.5 - rimT * 0.35),
      cz + r.z * s * (w * 0.5 - rimT * 0.35),
      r, u, n,
      rimT, h - rimT * 0.65, rimD,
      BRASS,
      solid,
      0.95,
    );
  }

  // Inner chamfered brass fillet bead on front face (and back if double-sided)
  const faceDirs = spec.back ? [n, n.clone().negate()] : [n];
  for (const fn of faceDirs) {
    const fR = fn === n ? r : r.clone().negate();
    const beadOff = d * 0.5 + 0.0052;
    const beadW = w - rimT * 1.1;
    const beadH = h - rimT * 1.1;
    const bt = 0.008;
    for (const s of [-1, 1]) {
      pushOrientedBox(
        brass,
        cx + fn.x * beadOff + u.x * s * (beadH * 0.5),
        cy + fn.y * beadOff + u.y * s * (beadH * 0.5),
        cz + fn.z * beadOff + u.z * s * (beadH * 0.5),
        fR, u, fn,
        beadW + bt, bt, 0.007,
        BRASS_LITE, solid, 1.02,
      );
      pushOrientedBox(
        brass,
        cx + fn.x * beadOff + fR.x * s * (beadW * 0.5),
        cy + fn.y * beadOff + fR.y * s * (beadW * 0.5),
        cz + fn.z * beadOff + fR.z * s * (beadW * 0.5),
        fR, u, fn,
        bt, beadH, 0.007,
        BRASS, solid, 0.96,
      );
    }

    // Four corner brass rosettes / domed rivets
    const rx = w * 0.5 - rimT * 0.36;
    const ry = h * 0.5 - rimT * 0.36;
    const rivetOff = rimD * 0.5;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        pushBoss(
          brass,
          cx + fn.x * rivetOff + fR.x * sx * rx + u.x * sy * ry,
          cy + fn.y * rivetOff + fR.y * sx * rx + u.y * sy * ry,
          cz + fn.z * rivetOff + fR.z * sx * rx + u.z * sy * ry,
          fn,
          0.011, 0.0085, bossSegs,
          BRASS_LITE, solid,
        );
      }
    }
  }

  // Subtle decorative cresting lip on wide cornice & sill signs
  if (spec.mount === 'cornice' || spec.mount === 'sill') {
    const capY = cy + h * 0.5 + 0.014;
    pushOrientedBox(brass, cx, capY, cz, r, u, n, w * 0.52, 0.016, d * 0.95, BRASS_LITE, solid, 1.04);
    pushOrientedBox(brass, cx, capY + 0.013, cz, r, u, n, w * 0.24, 0.014, d * 0.85, BRASS, solid, 1.08);
    if (high) {
      // Turned small Empire palmette finials at cornice crest ends & centre
      const fSegs = 8;
      for (const fx of [-w * 0.5 + 0.02, 0, w * 0.5 - 0.02]) {
        const baseY = fx === 0 ? capY + 0.019 : cy + h * 0.5 + 0.009;
        const fh = fx === 0 ? 0.044 : 0.032;
        pushTube(
          brass,
          [cx + r.x * fx, baseY, cz + r.z * fx],
          [cx + r.x * fx, baseY + fh * 0.55, cz + r.z * fx],
          0.013, 0.018, fSegs, BRASS_LITE, solid, false, true,
        );
        pushTube(
          brass,
          [cx + r.x * fx, baseY + fh * 0.55, cz + r.z * fx],
          [cx + r.x * fx, baseY + fh, cz + r.z * fx],
          0.018, 0.003, fSegs, BRASS, solid, false, true,
        );
      }
    }
  }

  // Mount-specific hardware anchoring directly to verified architecture
  const tubeSegs = high ? 8 : 5;
  if (spec.mount === 'cornice' && spec.seatY !== undefined && spec.wallCoord !== undefined) {
    const bottomY = cy - h * 0.5;
    const seatY = spec.seatY;
    const shoeH = Math.max(0.024, bottomY - seatY + 0.012);
    const shoeY = seatY + shoeH * 0.5 - 0.006;
    for (const s of [-1, 1]) {
      const ox = cx + s * w * 0.34;
      // Stepped brass shoe seated directly on cornice top
      pushWorldBox(brass, ox, shoeY, cz, 0.068, shoeH, 0.062, BRASS_AGED, solid, 0.88);
      pushWorldBox(brass, ox, seatY + 0.008, cz, 0.098, 0.018, 0.092, BRASS, solid, 0.96);
      // Rear wrought iron-bronze tie strap contacting wall frieze
      const tieZ0 = cz - n.z * (d * 0.5);
      const tieZ1 = spec.wallCoord;
      const tieLen = Math.abs(tieZ1 - tieZ0) + 0.015;
      pushWorldBox(brass, ox, cy, (tieZ0 + tieZ1) * 0.5, 0.026, 0.032, tieLen, IRON_BRONZE, solid, 0.82);
      // Wall flange plate flush against wall face
      pushWorldBox(brass, ox, cy, tieZ1 - n.z * 0.006, 0.062, 0.078, 0.014, BRASS_AGED, solid, 0.85);
    }
  } else if (spec.mount === 'sill' && spec.seatY !== undefined && spec.wallCoord !== undefined) {
    // Stepped brass standing shoes seated ON TOP of the pale window sill (y = 4.846)
    // with forged clamping straps gripping the front sill bevel (z = -5.051).
    const sillY = spec.seatY;
    const lipZ = spec.wallCoord;
    const bottomY = cy - h * 0.5;
    const shoeH = Math.max(0.028, bottomY - sillY + 0.012);
    const shoeY = sillY + shoeH * 0.5 - 0.006;
    for (const s of [-1, 1]) {
      const ox = cx + s * w * 0.34;
      // Standing shoe resting on sill shelf top (y = 4.846)
      pushWorldBox(brass, ox, shoeY, cz, 0.068, shoeH, 0.068, BRASS_AGED, solid, 0.9);
      pushWorldBox(brass, ox, sillY + 0.009, cz + 0.01, 0.098, 0.018, 0.115, BRASS, solid, 0.98);
      // Horizontal tie foot reaching forward to sill lip edge (z = -5.051)
      const strapLen = Math.abs(lipZ - cz) + 0.02;
      pushWorldBox(brass, ox, sillY + 0.009, (cz + lipZ) * 0.5, 0.044, 0.018, strapLen, IRON_BRONZE, solid, 0.86);
      // Downward brass lip clamp wrapping over the front sill face
      pushWorldBox(brass, ox, sillY - 0.026, lipZ + 0.008, 0.048, 0.068, 0.018, BRASS_AGED, solid, 0.92);
      pushBoss(brass, ox, sillY - 0.032, lipZ + 0.017, n, 0.01, 0.008, bossSegs, BRASS_LITE, solid);
    }
  } else if (spec.mount === 'entablature' && spec.wallCoord !== undefined) {
    const faceZ = spec.wallCoord;
    const span = Math.abs(faceZ - cz) + 0.012;
    for (const sx of [-1, 1]) {
      const ox = cx + sx * (w * 0.5 + 0.024);
      // Side mounting ear-lug contacting entablature face
      pushWorldBox(brass, ox, cy, (cz + faceZ) * 0.5, 0.056, h * 0.62, span + 0.012, BRASS_AGED, solid, 0.92);
      for (const sy of [-1, 1]) {
        pushBoss(
          brass,
          ox + sx * 0.004,
          cy + sy * (h * 0.2),
          cz + n.z * (d * 0.5 + 0.002),
          n,
          0.011, 0.008, bossSegs,
          BRASS_LITE, solid,
        );
      }
    }
  } else if (spec.mount === 'column' && spec.colX !== undefined && spec.colZ !== undefined && spec.collarYs) {
    const cSegs = high ? 18 : 10;
    for (const cyCol of spec.collarYs) {
      pushColumnCollar(brass, spec.colX, spec.colZ, cyCol, 0.044, cSegs, BRASS_AGED, solid);
      // Side clamping ears with brass hex bolts on the collar
      const rCol = columnShaftRadius(cyCol);
      for (const sx of [-1, 1]) {
        const earX = spec.colX + sx * (rCol + 0.016);
        pushWorldBox(brass, earX, cyCol, spec.colZ, 0.026, 0.036, 0.034, BRASS, solid, 0.98);
      }
      // Horizontal forged strut linking front of collar to rear of plaque
      const zStart = spec.colZ + rCol - 0.004;
      const zEnd = cz - d * 0.5 + 0.004;
      for (const sx of [-1, 1]) {
        const ox = spec.colX + sx * 0.065;
        pushWorldBox(brass, ox, cyCol, (zStart + zEnd) * 0.5, 0.022, 0.026, Math.abs(zEnd - zStart) + 0.01, IRON_BRONZE, solid, 0.85);
      }
    }
    // Diagonal under-braces on wide column sign wings
    for (const sx of [-1, 1]) {
      const rCol = columnShaftRadius(spec.collarYs[0]);
      pushTube(
        brass,
        [spec.colX + sx * 0.14, spec.collarYs[0] + 0.01, spec.colZ + rCol * 0.82],
        [cx + sx * (w * 0.32), cy - h * 0.28, cz - d * 0.5],
        0.009, 0.009, tubeSegs, BRASS_AGED, solid,
      );
    }
  } else if (spec.mount === 'wall' && spec.wallCoord !== undefined) {
    const wallX = spec.wallCoord;
    const gap = Math.abs(wallX - cx) + 0.008;
    // Refined side brass ear-lugs with turned rosette fasteners flush against plaster wall
    for (const sz of [-1, 1]) {
      const ez = cz + sz * (w * 0.5 + 0.018);
      pushWorldBox(brass, (cx + wallX) * 0.5, cy, ez, gap + 0.016, h * 0.62, 0.042, BRASS_AGED, solid, 0.92);
      for (const sy of [-1, 1]) {
        pushBoss(brass, cx - 0.018, cy + sy * (h * 0.19), ez, n, 0.01, 0.008, bossSegs, BRASS_LITE, solid);
      }
    }
  } else if (spec.mount === 'console' && spec.wallX !== undefined) {
    const wallX = spec.wallX;
    const tipX = cx - w * 0.5 - 0.055;
    const barY = cy + h * 0.5 + 0.058;

    // Beveled bronze wall mounting plate anchored on clean plaster strip x = 3.05, z = 3.06
    pushWorldBox(brass, wallX - 0.014, cy + 0.02, cz, 0.028, h + 0.22, 0.115, IRON_BRONZE, solid, 0.84);
    pushWorldBox(brass, wallX - 0.03, cy + 0.02, cz, 0.012, h + 0.17, 0.082, BRASS_AGED, solid, 0.96);
    for (const sy of [-1, 1]) {
      pushBoss(brass, wallX - 0.036, cy + 0.02 + sy * (h * 0.5 + 0.045), cz, WORLD_R.clone().negate(), 0.011, 0.008, bossSegs, BRASS_LITE, solid);
    }

    // Horizontal forged hanger bar extending from wall plate past plaque outer edge
    pushTube(brass, [wallX - 0.02, barY, cz], [tipX, barY, cz], 0.014, 0.012, tubeSegs, IRON_BRONZE, solid);
    // Turned brass ferrule collar joining hanger bar to wall plate
    pushTube(brass, [wallX - 0.032, barY, cz], [wallX - 0.072, barY, cz], 0.026, 0.019, tubeSegs, BRASS, solid);
    // Turned brass spear/acorn finial at hanger tip
    pushTube(brass, [tipX, barY, cz], [tipX - 0.048, barY, cz], 0.022, 0.004, tubeSegs, BRASS_LITE, solid);
    pushBoss(brass, tipX - 0.004, barY, cz, WORLD_R.clone().negate(), 0.019, 0.014, tubeSegs, BRASS, solid);

    // Two vertical suspension straps from bar down to plaque top rim
    for (const ox of [cx - w * 0.34, cx + w * 0.34]) {
      pushTube(brass, [ox, barY + 0.012, cz], [ox, cy + h * 0.5 - 0.002, cz], 0.009, 0.009, tubeSegs, BRASS_AGED, solid);
      pushWorldBox(brass, ox, cy + h * 0.5 + 0.006, cz, 0.026, 0.022, d + 0.018, BRASS, solid, 0.98);
    }

    // Upper and lower forged S-scroll volutes linking wall plate to bar & blade
    const upperPts: [number, number, number][] = high
      ? [
          [wallX - 0.032, barY + 0.088, cz],
          [wallX - 0.14, barY + 0.095, cz],
          [wallX - 0.25, barY + 0.06, cz],
          [wallX - 0.35, barY + 0.018, cz],
          [wallX - 0.44, barY + 0.008, cz],
        ]
      : [
          [wallX - 0.032, barY + 0.088, cz],
          [wallX - 0.24, barY + 0.068, cz],
          [wallX - 0.44, barY + 0.008, cz],
        ];
    const lowerPts: [number, number, number][] = high
      ? [
          [wallX - 0.032, cy - h * 0.5 - 0.072, cz],
          [wallX - 0.11, cy - h * 0.5 - 0.056, cz],
          [wallX - 0.17, cy - h * 0.5 - 0.018, cz],
          [wallX - 0.22, cy - h * 0.5 + 0.002, cz],
        ]
      : [
          [wallX - 0.032, cy - h * 0.5 - 0.072, cz],
          [wallX - 0.13, cy - h * 0.5 - 0.04, cz],
          [wallX - 0.22, cy - h * 0.5 + 0.002, cz],
        ];
    pushScroll(brass, upperPts, 0.008, tubeSegs, BRASS_AGED, solid);
    pushScroll(brass, lowerPts, 0.008, tubeSegs, BRASS_AGED, solid);

    // Side anchor tab from wall plate to plaque inner edge
    pushWorldBox(brass, (wallX + cx + w * 0.5) * 0.5, cy, cz, Math.abs(wallX - (cx + w * 0.5)) + 0.014, 0.042, d + 0.008, WALNUT_DARK, solid, 0.9);
  }
}

function finalizeGeometry(batch: RawBatch, name: string): T.BufferGeometry {
  const geo = new T.BufferGeometry();
  geo.name = name;
  geo.setAttribute('position', new T.Float32BufferAttribute(batch.pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(batch.col, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(batch.uv, 2));
  geo.setIndex(batch.idx);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildUsherGeometries(
  place: UsherSignPlace,
  quality: Quality,
  atlas: SignAtlas,
): { boardsGeo: T.BufferGeometry; brassGeo: T.BufferGeometry } {
  const high = quality === 'high';
  const boards = createBatch();
  const brass = createBatch();

  const specs = signsForPlace(place);
  for (const spec of specs) {
    addPlaqueBodyAndFrame(boards, brass, spec, atlas, high);
  }

  return {
    boardsGeo: finalizeGeometry(boards, `usher_boards_${place}_${quality}`),
    brassGeo: finalizeGeometry(brass, `usher_brass_${place}_${quality}`),
  };
}

/** A20 — 19th-century gilded bronze suspension hardware for the heavy chandelier crystals.
 *  Artistic reconstruction (`evidence = 'invented'`, no historical original claim).
 *  Pure module: zero imports from `src/theatre/geometry.ts`, no materials, lights, or scenes.
 *  Read-only `prisms` and `globes` matrices in local right-handed Y-up meters of `lamp_body`.
 *  Returns one non-indexed BufferGeometry intended to be appended into `frameParts` before
 *  `mergeNormalized` (+0 draw calls). */
import { BufferGeometry, Matrix4, Vector3 } from 'three';
import type { Quality } from '../contracts';
import { BronzeBuilder } from './primitives';

interface TierDef {
  readonly index: number;
  readonly y: number;
  readonly r: number;
  readonly tube: number;
  readonly spokes: number;
}

const TIERS: readonly TierDef[] = [
  { index: 0, y: 0.62, r: 0.72, tube: 0.056, spokes: 4 },
  { index: 1, y: 1.24, r: 1.88, tube: 0.090, spokes: 8 },
  { index: 2, y: 1.82, r: 1.46, tube: 0.070, spokes: 8 },
  { index: 3, y: 2.38, r: 0.98, tube: 0.054, spokes: 4 },
  { index: 4, y: 2.88, r: 0.56, tube: 0.044, spokes: 4 },
];

const STEM_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.01, 0.14],
  [0.12, 0.28],
  [0.08, 0.55],
  [0.22, 0.92],
  [0.14, 1.32],
  [0.28, 1.65],
  [0.15, 2.08],
  [0.32, 2.52],
  [0.18, 2.86],
  [0.38, 3.06],
  [0.24, 3.15],
];

function stemRadiusAt(y: number): number {
  if (y < 0.14 || y > 3.15) return -1;
  for (let i = 0; i < STEM_PROFILE.length - 1; i++) {
    const [r0, y0] = STEM_PROFILE[i];
    const [r1, y1] = STEM_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
    }
  }
  return -1;
}

function torusSDF(p: Vector3, tier: TierDef): number {
  const pr = Math.hypot(p.x, p.z);
  return Math.hypot(pr - tier.r, p.y - tier.y) - tier.tube;
}

function mainBandRadiusAt(y: number): number {
  return 1.84 + (1.90 - 1.84) * ((y - 1.22) / 0.20);
}

function normAngle(a: number): number {
  let x = a % (Math.PI * 2);
  if (x < 0) x += Math.PI * 2;
  return x;
}

function polar(r: number, theta: number, y: number): Vector3 {
  return new Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r);
}

interface PrismRecord {
  readonly index: number;
  readonly orig: Vector3;
  readonly apex: Vector3;
  readonly r: number;
  readonly theta: number;
  readonly sx: number;
  readonly sy: number;
}

function buildCrystalEnvelopeRadius(localY: number, quality: Quality): number {
  const pts: ReadonlyArray<readonly [number, number]> =
    quality === 'high'
      ? [
          [0.0, 0.0],
          [0.044, 0.0565],
          [0.092, 0.0712],
          [0.146, 0.0550],
          [0.186, 0.0285],
          [0.205, 0.0135],
          [0.220, 0.0],
        ]
      : [
          [0.0, 0.0],
          [0.078, 0.0712],
          [0.164, 0.0440],
          [0.220, 0.0],
        ];
  if (localY <= 0 || localY >= 0.22) return 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, r0] = pts[i];
    const [y1, r1] = pts[i + 1];
    if (localY >= y0 && localY <= y1) {
      return r0 + (r1 - r0) * ((localY - y0) / (y1 - y0));
    }
  }
  return 0;
}

function addHanger(
  b: BronzeBuilder,
  apex: Vector3,
  targetY: number,
  azimuth: number,
  high: boolean,
  bailScale = 1.0,
  pinRadius = 0.0030,
  allowBead = true,
  hero = true,
  targetX = apex.x,
  targetZ = apex.z,
): void {
  if (high && hero) {
    const ringR = 0.0044 * bailScale;
    const tubeR = 0.0017 * bailScale;
    const bailTopY = b.addEyeletBail(apex, ringR, tubeR, azimuth, 5, 3, 0.0002);

    const p0 = new Vector3(apex.x, bailTopY - tubeR * 0.6, apex.z);
    const p1 = new Vector3(targetX, targetY, targetZ);
    if (p1.distanceTo(p0) > 0.0015) {
      b.addStrut(p0, p1, pinRadius, pinRadius, 4, false, false);
    }
    if (allowBead && targetY - apex.y > 0.056) {
      const midY = p0.y + (targetY - p0.y) * 0.52;
      b.addTurnedBoss(
        new Vector3(apex.x + (targetX - apex.x) * 0.52, midY, apex.z + (targetZ - apex.z) * 0.52),
        new Vector3(0, 1, 0),
        [
          [pinRadius * 0.9, -0.0085],
          [pinRadius * 2.25, 0.0],
          [pinRadius * 0.9, 0.0085],
        ],
        4,
      );
    }
  } else {
    // Lean faceted jewel bail collar + pin (low quality & recessed rim carriers)
    const collarH = 0.009 * bailScale;
    const sides = high ? 4 : 3;
    const p0 = new Vector3(apex.x, apex.y + 0.0002, apex.z);
    const pCap = new Vector3(apex.x, apex.y + collarH * 0.62, apex.z);
    b.addStrut(p0, pCap, pinRadius * 1.45, pinRadius * 1.80, sides, true, true);
    const pStart = new Vector3(apex.x, apex.y + collarH * 0.32, apex.z);
    const pEnd = new Vector3(targetX, targetY, targetZ);
    if (pEnd.distanceTo(pStart) > 0.0015) {
      b.addStrut(pStart, pEnd, pinRadius, pinRadius, 3, false, false);
    }
  }
}

function addSpokeSaddle(b: BronzeBuilder, r: number, y: number, theta: number, high: boolean): void {
  const radial = new Vector3(Math.sin(theta), 0, Math.cos(theta));
  const origin = polar(r, theta, y);
  const len = high ? 0.054 : 0.046;
  b.addTurnedBoss(
    origin,
    radial,
    [
      [0.036, -len * 0.5],
      [0.041, 0.0],
      [0.036, len * 0.5],
    ],
    high ? 5 : 4,
  );
}

function addHoopBoss(b: BronzeBuilder, r: number, y: number, theta: number, high: boolean, size = 1.0): void {
  const origin = polar(r, theta, y);
  const s = size;
  b.addTurnedBoss(
    origin,
    new Vector3(0, 1, 0),
    [
      [0.011 * s, -0.014 * s],
      [0.0165 * s, 0.0],
      [0.011 * s, 0.014 * s],
    ],
    high ? 5 : 3,
  );
}

function buildPendantPlanes(
  orig: Vector3,
  sx: number,
  sy: number,
  quality: Quality,
): Array<{ n: Vector3; c: number }> {
  // Exact A19 strictly convex 6-sided pendant ring definitions (matches src/glasswork/index.ts)
  const rings: ReadonlyArray<readonly [number, number, number]> =
    quality === 'high'
      ? [
          [0.044, 0.0565, 0],
          [0.092, 0.0712, Math.PI / 6],
          [0.146, 0.0550, 0],
          [0.186, 0.0285, 0],
          [0.205, 0.0135, 0],
        ]
      : [
          [0.078, 0.0712, 0],
          [0.164, 0.0440, Math.PI / 6],
        ];
  const N = 6;
  const ringPts = rings.map(([y, r, ph]) => {
    const pts: Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + ph;
      pts.push(new Vector3(orig.x + Math.sin(a) * r * sx, orig.y + y * sy, orig.z + Math.cos(a) * r * sx));
    }
    return pts;
  });
  const bottom = new Vector3(orig.x, orig.y, orig.z);
  const top = new Vector3(orig.x, orig.y + 0.22 * sy, orig.z);
  const center = new Vector3(orig.x, orig.y + 0.11 * sy, orig.z);
  const planes: Array<{ n: Vector3; c: number }> = [];
  const ab = new Vector3();
  const ac = new Vector3();
  const mid = new Vector3();

  const addFace = (a: Vector3, bPt: Vector3, cPt: Vector3) => {
    ab.subVectors(bPt, a);
    ac.subVectors(cPt, a);
    const n = new Vector3().crossVectors(ab, ac);
    const len = n.length();
    if (len < 1e-12) return;
    n.divideScalar(len);
    mid.copy(a).add(bPt).add(cPt).multiplyScalar(1 / 3).sub(center);
    if (n.dot(mid) < 0) n.negate();
    planes.push({ n, c: n.dot(a) });
  };

  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    addFace(bottom, ringPts[0][j], ringPts[0][i]);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    const dPh = rings[r + 1][2] - rings[r][2];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (dPh > 1e-6) {
        addFace(lo[i], lo[j], hi[i]);
        addFace(lo[j], hi[j], hi[i]);
      } else {
        addFace(lo[i], lo[j], hi[j]);
        addFace(lo[i], hi[j], hi[i]);
      }
    }
  }
  const last = ringPts[ringPts.length - 1];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    addFace(top, last[i], last[j]);
  }
  return planes;
}

function pointSignedDistToHull(p: Vector3, planes: ReadonlyArray<{ n: Vector3; c: number }>): number {
  let maxD = -Infinity;
  for (let i = 0; i < planes.length; i++) {
    const pl = planes[i];
    const d = pl.n.x * p.x + pl.n.y * p.y + pl.n.z * p.z - pl.c;
    if (d > maxD) maxD = d;
  }
  return maxD;
}

function rayEntryConvexHull(
  origin: Vector3,
  dir: Vector3,
  planes: ReadonlyArray<{ n: Vector3; c: number }>,
): number {
  let tEnter = 0;
  let tExit = Infinity;
  for (let i = 0; i < planes.length; i++) {
    const pl = planes[i];
    const denom = pl.n.dot(dir);
    const num = pl.c - pl.n.dot(origin);
    if (Math.abs(denom) < 1e-12) {
      if (num < 0) return Infinity;
    } else {
      const t = num / denom;
      if (denom < 0) {
        if (t > tEnter) tEnter = t;
      } else {
        if (t < tExit) tExit = t;
      }
    }
  }
  return tEnter <= tExit ? Math.max(0, tEnter) : Infinity;
}

function strutBasis(dir: Vector3): { u: Vector3; v: Vector3 } {
  const ref = Math.abs(dir.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const u = new Vector3().crossVectors(dir, ref).normalize();
  const v = new Vector3().crossVectors(dir, u).normalize();
  return { u, v };
}

function buildFestoonGarlands(
  b: BronzeBuilder,
  festoons: readonly PrismRecord[],
  nearbyRingDrops: readonly PrismRecord[],
  high: boolean,
  quality: Quality,
): void {
  if (festoons.length === 0) return;

  const sorted = [...festoons].sort((a, bItem) => a.theta - bItem.theta);
  // Find minimum positive angular gap between consecutive beads
  let minStep = Math.PI * 2;
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[(i + 1) % sorted.length];
    let d = next.theta - sorted[i].theta;
    if (d <= 0) d += Math.PI * 2;
    if (d > 1e-4 && d < minStep) minStep = d;
  }

  // Group into contiguous spans separated by gap > 1.5 * minStep
  const spans: PrismRecord[][] = [];
  let startIdx = 0;
  for (let i = 0; i < sorted.length; i++) {
    const prev = sorted[(i - 1 + sorted.length) % sorted.length];
    let d = sorted[i].theta - prev.theta;
    if (d <= 0) d += Math.PI * 2;
    if (d > minStep * 1.5) {
      startIdx = i;
      break;
    }
  }
  let current: PrismRecord[] = [];
  for (let k = 0; k < sorted.length; k++) {
    const rec = sorted[(startIdx + k) % sorted.length];
    if (current.length > 0) {
      const prev = current[current.length - 1];
      let d = rec.theta - prev.theta;
      if (d <= 0) d += Math.PI * 2;
      if (d > minStep * 1.5) {
        spans.push(current);
        current = [];
      }
    }
    current.push(rec);
  }
  if (current.length > 0) spans.push(current);

  const garlandR = 1.958;
  const anchorY = 1.224;
  const sagDepth = 0.145;
  // Exact multiple of (span.length + 1) so every festoon bead sits on a true polyline vertex
  const catSides = 3;
  const catTubeR = high ? 0.0052 : 0.0058;
  const placedAnchors: number[] = [];

  // Precompute convex hulls for nearby outer-ring crystals (r ~ 1.84/1.86) to guarantee 0 collisions
  const neighborHulls = nearbyRingDrops
    .filter((d) => d.r > 1.72 && d.r < 1.96)
    .map((d) => ({
      rec: d,
      planes: buildPendantPlanes(d.orig, d.sx, d.sy, quality),
    }));

  const angDist = (a: number, c: number) => {
    let d = Math.abs(normAngle(a) - normAngle(c));
    if (d > Math.PI) d = Math.PI * 2 - d;
    return d;
  };

  for (const span of spans) {
    // Unwrap angles monotonically within this span
    const unwrapped: number[] = [span[0].theta];
    for (let i = 1; i < span.length; i++) {
      let a = span[i].theta;
      while (a < unwrapped[i - 1]) a += Math.PI * 2;
      unwrapped.push(a);
    }
    const avgStep =
      unwrapped.length > 1
        ? (unwrapped[unwrapped.length - 1] - unwrapped[0]) / (unwrapped.length - 1)
        : minStep;
    const a0 = unwrapped[0] - avgStep;
    const a1 = unwrapped[unwrapped.length - 1] + avgStep;

    // Deduplicated anchor rosette bosses rooted in outer half of Tier 1 torus (r=1.930..1.958)
    for (const endA of [a0, a1]) {
      const nEndA = normAngle(endA);
      if (placedAnchors.some((prev) => angDist(prev, nEndA) < 0.02)) continue;
      placedAnchors.push(nEndA);
      const inPt = polar(1.930, endA, 1.240);
      const outPt = polar(garlandR, endA, anchorY);
      const dir = new Vector3().subVectors(outPt, inPt).normalize();
      const len = inPt.distanceTo(outPt);
      b.addTurnedBoss(
        inPt,
        dir,
        [
          [0.015, 0],
          [0.018, len * 0.52],
          [0.011, len + 0.005],
        ],
        high ? 5 : 4,
      );
    }

    // catSegs is an exact multiple of (span.length + 1) => exact polyline vertex at every bead azimuth
    const mult = high ? 2 : 2;
    const catSegs = (span.length + 1) * mult;
    const pathPts: Vector3[] = [];
    for (let i = 0; i <= catSegs; i++) {
      const t = i / catSegs;
      const a = a0 + (a1 - a0) * t;
      const y = anchorY - Math.sin(t * Math.PI) * sagDepth;
      pathPts.push(polar(garlandR, a, y));
    }
    b.addPathTube(pathPts, catTubeR, catSides, true);

    // Connect each bead directly from its exact polyline vertex to the bead's real A19 facet surface
    // (binary-searched against exact convex hull planes + neighboring ring drops for sub-millimetre gaps without cuts)
    const rBase = 0.0034;
    const rTip = 0.0026;
    const beadClearance = 0.00054;
    const neighborClearance = 0.00040;

    for (let i = 0; i < span.length; i++) {
      const rec = span[i];
      const a = unwrapped[i];
      const vertexIdx = (i + 1) * mult;
      const catPt = pathPts[vertexIdx];

      const desiredLocalY = quality === 'high' ? 0.092 : 0.078;
      const axisTarget = new Vector3(rec.orig.x, rec.orig.y + desiredLocalY * rec.sy, rec.orig.z);
      const dir = new Vector3().subVectors(axisTarget, catPt).normalize();
      const { u, v } = strutBasis(dir);
      const beadPlanes = buildPendantPlanes(rec.orig, rec.sx, rec.sy, quality);
      const tMax = Math.min(rayEntryConvexHull(catPt, dir, beadPlanes), catPt.distanceTo(axisTarget));
      const closeNeighbors = neighborHulls.filter((nh) => nh.rec.orig.distanceTo(rec.orig) < 0.22);

      const isClear = (t: number): boolean => {
        const cPt = catPt.clone().addScaledVector(dir, t);
        if (pointSignedDistToHull(cPt, beadPlanes) < beadClearance) return false;
        // Use the three actual end-cap corners of addStrut. A larger,
        // hypothetical circular section leaves a gap after interleaving.
        const checkR = rTip;
        for (let s = 0; s < 3; s++) {
          const sa = (s / 3) * Math.PI * 2;
          const vp = cPt
            .clone()
            .addScaledVector(u, Math.cos(sa) * checkR)
            .addScaledVector(v, Math.sin(sa) * checkR);
          if (pointSignedDistToHull(vp, beadPlanes) < beadClearance) return false;
          for (const nh of closeNeighbors) {
            if (pointSignedDistToHull(vp, nh.planes) < neighborClearance) return false;
          }
        }
        return true;
      };

      let lo = 0;
      let hi = Number.isFinite(tMax) ? tMax : 0.05;
      if (!isClear(0)) {
        // Fallback slightly shorter start clearance only if catenary point were ever too close
        lo = 0;
        hi = 0.005;
      } else {
        for (let it = 0; it < 20; it++) {
          const mid = 0.5 * (lo + hi);
          if (isClear(mid)) lo = mid;
          else hi = mid;
        }
      }
      const tipPt = catPt.clone().addScaledVector(dir, lo);

      if (high) {
        const sDir = new Vector3(Math.cos(a), 0, -Math.sin(a));
        b.addStrut(
          catPt.clone().addScaledVector(sDir, -0.0065),
          catPt.clone().addScaledVector(sDir, 0.0065),
          catTubeR * 1.85,
          catTubeR * 1.85,
          4,
          true,
          true,
        );
      }

      // Closed clasp pin from exact catenary polyline vertex to bead's real faceted shoulder
      b.addStrut(catPt, tipPt, rBase, rTip, 3, true, true);
    }
  }
}

function buildBottomFinialCalyx(b: BronzeBuilder, finial: PrismRecord, high: boolean): void {
  // At y = 0.174..0.228, the crystal tapers inside r < 0.0365 while stem flares from r=0.036 to 0.079.
  // Build a hollow-bore gilded bronze calyx bell strictly OUTSIDE the crystal (inner r = 0.0415)
  // that merges cleanly into the central lathe stem at y = 0.228..0.240.
  const y0 = 0.176;
  const y1 = 0.236;
  const innerR = 0.042;
  const profile: ReadonlyArray<readonly [number, number]> = high
    ? [
        [innerR, y0],
        [0.052, y0],
        [0.057, y0 + 0.008],
        [0.055, y0 + 0.018],
        [0.068, y0 + 0.034],
        [0.088, y1 - 0.010],
        [0.092, y1 - 0.003],
        [0.085, y1],
        [innerR, y1],
        [innerR, y0],
      ]
    : [
        [innerR, y0],
        [0.056, y0],
        [0.069, y0 + 0.026],
        [0.090, y1 - 0.006],
        [0.084, y1],
        [innerR, y1],
        [innerR, y0],
      ];
  b.addTurnedBoss(
    new Vector3(finial.orig.x, 0, finial.orig.z),
    new Vector3(0, 1, 0),
    profile,
    high ? 12 : 8,
    true,
  );
}

function buildTierA(b: BronzeBuilder, drops: readonly PrismRecord[], high: boolean): void {
  const avgR = drops.reduce((s, d) => s + d.r, 0) / drops.length;
  const maxApexY = Math.max(...drops.map((d) => d.apex.y));
  const hoopY = maxApexY + 0.015;
  const hoopTubeR = high ? 0.010 : 0.011;

  b.addTubeRing(avgR, hoopY, hoopTubeR, high ? 32 : 20, high ? 5 : 4, 1.15);

  for (const d of drops) {
    addHanger(b, d.apex, hoopY, d.theta, high, 1.0, high ? 0.0030 : 0.0032, true);
  }

  // Load path: 4 paired V-yokes rising cleanly from turned hoop bosses to a stem collar at y=0.88
  const collarY = 0.88;
  const rStem = stemRadiusAt(collarY);
  const collarProfile: ReadonlyArray<readonly [number, number]> = [
    [rStem - 0.018, -0.022],
    [rStem + 0.026, -0.016],
    [rStem + 0.032, 0.0],
    [rStem + 0.026, 0.016],
    [rStem - 0.018, 0.022],
  ];
  b.addTurnedBoss(new Vector3(0, collarY, 0), new Vector3(0, 1, 0), collarProfile, high ? 12 : 8, false);

  for (let k = 0; k < 4; k++) {
    const baseA = (k / 4) * Math.PI * 2;
    const spread = high ? 0.19 : 0.24;
    const anchorIn = polar(rStem + 0.016, baseA, collarY);

    for (const sgn of [-1, 1]) {
      const hoopA = baseA + sgn * spread;
      const anchorHoop = polar(avgR, hoopA, hoopY + hoopTubeR * 0.45);
      addHoopBoss(b, avgR, hoopY, hoopA, high, 0.92);
      b.addStrut(anchorHoop, anchorIn, high ? 0.0062 : 0.0068, high ? 0.0054 : 0.0060, high ? 4 : 3, false, false);
    }

    // Secondary short brace clasping Tier 0 spoke at r=0.25 (well inside the crystal ring!)
    const spokeR = Math.min(0.25, avgR * 0.72);
    const spokePt = polar(spokeR, baseA, TIERS[0].y);
    const hoopPt = polar(avgR, baseA, hoopY + hoopTubeR * 0.35);
    addSpokeSaddle(b, spokeR, TIERS[0].y, baseA, high);
    b.addStrut(hoopPt, spokePt, 0.0052, 0.0052, 3, false, false);
  }
}

function buildTierB(b: BronzeBuilder, drops: readonly PrismRecord[], high: boolean): void {
  const avgR = drops.reduce((s, d) => s + d.r, 0) / drops.length;
  const maxApexY = Math.max(...drops.map((d) => d.apex.y));
  const hoopY = maxApexY + 0.015;
  const hoopTubeR = high ? 0.012 : 0.013;

  // Main stepped gallery hoop
  b.addTubeRing(avgR, hoopY, hoopTubeR, high ? 36 : 24, high ? 5 : 4, 1.22);
  // Crisp thin companion lower bead ring on high for grazing light glint
  if (high) {
    b.addTubeRing(avgR + 0.009, hoopY - 0.011, 0.0040, 28, 4, 1.0);
  }

  for (const d of drops) {
    addHanger(b, d.apex, hoopY, d.theta, high, 1.05, high ? 0.0031 : 0.0033, true);
  }

  // Load path: 8 cast spoke saddles on Tier 1 spokes (y=1.24) with paired diagonal V-yokes
  // Strictly inside y ∈ [hoopY, 1.24] — ZERO struts below hoopY, preserving full sightline below!
  const tier1Y = TIERS[1].y;
  const spokeCount = TIERS[1].spokes; // 8
  for (let k = 0; k < spokeCount; k++) {
    const baseA = (k / spokeCount) * Math.PI * 2;
    const spread = high ? 0.088 : 0.115;
    const saddlePt = polar(avgR, baseA, tier1Y);
    addSpokeSaddle(b, avgR, tier1Y, baseA, high);

    for (const sgn of [-1, 1]) {
      const hoopA = baseA + sgn * spread;
      const hoopAnchor = polar(avgR, hoopA, hoopY + hoopTubeR * 0.45);
      addHoopBoss(b, avgR, hoopY, hoopA, high, 1.0);
      b.addStrut(hoopAnchor, saddlePt, high ? 0.0068 : 0.0074, high ? 0.0058 : 0.0064, high ? 4 : 3, false, false);
    }

    // 4 slender diagonal inner tension braces on odd azimuths (kept off the Z camera axis)
    if (high && k % 2 === 1) {
      const innerSpokePt = polar(0.92, baseA, tier1Y);
      const hoopAnchor = polar(avgR, baseA, hoopY + hoopTubeR * 0.45);
      addSpokeSaddle(b, 0.92, tier1Y, baseA, false);
      b.addStrut(hoopAnchor, innerSpokePt, 0.0055, 0.0050, 4, false, false);
    }
  }
}

function buildTierC(b: BronzeBuilder, drops: readonly PrismRecord[], high: boolean): void {
  const avgR = drops.reduce((s, d) => s + d.r, 0) / drops.length;
  const maxApexY = Math.max(...drops.map((d) => d.apex.y));
  const hoopY = maxApexY + 0.015;
  const hoopTubeR = 0.0105;

  b.addTubeRing(avgR, hoopY, hoopTubeR, high ? 36 : 22, high ? 5 : 4, 1.15);

  for (const d of drops) {
    addHanger(b, d.apex, hoopY, d.theta, high, 0.98, 0.0029, true);
  }

  // 12 paired Y-outrigger brackets rooted in outer face of Tier 2 torus (r=1.46, y=1.82, tube=0.070)
  // Positioned at mid-gap azimuths between the 36 crystals on r=1.44: (3k + 0.5) * 2π/36
  const bracketCount = 12;
  for (let k = 0; k < bracketCount; k++) {
    const midA = ((3 * k + 0.5) / 36) * Math.PI * 2;
    const rootPt = polar(1.505, midA, TIERS[2].y + 0.004);
    const dir = new Vector3(Math.sin(midA), 0, Math.cos(midA));
    b.addTurnedBoss(
      rootPt,
      dir,
      [
        [0.014, -0.016],
        [0.016, 0.006],
        [0.011, 0.024],
      ],
      5,
    );
    const forkPt = polar(1.530, midA, TIERS[2].y + 0.008);
    for (const sgn of [-1, 1]) {
      const hoopA = midA + sgn * 0.048;
      const tipPt = polar(avgR, hoopA, hoopY);
      b.addStrut(forkPt, tipPt, 0.0056, 0.0048, 4, false, false);
    }
  }
}

function ringRadiusAt(avgR: number, ringSeg: number, theta: number): number {
  const step = (Math.PI * 2) / ringSeg;
  const wrapped = ((theta % step) + step) % step;
  const localA = wrapped - step * 0.5;
  return (avgR * Math.cos(step * 0.5)) / Math.cos(localA);
}

function buildRimCarrier(
  b: BronzeBuilder,
  drops: readonly PrismRecord[],
  parentTier: TierDef,
  high: boolean,
): void {
  const avgR = drops.reduce((s, d) => s + d.r, 0) / drops.length;
  // Drops whose apex sits outside real faceted parent torus (not embedded inside brass torus).
  // TorusGeometry uses tubeSeg = high ? 8 : 5, so its flat chords sit inward by tube*(1 - cos(PI/tubeSeg)):
  // up to 3.35 mm on Tier 4 (high) — use -0.0045 threshold below parentTier.y to catch #230/#236/#242!
  const aboveOutside: PrismRecord[] = [];
  const belowOutside: PrismRecord[] = [];
  for (const d of drops) {
    const sdf = torusSDF(d.apex, parentTier);
    if (d.apex.y < parentTier.y) {
      if (sdf > -0.0045) belowOutside.push(d);
    } else if (sdf > 0.0005) {
      aboveOutside.push(d);
    }
  }

  // Drops slightly below parent torus (e.g., #230/#236/#242 on high r=0.56 below Tier 4): direct bail straight up
  for (const d of belowOutside) {
    addHanger(b, d.apex, parentTier.y, d.theta, high, 0.85, 0.0026, false, false);
  }

  if (aboveOutside.length === 0) return;

  const maxApexY = Math.max(...aboveOutside.map((d) => d.apex.y));
  const wireY = maxApexY + 0.011;
  const wireTubeR = parentTier.index === 0 ? 0.0075 : parentTier.index === 4 ? 0.0058 : 0.0066;
  const ringSeg = high
    ? parentTier.index === 1
      ? 30
      : parentTier.index === 2
        ? 24
        : 20
    : parentTier.index === 1
      ? 22
      : 16;

  b.addTubeRing(avgR, wireY, wireTubeR, ringSeg, high ? 4 : 3, 1.0);

  for (const d of aboveOutside) {
    // Aim hanger pin straight into exact polygon chord centerline of the wire ring (0.00 mm join)
    const exactR = ringRadiusAt(avgR, ringSeg, d.theta);
    const exactY = wireY + wireTubeR * 0.25;
    addHanger(
      b,
      d.apex,
      exactY,
      d.theta,
      high,
      0.88,
      0.0027,
      false,
      false,
      Math.sin(d.theta) * exactR,
      Math.cos(d.theta) * exactR,
    );
  }

  // Connect carrier wire-ring solidly to parent torus (or mainBand on Tier 1) at mid-gap azimuths
  const stanchionCount = parentTier.index === 1 || parentTier.index === 2 ? 8 : 4;
  for (let k = 0; k < stanchionCount; k++) {
    // Pick exact mid-gap angle between adjacent ring prisms to avoid crystal penetration
    const rawA = (k / stanchionCount) * Math.PI * 2;
    let bestA = rawA;
    let bestMinD = -1;
    for (let step = 0; step < 12; step++) {
      const cand = rawA + (step - 6) * 0.025;
      let minD = Infinity;
      for (const d of drops) {
        let da = Math.abs(normAngle(cand) - d.theta);
        if (da > Math.PI) da = Math.PI * 2 - da;
        if (da < minD) minD = da;
      }
      if (minD > bestMinD) {
        bestMinD = minD;
        bestA = cand;
      }
    }

    const topR = ringRadiusAt(avgR, ringSeg, bestA);
    const topPt = polar(topR, bestA, wireY);
    if (parentTier.index === 1) {
      // On Tier 1 (r=1.86), tie outward to the exact flat chord of mainBand (CylinderGeometry 30/18 seg)
      const bandSeg = high ? 30 : 18;
      const bandY = Math.min(1.408, Math.max(1.24, wireY));
      const exactBandR = ringRadiusAt(mainBandRadiusAt(bandY), bandSeg, bestA);
      // Stop slightly inward of the open single-sided cylinder wall so zero strut end protrudes outside
      const anchorPt = polar(exactBandR - 0.0032, bestA, bandY);
      b.addStrut(topPt, anchorPt, 0.0046, 0.0052, 3, true, true);
      // Also drop a small anchor foot straight into Tier 1 torus top-inner shoulder
      const torusPt = polar(avgR, bestA, parentTier.y + parentTier.tube * 0.65);
      b.addStrut(topPt, torusPt, 0.0042, 0.0048, 3, true, true);
    } else {
      const torusPt = polar(parentTier.r, bestA, parentTier.y + parentTier.tube * 0.55);
      b.addStrut(topPt, torusPt, 0.0046, 0.0052, 3, true, true);
    }
  }
}

function buildGlobeCollars(b: BronzeBuilder, globes: readonly Matrix4[], high: boolean): void {
  const gPos = new Vector3();
  const rSeg = high ? 6 : 5;
  const tSeg = 3;
  const stemSides = high ? 5 : 4;
  // Cup bottom is at tier.y + 0.085 (g.y - 0.135, r=0.025); arm top is at tier.y + 0.076 (g.y - 0.144, half-w=0.016).
  // Fix A21 #1: bridge the 9.00006 mm gap between arm top and cup bottom with a solid closed tapered burner stem
  // from g.y - 0.156 (12 mm inside arm) up to g.y - 0.124 (11 mm inside cup bottom).
  // Cup top is at g.y - 0.085 (r=0.058); seat gallery lip at r=0.0525, tubeR=0.0052 (outer 0.0577 <= 0.0580).
  for (let i = 0; i < globes.length; i++) {
    gPos.set(0, 0, 0).applyMatrix4(globes[i]);
    const cupTopY = gPos.y - 0.085;
    b.addTubeRing(0.0525, cupTopY + 0.001, 0.0052, rSeg, tSeg, 1.0, gPos.x, gPos.z);
    b.addStrut(
      new Vector3(gPos.x, gPos.y - 0.156, gPos.z),
      new Vector3(gPos.x, gPos.y - 0.124, gPos.z),
      0.011,
      0.018,
      stemSides,
      true,
      true,
    );
  }
}

/** Build the complete gilded-bronze suspension hardware geometry for the chandelier crystals
 *  and burner collars. Pure, read-only on `prisms` and `globes`, `+0` draw calls. */
export function createLampLinks(
  quality: Quality,
  prisms: readonly Matrix4[],
  globes: readonly Matrix4[],
): BufferGeometry {
  const high = quality === 'high';
  const b = new BronzeBuilder();
  const tmpX = new Vector3();
  const tmpY = new Vector3();

  let finial: PrismRecord | null = null;
  const festoons: PrismRecord[] = [];
  const ringCandidates: PrismRecord[] = [];

  for (let i = 0; i < prisms.length; i++) {
    const m = prisms[i];
    const orig = new Vector3(0, 0, 0).applyMatrix4(m);
    const apex = new Vector3(0, 0.22, 0).applyMatrix4(m);
    tmpX.setFromMatrixColumn(m, 0);
    tmpY.setFromMatrixColumn(m, 1);
    const sx = tmpX.length();
    const sy = tmpY.length();
    const r = Math.hypot(apex.x, apex.z);
    const theta = normAngle(Math.atan2(apex.x, apex.z));
    const rec: PrismRecord = { index: i, orig, apex, r, theta, sx, sy };

    if (r < 0.08) {
      finial = rec;
    } else if (sx < 0.65) {
      festoons.push(rec);
    } else {
      ringCandidates.push(rec);
    }
  }

  // 1. Central bottom finial calyx collar
  if (finial) {
    buildBottomFinialCalyx(b, finial, high);
  }

  // 2. Cluster remaining crystal rings by radius (tolerance 0.08 m)
  const clusters: PrismRecord[][] = [];
  for (const rec of ringCandidates) {
    let placed = false;
    for (const c of clusters) {
      const avg = c.reduce((s, x) => s + x.r, 0) / c.length;
      if (Math.abs(rec.r - avg) < 0.08) {
        c.push(rec);
        placed = true;
        break;
      }
    }
    if (!placed) clusters.push([rec]);
  }

  // Classify each cluster either as an open-air floating ring or a rim-adjacent ring
  for (const cluster of clusters) {
    const avgR = cluster.reduce((s, x) => s + x.r, 0) / cluster.length;
    const avgY = cluster.reduce((s, x) => s + x.apex.y, 0) / cluster.length;

    // Nearest existing tier torus by distance from cluster center circle (avgR, avgY)
    let bestTier = TIERS[0];
    let bestDist = Infinity;
    for (const t of TIERS) {
      const d = Math.hypot(avgR - t.r, avgY - t.y) - t.tube;
      if (d < bestDist) {
        bestDist = d;
        bestTier = t;
      }
    }

    if (avgR < 0.48) {
      buildTierA(b, cluster, high);
    } else if (avgR > 1.10 && avgR < 1.38 && bestDist > 0.25) {
      buildTierB(b, cluster, high);
    } else if (avgR > 1.54 && avgR < 1.72 && bestDist > 0.05) {
      buildTierC(b, cluster, high);
    } else {
      buildRimCarrier(b, cluster, bestTier, high);
    }
  }

  // 3. Tensioned outer catenary bronze festoon garlands & bead clasps
  buildFestoonGarlands(b, festoons, ringCandidates, high, quality);

  // 4. Burner gallery collars seating every gas globe cleanly into its cup
  buildGlobeCollars(b, globes, high);

  return b.build(
    `Invented 19th-century gilded bronze chandelier suspension hardware (${quality}, A21): ` +
      `burner pedestal stems grounding every gas cup to its arm, auxiliary closed gallery hoops, ` +
      `paired V-yokes/outriggers with spoke saddles, turned finial calyx, individual eyelet bails & hanger pins ` +
      `(including Tier 4 #230/#236/#242), deduplicated festoon anchor rosettes, exact facet-contact festoon clasps ` +
      `on chord-exact catenary polylines, and mainBand-chord-terminated stanchions; ` +
      `evidence='invented', no historical original claim.`,
  );
}

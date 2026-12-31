/**
 * P37 · The Salle Le Peletier box fronts and the closed meshes of
 * charred splinters falling from their wooden rails.
 *
 * Coordinates match the following modules.
 *   - src/theatre/auditorium.ts (TIERS)
 *   - src/theatre/geometry.ts (HALL_PLAN, horseshoeRightX)
 *   - src/theatre/heroBox.ts / src/finish/chisel.ts (hero_box, notch)
 *   - src/finish/survey.ts (portals, rows, seats)
 *   - src/finish/openings.ts (door cutouts on tier 0)
 *
 * Artistic reconstruction (evidence: 'invented').
 */
import { BufferAttribute, BufferGeometry } from 'three';
import type { Quality } from '../contracts/index';

export const HALL_BASE_HALF_W = 7.22;
export const HALL_CENTER_Z = 10.3;
export const HALL_REAR_RZ = 8.6;
export const FLANK_START_Z = 3.6;

/** Five levels from the floor up, starting with the baignoires, then tiers 1–4. */
export const TIER_Y_FLOOR: readonly number[] = Object.freeze([-0.05, 3.10, 6.22, 9.32, 12.42]);
export const TIER_Y_RAIL: readonly number[] = Object.freeze([0.90, 4.05, 7.15, 10.25, 13.30]);
export const TIER_Y_SOFFIT: readonly number[] = Object.freeze([3.00, 6.08, 9.18, 12.28, 15.60]);
export const TIER_OFFSET: readonly number[] = Object.freeze([-0.10, 0.00, 0.18, 0.36, 0.52]);

/** Z bounds exclude the solid wall by the apron and the rear stair openings. */
export const SAFE_Z_MIN = 3.74;
export const SAFE_Z_MAX = 15.18;

/** Keep clear of the west-pit and east-pit doors on tier 0 (z = 5.63, width 1.48 plus trim). */
export const PIT_PORTAL_Z_MIN = 4.50;
export const PIT_PORTAL_Z_MAX = 6.76;

/** Protect SITE.notch = [7.22, 4.05, 5.30] on the right of tier 1. */
export const HERO_NOTCH_Z = 5.30;
export const HERO_NOTCH_CLEAR_HALF_Z = 0.28;
export const HERO_BOX_Z_MIN = 3.6;
export const HERO_BOX_Z_MAX = 6.9;

/** Triangles per instance at each level of detail. */
export const TRIS_PER_BRAND_HIGH = 14;
export const TRIS_PER_BRAND_LOW = 8;

/** Hard limits on live instances (high 240 × 14 = 3360 ≤ 3500, low 140 × 8 = 1120 ≤ 1200). */
export const MAX_INSTANCES_HIGH = 240;
export const MAX_INSTANCES_LOW = 140;

export interface ParapetEdgeSample {
  xLip: number;
  yRail: number;
  zLip: number;
  /** Horizontal unit normal pointing into the auditorium. */
  nx: number;
  nz: number;
  /** Unit tangent along the edge towards +Z. */
  tx: number;
  tz: number;
  /** Offset from the nominal rail line towards the auditorium. */
  lipOffset: number;
}

/** Locate the inner wooden edge of a box rail at (side, tier, z).
 *  Side 0 is at negative X, on the left near SITE.ignition.
 *  Side 1 is at positive X, on the right. */
export function sampleParapetEdge(side: 0 | 1, tier: number, zRaw: number): ParapetEdgeSample {
  const t = tier < 0 ? 0 : tier > 4 ? 4 : tier;
  const offset = TIER_OFFSET[t]!;
  const yRail = TIER_Y_RAIL[t]!;
  const sign = side === 0 ? -1 : 1;
  const z = Math.max(FLANK_START_Z, Math.min(SAFE_Z_MAX + 0.3, zRaw));

  let xBase: number;
  let nx: number;
  let nz: number;

  if (z <= HALL_CENTER_Z) {
    xBase = sign * (HALL_BASE_HALF_W + offset);
    nx = -sign;
    nz = 0;
  } else {
    const rx = HALL_BASE_HALF_W + offset;
    const rz = HALL_REAR_RZ + offset;
    const dz = z - HALL_CENTER_Z;
    const sinT = Math.max(0, Math.min(0.999, dz / rz));
    const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
    xBase = sign * rx * cosT;
    // Inward ellipse normal = -grad(x²/rx² + dz²/rz²).
    const gx = -xBase / (rx * rx);
    const gz = -dz / (rz * rz);
    const len = Math.hypot(gx, gz) || 1;
    nx = gx / len;
    nz = gz / len;
  }

  // Point the tangent towards increasing Z.
  let tx = -nz;
  let tz = nx;
  if (tz < 0) {
    tx = -tx;
    tz = -tz;
  }

  // In hero_box (right, tier 1, z ∈ [3.6, 6.9]), the carved rail in chisel.ts
  // projects to x ≈ 7.132, about 0.088 m in from 7.22. Leave space for it.
  const inHeroBox = side === 1 && t === 1 && z >= HERO_BOX_Z_MIN && z <= HERO_BOX_Z_MAX;
  const lipOffset = inHeroBox ? 0.095 : 0.045;

  return {
    xLip: xBase + nx * lipOffset,
    yRail,
    zLip: z + nz * lipOffset,
    nx,
    nz,
    tx,
    tz,
    lipOffset,
  };
}

/** Conservative upper envelope for the stalls and furniture, matching src/finish/survey.ts.
 *  Flooring ranges from -1.0 to -0.67 m. Seat backs reach -0.057 in the pit and +0.10 to +0.556 in the amphitheatre. */
export function parterreSafeY(x: number, z: number): number {
  const ax = Math.abs(x);
  // The side aisles and space under the boxes (|x| > 6.35) have no seats. Floor height is -1.0 m.
  if (ax > 6.35) return -0.60;
  // A splinter may drift past the last source (z ≤ 15.18) into the rear amphitheatre (z > 15.35).
  if (z > 15.35) {
    const rise = Math.min(1, (z - 15.35) / 2.52);
    const benchTop = -0.057 + rise * 0.62;
    return Math.max(0.14, benchTop + 0.16);
  }
  // In the main stalls (z ∈ [4.46, 15.35]), seat backs top out between -0.239 and -0.057.
  const rowLift = z > 8.16 ? ((z - 8.16) / (15.35 - 8.16)) * 0.182 : 0;
  const benchTop = -0.239 + rowLift;
  return Math.max(0.08, benchTop + 0.18);
}

/** The splinter must cool and disappear above this height.
 *  Allow clearance for the rail below or, on tier 0, the seats and floor. */
export function safeFloorY(tier: number, x: number, z: number): number {
  if (tier >= 1) {
    return TIER_Y_RAIL[tier - 1]! + 0.24;
  }
  return parterreSafeY(x, z);
}

/** Keep rising ash below both the soffit of its own tier and the dome. */
export function safeCeilingY(tier: number): number {
  const t = tier < 0 ? 0 : tier > 4 ? 4 : tier;
  if (t === 4) return 15.10;
  return TIER_Y_SOFFIT[t]! - 0.34;
}

/** Exclude solid walls, doors and the marked section of rail at (side, tier, z). */
export function isForbiddenEdgeZone(side: 0 | 1, tier: number, z: number): boolean {
  if (z < SAFE_Z_MIN || z > SAFE_Z_MAX) return true;
  if (tier === 0 && z >= PIT_PORTAL_Z_MIN && z <= PIT_PORTAL_Z_MAX) return true;
  if (side === 1 && tier === 1 && Math.abs(z - HERO_NOTCH_Z) < HERO_NOTCH_CLEAR_HALF_Z) return true;
  return false;
}

interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function pushTri(
  pos: number[],
  nrm: number[],
  edge: number[],
  facet: number[],
  a: Vec3,
  b: Vec3,
  c: Vec3,
  ea: number,
  eb: number,
  ec: number,
  facetId: number,
  center: Vec3,
): void {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  // Orient the winding and normal away from the centre of mass.
  const mx = (a.x + b.x + c.x) / 3 - center.x;
  const my = (a.y + b.y + c.y) / 3 - center.y;
  const mz = (a.z + b.z + c.z) / 3 - center.z;
  let p1 = a;
  let p2 = b;
  let p3 = c;
  let e1 = ea;
  let e2 = eb;
  let e3 = ec;
  if (nx * mx + ny * my + nz * mz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
    p2 = c;
    p3 = b;
    e2 = ec;
    e3 = eb;
  }

  pos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
  nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  edge.push(e1, e2, e3);
  facet.push(facetId, facetId, facetId);
}

/**
 * Closed splinter mesh in local coordinates [-0.5, +0.5].
 *   - High detail uses an asymmetric nine-vertex wedge.
 *     Its thick, broken face is at x = +0.5 and the tip at x = -0.5.
 *     The faces contain 14 unindexed triangles.
 *   - Low detail uses a closed six-vertex triangular prism.
 *     The faces contain 8 unindexed triangles.
 *
 * Vertex attributes
 *   - position (vec3) in local coordinates [-0.5, +0.5]
 *   - normal (vec3), a flat outward unit normal per face
 *   - aEdge (float), 1.0 on the broken edge near x = +0.5 and 0.0 on the crust and tail
 *   - aFacet (float), a distinct value in [0, 1] per face to reveal the tumble
 */
export function createBrandGeometry(quality: Quality): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const edge: number[] = [];
  const facet: number[] = [];

  if (quality === 'high') {
    // Pentagonal wedge, 14 triangles.
    // Vertex 0 is the shared, cool tip.
    // Vertices 2 and 3 form the short, thick break with a bright orange edge (aEdge = 1.0).
    const center: Vec3 = { x: 0.05, y: 0.0, z: 0.0 };
    const tip: Vec3 = { x: -0.50, y: 0.0, z: -0.05 };
    const t: Vec3[] = [
      tip,
      { x: -0.06, y: 0.38, z: 0.48 },
      { x: 0.47, y: 0.50, z: 0.34 },
      { x: 0.50, y: 0.45, z: -0.28 },
      { x: -0.14, y: 0.30, z: -0.50 },
    ];
    const b: Vec3[] = [
      tip,
      { x: -0.06, y: -0.34, z: 0.44 },
      { x: 0.44, y: -0.48, z: 0.29 },
      { x: 0.48, y: -0.50, z: -0.31 },
      { x: -0.14, y: -0.32, z: -0.46 },
    ];

    // Top, 3 triangles. Only the shoulder near the break glows.
    pushTri(pos, nrm, edge, facet, t[0]!, t[1]!, t[2]!, 0.0, 0.02, 0.36, 0.07, center);
    pushTri(pos, nrm, edge, facet, t[0]!, t[2]!, t[3]!, 0.0, 0.42, 0.40, 0.21, center);
    pushTri(pos, nrm, edge, facet, t[0]!, t[3]!, t[4]!, 0.0, 0.36, 0.02, 0.35, center);

    // Underside, 3 triangles of dark crust.
    pushTri(pos, nrm, edge, facet, b[0]!, b[2]!, b[1]!, 0.0, 0.34, 0.02, 0.51, center);
    pushTri(pos, nrm, edge, facet, b[0]!, b[3]!, b[2]!, 0.0, 0.38, 0.36, 0.63, center);
    pushTri(pos, nrm, edge, facet, b[0]!, b[4]!, b[3]!, 0.0, 0.02, 0.34, 0.77, center);

    // Side 0–1, 1 triangle.
    pushTri(pos, nrm, edge, facet, t[0]!, b[1]!, t[1]!, 0.0, 0.02, 0.02, 0.14, center);
    // Side 1–2, 2 triangles leading to the broken end.
    pushTri(pos, nrm, edge, facet, t[1]!, b[1]!, b[2]!, 0.04, 0.04, 0.62, 0.44, center);
    pushTri(pos, nrm, edge, facet, t[1]!, b[2]!, t[2]!, 0.04, 0.62, 0.68, 0.48, center);
    // Broken end 2–3, 2 triangles with the bright orange edge.
    pushTri(pos, nrm, edge, facet, t[2]!, b[2]!, b[3]!, 1.0, 0.94, 0.96, 0.92, center);
    pushTri(pos, nrm, edge, facet, t[2]!, b[3]!, t[3]!, 1.0, 0.96, 1.0, 0.98, center);
    // Side 3–4, 2 triangles leading away from the break.
    pushTri(pos, nrm, edge, facet, t[3]!, b[3]!, b[4]!, 0.66, 0.60, 0.03, 0.28, center);
    pushTri(pos, nrm, edge, facet, t[3]!, b[4]!, t[4]!, 0.66, 0.03, 0.03, 0.32, center);
    // Side 4–0, 1 triangle.
    pushTri(pos, nrm, edge, facet, t[4]!, b[4]!, t[0]!, 0.02, 0.02, 0.0, 0.71, center);
  } else {
    // Low detail uses a closed six-vertex splinter with eight triangles.
    // The cool end is near x = -0.5 and the hot break near x = +0.5.
    // The prism has two triangular faces.
    // Its three rectangular sides use two triangles each.
    // The two broad faces share their edges with the sides.
    // This gives 1 + 1 + 3 × 2 = 8 triangles.
    const t0: Vec3 = { x: -0.50, y: 0.14, z: -0.05 };
    const t1: Vec3 = { x: 0.48, y: 0.50, z: 0.46 };
    const t2: Vec3 = { x: 0.50, y: 0.44, z: -0.46 };
    const b0: Vec3 = { x: -0.50, y: -0.14, z: -0.05 };
    const b1: Vec3 = { x: 0.46, y: -0.48, z: 0.42 };
    const b2: Vec3 = { x: 0.48, y: -0.50, z: -0.50 };
    const center: Vec3 = { x: 0.16, y: 0.0, z: -0.02 };

    // Two broad faces of the crust.
    pushTri(pos, nrm, edge, facet, t0, t1, t2, 0.0, 0.36, 0.36, 0.15, center);
    pushTri(pos, nrm, edge, facet, b0, b2, b1, 0.0, 0.36, 0.36, 0.62, center);
    // Side 0–1, 2 triangles.
    pushTri(pos, nrm, edge, facet, t0, b0, b1, 0.0, 0.0, 0.55, 0.28, center);
    pushTri(pos, nrm, edge, facet, t0, b1, t1, 0.0, 0.55, 0.58, 0.34, center);
    // Broken end 1–2, 2 triangles with the bright orange edge.
    pushTri(pos, nrm, edge, facet, t1, b1, b2, 1.0, 0.94, 0.96, 0.91, center);
    pushTri(pos, nrm, edge, facet, t1, b2, t2, 1.0, 0.96, 1.0, 0.97, center);
    // Side 2–0, 2 triangles.
    pushTri(pos, nrm, edge, facet, t2, b2, b0, 0.56, 0.52, 0.0, 0.47, center);
    pushTri(pos, nrm, edge, facet, t2, b0, t0, 0.56, 0.0, 0.0, 0.53, center);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  geo.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 1));
  geo.setAttribute('aFacet', new BufferAttribute(new Float32Array(facet), 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

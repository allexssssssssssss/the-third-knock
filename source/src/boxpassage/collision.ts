/** A14 — Corridor coordinates, rabbeted doorway dimensions, eye-level camera collision,
 *  door-swing safety predicate & start presets (`src/boxpassage/collision.ts`).
 *  Matches `src/theatre/heroBox.ts` and `src/theatre/boxThreshold.ts` frame:
 *  -Z toward stage, +X right, floor y=3.10, ceiling y=6.08, eye y=4.69.
 *  Pure math, zero DOM, zero allocations in `canWalkPassage` / `clearDoorSwing`. */

/** Outer bounding footprint mandated by brief: [xmin, zmin, xmax, zmax]. */
export const corridorBounds: readonly [number, number, number, number] = Object.freeze([
  9.35, 1.50, 12.18, 16.30,
]);

export const FLOOR_Y = 3.10;
export const CEIL_Y = 6.08;
export const EYE_Y = 4.69; // 1.59 m above floor

/** Hero box doorway clear opening & inner corridor wall planes. */
export const DOOR_WALL_OUTER_X = 9.35;
export const DOOR_WALL_INNER_X = 9.41;
export const DOOR_CENTER_Z = 5.25;
export const DOOR_CLEAR_W = 0.82; // z in [4.84, 5.66]
export const DOOR_CLEAR_H = 2.04; // y in [3.10, 5.14]
export const DOOR_Z_MIN = DOOR_CENTER_Z - DOOR_CLEAR_W * 0.5; // 4.84
export const DOOR_Z_MAX = DOOR_CENTER_Z + DOOR_CLEAR_W * 0.5; // 5.66
export const DOOR_TOP_Y = FLOOR_Y + DOOR_CLEAR_H; // 5.14

/** Rabbeted (фальц) proud casing clearance boundaries on the corridor side (x in [9.410, 9.455]). */
export const HERO_CASING_NORTH_MAX_Z = 4.814;
export const HERO_CASING_SOUTH_MIN_Z = 5.688;
export const HERO_CASING_TOP_MIN_Y = 5.166;
export const HERO_CASING_MAX_X = 9.455;

/** Corridor interior clear wall planes (east wall, north stair return, south foyer return). */
export const EAST_WALL_INNER_X = 12.08;
export const NORTH_WALL_INNER_Z = 1.62;
export const SOUTH_WALL_INNER_Z = 16.18;

/** Canted south foyer corner chamfer depth along X and Z. */
export const FOYER_CHAMFER_X = 0.52;
export const FOYER_CHAMFER_Z = 0.72;

/** Camera clearance radius in meters (matches `canWalkBox` in `src/theatre/boxThreshold.ts`). */
export const CAMERA_RADIUS = 0.18;
const R_SQ_TOL = CAMERA_RADIUS * CAMERA_RADIUS - 1e-12;

/** Articulated hero door pivot & leaf geometry.
 *  Local leaf spans x in [-0.042, -0.002], z in [-0.864, -0.005], y in [3.104, 5.152].
 *  At door=0 (rotation.y=0): world x in [9.413, 9.453] (+3 mm clear of x=9.410 stop),
 *  world z in [4.821, 5.680] (+7 mm / +8 mm clear of rabbeted casings 4.814 / 5.688).
 *  At door=1 (rotation.y=-DOOR_MAX_ANGLE): folds into +X corridor along slim south dado. */
export const DOOR_HINGE_X = 9.455;
export const DOOR_HINGE_Z = 5.685;
export const DOOR_LEAF_W = 0.859;
export const DOOR_LEAF_THICK = 0.040;
export const DOOR_LEAF_X0 = -0.042;
export const DOOR_LEAF_X1 = -0.002;
export const DOOR_LEAF_Z0 = -0.864;
export const DOOR_LEAF_Z1 = -0.005;
export const DOOR_MAX_ANGLE = Math.PI * 0.96;

/** Door-local horizontal OBBs for moving leaf + corridor lever handle + interior box knob. */
const MOVING_LOCAL_OBBS: readonly (readonly [number, number, number, number])[] = Object.freeze([
  // Solid leaf + flush kickplate
  Object.freeze([DOOR_LEAF_X0 - 0.001, DOOR_LEAF_X1 + 0.001, DOOR_LEAF_Z0, DOOR_LEAF_Z1] as const),
  // Corridor-side escutcheon, tripartite mark & lever handle (+X face)
  Object.freeze([DOOR_LEAF_X1, 0.056, -0.810, -0.680] as const),
  // Interior box-side escutcheon & knob (-X face)
  Object.freeze([-0.088, DOOR_LEAF_X0, -0.805, -0.735] as const),
]);

/** Door bay center Z coordinates along west wall (only index 1 at z=5.25 is hero/walkable). */
export const DOOR_BAYS_Z: readonly number[] = Object.freeze([2.65, 5.25, 8.45, 11.55, 14.35]);

/** Wall sconce positions (east outer wall opposite bays/piers). */
export const SCONCE_POSITIONS_Z: readonly number[] = Object.freeze([2.85, 5.25, 8.45, 11.55, 14.35]);

/** West & east pilaster centers (used by both geometry and collision). */
export const WEST_PILASTERS_Z: readonly number[] = Object.freeze([3.95, 6.80, 10.00, 12.95]);
export const EAST_PILASTERS_Z: readonly number[] = Object.freeze([3.95, 6.75, 9.95, 12.95]);

/** Static opaque horizontal AABBs [x0, x1, z0, z1] obstructing camera disk (r=0.18 m) around eye height.
 *  Includes wall cores, doorway jamb stops, rabbeted hero casings, all 4 closed doors/handles,
 *  pilasters/marks, dado relief, all 5 sconces (backplate through tulip rim), and end portals. */
const STATIC_OBSTACLES: readonly (readonly [number, number, number, number])[] = Object.freeze([
  // West inner wall & jamb stops (flush opening z in [4.840, 5.660])
  Object.freeze([DOOR_WALL_OUTER_X, DOOR_WALL_INNER_X, 1.500, DOOR_Z_MIN] as const),
  Object.freeze([DOOR_WALL_OUTER_X, DOOR_WALL_INNER_X, DOOR_Z_MAX, 16.300] as const),

  // Hero doorway rabbeted proud walnut casings (north & south)
  Object.freeze([DOOR_WALL_INNER_X, HERO_CASING_MAX_X, 4.722, HERO_CASING_NORTH_MAX_Z] as const),
  Object.freeze([DOOR_WALL_INNER_X, HERO_CASING_MAX_X, HERO_CASING_SOUTH_MIN_Z, 5.780] as const),

  // West dado / wall panel relief (slim zone behind folded open door leaf)
  Object.freeze([DOOR_WALL_INNER_X, 9.454, 1.620, HERO_CASING_NORTH_MAX_Z] as const),
  Object.freeze([DOOR_WALL_INNER_X, 9.430, 5.780, 6.600] as const),
  Object.freeze([DOOR_WALL_INNER_X, 9.454, 6.600, 15.460] as const),

  // All 4 closed box doors: architraves, leaves, panel relief & projecting handles
  ...[2.65, 8.45, 11.55, 14.35].map((zc) =>
    Object.freeze([DOOR_WALL_INNER_X, 9.498, zc - 0.505, zc + 0.505] as const),
  ),

  // West pilasters (plus tripartite brass pier medallion at z=6.80)
  ...WEST_PILASTERS_Z.map((pz) =>
    Object.freeze([DOOR_WALL_INNER_X, 9.490, pz - 0.110, pz + 0.110] as const),
  ),

  // East wall dado / panel relief
  Object.freeze([12.036, EAST_WALL_INNER_X, 1.500, 16.300] as const),

  // East wall pilasters
  ...EAST_PILASTERS_Z.map((pz) =>
    Object.freeze([12.018, EAST_WALL_INNER_X, pz - 0.110, pz + 0.110] as const),
  ),

  // All 5 east wall two-arm sconces (backplate, scrolled arms, bobeches, tulip shades)
  ...SCONCE_POSITIONS_Z.map((sz) =>
    Object.freeze([11.820, EAST_WALL_INNER_X, sz - 0.195, sz + 0.195] as const),
  ),

  // North stair-vestibule & south foyer framed double portals + projecting pull handles
  Object.freeze([DOOR_WALL_OUTER_X, 12.180, 1.500, 1.720] as const),
  Object.freeze([DOOR_WALL_OUTER_X, 12.180, 16.080, 16.300] as const),
]);

export interface CorridorStart {
  readonly id: 'passage' | 'lamp' | 'threshold';
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
}

/** Three verified camera start points. yaw=0 looks along -Z; yaw=-PI/2 looks along -X into auditorium. */
export const corridorStarts: readonly CorridorStart[] = Object.freeze([
  Object.freeze({ id: 'passage', x: 10.72, z: 13.85, yaw: 0.02, pitch: -0.02 }),
  Object.freeze({ id: 'lamp', x: 10.55, z: 7.35, yaw: -0.44, pitch: 0.03 }),
  Object.freeze({ id: 'threshold', x: 10.62, z: 5.25, yaw: -Math.PI * 0.5, pitch: -0.02 }),
]);

function clamp01Local(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/** Exact door Y-rotation in radians for normalized door opening `0..1`. */
export function doorAngleRad(door: number): number {
  const d = clamp01Local(door);
  return d === 0 ? 0 : -d * DOOR_MAX_ANGLE;
}

/** Squared distance from point (px, pz) to closed AABB [minX, maxX] x [minZ, maxZ]. */
function distSqPointToAABB(
  px: number,
  pz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): number {
  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
  const dz = pz < minZ ? minZ - pz : pz > maxZ ? pz - maxZ : 0;
  return dx * dx + dz * dz;
}

/** Exact distance test between world point (x, z) and the rotated door assembly (leaf + both handles)
 *  at angle theta = doorAngleRad(door). Zero allocations. */
function hitsDoorAssembly(x: number, z: number, theta: number, radSq: number): boolean {
  const dx = x - DOOR_HINGE_X;
  const dz = z - DOOR_HINGE_Z;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  // Inverse of Three.js rotateY(theta): local = R(-theta) * worldDelta
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  for (let i = 0; i < MOVING_LOCAL_OBBS.length; i++) {
    const o = MOVING_LOCAL_OBBS[i];
    if (distSqPointToAABB(lx, lz, o[0], o[1], o[2], o[3]) < radSq) return true;
  }
  return false;
}

/** Checks whether camera disk of radius `CAMERA_RADIUS` at (x, z) lies strictly clear of all corridor
 *  walls, doorway jambs, rabbeted casings, pilasters, closed doors, all 5 sconces, foyer chamfers,
 *  and the articulated moving door leaf + handles.
 *  Boundary parity at x=9.35 matches `canWalkBox` (`r*r - 1e-12` tolerance). */
export function canWalkPassage(x: number, z: number, door: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(door)) return false;

  const r = CAMERA_RADIUS;
  const d = clamp01Local(door);

  // Outer bounds (allow x down to DOOR_WALL_OUTER_X = 9.35 seamlessly at the box seam)
  if (x < DOOR_WALL_OUTER_X - 1e-9) return false;
  if (x > EAST_WALL_INNER_X - r + 1e-9) return false;
  if (z < NORTH_WALL_INNER_Z + r - 1e-9) return false;
  if (z > SOUTH_WALL_INNER_Z - r + 1e-9) return false;

  // Canted south foyer corner planes (keep camera disk clear of 0.06 m bevel walls + dado thickness)
  {
    const ex = FOYER_CHAMFER_X;
    const ez = FOYER_CHAMFER_Z;
    const len = Math.hypot(ex, ez);
    const chClear = r + 0.015;
    // West chamfer: (9.41, 15.46) -> (9.93, 16.18), inward normal (+ez, -ex)/len
    if ((x - DOOR_WALL_INNER_X) * (ez / len) + (z - (SOUTH_WALL_INNER_Z - ez)) * (-ex / len) < chClear) {
      return false;
    }
    // East chamfer: (11.56, 16.18) -> (12.08, 15.46), inward normal (-ez, -ex)/len
    if ((x - (EAST_WALL_INNER_X - ex)) * (-ez / len) + (z - SOUTH_WALL_INNER_Z) * (-ex / len) < chClear) {
      return false;
    }
  }

  // Exact clearance against all static corridor obstacles
  for (let i = 0; i < STATIC_OBSTACLES.length; i++) {
    const o = STATIC_OBSTACLES[i];
    if (distSqPointToAABB(x, z, o[0], o[1], o[2], o[3]) < R_SQ_TOL) return false;
  }

  // Moving hero door assembly (leaf + corridor handle + interior box knob)
  if (hitsDoorAssembly(x, z, doorAngleRad(d), R_SQ_TOL)) return false;

  // Seal doorway threshold x < 9.46 when door is substantially closed (door < 0.16)
  if (d < 0.16 && x < DOOR_WALL_INNER_X + 0.05 && z > DOOR_Z_MIN - 0.05 && z < DOOR_Z_MAX + 0.05) {
    return false;
  }

  return true;
}

/** Safe door-sweep predicate for integrators (works on BOTH corridor side x>=9.35 and box side x<=9.35).
 *  Returns true iff a stationary visitor disk (radius 0.18 m) at (x, z) remains clear throughout
 *  the entire door swing door in [0, 1]. Invalid/non-finite inputs return false. */
export function clearDoorSwing(x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const hx = x - DOOR_HINGE_X;
  const hz = z - DOOR_HINGE_Z;
  // Conservative outer bound: max door radius (hypot(0.088, 0.864) ≈ 0.869 m) + 0.18 m + 0.07 m margin
  if (hx * hx + hz * hz > 1.12 * 1.12) return true;

  // 65 poses (2.7 deg step, chord sagitta < 0.5 mm) + 4 mm margin strictly bounds continuous sweep
  const marginR = CAMERA_RADIUS + 0.004;
  const marginRSq = marginR * marginR;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const theta = -(i / steps) * DOOR_MAX_ANGLE;
    if (hitsDoorAssembly(x, z, theta, marginRSq)) return false;
  }
  return true;
}

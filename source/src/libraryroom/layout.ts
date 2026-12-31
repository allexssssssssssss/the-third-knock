/** A15 — Rue Drouot 1873 Opera Library room coordinates, walkable bounds,
 *  camera view presets & collision math (`src/libraryroom/layout.ts`).
 *  Local Y-up meters, floor y=0, eye height y=1.59 m. Pure math, zero DOM. */

export const ROOM_HALF_W = 3.10; // x in [-3.10, +3.10]
export const ROOM_HALF_D = 2.60; // z in [-2.60, +2.60]
export const ROOM_H = 3.45;
export const EYE_Y = 1.59;
export const CAMERA_RADIUS = 0.18;

/** North French casement window anchors. */
export const WIN_CX = -0.35;
export const WIN_W = 1.66; // x in [-1.18, +0.48]
export const WIN_SILL_Y = 0.78;
export const WIN_TOP_Y = 2.92;
export const WIN_DEPTH = 0.36; // outer face z = -2.96

/** South closed administrative door anchors. */
export const ADMIN_DOOR_X = -0.75;
export const ADMIN_DOOR_W = 0.92;
export const ADMIN_DOOR_H = 2.24;

/** Grand work desk (`bureau ministre`) & key prop anchors. */
export const DESK_CX = 0.35;
export const DESK_CZ = -0.55;
export const DESK_W = 1.64; // x in [-0.47, +1.17]
export const DESK_D = 0.86; // z in [-0.98, -0.12]
export const DESK_H = 0.76;

export const LAMP_X = -0.26;
export const LAMP_Z = -0.82;
export const LAMP_BASE_Y = DESK_H;

export const CHAIR_X = 0.62;
export const CHAIR_Z = 0.38;
export const CHAIR_YAW = -0.34;

/** Furniture bounding footprints [minX, maxX, minZ, maxZ] used by both geometry and `canWalkLibrary`. */
export const STATIC_OBSTACLES: readonly (readonly [number, number, number, number])[] = Object.freeze([
  // West 3-bay bookcase (includes projecting ledge & slightly ajar middle cupboard door)
  Object.freeze([-3.10, -2.50, -2.24, 2.24] as const),
  // East tall bookcase
  Object.freeze([2.58, 3.10, -2.02, 0.50] as const),
  // North-right glazed archival cabinet
  Object.freeze([0.94, 3.06, -2.60, -2.08] as const),
  // East cold limestone fireplace surround & mantle
  Object.freeze([2.54, 3.10, 0.64, 2.28] as const),
  // South-east archival chest
  Object.freeze([1.08, 2.24, 2.06, 2.60] as const),
  // South-west oak step-stool (`escabeau`)
  Object.freeze([-2.58, -2.14, 1.48, 1.98] as const),
  // North-west leaning leather portfolio & bundled folios
  Object.freeze([-3.06, -2.52, -2.60, -2.24] as const),
  // Grand work desk (`bureau ministre`)
  Object.freeze([DESK_CX - DESK_W * 0.5 - 0.02, DESK_CX + DESK_W * 0.5 + 0.02, DESK_CZ - DESK_D * 0.5 - 0.02, DESK_CZ + DESK_D * 0.5 + 0.02] as const),
  // Turned desk chair (moved slightly right & angled toward desk sheets for clean silhouette gap)
  Object.freeze([0.28, 0.98, 0.04, 0.72] as const),
]);

export interface LibraryView {
  readonly id: 'door' | 'desk' | 'shelves';
  readonly eye: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

/** Three verified walkable camera presets (eye y = 1.59 m). */
export const libraryViews: readonly LibraryView[] = Object.freeze([
  Object.freeze({
    id: 'door',
    eye: Object.freeze([-0.72, EYE_Y, 1.98] as const),
    target: Object.freeze([0.08, 1.18, -0.85] as const),
  }),
  Object.freeze({
    id: 'desk',
    eye: Object.freeze([-1.05, EYE_Y, 0.42] as const),
    target: Object.freeze([0.24, 0.86, -0.52] as const),
  }),
  Object.freeze({
    id: 'shelves',
    eye: Object.freeze([-1.72, EYE_Y, -0.45] as const),
    target: Object.freeze([-2.82, 1.56, -0.35] as const),
  }),
]);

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

const R_SQ_TOL = CAMERA_RADIUS * CAMERA_RADIUS - 1e-12;
const WALL_PAD = CAMERA_RADIUS + 0.055; // includes wainscot dado / chair rail relief

/** Walkable predicate keeping a 0.18 m camera disk clear of walls, dado trim & all furniture. */
export function canWalkLibrary(x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (x < -ROOM_HALF_W + WALL_PAD || x > ROOM_HALF_W - WALL_PAD) return false;
  if (z < -ROOM_HALF_D + WALL_PAD || z > ROOM_HALF_D - WALL_PAD) return false;

  for (let i = 0; i < STATIC_OBSTACLES.length; i++) {
    const o = STATIC_OBSTACLES[i];
    if (distSqPointToAABB(x, z, o[0], o[1], o[2], o[3]) < R_SQ_TOL) return false;
  }
  return true;
}

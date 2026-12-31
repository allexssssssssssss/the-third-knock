export type UsherSignPlace = 'vestibule' | 'staircase';
export type SignMountKind = 'cornice' | 'sill' | 'entablature' | 'column' | 'wall' | 'console';

export interface SignFaceSpec {
  readonly lines: readonly string[];
  readonly subline?: boolean;
  readonly band: number;
  readonly wornEdge?: boolean;
}

export interface SignSpec {
  readonly id: string;
  readonly place: UsherSignPlace;
  readonly mount: SignMountKind;
  readonly center: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly front: SignFaceSpec;
  readonly back?: SignFaceSpec;
  /** Y coordinate of cornice seat or sill top for mounted hardware. */
  readonly seatY?: number;
  /** Wall plane coordinate (X for east/west wall, Z for north/south wall). */
  readonly wallCoord?: number;
  /** Column shaft centre in vestibule coordinates. */
  readonly colX?: number;
  readonly colZ?: number;
  /** Two collar heights for column-mounted signs. */
  readonly collarYs?: readonly [number, number];
  /** Span along X for console hanger bar from wall plate toward blade tip. */
  readonly wallX?: number;
}

/**
 * Matches column() in src/annex/common.ts for vestibule (H = 4.45, drop = 0.22,
 * so h = 4.23, base r = 0.251, shaft from y = 0.419 to y = 3.549 tapering to 0.83*r).
 */
export function columnShaftRadius(y: number): number {
  const h = 4.23;
  const r = 0.251;
  const y0 = 0.419;
  const shaftH = h - 1.1; // 3.13
  const t = Math.max(0, Math.min(1, (y - y0) / shaftH));
  return r * (1 - 0.17 * t);
}

/**
 * Architectural coordinates verified against:
 * - src/annex/vestibule.ts & src/annex/common.ts (Z = ±2.9, H = 4.45, portal h = 3.23)
 * - src/staircase/hall.ts & src/staircase/stairs.ts (X = ±3.05, Z = ±5.35, H = 12.0)
 * - src/app/ways.ts & src/app/walk.ts (walkable routes & spawn points)
 * - src/annexTrace/index.ts (vestibule-lintel at (0, 3.37, -2.754), staircase-sconce at (3.0075, 9.03, 2.04))
 */
export const VESTIBULE_SIGNS: readonly SignSpec[] = [
  {
    id: 'vest_parterre',
    place: 'vestibule',
    mount: 'cornice',
    center: [0, 3.71, -2.695],
    normal: [0, 0, 1],
    width: 1.56,
    height: 0.235,
    depth: 0.036,
    seatY: 3.5725,
    wallCoord: -2.9,
    front: { lines: ['PARTERRE'], band: 0 },
  },
  {
    id: 'vest_stair_portal',
    place: 'vestibule',
    mount: 'cornice',
    center: [-5.2, 3.725, -2.695],
    normal: [0, 0, 1],
    width: 1.66,
    height: 0.26,
    depth: 0.036,
    seatY: 3.5725,
    wallCoord: -2.9,
    front: { lines: ['LOGES · FOYER', 'ESCALIER'], subline: true, band: 1 },
  },
  {
    id: 'vest_col_east',
    place: 'vestibule',
    mount: 'column',
    center: [2.6, 2.84, -2.02],
    normal: [0, 0, 1],
    width: 0.9,
    height: 0.34,
    depth: 0.032,
    colX: 2.6,
    colZ: -2.33,
    collarYs: [2.69, 2.99],
    front: { lines: ['^  LOGES · FOYER', '<  PARTERRE'], band: 2, wornEdge: true },
  },
  {
    id: 'vest_col_west',
    place: 'vestibule',
    mount: 'column',
    center: [-2.6, 2.84, -2.02],
    normal: [0, 0, 1],
    width: 0.9,
    height: 0.34,
    depth: 0.032,
    colX: -2.6,
    colZ: -2.33,
    collarYs: [2.69, 2.99],
    front: { lines: ['<  LOGES · FOYER', 'PARTERRE  >'], band: 3, wornEdge: true },
  },
  {
    id: 'vest_entry_back',
    place: 'vestibule',
    mount: 'cornice',
    center: [0, 3.71, 2.695],
    normal: [0, 0, -1],
    width: 1.56,
    height: 0.235,
    depth: 0.036,
    seatY: 3.5725,
    wallCoord: 2.9,
    front: { lines: ['VESTIBULE'], band: 4 },
  },
];

export const STAIRCASE_SIGNS: readonly SignSpec[] = [
  {
    id: 'stair_turn_sill',
    place: 'staircase',
    mount: 'sill',
    center: [0, 5.025, -5.19],
    normal: [0, 0, 1],
    width: 1.54,
    height: 0.28,
    depth: 0.036,
    seatY: 4.846,
    wallCoord: -5.051,
    front: { lines: ['BEL-ÉTAGE  >', 'LOGES · FOYER'], subline: true, band: 0, wornEdge: true },
  },
  {
    id: 'stair_upper_foyer',
    place: 'staircase',
    mount: 'cornice',
    center: [1.65, 10.42, 5.115],
    normal: [0, 0, -1],
    width: 1.36,
    height: 0.26,
    depth: 0.036,
    seatY: 10.252,
    wallCoord: 5.35,
    front: { lines: ['FOYER'], band: 1 },
  },
  {
    id: 'stair_lower_vestibule',
    place: 'staircase',
    mount: 'entablature',
    center: [-1.65, 3.065, 5.068],
    normal: [0, 0, -1],
    width: 1.28,
    height: 0.23,
    depth: 0.034,
    wallCoord: 5.089,
    front: { lines: ['VESTIBULE'], band: 2 },
  },
  {
    id: 'stair_upper_loges',
    place: 'staircase',
    mount: 'wall',
    center: [3.025, 8.13, 4.08],
    normal: [-1, 0, 0],
    width: 0.94,
    height: 0.3,
    depth: 0.032,
    wallCoord: 3.05,
    front: { lines: ['LOGES', '1ER ÉTAGE'], subline: true, band: 3, wornEdge: true },
  },
  {
    id: 'stair_upper_console',
    place: 'staircase',
    mount: 'console',
    center: [2.71, 9.04, 3.06],
    normal: [0, 0, -1],
    width: 0.62,
    height: 0.3,
    depth: 0.034,
    wallX: 3.05,
    front: { lines: ['FOYER', '<  LOGES'], band: 4 },
    back: { lines: ['VESTIBULE', 'v  ESCALIER'], subline: true, band: 5 },
  },
];

export function signsForPlace(place: UsherSignPlace): readonly SignSpec[] {
  return place === 'vestibule' ? VESTIBULE_SIGNS : STAIRCASE_SIGNS;
}

/**
 * THE THIRD KNOCK · P24 Paired Atlas Signal Contract Types & Helpers (`src/atlasSignals/types.ts`).
 * Contract version: le-peletier/1.
 *
 * Pure types, numeric constants, unit metadata, and strictly typed query helpers.
 * Zero UI text, zero localization, zero Three.js, DOM, timers, or Math.random().
 */
import type { PlaceKey, Viewpoint } from '../contracts/index';

export type SignalUnit = 'fraction' | 'stage' | 'flag' | 'metres' | 'per_sec' | 'conc';

export type SignalKind =
  // Stage & stage roof (zone: 'stage')
  | 'stage_fire'
  | 'stage_heat'
  | 'stage_smoke'
  | 'stage_roof_damage'
  // Auditorium hall (zone: 'hall')
  | 'hall_heat'
  | 'hall_smoke'
  | 'hall_burn'
  | 'hall_damage'
  // Auditorium roof (zone: 'roof')
  | 'roof_heat'
  | 'roof_smoke'
  | 'hall_roof_damage'
  | 'roof_opening'
  // Fire curtain / gate
  | 'curtain_gap'
  | 'curtain_jammed'
  | 'chalk_mark'
  | 'fabric_char'
  | 'fabric_breach'
  // Box probe
  | 'box_probe'
  | 'box_smoke_alert'
  // Night service fuel & local pump
  | 'fuel_remaining'
  | 'pump_delivery'
  | 'water_reserve'
  // Adjoining galleries (foyer, vestibule, dance, and street facade)
  | 'room_damage'
  | 'room_flame'
  | 'room_glow'
  | 'room_smoke_alert'
  | 'room_smoke'
  | 'room_heat'
  | 'room_soot'
  // Exterior city fire crew
  | 'city_water';

/** Exact one-to-one unit assignment for every SignalKind. */
export const SIGNAL_UNITS: Readonly<Record<SignalKind, SignalUnit>> = Object.freeze({
  stage_fire: 'fraction',
  stage_heat: 'fraction',
  stage_smoke: 'fraction',
  stage_roof_damage: 'stage',
  hall_heat: 'fraction',
  hall_smoke: 'fraction',
  hall_burn: 'fraction',
  hall_damage: 'stage',
  roof_heat: 'fraction',
  roof_smoke: 'fraction',
  hall_roof_damage: 'stage',
  roof_opening: 'fraction',
  curtain_gap: 'metres',
  curtain_jammed: 'flag',
  chalk_mark: 'flag',
  fabric_char: 'fraction',
  fabric_breach: 'fraction',
  box_probe: 'conc',
  box_smoke_alert: 'flag',
  fuel_remaining: 'fraction',
  pump_delivery: 'per_sec',
  water_reserve: 'fraction',
  room_damage: 'flag',
  room_flame: 'stage',
  room_glow: 'fraction',
  room_smoke_alert: 'flag',
  room_smoke: 'fraction',
  room_heat: 'fraction',
  room_soot: 'fraction',
  city_water: 'fraction',
});

/** Discrete numeric encoding for `stage_roof_damage`, `hall_damage`, `hall_roof_damage`. */
export const DAMAGE_STAGE = Object.freeze({
  intact: 0,
  repairable: 1,
  lost: 2,
} as const);

/** Discrete numeric encoding for `room_flame` (matches `src/ui/places.ts`). */
export const ROOM_FLAME_STAGE = Object.freeze({
  none: 0,
  past: 1,
  weak: 2,
  sustained: 3,
} as const);

export type PlaceSource =
  | 'stage'
  | 'hall'
  | 'roof'
  | 'gate'
  | 'box_probe'
  | 'service_fuel'
  | 'service_pump'
  | 'gallery_foyer'
  | 'gallery_vestibule'
  | 'gallery_dance'
  | 'both_roofs';

export interface SignalReading {
  readonly kind: SignalKind;
  readonly value: number;
  /** Earliest tick <= current tick when threshold/event was first reached, or null. */
  readonly since: number | null;
}

export interface PlaceReading {
  readonly source: PlaceSource;
  /** False when the local model for this viewpoint is unavailable on this Run (e.g. legacy non-period Run). */
  readonly available: boolean;
  readonly readings: readonly SignalReading[];
}

export interface PlaceSignal {
  readonly a: PlaceReading;
  readonly b: PlaceReading;
  readonly reason: SignalKind | null;
  readonly where: Viewpoint;
}

export interface AtlasFrame {
  readonly tick: number;
  readonly places: Readonly<Record<PlaceKey, PlaceSignal>>;
  readonly focus: PlaceKey | null;
}

/** Causal visible-flame history up to the queried tick for an adjoining gallery. */
export interface RoomFlameHistory {
  readonly firstVisible: number | null;
  readonly firstSustained: number | null;
  readonly brightest: number | null;
  readonly lastVisible: number | null;
}

/** Symmetric minimum difference thresholds for `reason` & `focus` detection (zero noise flicker). */
export const DIFF_THRESHOLDS: Readonly<Record<SignalKind, number>> = Object.freeze({
  stage_fire: 0.10,
  stage_heat: 0.07,
  stage_smoke: 0.08,
  stage_roof_damage: 1,
  hall_heat: 0.07,
  hall_smoke: 0.08,
  hall_burn: 0.08,
  hall_damage: 1,
  roof_heat: 0.07,
  roof_smoke: 0.08,
  hall_roof_damage: 1,
  roof_opening: 0.08,
  curtain_gap: 0.25,
  curtain_jammed: 1,
  chalk_mark: 1,
  fabric_char: 0.08,
  fabric_breach: 0.03,
  box_probe: 0.06,
  box_smoke_alert: 1,
  fuel_remaining: 0.06,
  pump_delivery: 0.005,
  water_reserve: 0.08,
  room_damage: 1,
  room_flame: 1,
  room_glow: 0.08,
  room_smoke_alert: 1,
  room_smoke: 0.08,
  room_heat: 0.07,
  room_soot: 0.08,
  city_water: 0.05,
});

/**
 * Look up a specific SignalKind inside a PlaceReading.
 * Returns `null` when unknown/unavailable — strictly distinct from `{ value: 0 }`.
 */
export function findReading(place: PlaceReading, kind: SignalKind): SignalReading | null {
  for (let i = 0; i < place.readings.length; i++) {
    const r = place.readings[i]!;
    if (r.kind === kind) return r;
  }
  return null;
}

/**
 * Signed difference `b.value - a.value` for a SignalKind, or `null` if unavailable on either side.
 */
export function readingDelta(signal: PlaceSignal, kind: SignalKind): number | null {
  const ra = findReading(signal.a, kind);
  const rb = findReading(signal.b, kind);
  if (!ra || !rb) return null;
  return rb.value - ra.value;
}

/**
 * Symmetric significance check between two readings of the same SignalKind.
 * Returns `false` if either reading is `null` (unavailable / unknown).
 */
export function hasSignificantDiff(
  kind: SignalKind,
  a: SignalReading | null,
  b: SignalReading | null,
): boolean {
  if (!a || !b) return false;
  if (!Number.isFinite(a.value) || !Number.isFinite(b.value)) return false;
  const unit = SIGNAL_UNITS[kind];
  if (unit === 'flag' || unit === 'stage') {
    return a.value !== b.value;
  }
  return Math.abs(b.value - a.value) >= DIFF_THRESHOLDS[kind];
}

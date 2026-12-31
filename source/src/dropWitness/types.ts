/**
 * THE THIRD KNOCK · P28 Drop Witness Contract Types (`src/dropWitness/types.ts`).
 * Contract version: le-peletier/1.
 *
 * Pure types and defaults for bounded two-mark mechanical drop-test memory
 * and engineering canvas overlay rendering. Zero DOM, Three.js, or fire sim imports.
 */

export interface Mark {
  readonly gapM: number;
  readonly closure: number;
  readonly jammed: boolean;
  readonly tick: number;
  /** Mechanical identity key: finalFit (1e-9 quantized) + exact input portalWidth + seed. */
  readonly key: string;
}

export interface DropReading {
  readonly previous: Mark | null;
  readonly current: Mark | null;
  /** Unrounded `previous.gapM - current.gapM` (positive = gap reduced). Null unless both marks exist. */
  readonly deltaM: number | null;
}

export interface WitnessPaint {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** Screen-space Y projection (CSS px) for a height in metres above the stage floor (0 = floor). */
  readonly yAt: (heightM: number) => number;
  readonly reading: DropReading;
  readonly lang: 'en' | 'ru';
}

export const EMPTY_READING: DropReading = Object.freeze({
  previous: null,
  current: null,
  deltaM: null,
});

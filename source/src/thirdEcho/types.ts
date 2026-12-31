/**
 * THE THIRD KNOCK · P27 Post-Run Third Echo Contract Types (`src/thirdEcho/types.ts`).
 * Contract version: le-peletier/1.
 *
 * Pure types and shared disclosure constants for the illustrative post-run
 * acoustic reflection model over the existing dry wooden strike (`relic`).
 * Zero UI text, zero localization, zero DOM, Three.js, audio devices, or timers.
 */
import type { Lining, Listener } from '../audio/impulse';
import type { Damage } from '../contracts/index';

export type { Lining, Listener };

/** Structural enclosure category for the surviving auditorium at LAST_TICK. */
export type EchoKind = 'open' | 'partial' | 'enclosed';

/** Primary factor limiting the illustrative reflected tail in the current state. */
export type DominantDamping =
  | 'open_ruin'
  | 'hall_lost'
  | 'roof_lost'
  | 'stage_portal_sink'
  | 'thermal_damage'
  | 'velvet_lining'
  | 'timber_lining';

/** Relative audible-tail threshold (-60 dB below the dry strike peak). */
export const AUDIBLE_THRESHOLD_RATIO = 1e-3;

/** Smooth raised-cosine end taper length (ms) preventing truncation clicks. */
export const TAIL_FADE_MS = 80;

/** Earliest modelled reflection arrival (ms) preserving the direct dry strike verbatim. */
export const FIRST_REFLECTION_MS: Readonly<Record<Listener, number>> = Object.freeze({
  box: 15,
  rose: 9,
});

export interface EchoPathSummary {
  /** Arrival time (ms) of the earliest added reflection, or null when open ruin. */
  readonly firstReflectionMs: number | null;
  /** Effective open portal fraction [0..1] including fabric breach on the closed leaf. */
  readonly portalOpenFrac: number;
  /** Effective roof opening fraction [0..1] (1 when roof support is lost). */
  readonly roofOpenFrac: number;
  /** Illustrative Sabine decay parameter (s), 0 when no diffuse tail is modelled. NOT a measured RT60. */
  readonly decaySeconds: number;
  /** Peak absolute amplitude of the unchanged dry wooden strike. */
  readonly dryPeak: number;
  /** Peak absolute amplitude of the resulting mono signal. */
  readonly peak: number;
  /** Peak amplitude scaled by `TRANSDUCER_GAIN` (must remain < 1.0 to avoid clipping). */
  readonly transducerPeak: number;
  /** Primary factor dominating damping in this physical state. */
  readonly dominantDamping: DominantDamping;
}

export interface ThirdEcho {
  /** Mono PCM buffer at SAMPLE_RATE = 24000 Hz, SPAN = 2.4 s (57,600 samples). */
  readonly samples: Float32Array;
  readonly kind: EchoKind;
  /** Last sample (ms) with |sample| >= AUDIBLE_THRESHOLD_RATIO * dryPeak. NOT a measured RT60. */
  readonly lastMs: number;
  /** Relative energy of added reflections divided by dry strike energy (0 for open ruin). */
  readonly returnEnergy: number;
  readonly hall: Damage;
  readonly roof: Damage;
  readonly stage: Damage;
  readonly paths: EchoPathSummary;
}

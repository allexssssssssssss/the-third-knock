/**
 * Simulation constants and disclosed thresholds for THE THIRD KNOCK.
 * Contract version: le-peletier/1.
 *
 * Units: metres (m), seconds (s), integer ticks at FPS = 30, otherwise
 * explicitly dimensionless normalized quantities. Values are illustrative
 * approximations for a historical investigation game — NOT real fire-safety
 * engineering parameters or intervention recommendations.
 */
import {
  BASELINE,
  FPS,
  LAST_TICK,
  SITE,
  VERSION,
  ZONES,
  type Care,
  type Fabric,
  type Zone,
} from '../contracts/index';

export { BASELINE, FPS, LAST_TICK, SITE, VERSION, ZONES };

/** Fixed discrete simulation timestep in seconds (1 / 30 s). */
export const DT = 1 / FPS;

/** Proscenium portal height (m) — from Moynet (p.195) via SITE. */
export const PORTAL_HEIGHT_M = SITE.portalHeight;

/** Height of the chalk reference mark on the portal jamb (m). */
export const MARK_HEIGHT_M = SITE.chalk[1];

/** Fraction of portal closed when bottom edge crosses SITE.chalk[1]. */
export const MARK_CLOSURE = 1 - MARK_HEIGHT_M / PORTAL_HEIGHT_M;

/** Reference portal opening area at default width (m^2). */
export const REF_OPEN_AREA_M2 = SITE.portalWidth * SITE.portalHeight;

/* ── Economy & fit parameters (abstract coins & days after 16 Aug) ───────── */

/** Maximum normalized fit gain achievable via extra hands ('hire') or time ('delay'). */
export const WORK_FIT_GAIN = 1 / 3;

/** Fixed mobilization fee charged whenever 'hire' is selected, even if initialFit = 1. */
export const HIRE_MOBILIZATION_COST = 18;

/** Variable labour cost scaled by actual fit deficit filled by hiring. */
export const HIRE_EFFORT_COST = 36;

/** Base schedule slip (days) when 'delay' is selected. */
export const DELAY_BASE_DAYS = 7;

/** Variable schedule slip (days) scaled by actual fit deficit filled by delaying. */
export const DELAY_EFFORT_DAYS = 42;

/**
 * Normalized wear deducted from builtFit depending on maintenance discipline.
 *  - 'neglect': 0.24 (visible misalignment / stiffened guides / debris)
 *  - 'inspect': 0.08 (minor wear caught only partially without overhaul)
 *  - 'repair':  0.00 (guides cleared, shoes greased, no residual wear)
 */
export const CARE_WEAR: Readonly<Record<Care, number>> = Object.freeze({
  neglect: 0.24,
  inspect: 0.08,
  repair: 0.0,
});

/** Abstract coin cost of maintenance choice. */
export const CARE_COST: Readonly<Record<Care, number>> = Object.freeze({
  neglect: 0,
  inspect: 10,
  repair: 28,
});

/** Abstract coin cost of curtain material treatment. */
export const FABRIC_COST: Readonly<Record<Fabric, number>> = Object.freeze({
  ordinary: 0,
  treated: 22,
});

/* ── Gate / shutter kinematics ──────────────────────────────────────────── */

/**
 * Threshold finalFit at or above which the barrier descends all the way to the
 * stage floor without jamming in the guides.
 */
export const JAM_FREE_FIT = 0.95;

/** Nominal unobstructed terminal descent speed (m/s) at reference portal width. */
export const NOMINAL_GATE_SPEED_MPS = 1.25;

/** Nominal downward acceleration toward terminal speed (m/s^2). */
export const NOMINAL_GATE_ACCEL_MPS2 = 0.65;

/* ── Compartment volumes (derived from SITE, illustrative box model) ─────── */

/** Full fly/stage volume (m^3). */
export const STAGE_VOLUME_M3 = SITE.hallWidth * SITE.stageDepth * SITE.hallHeight;

/** Lower auditorium volume fraction (72% of hall height, m^3). */
export const HALL_VOLUME_M3 = SITE.hallWidth * SITE.hallDepth * (SITE.hallHeight * 0.72);

/** Upper dome / roof void volume fraction (28% of hall height, m^3). */
export const ROOF_VOLUME_M3 = SITE.hallWidth * SITE.hallDepth * (SITE.hallHeight * 0.28);

/** Reference volume used to normalize compartment volumes into dimensionless units. */
export const REF_VOLUME_M3 = 5000;

/** Dimensionless compartment capacities V_z / V_ref. */
export const NORM_VOLUME: Readonly<Record<Zone, number>> = Object.freeze({
  stage: STAGE_VOLUME_M3 / REF_VOLUME_M3,
  hall: HALL_VOLUME_M3 / REF_VOLUME_M3,
  roof: ROOF_VOLUME_M3 / REF_VOLUME_M3,
});

/* ── Tracer transport & box probe observation (disclosed thresholds) ─────── */

/**
 * Disclosed dimensionless tracer concentration threshold at the box probe
 * (SITE.boxProbe = [6.97, 4.25, 5.3]) that defines smokeTick and the 'smoke'
 * event. Visually faint smoke exists below this threshold.
 */
export const BOX_SMOKE_THRESHOLD = 0.25;

/** Numerical tolerance for |emitted - (inside + removed)| at every tick. */
export const MASS_BALANCE_TOLERANCE = 1e-6;

/** Gain mapping dimensionless compartment concentration to bounded [0..1] smoke index. */
export const SMOKE_OPTICAL_GAIN = 2.4;

/** Maximum effective breach fraction (fraction of portal area) when ordinary fabric chars through. */
export const FABRIC_MAX_BREACH_FRACTION = 0.26;

/* ── Separate thermal exposure, char, damage & containment model ────────── */

/** Dimensionless radiative/conductive transmittance across a closed barrier. */
export const FABRIC_THERMAL_TRANSMITTANCE: Readonly<Record<Fabric, number>> = Object.freeze({
  ordinary: 0.28,
  treated: 0.02,
});

/** Stage heat intensity above which the barrier material begins to char/degrade. */
export const FABRIC_CHAR_ONSET: Readonly<Record<Fabric, number>> = Object.freeze({
  ordinary: 0.14,
  treated: 0.78,
});

/** Char accumulation rate (1/s per unit excess stage heat). */
export const FABRIC_CHAR_RATE: Readonly<Record<Fabric, number>> = Object.freeze({
  ordinary: 0.14,
  treated: 0.008,
});

/** Char fraction at which tearing / seam breach begins to reopen the portal. */
export const FABRIC_BREACH_CHAR_ONSET = 0.35;

/** Excess heat threshold above which thermal damage dose accumulates in each zone. */
export const HEAT_DAMAGE_ONSET: Readonly<Record<Zone, number>> = Object.freeze({
  stage: 0.18,
  hall: 0.14,
  roof: 0.16,
});

/** Cumulative thermal dose at which a zone becomes 'repairable'. */
export const DOSE_REPAIRABLE: Readonly<Record<Zone, number>> = Object.freeze({
  stage: 0.8,
  hall: 1.6,
  roof: 1.3,
});

/** Cumulative thermal dose at which a zone becomes 'lost'. */
export const DOSE_LOST: Readonly<Record<Zone, number>> = Object.freeze({
  stage: 8.5,
  hall: 15.0,
  roof: 11.5,
});

/** Heat threshold triggering the illustrative 'spread' event into hall / roof. */
export const SPREAD_HEAT_THRESHOLD: Readonly<Record<'hall' | 'roof', number>> = Object.freeze({
  hall: 0.22,
  roof: 0.24,
});

/** Earliest tick at which containment can be declared (15 s after start). Invented game threshold. */
export const CONTAIN_MIN_TICK = 450;

/**
 * Stage fire intensity ceiling required to declare containment (P4 conservative rule,
 * replacing P1's 0.24). Invented fictional game threshold — NOT real fire-safety guidance.
 */
export const CONTAIN_FIRE_THRESHOLD = 0.05;

/** Sustained final interval (model seconds) required before declaring containment. Invented game threshold. */
export const CONTAIN_SUSTAIN_SECONDS = 2;

/** Sustained consecutive tick count corresponding to CONTAIN_SUSTAIN_SECONDS. */
export const CONTAIN_SUSTAIN_TICKS = CONTAIN_SUSTAIN_SECONDS * FPS;

/** Maximum hall heat permitted for containment. Invented game threshold. */
export const CONTAIN_MAX_HALL_HEAT = 0.18;

/** Maximum roof heat permitted for containment. Invented game threshold. */
export const CONTAIN_MAX_ROOF_HEAT = 0.18;

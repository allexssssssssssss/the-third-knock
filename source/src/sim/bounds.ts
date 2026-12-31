import {LAST_TICK,SITE} from '../contracts';

/** Shared by the fire trial, the workshop and the restored guide comparison. */
export function sanitizePortalWidth(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return SITE.portalWidth;
  return Math.max(4, Math.min(24, width));
}

/**
 * Clamp and round any tick query to an integer in [0, LAST_TICK].
 * Non-finite / NaN queries safely return 0.
 */
export function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const rounded = Math.round(tick);
  if (rounded <= 0) return 0;
  if (rounded >= LAST_TICK) return LAST_TICK;
  return rounded;
}

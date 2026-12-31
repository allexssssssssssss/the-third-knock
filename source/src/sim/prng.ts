/**
 * Stateless counter-based deterministic PRNG (SplitMix32 variant).
 * Pure math: no shared mutable state, no Math.random(), no wall clock.
 * Guarantees complete independence across runs, branches, and subsystems.
 */

/** Normalize any numeric seed into an unsigned 32-bit integer. */
export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0;
  return (Math.trunc(seed) >>> 0);
}

/** Deterministic hash mapping (seed, tick, channel) -> uint32. */
export function hash32(seed: number, tick: number, channel: number): number {
  let h = normalizeSeed(seed);
  h = (h + Math.imul(tick | 0, 0x9e3779b1)) >>> 0;
  h = (h ^ Math.imul(channel | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Stateless uniform float in [0, 1). */
export function uniform01(seed: number, tick: number, channel: number): number {
  return hash32(seed, tick, channel) / 4294967296;
}

/** Stateless signed perturbation in [-1, 1]. */
export function signedNoise(seed: number, tick: number, channel: number): number {
  return uniform01(seed, tick, channel) * 2 - 1;
}

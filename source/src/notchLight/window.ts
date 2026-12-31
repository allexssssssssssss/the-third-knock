/** Pure stateless timing & phase weights for `src/notchLight`.
 *  Zero state, zero clock drift: identical `A -> B -> A` rewind determinism. */
export type NotchLightPhase = 'off' | 'story' | 'present';

export interface NotchLightWeights {
  readonly story: number;
  readonly present: number;
}

const ZERO: NotchLightWeights = { story: 0, present: 0 };

function smooth(a: number, b: number, x: number): number {
  if (x <= a) return 0;
  if (x >= b) return 1;
  const u = (x - a) / (b - a);
  return u * u * (3 - 2 * u);
}

/** Evaluates active optical weights for `SITE.notch`.
 *  - `'off'` or non-finite `t` -> `{ story: 0, present: 0 }`
 *  - `'story'`: strictly active inside the old-box closeup `[50.0, 55.0)`.
 *    Strictly `0` for 1821 timber, wings, baton handover, fire, and ash/ruin (`>= 141`).
 *  - `'present'`: strictly active in the rescued modern box `[2.60, 4.45]`. */
export function evaluateNotchLight(phase: NotchLightPhase, t: number): NotchLightWeights {
  if (phase === 'off' || !Number.isFinite(t)) return ZERO;
  if (phase === 'story') {
    if (t < 50.0 || t >= 55.0) return ZERO;
    const w = smooth(50.0, 51.2, t) * (1 - smooth(54.92, 55.0, t));
    return w > 0 ? { story: w, present: 0 } : ZERO;
  }
  if (t < 2.6 || t > 4.45) return ZERO;
  const w = smooth(2.6, 2.95, t) * (1 - smooth(4.25, 4.45, t));
  return w > 0 ? { story: 0, present: w } : ZERO;
}

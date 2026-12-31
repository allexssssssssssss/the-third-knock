/**
 * THE THIRD KNOCK · P7 Load-release & rigid debris kinetics module (src/kinetics/index.ts).
 *
 * Pure deterministic analytical mechanics:
 *  - Zero Three.js imports
 *  - Zero DOM access
 *  - Zero Math.random() / Date.now() / performance.now()
 *  - Safe for arbitrary absolute-time scrubbing and split-screen reuse.
 */
export { GRAVITY_MPS2, STAGE_RAKE_PITCH, STAGE_RAKE_SLOPE } from './math';

export {
  LAMP_BENCH_CONTACT_SEC,
  LAMP_BENCH_Y,
  LAMP_DROP_M,
  LAMP_FREEFALL_SEC,
  LAMP_RELEASE_DELAY_SEC,
  fractureAt,
  type FractureState,
} from './fracture';

export {
  debrisAt,
  debrisLayout,
  debrisLowestY,
  debrisSupportHeight,
  type DebrisMaterial,
  type DebrisSample,
  type Fragment,
} from './debris';

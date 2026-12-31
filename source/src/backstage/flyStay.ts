import type { BufferGeometry } from 'three';
import { STAGE_RAKE_PITCH } from '../kinetics/math';
import { makeBox, makeCyl, mergeColored } from './geom';
import { HEEL_Z, PIECE_W } from './flyLayout';

// A folding frame jack hinged to the back of the flat. Both feet hit the deck
// together once the stay is against its stop. Local coordinates, metres.
const PIVOT_Y = 1.73;
const PIVOT_Z = -0.114;
const LEG_X = 1.05;
const LEG_LENGTH = 1.61;
const HALF_DEPTH = 0.034;
export const REST_PITCH = -Math.PI / 6;
const rake = REST_PITCH - STAGE_RAKE_PITCH;
const hingeHeight = PIVOT_Y * Math.cos(rake) - (PIVOT_Z - HEEL_Z) * Math.sin(rake);
// Measure to the lower outside *corner* of the foot, not its centreline.
export const STAY_OPEN = Math.atan2(HALF_DEPTH, LEG_LENGTH)
  + Math.acos(hingeHeight / Math.hypot(LEG_LENGTH, HALF_DEPTH)) - rake;

/** Append the moving vertices last, so the existing timber/linen draw can carry the jack. */
export function addFlyStay(parts: BufferGeometry[], high: boolean): number {
  const legs: BufferGeometry[] = [];
  parts.push(makeBox(PIECE_W - 0.17, 0.092, 0.048, 0, PIVOT_Y, -0.026, 0x97633e));
  for (const x of [-LEG_X, LEG_X]) {
    parts.push(
      makeBox(0.23, 0.18, 0.070, x, PIVOT_Y, -0.060, 0x68442d),
      makeCyl(0.053, 0.053, 0.20, high ? 12 : 8, x, PIVOT_Y, PIVOT_Z, 0x474346, 0, 0, Math.PI / 2),
    );
    legs.push(makeBox(0.088, LEG_LENGTH, 2 * HALF_DEPTH, x, PIVOT_Y - LEG_LENGTH / 2, PIVOT_Z, 0xb68b53));
  }
  // The crosspiece keeps the two shoes square. Its edges finish inside the feet.
  legs.push(makeBox(LEG_X * 2 - 0.086, 0.076, 0.054, 0, PIVOT_Y - LEG_LENGTH + 0.17, PIVOT_Z, 0x9d703e));
  const moving = mergeColored(legs);
  parts.push(moving);
  return moving.getAttribute('position').count;
}

/** Re-evaluate from folded stock on every seek. No integrated rotations or geometry swaps. */
export function bindFlyStay(geo: BufferGeometry, count: number): (angle: number) => void {
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const start = (p.count - count) * 3;
  const stock = p.array.slice(start), normals = n.array.slice(start);
  // One conservative culling volume for both folded and extended positions.
  geo.boundingBox!.min.z = PIVOT_Z - LEG_LENGTH - HALF_DEPTH;
  geo.boundingBox!.getBoundingSphere(geo.boundingSphere!);
  let previous = 0;
  return (angle: number): void => {
    if (previous === angle) return;
    previous = angle;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i = 1; i < stock.length; i += 3) {
      const j = start + i;
      const y = stock[i] - PIVOT_Y, z = stock[i + 1] - PIVOT_Z;
      p.array[j] = PIVOT_Y + c * y - s * z;
      p.array[j + 1] = PIVOT_Z + s * y + c * z;
      n.array[j] = c * normals[i] - s * normals[i + 1];
      n.array[j + 1] = s * normals[i] + c * normals[i + 1];
    }
    p.needsUpdate = n.needsUpdate = true;
  };
}

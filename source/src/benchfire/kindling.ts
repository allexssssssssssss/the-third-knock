import type { Cell } from '../finish/survey';

export function hash01(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

function ramp(x: number) {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
}

function draw(x: number, z: number): number {
  const a = Math.floor(x), b = Math.floor(z);
  const u = ramp(x - a), v = ramp(z - b);
  const key = a + b * 911;
  return (hash01(key) * (1-u) + hash01(key+1) * u) * (1-v) +
    (hash01(key+911) * (1-u) + hash01(key+912) * u) * v;
}

/** Rest-space burn sites shared by the charred surface and the rising gas.
 * Several seats share shelter within a patch. Neither the patch nor the
 * secondary tears of upholstery supply energy when the R reading is cold. */
export function burnSite(cell: Cell, secondary = false) {
  const id = cell.id;
  const salt = secondary ? 1 : 0;
  const isPad = (hash01(id * 13 + 5) < .5) !== secondary;
  const divided = cell.row.kind === 'stalls' || cell.row.kind === 'wing';
  const halfX = isPad ? (divided ? .469 : .503) : .502;
  const h1 = hash01(id * 17 + salt * 31 + 3);
  const h2 = hash01(id * 29 + salt * 43 + 7);
  const seed = hash01(id * 97 + salt * 101 + 19);
  const side = (hash01(id * 17 + 3) >= .5) !== secondary ? 1 : -1;
  // Keep the root on the crown strip common to both tessellations, or
  // within one half of the domed cushion. The other site sits opposite.
  const u = secondary ? h1 : Math.abs(h1 * 2 - 1);
  const lx = divided ? side * (isPad ? .081 + .222 * u : .061 + .117 * u)
    : secondary ? side * (.10 + .22 * h1)
    : (h1 * 2 - 1) * (isPad ? halfX - .12 : .36);
  const lz = divided ? (isPad ? -.065 + .091 * h2 : .189 - .04 * Math.abs(lx) + .002 * h2)
    : isPad ? -.115 + h2 * .180 : .178 + h2 * .012;
  const x = cell.x + lx * cell.w, z = cell.z + lz;
  const cover = .73 * draw(x * .58 + 1046, z * .71 + 6) +
    .19 * draw(x * 1.7 + 11, z * 2.5 - 1) + .08 * seed;
  const threshold = (.625 + .065 * seed) * ramp((cover - .13) / .372) +
    (secondary ? .115 + .05 * seed : 0);
  const core = 1 - ramp((cover - .227) / .18);
  return { cell, isPad, halfX, lx, lz, seed, threshold, core };
}

export function exposed(r: number, threshold: number) {
  return threshold > 0 ? r * ramp((r-threshold) / Math.min(.17, .8 * threshold)) : r;
}

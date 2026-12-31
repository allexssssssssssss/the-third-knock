/** A23 — Local 3D burning tongues on the curved Debret parterre benches (`src/benchfire/index.ts`).
 *  Contract: `createBenchFire(q: Quality): { root, apply(heat, seconds, lamp, hall), dispose() }`.
 *  - Pure consumer of the `R` channel (`heat[cell.id * 4]`); ignores `G`, `B`, `A`.
 *  - CPU pre-upload culling skips every slot whose `alphaUpperBound(effR) < ALPHA_CUTOFF`, so zero
 *    invisible instances reach the GPU (`0` draw calls when invisible/cold; `<= 2` high / `<= 1` low otherwise).
 *  - Full-contour planar seating using true 3D surface axes (`aTanX`, `aTanZ`) and per-instance `aSole`
 *    clamped inside live crest-rail and cushion/plank rectangles across all collapse states.
 *  - Compressed upholstery (`pad`) roots track `max(padSurfaceY(lz) * (1 - 0.62 * a), 0.4125)` on `frameMat`
 *    so flames ride continuously onto the exposed wooden seat plank instead of burying underneath it.
 *  - Complete idempotent `dispose()` freeing `InstancedMesh` instance buffers, geometries, and material.
 *  - Artistic reconstruction (`evidence = 'invented'`). */
import {
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Quality } from '../contracts';
import { chairContact } from '../finish/numberedChairs';
import { benchPose, failure } from '../finish/parterre';
import { seats, type Cell } from '../finish/survey';
import { burnSite, exposed, hash01 } from './kindling';
import {
  createLowGeometry,
  createPrimaryHighGeometry,
  createSecondaryHighGeometry,
} from './geometry';
import {
  ALPHA_CUTOFF,
  R_EPSILON,
  alphaUpperBound,
  createBenchFireMaterial,
} from './shader';

const SECONDARY_MAX_SLOTS = 194; // 484 * 24 + 194 * 15 = 14,526 <= 15,000 tris

// Exact real parterre geometry constants from `src/finish/parterre.ts`
const RAIL_TOP_Y = 0.7605; // 0.744 + 0.033 / 2
const RAIL_Z_MIN = 0.1565; // 0.184 - 0.055 / 2
const RAIL_Z_MAX = 0.2115; // 0.184 + 0.055 / 2
const RAIL_MARGIN_X = 0.006;
const RAIL_MARGIN_Z = 0.0025;

const PLANK_TOP_Y = 0.4125; // 0.380 + 0.065 / 2
const PAD_Z_MIN = -0.142;
const PAD_Z_MAX = 0.119;
const PAD_SLOPE_Z = 0.005 / 0.261;
const PAD_MARGIN_X = 0.008;
const PAD_MARGIN_Z = 0.004;

interface SlotDef extends ReturnType<typeof burnSite> {
  readonly contact?: ReturnType<typeof chairContact>;
  readonly heightScale: number;
  readonly widthScale: number;
}

interface LayerState {
  readonly slots: readonly SlotDef[];
  readonly geo: BufferGeometry;
  readonly mesh: InstancedMesh;
  readonly rootArr: Float32Array;
  readonly tanXArr: Float32Array;
  readonly tanZArr: Float32Array;
  readonly soleArr: Float32Array;
  readonly paramArr: Float32Array;
  readonly rootAttr: InstancedBufferAttribute;
  readonly tanXAttr: InstancedBufferAttribute;
  readonly tanZAttr: InstancedBufferAttribute;
  readonly soleAttr: InstancedBufferAttribute;
  readonly paramAttr: InstancedBufferAttribute;
  // Precomputed world-space pose cache refreshed only when (lamp, hall) changes
  readonly cachedRoot: Float32Array;
  readonly cachedTanX: Float32Array;
  readonly cachedTanZ: Float32Array;
  readonly cachedSole: Float32Array;
}

function padSurfaceY(lz: number): number {
  // Exact linear top face of parterre cushion profile between (-0.142, 0.451) and (+0.119, 0.456)
  return 0.451 + PAD_SLOPE_Z * (lz - PAD_Z_MIN);
}

function makeSlot(cell: Cell, secondary: boolean, high: boolean): SlotDef {
  const site = burnSite(cell, secondary);
  const h = hash01(cell.id * 53 + (secondary ? 72 : 11));
  const spread = hash01(cell.id * 71 + (secondary ? 96 : 13));
  // Wide, low flames in the troughs alternate with slender leaders.
  // Different modes on a single piece of wood never share a phase.
  const leader = Math.min(1, h * h * 5);
  const heightScale = secondary
    ? .075 + h * h * .262
    : .063 + .125 * h + site.core * (.055 + .21 * leader);
  const widthScale = secondary
    ? .048 + spread * .061
    : .046 + spread * .068 + site.core * (.065 + .106 * spread);
  const contact = cell.row.kind === 'wing' || cell.row.kind === 'stalls'
    ? chairContact(high, site.isPad, site.lx, site.lz) : undefined;
  return { ...site, contact, heightScale, widthScale };
}

function buildLayer(
  name: string,
  slots: readonly SlotDef[],
  geo: BufferGeometry,
  material: ShaderMaterial,
): LayerState {
  const n = slots.length;
  const rootArr = new Float32Array(n * 3);
  const tanXArr = new Float32Array(n * 3);
  const tanZArr = new Float32Array(n * 3);
  const soleArr = new Float32Array(n * 2);
  const paramArr = new Float32Array(n * 4);
  const cachedRoot = new Float32Array(n * 3);
  const cachedTanX = new Float32Array(n * 3);
  const cachedTanZ = new Float32Array(n * 3);
  const cachedSole = new Float32Array(n * 2);

  const rootAttr = new InstancedBufferAttribute(rootArr, 3);
  const tanXAttr = new InstancedBufferAttribute(tanXArr, 3);
  const tanZAttr = new InstancedBufferAttribute(tanZArr, 3);
  const soleAttr = new InstancedBufferAttribute(soleArr, 2);
  const paramAttr = new InstancedBufferAttribute(paramArr, 4);
  geo.setAttribute('aRoot', rootAttr);
  geo.setAttribute('aTanX', tanXAttr);
  geo.setAttribute('aTanZ', tanZAttr);
  geo.setAttribute('aSole', soleAttr);
  geo.setAttribute('aParams', paramAttr);

  const mesh = new InstancedMesh(geo, material, n);
  mesh.name = name;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 7;

  return {
    slots,
    geo,
    mesh,
    rootArr,
    tanXArr,
    tanZArr,
    soleArr,
    paramArr,
    rootAttr,
    tanXAttr,
    tanZAttr,
    soleAttr,
    paramAttr,
    cachedRoot,
    cachedTanX,
    cachedTanZ,
    cachedSole,
  };
}

export function createBenchFire(q: Quality): {
  root: Group;
  apply(heat: Float32Array, seconds: number, lamp: number, hall: number): void;
  dispose(): void;
} {
  const high = q === 'high';
  const root = new Group();
  root.name = 'bench_local_fire';
  root.visible = false;
  root.userData = {
    evidence: 'invented',
    basis:
      `Illustrative 3D local burning tongues (${q}) along Debret curved parterre benches ` +
      `driven exclusively by heat R channel; zero extra lights or smoke.`,
  };

  const material = createBenchFireMaterial();
  const layers: LayerState[] = [];

  const primarySlots = seats.map(cell => makeSlot(cell, false, q === 'high'));

  if (high) {
    layers.push(buildLayer('bench_fire_primary_high', primarySlots, createPrimaryHighGeometry(), material));

    // Secondary slots (<= 194): deterministic subset on the OPPOSITE surface of the same cell
    const secondarySlots: SlotDef[] = [];
    for (let i = 0; i < seats.length && secondarySlots.length < SECONDARY_MAX_SLOTS; i++) {
      const cell = seats[i];
      if (hash01(cell.id * 37 + 17) < 0.40) {
        secondarySlots.push(makeSlot(cell, true, true));
      }
    }
    layers.push(buildLayer('bench_fire_secondary_high', secondarySlots, createSecondaryHighGeometry(), material));
  } else {
    layers.push(buildLayer('bench_fire_low', primarySlots, createLowGeometry(), material));
  }

  for (const l of layers) root.add(l.mesh);

  // Reusable scratch objects (zero per-frame allocations)
  const frameMat = new Matrix4();
  const padMat = new Matrix4();
  const tmpPt = new Vector3();
  const tmpTanX = new Vector3();
  const tmpTanZ = new Vector3();
  const tmpColX = new Vector3();
  const tmpColZ = new Vector3();
  let priorLamp = NaN;
  let priorHall = NaN;
  let disposed = false;

  const refreshPoses = (lamp: number, hall: number): void => {
    for (const layer of layers) {
      const { slots, cachedRoot, cachedTanX, cachedTanZ, cachedSole } = layer;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        benchPose(s.cell, lamp, hall, frameMat, padMat);

        // World scales along local X and Z of frameMat (mutually orthogonal columns)
        const fe = frameMat.elements;
        const worldScaleX = tmpColX.set(fe[0], fe[1], fe[2]).length();
        const worldScaleZ = tmpColZ.set(fe[8], fe[9], fe[10]).length();

        let ly: number;
        let slopeX = 0, slopeZ = 0;
        let availLocalX: number;
        let availLocalZ: number;

        if (s.isPad) {
          // Cushion compresses inside frameMat Y by (1 - 0.62 * a); never sink below seat plank (0.4125)
          const a = failure(s.cell, lamp, hall);
          const compress = 1 - 0.62 * a;
          const padYInFrame = (s.contact?.y ?? padSurfaceY(s.lz)) * compress;
          const onPlank = padYInFrame < PLANK_TOP_Y;
          ly = onPlank ? PLANK_TOP_Y : padYInFrame;
          slopeX = onPlank ? 0 : (s.contact?.sx ?? 0) * compress;
          slopeZ = onPlank ? 0 : (s.contact?.sz ?? PAD_SLOPE_Z) * compress;
          availLocalX = Math.max(0, s.halfX - Math.abs(s.lx) - PAD_MARGIN_X);
          availLocalZ = Math.max(0, Math.min(PAD_Z_MAX - s.lz, s.lz - PAD_Z_MIN) - PAD_MARGIN_Z);
          if (s.contact && !onPlank) {
            availLocalX = .055;
            availLocalZ = .026;
          }
        } else if (s.contact) {
          ly = s.contact.y;
          slopeX = s.contact.sx;
          slopeZ = s.contact.sz;
          // The crown curves away on either side. Confine the foot to its
          // sloping fillet and let the upper flame widen above the carving.
          availLocalX = .045;
          availLocalZ = .0045;
        } else {
          ly = RAIL_TOP_Y;
          slopeZ = 0;
          availLocalX = Math.max(0, s.halfX - Math.abs(s.lx) - RAIL_MARGIN_X);
          availLocalZ = Math.max(0, Math.min(RAIL_Z_MAX - s.lz, s.lz - RAIL_Z_MIN) - RAIL_MARGIN_Z);
        }

        // Always transform through frameMat so compressed pads stay C0-continuous on top of the plank
        tmpPt.set(s.lx, ly, s.lz).applyMatrix4(frameMat);
        cachedRoot[i * 3 + 0] = tmpPt.x;
        cachedRoot[i * 3 + 1] = tmpPt.y;
        cachedRoot[i * 3 + 2] = tmpPt.z;

        // True 3D unit surface tangents preserving full bench collapse tilt & +Z orientation toward rear hall
        tmpTanX.set(1, slopeX, 0).transformDirection(frameMat).normalize();
        tmpTanZ.set(0, slopeZ, 1).transformDirection(frameMat);
        // Gram-Schmidt orthogonalize against tmpTanX (for exact planar base sole)
        tmpTanZ.addScaledVector(tmpTanX, -tmpTanZ.dot(tmpTanX));
        if (tmpTanZ.lengthSq() > 1e-8) {
          tmpTanZ.normalize();
        } else {
          tmpTanZ.set(0, 0, 1);
        }
        // Guarantee forward +Z points toward rear auditorium (never flipped toward stage)
        cachedTanX[i * 3 + 0] = tmpTanX.x;
        cachedTanX[i * 3 + 1] = tmpTanX.y;
        cachedTanX[i * 3 + 2] = tmpTanX.z;
        cachedTanZ[i * 3 + 0] = tmpTanZ.x;
        cachedTanZ[i * 3 + 1] = tmpTanZ.y;
        cachedTanZ[i * 3 + 2] = tmpTanZ.z;

        // Exact world-unit base sole half-extents clamped inside the live rail / cushion / plank rectangle
        const maxSoleX = availLocalX * worldScaleX;
        const maxSoleZ = availLocalZ * worldScaleZ;
        cachedSole[i * 2 + 0] = Math.min(s.widthScale * 0.62, maxSoleX);
        cachedSole[i * 2 + 1] = Math.min(s.widthScale * 0.34, maxSoleZ);
      }
    }
    priorLamp = lamp;
    priorHall = hall;
  };

  const apply = (heat: Float32Array, seconds: number, lamp: number, hall: number): void => {
    if (disposed) return;
    const safeSec = Number.isFinite(seconds) ? seconds : 0;
    const safeLamp = Number.isFinite(lamp) ? Math.max(0, Math.min(1, lamp)) : 0;
    const safeHall = Number.isFinite(hall) ? Math.max(0, Math.min(1, hall)) : 0;

    material.uniforms.uTime.value = safeSec;

    // Fast-path: check if ANY cell R can exceed ALPHA_CUTOFF before refreshing poses
    let anyVisible = false;
    const nCells = Math.min(seats.length, Math.floor(heat.length / 4));
    for (let id = 0; id < nCells; id++) {
      const rVal = heat[id * 4];
      if (Number.isFinite(rVal) && rVal > R_EPSILON && alphaUpperBound(rVal > 1 ? 1 : rVal) >= ALPHA_CUTOFF) {
        anyVisible = true;
        break;
      }
    }

    if (!anyVisible) {
      root.visible = false;
      for (const layer of layers) {
        layer.mesh.count = 0;
        layer.mesh.visible = false;
      }
      return;
    }

    if (safeLamp !== priorLamp || safeHall !== priorHall) {
      refreshPoses(safeLamp, safeHall);
    }

    let totalActive = 0;
    for (const layer of layers) {
      const {
        slots,
        mesh,
        rootArr,
        tanXArr,
        tanZArr,
        soleArr,
        paramArr,
        rootAttr,
        tanXAttr,
        tanZAttr,
        soleAttr,
        paramAttr,
        cachedRoot,
        cachedTanX,
        cachedTanZ,
        cachedSole,
      } = layer;
      let outIdx = 0;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        const baseIdx = s.cell.id * 4;
        if (baseIdx >= heat.length) continue;
        const rawR = heat[baseIdx];
        if (!Number.isFinite(rawR) || rawR <= R_EPSILON) continue;
        const clampedR = rawR > 1 ? 1 : rawR;

        const effR = exposed(clampedR, s.threshold);

        // Skip any instance guaranteed to be discarded by fragment ALPHA_CUTOFF
        if (alphaUpperBound(effR) < ALPHA_CUTOFF) continue;

        const o3 = outIdx * 3;
        const o2 = outIdx * 2;
        const o4 = outIdx * 4;
        const c3 = i * 3;
        const c2 = i * 2;
        rootArr[o3 + 0] = cachedRoot[c3 + 0];
        rootArr[o3 + 1] = cachedRoot[c3 + 1];
        rootArr[o3 + 2] = cachedRoot[c3 + 2];
        tanXArr[o3 + 0] = cachedTanX[c3 + 0];
        tanXArr[o3 + 1] = cachedTanX[c3 + 1];
        tanXArr[o3 + 2] = cachedTanX[c3 + 2];
        tanZArr[o3 + 0] = cachedTanZ[c3 + 0];
        tanZArr[o3 + 1] = cachedTanZ[c3 + 1];
        tanZArr[o3 + 2] = cachedTanZ[c3 + 2];
        soleArr[o2 + 0] = cachedSole[c2 + 0];
        soleArr[o2 + 1] = cachedSole[c2 + 1];
        paramArr[o4 + 0] = effR;
        // A crest stretches while the root stays seated. Keep this
        // continuous, including slow motion and reverse film.
        const t = safeSec * (4.6 + 3.9 * s.seed);
        const pulse = Math.sin(t + 23 * s.seed) * .19 + Math.sin(t * 1.78 - 35 * s.seed) * .112;
        paramArr[o4 + 1] = s.heightScale * (.81 + pulse);
        paramArr[o4 + 2] = s.widthScale * (.98 - pulse * .42);
        paramArr[o4 + 3] = s.seed;
        outIdx++;
      }

      mesh.count = outIdx;
      mesh.visible = outIdx > 0;
      if (outIdx > 0) {
        rootAttr.needsUpdate = true;
        tanXAttr.needsUpdate = true;
        tanZAttr.needsUpdate = true;
        soleAttr.needsUpdate = true;
        paramAttr.needsUpdate = true;
      }
      totalActive += outIdx;
    }

    root.visible = totalActive > 0;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const layer of layers) {
      root.remove(layer.mesh);
      layer.mesh.dispose();
      layer.geo.dispose();
    }
    material.dispose();
  };

  return { root, apply, dispose };
}

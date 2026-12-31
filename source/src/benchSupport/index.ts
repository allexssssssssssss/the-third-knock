/** A37 · Grounded workbench & saw-horse support module (`src/benchSupport/index.ts`).
 *
 *  Eliminates floating legs on the raked stage deck during `fallStage` collapse (0..1)
 *  while preserving the original worktop tilt/yaw/size, vise, dog peg, horizontal footprint,
 *  and `bench_craft` (untouched for parallel G28).
 *
 *  Zero extra draw calls, zero extra meshes, zero extra textures, zero per-frame allocations.
 *  Triangle delta: +48 (low) / +72 (high) — well under +220 / +400 limits. */
import { BufferGeometry, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { Quality } from '../contracts';
import { createBenchSupportGeometry } from './geometry';
import {
  BENCH_ANCHOR_X,
  BENCH_ANCHOR_YAW,
  BENCH_ANCHOR_Z,
  benchClamp01,
  benchNetY,
  benchOriginalLift,
  benchSmooth,
  benchStageFloorY,
} from './offset';

export {
  BENCH_ANCHOR_X,
  BENCH_ANCHOR_YAW,
  BENCH_ANCHOR_Z,
  BENCH_D,
  BENCH_TOP_H,
  BENCH_TOP_THICK,
  BENCH_W,
  benchClamp01,
  benchFloorLinearCoeffs,
  benchLocalFloorY0,
  benchNetY,
  benchOffset,
  benchOriginalLift,
  benchRotation,
  benchSmooth,
  benchStageFloorY,
} from './offset';

export interface BenchSupportHandle {
  update(fall: number): void;
  apply(enabled: boolean): void;
  dispose(): void;
}

interface LiveEntry {
  quality: Quality;
  handle: BenchSupportHandle;
}

const live = new WeakMap<Mesh, LiveEntry>();

const NOOP_HANDLE: BenchSupportHandle = Object.freeze({
  update() {},
  apply() {},
  dispose() {},
});

const ANCHOR_Y = benchStageFloorY(BENCH_ANCHOR_Z);

function findBenchGroup(root: Object3D | null | undefined): Object3D | undefined {
  if (!root) return undefined;
  if (root.name === 'backstage_bench') return root;
  return root.getObjectByName('backstage_bench');
}

/** Install grounded support on a scene/root containing `backstage_bench` and `bench_body`.
 *  Call `handle.update(fall)` AFTER the original `bench.apply(fall)`.
 *  Safe no-op if `backstage_bench` or `bench_body` is absent. */
export function createBenchSupport(
  root: Object3D,
  quality: Quality,
  enabled = true,
): BenchSupportHandle {
  const benchGroup = findBenchGroup(root);
  const bodyObj = benchGroup?.getObjectByName('bench_body');
  if (
    !benchGroup ||
    !(bodyObj instanceof Mesh) ||
    !(bodyObj.geometry instanceof BufferGeometry) ||
    !(bodyObj.material instanceof MeshStandardMaterial)
  ) {
    return NOOP_HANDLE;
  }

  const benchBody = bodyObj;
  const prior = live.get(benchBody);
  if (prior) {
    if (prior.quality === quality) {
      prior.handle.apply(enabled);
      return prior.handle;
    }
    prior.handle.dispose();
  }

  if (benchBody.geometry.getAttribute('position')?.count !== 900) {
    return NOOP_HANDLE;
  }

  const originalGeo = benchBody.geometry;
  const built = createBenchSupportGeometry(originalGeo, quality);
  let active = enabled;
  let lastFall = 0;
  let computedK = 0; // Matches initial f=0 seed in createBenchSupportGeometry
  let disposed = false;

  const applyPose = (fall: number): void => {
    const f = benchClamp01(fall);
    lastFall = f;
    const lift = benchOriginalLift(f);
    const origY = ANCHOR_Y + lift;
    if (active) {
      const k = benchSmooth(f);
      const netY = benchNetY(f);
      if (k !== computedK) {
        // Match the exact sign of zero used to stamp the rest geometry.
        built.updatePose(f, 0.03 * k, BENCH_ANCHOR_YAW, k === 0 ? 0 : -0.10 * k, netY);
        computedK = k;
      }
      benchBody.geometry = built.geometry;
      benchGroup.position.set(BENCH_ANCHOR_X, origY + (netY - lift), BENCH_ANCHOR_Z);
    } else {
      benchBody.geometry = originalGeo;
      benchGroup.position.set(BENCH_ANCHOR_X, origY, BENCH_ANCHOR_Z);
    }
  };

  const update = (fall: number): void => {
    if (disposed || live.get(benchBody)?.handle !== handle) return;
    applyPose(fall);
  };

  const apply = (on: boolean): void => {
    if (disposed || live.get(benchBody)?.handle !== handle) return;
    active = on;
    applyPose(lastFall);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (live.get(benchBody)?.handle === handle) live.delete(benchBody);
    originalGeo.removeEventListener('dispose', dispose);
    benchBody.geometry = originalGeo;
    benchGroup.position.set(BENCH_ANCHOR_X, ANCHOR_Y + benchOriginalLift(lastFall), BENCH_ANCHOR_Z);
    built.dispose();
  };

  const handle: BenchSupportHandle = { update, apply, dispose };
  live.set(benchBody, { quality, handle });
  originalGeo.addEventListener('dispose', dispose);

  if (active) {
    applyPose(0);
  }
  return handle;
}

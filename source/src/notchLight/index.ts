/** A29 • Oblique chandelier & daylight optical finish on the 1821 carpenter's notch.
 *  Zero added meshes, draw calls, triangles, lights, or textures.
 *  Fully reversible on `dispose()` and compatible with `Patina`, A26 (`railRepair`),
 *  and A27 (`touchShade`). */
import type { Group, Mesh } from 'three';
import type { Quality } from '../contracts';
import { evaluateNotchLight, type NotchLightPhase } from './window';
import {
  wrapNotchMaterial,
  type NotchLightRole,
  type NotchUniforms,
  type WrappedBinding,
} from './shader';

export type { NotchLightPhase } from './window';

export interface NotchLightHandle {
  apply(phase: NotchLightPhase, t: number): void;
  dispose(): void;
}

const TARGETS: readonly { name: string; role: NotchLightRole; optional?: boolean }[] = [
  { name: 'hero_notch', role: 'groove' },
  { name: 'hero_box_remnant', role: 'rail' },
  { name: 'hero_notch_repair_inlay', role: 'repair', optional: true },
];

/** Install once on `theatre.root` after `Patina` and `createRailRepair` (and any A27 hook).
 *  Defaults to OFF (`story = 0, present = 0`). Dispose before `railRepair` / `theatre`. */
export function createNotchLight(root: Group, q: Quality): NotchLightHandle {
  const uniforms: NotchUniforms = {
    uNotchStory: { value: 0 },
    uNotchPresent: { value: 0 },
    uNotchLow: { value: q === 'low' ? 1 : 0 },
  };

  const bindings: WrappedBinding[] = [];
  for (const target of TARGETS) {
    const obj = root.getObjectByName(target.name) as (Mesh & { isMesh?: boolean }) | undefined;
    if (!obj || !obj.isMesh) {
      if (target.optional) continue;
      throw new Error(`createNotchLight: missing Mesh "${target.name}" in theatre root`);
    }
    const binding = wrapNotchMaterial(obj, target.role, uniforms, q);
    if (binding) bindings.push(binding);
  }

  let disposed = false;

  const apply = (phase: NotchLightPhase, t: number): void => {
    if (disposed) return;
    const w = evaluateNotchLight(phase, t);
    const active = w.story > 0 || w.present > 0;
    for (const binding of bindings) binding.use(active);
    uniforms.uNotchStory.value = w.story;
    uniforms.uNotchPresent.value = w.present;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    uniforms.uNotchStory.value = 0;
    uniforms.uNotchPresent.value = 0;
    for (const b of bindings) b.dispose();
    bindings.length = 0;
  };

  return { apply, dispose };
}

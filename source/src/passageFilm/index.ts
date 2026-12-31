import {Mesh, MeshStandardMaterial, Vector2, type Group} from 'three';
import type {Quality} from '../contracts';

type Film = {apply(enabled:boolean):void; wipe(near:number, far:number):void; dispose():void};
const unit = (v:number) => Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
const live = new WeakMap<MeshStandardMaterial, Film>();

// Insert inside the original local-strip branch, after its thin veil.
// Reuse A14's metre-scale noise, patina and matte response on both qualities.
// The merged shell includes other walls and the ceiling. Only the inner
// east face (x=12.08) and the undersides of its relief pick up this layer.
const veil = 'diffuseColor.rgb *= 1.0 - a14Film * vec3(0.89, 0.94, 0.98);';
const wash = `
    if (uPassageFilm > 0.5 && vPassPos.x > 11.94 && vPassPos.x < 12.081 &&
        vPassPos.y > 4.45 && vPassPos.y < 6.08 && (vPassNrm.x < -0.5 || vPassNrm.y < -0.5)) {
      float waviness = 0.42 * (drift - 0.5) + 0.24 * (pN - 0.5) + 0.085 * (fN - 0.5);
      float rise = smoothstep(4.86 - waviness, 5.64, vPassPos.y);
      float flecks = 0.95 + 0.28 * (pN - 0.5) + 0.17 * (fN - 0.5) + 0.22 * (drift - 0.5);

      // Stepped cornice starts at 5.8775. The bottom faces also catch
      // the narrow return of the panel at 5.386 wherever it actually exists.
      float cove = smoothstep(5.69, 5.88, vPassPos.y + 0.10 * waviness);
      float inset = smoothstep(11.94, 12.04, vPassPos.x) * (1.0 - smoothstep(5.92, 6.08, vPassPos.y));
      float relief = 0.78 + 0.22 * smoothstep(12.055, 12.08, vPassPos.x);
      float pocket = max(0.0, -vPassNrm.y);
      float depth = 3.05 * sootAmt * inset * rise * flecks * (relief + 0.45 * cove + 0.72 * pocket);

      // Preserve limewash detail even under the heaviest deposit.
      float cover = 0.84 * depth * inversesqrt(1.0 + depth * depth);
      // Only remove a fraction of this visit's local film. The old gas
      // stains, A14 veil and underlying limewash remain under the crease.
      if (vPassPos.x > 12.079 && vPassNrm.x < -0.999 && abs(vPassPos.y - 5.68) < 0.075) {
        bool byLamp = vPassPos.z < 7.25;
        float progress = byLamp ? uPassageWipe.x : uPassageWipe.y;
        float along = vPassPos.z - (byLamp ? 5.25 : 9.25);
        if (progress > 0.0 && abs(along) < 0.138) {
          float crosswise = vPassPos.y - 5.68 - along * ((byLamp ? 0.087 : 0.114) - 0.46 * along);
          // Bundles follow the wrist. Shorter fibres leave staggered tips.
          float nap = a14Noise(vec2(vPassPos.z * 6.4, crosswise * 113.0 + 1.7));
          float yarn = a14Noise(vec2(vPassPos.z * 15.0, crosswise * 211.0 - 4.9));
          float runout = along - 0.13 * crosswise + 0.019 * (nap - 0.5) + 0.011 * (yarn - 0.5);
          float press = smoothstep(-0.117, -0.083, runout) * (1.0 - smoothstep(0.062, 0.116, runout));
          float width = 0.020 + 0.017 * press + 0.009 * (nap - 0.5) + 0.004 * (yarn - 0.5);
          float hem = 1.0 - smoothstep(width - 0.010, width + 0.003, abs(crosswise));
          float crease = 1.0 - smoothstep(0.001, 0.006, abs(crosswise + 0.011 - 0.024 * along));
          float front = 0.262 * progress - 0.131;
          float passed = 1.0 - smoothstep(front - 0.014, front + 0.012, runout);
          cover *= 1.0 - passed * press * hem * (0.62 + 0.23 * nap + 0.10 * yarn - 0.22 * crease);
        }
      }
      diffuseColor.rgb *= 1.0 - cover * vec3(1.0, 0.963, 0.878);
      a14Film += (1.0 - a14Film) * cover;
    }`;

/** Absolute progress from the lamp and the second sample. Reset both on a new visit. */
export function createPassageFilm(root:Group, _quality:Quality):Film {
  const mesh = root.getObjectByName('passage_plaster_shell');
  const mat = mesh instanceof Mesh ? mesh.material : undefined;
  if (!(mat instanceof MeshStandardMaterial) || mat.name !== 'mat_passage_plaster')
    return {apply(){}, wipe(){}, dispose(){}};
  const prior = live.get(mat);
  if (prior) return prior;

  const enabled = {value:1}, wipe = {value:new Vector2()};
  const original = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  const hook:typeof original = function(shader, renderer) {
    original.call(mat, shader, renderer);
    const fs = shader.fragmentShader;
    if (!shader.uniforms.uSootStrip || !fs.includes(veil) ||
        !fs.includes('float sootAmt = a14SootAt(vPassPos.z);') || !fs.includes('float drift = a14Noise(')) return;
    shader.uniforms.uPassageFilm = enabled;
    shader.uniforms.uPassageWipe = wipe;
    shader.fragmentShader = 'uniform float uPassageFilm;\nuniform vec2 uPassageWipe;\n' + fs.replace(veil, veil + wash);
  };
  const program = () => key.call(mat) + '/ttk/passage-film-3';
  const film:Film = {
    apply(on) { if (live.get(mat) === film) enabled.value = on ? 1 : 0 },
    wipe(near,far) { if (live.get(mat) === film) wipe.value.set(unit(near),unit(far)) },
    dispose() {
      if (live.get(mat) !== film) return;
      live.delete(mat);
      mat.removeEventListener('dispose', film.dispose);
      enabled.value = 0;
      wipe.value.set(0,0);
      if (mat.onBeforeCompile === hook) mat.onBeforeCompile = original;
      if (mat.customProgramCacheKey === program) mat.customProgramCacheKey = key;
      mat.needsUpdate = true;
    }
  };
  live.set(mat, film);
  mat.addEventListener('dispose', film.dispose);
  mat.onBeforeCompile = hook;
  mat.customProgramCacheKey = program;
  mat.needsUpdate = true;
  return film;
}

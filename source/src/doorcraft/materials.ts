/** A24 — Procedural Node-safe PBR materials for auditorium exit architecture (`src/doorcraft/materials.ts`).
 *  - Deterministic RGBA DataTexture (no DOM canvas, mipmapped, RepeatWrapping).
 *  - Injects uneven upper-weighted soot, proud edge retention, rehearsal dimming, cool ruin wash,
 *    and subtle warm bounced-gaslight catch (STRICTLY 0 in `v.era === 'ruin'`).
 *  - Full parent lighting, fog, clippingPlanes, and tone-mapping compatibility. */
import {ashWash} from '../director/afterlight';
import {
  DataTexture,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
  Vector4,
} from 'three';
import type { Quality, View } from '../contracts';
import { clamp, ease } from '../director/math';

function hash2i(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2i(x0, y0, seed);
  const b = hash2i(x1, y0, seed);
  const c = hash2i(x0, y1, seed);
  const d = hash2i(x1, y1, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

/** Deterministic seamless RGBA micro-detail map:
 *  R = wood/plaster grain, G = organic soot blotch, B = fine grit/patina, A = relief variation. */
export function createDoorNoiseTexture(high: boolean): DataTexture {
  const size = high ? 128 : 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // R: anisotropic vertical grain + fine ripple
      const grain = 0.60 * periodicNoise(u * 2, v * 0.5, 16, 11) + 0.40 * periodicNoise(u * 4, v, 32, 23);
      // G: organic low-frequency smoke stain mask
      const stain = 0.65 * periodicNoise(u, v, 6, 37) + 0.35 * periodicNoise(u, v, 14, 53);
      // B: crisp grit/pitting patina
      const grit = 0.55 * periodicNoise(u, v, 24, 71) + 0.45 * periodicNoise(u, v, 48, 97);
      // A: micro-relief highlight modulation
      const micro = 0.5 + 0.5 * Math.sin((u * 8 + stain * 0.6) * Math.PI * 2) * 0.35 + (grit - 0.5) * 0.65;

      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.round(clamp(grain, 0, 1) * 255);
      data[idx + 1] = Math.round(clamp(stain, 0, 1) * 255);
      data[idx + 2] = Math.round(clamp(grit, 0, 1) * 255);
      data[idx + 3] = Math.round(clamp(micro, 0, 1) * 255);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.name = high ? 'doorcraft_noise_high' : 'doorcraft_noise_low';
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export type DoorMatKind = 'joinery' | 'gilt' | 'bronze' | 'stucco';

export interface DoorMaterialSet {
  readonly texture: DataTexture;
  readonly joinery: MeshStandardMaterial;
  readonly gilt: MeshStandardMaterial;
  readonly bronze: MeshStandardMaterial;
  readonly stucco?: MeshStandardMaterial;
  readonly all: readonly MeshStandardMaterial[];
  readonly state: Vector4; // x = soot, y = fall, z = workingDim, w = warmBounce
  readonly dawn: { value: number };
  apply(v: View, working: boolean): void;
  dispose(): void;
}

function makeMaterial(
  kind: DoorMatKind,
  texture: DataTexture,
  state: Vector4,
  dawn: { value: number },
  roughness: number,
  metalness: number,
  warmTint: readonly [number, number, number],
  edgeRetain: number,
): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({
    name: `doorcraft_${kind}_mat`,
    vertexColors: true,
    roughness,
    metalness,
    side: FrontSide,
    fog: true,
  });

  const isMetal = kind === 'gilt' || kind === 'bronze';
  mat.customProgramCacheKey = () => `doorcraft-v1-${kind}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDoorNoise = { value: texture };
    shader.uniforms.uDoorState = { value: state };
    shader.uniforms.uDoorDawn = dawn;

    shader.vertexShader =
      `attribute vec2 aRelief;\nattribute float aWarm;\nvarying vec2 vDoorRelief;\nvarying float vDoorWarm;\nvarying vec3 vDoorPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvDoorRelief = aRelief;\nvDoorWarm = aWarm;\nvDoorPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader =
      `uniform sampler2D uDoorNoise;\nuniform vec4 uDoorState;\nuniform float uDoorDawn;\n` +
      `varying vec2 vDoorRelief;\nvarying float vDoorWarm;\nvarying vec3 vDoorPos;\n` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec4 doorTex = texture2D(uDoorNoise, vDoorPos.xy * 0.85 + vec2(vDoorPos.z * 0.52, vDoorPos.y * 0.14));
          vec4 doorStain = texture2D(uDoorNoise, vDoorPos.xz * 0.34 + vec2(vDoorPos.y * 0.27, 0.37));
          float dcSoot = uDoorState.x;
          float dcFall = uDoorState.y;
          float dcWork = uDoorState.z;
          // Uneven upper-weighted soot plume; proud mouldings and ribs retain rubbed edges
          float dcPlume = clamp(dcSoot * (0.45 + 0.88 * vDoorRelief.x) * (0.58 + 0.82 * doorStain.g), 0.0, 1.0);
          float dcDeposit = dcPlume * (1.0 - ${edgeRetain.toFixed(2)} * vDoorRelief.y);
          float dcGrain = ${isMetal ? '0.90 + 0.20 * doorTex.b' : '0.84 + 0.32 * doorTex.r'};
          diffuseColor.rgb *= dcGrain;
          // Edge highlight keeps dark walnut, gilt fillets, and stucco readable in darkness
          diffuseColor.rgb *= mix(1.0, ${isMetal ? '1.22' : '1.14'}, vDoorRelief.y * (1.0 - 0.35 * dcPlume));
          // Darken unevenly under smoke; cool ash veil in morning ruin
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.16, dcDeposit * ${isMetal ? '0.78' : '0.86'});
          vec3 dcAsh = vec3(0.46, 0.52, 0.56);
          diffuseColor.rgb = mix(diffuseColor.rgb, dcAsh * (0.55 + 0.45 * doorTex.b), uDoorDawn * (0.20 + 0.38 * dcDeposit));
          // Soft working-rehearsal house dimming (matching Passages)
          diffuseColor.rgb *= dcWork;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + dcDeposit * ${isMetal ? '0.46' : '0.14'} + (doorTex.b - 0.5) * 0.10, 0.22, 0.98);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          metalnessFactor = clamp(metalnessFactor * (1.0 - dcDeposit * ${isMetal ? '0.62' : '0.50'} - uDoorDawn * 0.35), 0.0, 1.0);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // Subtle warm gaslight bounce along inner reveals, handrail tops & stair nosings (STRICTLY 0 in ruin)
          totalEmissiveRadiance += vec3(${warmTint[0].toFixed(3)}, ${warmTint[1].toFixed(3)}, ${warmTint[2].toFixed(3)}) * vDoorWarm * uDoorState.w * (1.0 - 0.65 * dcFall) * (0.88 + 0.24 * doorTex.a);`,
        );
  };

  return mat;
}

export function createDoorMaterials(q: Quality): DoorMaterialSet {
  const high = q === 'high';
  const texture = createDoorNoiseTexture(high);
  const state = new Vector4(0, 0, 1, 0.55);
  const dawn = { value: 0 };

  const joinery = makeMaterial('joinery', texture, state, dawn, 0.60, 0.07, [0.95, 0.56, 0.22], 0.38);
  const gilt = makeMaterial('gilt', texture, state, dawn, 0.32, 0.78, [1.0, 0.72, 0.30], 0.44);
  const bronze = makeMaterial('bronze', texture, state, dawn, 0.40, 0.68, [0.92, 0.58, 0.24], 0.40);
  const stucco = high
    ? makeMaterial('stucco', texture, state, dawn, 0.85, 0.02, [0.95, 0.62, 0.30], 0.36)
    : undefined;

  const all: MeshStandardMaterial[] = stucco ? [joinery, gilt, bronze, stucco] : [joinery, gilt, bronze];
  let disposed = false;

  const apply = (v: View, working: boolean): void => {
    if (disposed) return;
    const soot = clamp(v.soot.hall);
    const fall = clamp(v.fall.hall);
    const isRuin = v.era === 'ruin';
    const workDim = working ? 0.34 : 1.0;
    // Zero self-illumination / bounced glow strictly enforced in morning ruin
    const lampFade = 1 - ease(0.15, 0.72, fall);
    const warmBounce = isRuin ? 0.0 : (working ? 0.32 : 0.78) * lampFade * (1 - 0.52 * soot);
    state.set(soot, fall, workDim, warmBounce);
    dawn.value = ashWash(v);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const m of all) m.dispose();
    texture.dispose();
  };

  return { texture, joinery, gilt, bronze, stucco, all, state, dawn, apply, dispose };
}

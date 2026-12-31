import * as T from 'three';
import type { UsherSignPlace } from './spec';

export interface UsherMaterials {
  readonly boardMat: T.MeshStandardMaterial;
  readonly brassMat: T.MeshStandardMaterial;
  /** x = day [0..1], y = soot [0..1] */
  readonly uState: { value: T.Vector2 };
}

/**
 * Procedural room-space patina, subtle soot deposition (never turns plaques black),
 * and restrained warm gaslight / cool ruin daylight balance without any neon glow.
 */
function patchMaterial(
  mat: T.MeshStandardMaterial,
  place: UsherSignPlace,
  kind: 'board' | 'brass',
  uState: { value: T.Vector2 },
): void {
  const isBoard = kind === 'board';
  const heightNorm = place === 'vestibule' ? 4.45 : 12.0;
  // StairAir already multiplies scene radiance by exp(-soot), so cap local soot lighter on staircase.
  const sootCap = isBoard ? (place === 'staircase' ? '0.22' : '0.36') : (place === 'staircase' ? '0.38' : '0.50');
  const sootBase = place === 'staircase' ? '0.14' : '0.24';

  mat.customProgramCacheKey = () => `usher_signs_${kind}_${place}_v2`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uUsherState = uState;

    shader.vertexShader =
      `varying vec3 vUsherPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvUsherPos = position;`,
      );

    shader.fragmentShader =
      `
      varying vec3 vUsherPos;
      uniform vec2 uUsherState;
      float usHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float usNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(usHash(i), usHash(i + vec2(1.0, 0.0)), f.x),
          mix(usHash(i + vec2(0.0, 1.0)), usHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float usDay = clamp(uUsherState.x, 0.0, 1.0);
          float usSoot = clamp(uUsherState.y, 0.0, 1.0);
          vec2 usXY = vec2(vUsherPos.x + vUsherPos.z * 0.61, vUsherPos.y + vUsherPos.z * 0.37);
          float usGrain = usNoise(usXY * 4.2) * 0.55 + usNoise(usXY * 16.5) * 0.30 + usNoise(usXY * 58.0) * 0.15;
          float usStreak = usNoise(vec2(usXY.x * 9.5, usXY.y * 0.85));

          // Height-weighted soot: upper friezes accumulate more, lower eye-level signs stay legible.
          float usElev = clamp(vUsherPos.y / ${heightNorm.toFixed(2)}, 0.0, 1.0);
          float usCap = ${sootCap};
          float usAsh = clamp(usSoot * (${sootBase} + 0.44 * usElev + 0.30 * usGrain + 0.16 * usStreak), 0.0, usCap);

          // Subtle micro-patina & tarnish variation
          ${
            isBoard
              ? `diffuseColor.rgb *= 0.94 + 0.11 * usGrain;`
              : `diffuseColor.rgb *= 0.88 + 0.22 * usGrain;
                 // Gentle verdigris-bronze warmth variation in recessed crevices
                 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.23, 0.15), (1.0 - usGrain) * 0.16);`
          }

          // Warm evening tone before fire vs restrained cool-neutral daylight in ruins
          vec3 usWarm = vec3(1.03, 0.98, 0.91);
          vec3 usCool = vec3(0.95, 0.98, 1.02);
          diffuseColor.rgb *= mix(usWarm, usCool, usDay);

          // Non-uniform soot film keeping painted lettering clearly readable
          vec3 usSootTint = vec3(0.055, 0.044, 0.038) * (0.65 + 0.55 * usGrain);
          diffuseColor.rgb = mix(diffuseColor.rgb, usSootTint, usAsh);
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          float usRDay = clamp(uUsherState.x, 0.0, 1.0);
          float usRSoot = clamp(uUsherState.y, 0.0, 1.0);
          float usRGrain = usNoise(vec2(vUsherPos.x + vUsherPos.z * 0.61, vUsherPos.y) * 14.0);
          ${
            isBoard
              ? `roughnessFactor = clamp(roughnessFactor + 0.08 * (usRGrain - 0.5) + 0.34 * usRSoot, 0.22, 0.95);`
              : `roughnessFactor = clamp(roughnessFactor + 0.14 * (usRGrain - 0.5) + 0.42 * usRSoot - 0.04 * (1.0 - usRDay), 0.18, 0.92);`
          }
          `,
        );
  };
}

export function createUsherMaterials(
  place: UsherSignPlace,
  atlasTexture: T.DataTexture,
): UsherMaterials {
  const uState = { value: new T.Vector2(0, 0) };

  const boardMat = new T.MeshStandardMaterial({
    name: `usher_board_mat_${place}`,
    map: atlasTexture,
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.05,
    side: T.FrontSide,
  });

  const brassMat = new T.MeshStandardMaterial({
    name: `usher_brass_mat_${place}`,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.58,
    side: T.FrontSide,
  });

  patchMaterial(boardMat, place, 'board', uState);
  patchMaterial(brassMat, place, 'brass', uState);

  return { boardMat, brassMat, uState };
}

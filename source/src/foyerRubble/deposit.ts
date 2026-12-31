/** Procedural 3D object-space matte soot/ash & lime-plaster dust shader for A35.
 *  - ZERO `gl_FragCoord`, ZERO texture lookups, ZERO inverted `smoothstep`.
 *  - Softly seats fallen `slab_0..3` onto the parquet with:
 *      1) matte dark ash/contact shadow hugging slab bases (breaking clean parquet gloss)
 *      2) granular chalky lime-plaster dust drift fading organically outward.
 *  - Keeps bust pedestal (`-7.80, -1.99`) and mesh borders completely clear. */
import { Color, ShaderMaterial } from 'three';

export const DEPOSIT_VS = `
  varying vec3 vLocal;
  varying vec3 vWorld;
  void main() {
    vLocal = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const DEPOSIT_FS = `
  uniform float uCollapse;
  uniform float uSoot;
  uniform float uPlasterDust;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec3 vLocal;
  varying vec3 vWorld;

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float grain(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float sdBox2D(vec2 p, vec2 c, vec2 b) {
    vec2 d = abs(p - c) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }

  void main() {
    vec2 xz = vLocal.xz;

    // Exact landed slab AABBs matching src/foyerRubble/geometry.ts LANDED_SLABS
    float d0 = sdBox2D(xz, vec2(-6.620, -0.226), vec2(1.186, 1.549));
    float d1 = sdBox2D(xz, vec2(-4.020,  0.306), vec2(1.186, 1.722));
    float d2 = sdBox2D(xz, vec2(-1.420, -0.218), vec2(1.186, 1.777));
    float d3 = sdBox2D(xz, vec2( 1.180,  0.258), vec2(1.186, 1.433));
    float dSlab = min(min(d0, d1), min(d2, d3));

    // Multi-scale object-space noise + subtle radial impact streaks
    float nCoarse = grain(xz * 1.45 + vec2(3.1, -1.7));
    float nMid = grain(xz * 5.2 + vec2(-2.4, 4.3));
    float nFine = grain(xz * 18.0 + vec2(7.7, -5.2));
    float grit = hash21(floor(xz * 96.0));
    float streak = grain(vec2(xz.x * 2.1, xz.y * 6.5) + nCoarse * 1.1);

    float warp = (nCoarse - 0.5) * 0.42 + (nMid - 0.5) * 0.16;
    float dEff = dSlab + warp;

    // Soft keep-out around the bust pedestal (-7.80, -1.99)
    float dBust = sdBox2D(xz, vec2(-7.80, -1.99), vec2(0.46, 0.43));
    float bustMask = smoothstep(0.0, 0.28, dBust);

    // Smooth border fade keeping golden parquet inlay border (|z| ~ 2.51) clean
    float edgeX = smoothstep(-9.15, -8.35, xz.x) * (1.0 - smoothstep(2.85, 3.55, xz.x));
    float edgeZ = smoothstep(-2.40, -1.92, xz.y) * (1.0 - smoothstep(1.88, 2.34, xz.y));
    float gate = edgeX * edgeZ * bustMask * smoothstep(0.91, 0.99, uCollapse);

    // Pass 2: tighter, crisper matte contact shadow & ash ring hugging slab bases
    float contactBand = 1.0 - smoothstep(-0.04, 0.34 + 0.16 * nCoarse, dEff);
    float sootScale = mix(0.45, 1.0, clamp(uSoot, 0.0, 1.0));
    float ashAlpha = contactBand * (0.58 + 0.24 * nMid + 0.12 * streak) * sootScale;

    // Pass 2: tighter, patchier dry lime-plaster powder drift (keeps warm parquet visible!)
    float dustSpread = 1.0 - smoothstep(0.0, 0.72 + 0.38 * nCoarse, dEff);
    float dustInner = smoothstep(-0.14, 0.10, dSlab);
    float patchNoise = smoothstep(0.38, 0.88, 0.42 * nCoarse + 0.36 * nMid + 0.22 * nFine);
    float speck = smoothstep(0.72, 0.99, grit) * 0.28;
    float dustAlpha = dustSpread * dustInner * (patchNoise * 0.54 + speck) * uPlasterDust;

    // Darker cool-char soot + subtler warm-ash lime plaster dust (linear RGB)
    vec3 ashCol = vec3(0.018, 0.016, 0.015) * (0.72 + 0.42 * nFine);
    vec3 dustCol = vec3(0.33, 0.30, 0.255) * (0.78 + 0.34 * nFine + 0.10 * nMid);

    float totalAlpha = clamp(ashAlpha + dustAlpha - ashAlpha * dustAlpha * 0.42, 0.0, 0.86) * gate;
    if (totalAlpha < 0.008) discard;

    float dustWeight = clamp(dustAlpha / max(0.001, ashAlpha * 0.95 + dustAlpha), 0.0, 1.0);
    vec3 col = mix(ashCol, dustCol, dustWeight);

    // Match GalleryStage morning FogExp2
    float dist = length(vWorld - cameraPosition);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, totalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface GlslAuditResult {
  hasFragCoord: boolean;
  textureSamples: number;
  invertedSmoothsteps: number;
}

export function auditDepositGlsl(glsl: string): GlslAuditResult {
  const hasFragCoord = /\bgl_FragCoord\b/.test(glsl);
  const texMatches = glsl.match(/\b(texture2D|texture|texelFetch)\s*\(/g);
  let invertedSmoothsteps = 0;
  const ssRe = /smoothstep\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = ssRe.exec(glsl)) !== null) {
    if (Number(m[1]) >= Number(m[2])) invertedSmoothsteps++;
  }
  return {
    hasFragCoord,
    textureSamples: texMatches ? texMatches.length : 0,
    invertedSmoothsteps,
  };
}

export function createDepositMaterial(options?: { plasterDust?: number }): ShaderMaterial {
  const plasterDust = options?.plasterDust ?? 0.44;
  // Matches GalleryStage morning fog: Color(0x665352).lerp(Color(0xd5e6fa), 0.54)
  const fogColor = new Color(0x665352).lerp(new Color(0xd5e6fa), 0.54);
  const mat = new ShaderMaterial({
    name: 'foyer_rubble_deposit_mat',
    vertexShader: DEPOSIT_VS,
    fragmentShader: DEPOSIT_FS,
    uniforms: {
      uCollapse: { value: 0 },
      uSoot: { value: 0 },
      uPlasterDust: { value: plasterDust },
      uFogColor: { value: fogColor },
      uFogDensity: { value: 0.009 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  return mat;
}

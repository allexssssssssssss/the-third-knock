/** A23 — Procedural 3D bench-fire ShaderMaterial (`src/benchfire/shader.ts`).
 *  - Full-contour planar seating: base ring (`h = 0`) uses true 3D surface axes (`aTanX`, `aTanZ`)
 *    clamped to per-instance `aSole` so zero base corners overhang narrow crest rails or tilted boards.
 *  - Smooth buoyancy transition from surface normal `nSurf = cross(aTanZ, aTanX)` to world `+Y`
 *    and from `aSole` to organic `plumeWidth` above the root.
 *  - Consistent auditorium draft toward `+Z` (rear hall, away from proscenium stage fire at `z = -3.8`).
 *  - Exported visibility thresholds (`R_FADE_LO`, `R_FADE_HI`, `ALPHA_CUTOFF`, `alphaUpperBound`)
 *    shared with CPU pre-upload culling so zero invisible instances reach the GPU. */
import { DoubleSide, NormalBlending, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';

export const R_EPSILON = 0.0005;
export const R_FADE_LO = 0.002;
export const R_FADE_HI = 0.10;
export const ALPHA_CUTOFF = 0.03;

function smoothstepJS(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Exact analytical upper bound of fragment alpha for a given effective `R`. */
export function alphaUpperBound(effR: number): number {
  if (!Number.isFinite(effR) || effR <= R_EPSILON) return 0;
  return Math.min(0.92, smoothstepJS(R_FADE_LO, R_FADE_HI, Math.min(1, effR)));
}

const vertexShader = /* glsl */ `
  attribute float aHeight;
  attribute float aLobe;
  attribute vec4 aRim;
  attribute vec3 aRoot;
  attribute vec3 aTanX;
  attribute vec3 aTanZ;
  attribute vec2 aSole;
  attribute vec4 aParams; // x = burnR, y = heightScale, z = widthScale, w = seed

  varying float vH;
  varying float vR;
  varying float vSeed;
  varying float vLobe;
  varying vec2 vCut;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  uniform float uTime;

  #include <fog_pars_vertex>

  void main() {
    float burnR = clamp(aParams.x, 0.0, 1.0);
    float hScale = aParams.y;
    float wScale = aParams.z;
    float seed = aParams.w;

    // True 3D orthogonal surface basis (aTanX along bench length, aTanZ pointing +Z toward rear hall)
    vec3 tX = normalize(aTanX + vec3(1e-6, 0.0, 0.0));
    vec3 tZ = normalize(aTanZ - tX * dot(aTanZ, tX) + vec3(0.0, 0.0, 1e-6));
    vec3 nSurf = normalize(cross(tZ, tX));
    if (nSurf.y < 0.0) nSurf = -nSurf;

    float h = clamp(aHeight, 0.0, 1.0);
    float flipX = seed > 0.5 ? -1.0 : 1.0;

    // Asymmetric per-lobe height scaling breaks repetitive "identical candle" silhouettes
    float lobeH = aLobe > 0.75
      ? mix(0.55, 1.18, fract(seed * 7.31))
      : (aLobe > 0.25 ? mix(0.68, 1.14, fract(seed * 5.17)) : 1.0);

    float hFactor = hScale * lobeH * (0.28 + 0.72 * pow(burnR, 0.70));
    float wFactor = wScale * (0.48 + 0.52 * sqrt(burnR));

    // At h = 0, footprint matches exact clamped aSole so base vertices sit inside rail/plank/cushion.
    // Above the root, cross-section widens smoothly to slender flame widths proportional to height.
    float flare = smoothstep(0.0, 0.344, h);
    float maxPlumeByH = max(aSole.x, hFactor * (.53 + .22 * fract(seed * 3.19)));
    float plumeWX = min(maxPlumeByH, wFactor * mix(.78, 1.23, fract(seed * 3.73)));
    float plumeWZ = min(max(aSole.y, hFactor * 0.30), wFactor * mix(0.40, 0.68, fract(seed * 11.13)));
    float effWX = mix(aSole.x, max(aSole.x, plumeWX), flare);
    float effWZ = mix(aSole.y, max(aSole.y, plumeWZ), flare);

    // The contact plane follows the local bevel. Even on its steepest
    // side, hot gas rises mainly upwards rather than leaving sideways.
    float riseMix = .74 + .26 * smoothstep(0.0, 0.22, h);
    vec3 riseDir = normalize(mix(nSurf, vec3(0.0, 1.0, 0.0), riseMix));

    // Scale curl, lean, and +Z rear-hall draft proportionally to flame height so short tongues
    // stay upright ember licks instead of flattening horizontally like origami wedges.
    float bend = smoothstep(0.0, 0.16, h) * h * h;
    float swayScale = hFactor * bend;
    float ph = seed * 37.7 + aLobe * 5.1;
    float t = uTime * (2.6 + 1.4 * seed);
    float puff = sin(1.25*uTime - aRoot.z*0.74 + aRoot.x*.48);
    float skewX = ((seed - 0.5)*.44 + .26*puff) * swayScale;
    float flutterX = (sin(t + ph) * 0.14 + sin(t * 1.93 - ph * 0.7) * 0.06) * swayScale * (0.65 + 0.65 * burnR) + skewX;
    float flutterZ = (cos(t * 1.31 + ph * 1.1) * 0.09 + 0.16 * (0.55 + 0.45 * burnR)) * swayScale;
    vec3 draft = vec3(0.08 * swayScale * (seed - 0.5), 0.0, 0.26 * swayScale * (0.55 + 0.45 * burnR));

    vec3 localOffset =
      tX * (position.x * flipX * effWX + flutterX) +
      riseDir * (position.y * hFactor) +
      tZ * (position.z * effWZ + flutterZ);

    vec3 worldPos = aRoot + localOffset + draft;

    vec3 nLocal = normalize(
      tX * (normal.x * flipX / max(effWX, 1e-4)) +
      riseDir * (normal.y / max(hFactor, 1e-4)) +
      tZ * (normal.z / max(effWZ, 1e-4))
    );

    // Signed position between the two silhouette vertices of each ring.
    // A tip has zero width. Fade it along the same arc as the last ring.
    vec3 side = vec3(cameraPosition.z-aRoot.z, 0.0, aRoot.x-cameraPosition.x);
    vec2 across = vec2(dot(side,tX)*flipX*effWX, dot(side,tZ)*effWZ);
    float x0 = dot(across,position.xz);
    float x1 = dot(across,aRim.xy);
    float x2 = dot(across,aRim.zw);
    float lo = min(x0,min(x1,x2));
    float span = max(x0,max(x1,x2))-lo;
    vCut = vec2(2.0*(x0-lo)-span,span);

    vH = h;
    vR = burnR;
    vSeed = seed;
    vLobe = aLobe;
    vWorldPos = worldPos;
    vWorldNormal = nLocal;

    vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  varying float vH;
  varying float vR;
  varying float vSeed;
  varying float vLobe;
  varying vec2 vCut;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  uniform float uTime;

  #include <fog_pars_fragment>

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
  }

  float fbm(vec3 p) {
    float v = 0.62 * vnoise(p);
    v += 0.38 * vnoise(p * 2.13 + vec3(7.1, 3.3, 1.9));
    return v;
  }

  void main() {
    float burnR = clamp(vR, 0.0, 1.0);
    if (burnR <= ${R_EPSILON}) discard;

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vWorldNormal), V));
    // Soft volumetric Fresnel edge falloff eliminates hard triangle silhouettes
    float rim = pow(max(ndv, 0.0), 1.65);

    // Rising wisps are shorter and narrower on the lee lobe. A single
    // advected field erodes individual fingers without changing the root.
    float vein = fract(vSeed * 12.27);
    vec3 flowP = vWorldPos * vec3(12.0, 8.0, 11.2)
      + vec3(vSeed * 19.3, -uTime * (3.5 + 2.7 * vSeed), vSeed * 11.7);
    float n = fbm(flowP);
    float nFine = vnoise(flowP * 2.4 + vec3(0.0, -uTime * 2.6, 4.7));

    // Soft organic root emergence, vigorous dancing upper erosion, smooth cooling dissolution
    float activeMask = smoothstep(${R_FADE_LO}, ${R_FADE_HI}, burnR);
    float curl = (n - 0.47) * .95 + (nFine - .5) * .43;
    float tipFade = 1.0 - smoothstep(0.22 + 0.21 * burnR, 0.89 + 0.11 * vein,
      vH + curl * vH + vLobe * 0.26 * vein);
    float baseReveal = smoothstep(0.0, 0.18, vH + (nFine - 0.45) * 0.10);
    float erode = smoothstep(0.37 - 0.18 * burnR, 0.80, n * 0.68 + nFine * 0.42 + (1.0 - vH) * 0.39);
    float crossCut = vCut.x / max(0.0001,vCut.y);
    float flutter = (0.36 + 0.63 * vH) * (nFine - 0.5) + .31*(n-.5);
    float lip = 1.0 - smoothstep(0.33,1.02, abs(crossCut + flutter) + 0.16 * vH);
    float veinMask=smoothstep(.115,.45,.4*n+.6*nFine+.28*(1.-vH));
    float edgeSoft = lip * (.29 + .71 * smoothstep(.06, .62, rim)) * veinMask;
    float alpha = clamp(tipFade * erode * edgeSoft * (0.19 + 0.81 * baseReveal) * activeMask, 0.0, 0.92);

    if (alpha < ${ALPHA_CUTOFF}) discard;

    // Color ramp: deep charred wood chasm at root -> rich ember crimson -> glowing orange -> warm amber core
    // Capped below white blowout so overlapping curved rows read volumetrically.
    float heat = clamp(
      (1.0 - vH * 0.82) * (0.24 + 0.38 * lip + 0.54 * rim) * (0.50 + 0.65 * n) * (0.38 + 0.44 * burnR + 0.18 * vein),
      0.0,
      1.0
    );
    float charCore = (1.0 - smoothstep(0.0, 0.28, vH)) * (0.62 + 0.38 * (1.0 - nFine));

    vec3 cChar    = vec3(0.24, 0.024, 0.003);
    vec3 cCrimson = vec3(0.55, 0.042, 0.004);
    vec3 cOrange  = vec3(1.61, 0.318, 0.027);
    vec3 cGold    = vec3(3.12, 1.35,  0.27);

    vec3 col = mix(cCrimson, cOrange, smoothstep(0.16, 0.52, heat));
    col = mix(col, cGold, smoothstep(0.56, 0.94, heat));
    col = mix(col, cChar, charCore * .53);
    col *= mix(0.58, 1.0, smoothstep(0.07, 0.39, burnR));

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function createBenchFireMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'bench_local_fire_mat',
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      { uTime: { value: 0 } },
    ]),
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: NormalBlending,
    depthWrite: false,
    depthTest: true,
    side: DoubleSide,
    fog: true,
  });
}

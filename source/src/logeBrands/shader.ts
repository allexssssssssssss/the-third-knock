/**
 * P37 · WebGL2-совместимый процедурный ShaderMaterial для падающих обугленных щепок.
 *
 * Особенности:
 *   - Тёмная угольная корка с вариацией по граням и отблеском ближайшего пожара при кувырке.
 *   - Короткое оранжевое ребро на обломанном торце скола (`aEdge`), сжимающееся и темнеющее по возрасту.
 *   - Холодный пепельно-дымный хвост (`kind = 1`) и мелкая восходящая конвективная пыль (`kind = 2`).
 *   - Без внешних текстур, без точечных ламп, без полноэкранных эффектов.
 *   - Учитывает туман (`fog_fragment`) и тональную компрессию (`tonemapping_fragment` + `colorspace_fragment`).
 */
import { FrontSide, NormalBlending, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';

const vertexShader = /* glsl */ `
  attribute float aEdge;
  attribute float aFacet;
  attribute vec3 aPos;
  attribute vec4 aQuat;
  attribute vec3 aScale;
  attribute vec4 aState; // x = heat, y = alpha, z = ageNorm, w = seed
  attribute vec2 aMeta;  // x = kind (0 brand, 1 tail, 2 dust), y = fireLight

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying float vEdge;
  varying float vFacet;
  varying float vHeat;
  varying float vAlpha;
  varying float vAge;
  varying float vSeed;
  varying float vKind;
  varying float vFireLight;

  #include <fog_pars_vertex>

  vec3 qrot(vec4 q, vec3 v) {
    vec3 t = 2.0 * cross(q.xyz, v);
    return v + q.w * t + cross(q.xyz, t);
  }

  void main() {
    vec3 safeScale = max(aScale, vec3(0.0001));
    vec3 scaled = position * safeScale;
    vec3 worldPos = aPos + qrot(aQuat, scaled);
    vec3 worldNormal = normalize(qrot(aQuat, normalize(normal / safeScale)));

    vWorldPos = worldPos;
    vWorldNormal = worldNormal;
    vLocalPos = position;
    vEdge = aEdge;
    vFacet = aFacet;
    vHeat = clamp(aState.x, 0.0, 1.0);
    vAlpha = clamp(aState.y, 0.0, 1.0);
    vAge = clamp(aState.z, 0.0, 1.0);
    vSeed = aState.w;
    vKind = aMeta.x;
    vFireLight = clamp(aMeta.y, 0.0, 1.0);

    vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying float vEdge;
  varying float vFacet;
  varying float vHeat;
  varying float vAlpha;
  varying float vAge;
  varying float vSeed;
  varying float vKind;
  varying float vFireLight;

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
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  void main() {
    if (vAlpha < 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    if (vKind < 0.5) {
      // --- 0. Обугленная вращающаяся щепка ---
      float grain = vnoise(vLocalPos * vec3(15.0, 26.0, 18.0) + vSeed * 19.7);
      float pores = vnoise(vLocalPos * vec3(34.0, 42.0, 32.0) + vSeed * 7.3);

      // Контрастная тёмная матовая корка с отличимой огранкой по каждой грани при кувырке.
      float facetTone = 0.65 + 0.60 * vFacet;
      vec3 crust = vec3(0.018, 0.013, 0.011) * facetTone * (0.68 + 0.52 * grain);
      // Редкий пепельный налёт по порам и рёбрам.
      float ash = smoothstep(0.68, 0.94, pores) * (0.35 + 0.45 * vAge);
      crust = mix(crust, vec3(0.09, 0.075, 0.068), ash * 0.40);

      // Отблеск света пожара от ближайшего борта лож — грань вспыхивает и снова уходит в тень.
      float bankSign = vWorldPos.x >= 0.0 ? 1.0 : -1.0;
      vec3 Lfire = normalize(vec3(bankSign * 0.92, 0.34, -0.16));
      float ndl = max(dot(N, Lfire), 0.0);
      vec3 fireBounce = vec3(0.42, 0.14, 0.028) * ndl * (0.40 + 0.60 * vFacet) * vFireLight;

      // Лёгкий контровой силуэт, чтобы тёмная корка отделялась от дыма.
      float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
      vec3 rimLight = vec3(0.11, 0.055, 0.032) * rim * vFireLight;

      // Чёткое короткое оранжевое ребро на обломанном торце скола; сжимается по возрасту щепки.
      float shrink = 0.16 + 0.44 * vAge;
      float edgeMask = smoothstep(shrink, 0.78, vEdge + 0.22 * (grain - 0.46));
      // Еле тлеющая трещина вдоль кромки плеча скола только пока щепка свежая.
      float fissure = smoothstep(0.44, 0.84, vEdge) * smoothstep(0.50, 0.78, pores) * (1.0 - vAge);
      float glowMask = clamp(edgeMask + fissure * 0.55, 0.0, 1.0);
      float edgeHeat = vHeat * glowMask;

      vec3 cDeep = vec3(0.85, 0.08, 0.006);
      vec3 cOrange = vec3(3.15, 0.58, 0.035);
      vec3 cAmber = vec3(5.20, 1.48, 0.20);
      vec3 ember = mix(cDeep, cOrange, smoothstep(0.10, 0.48, edgeHeat));
      ember = mix(ember, cAmber, smoothstep(0.52, 0.92, edgeHeat));
      ember *= smoothstep(0.02, 0.18, edgeHeat);

      vec3 col = crust + fireBounce + rimLight + ember;
      float alpha = clamp(0.98 * vAlpha, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    } else if (vKind < 1.5) {
      // --- 1. Холодный пепельный хвост позади падающей щепки ---
      float along = smoothstep(-0.5, 0.42, vLocalPos.x) * (1.0 - smoothstep(0.42, 0.5, vLocalPos.x));
      float across = 1.0 - smoothstep(0.16, 0.5, abs(vLocalPos.z));
      float shape = along * across;
      if (shape < 0.03) discard;
      vec3 ashCol = mix(vec3(0.055, 0.045, 0.042), vec3(0.85, 0.14, 0.018), vHeat * 0.45);
      float alpha = clamp(0.48 * shape * vAlpha, 0.0, 1.0);
      gl_FragColor = vec4(ashCol, alpha);
    } else {
      // --- 2. Мелкая восходящая конвективная пыль ---
      float rim = 1.0 - smoothstep(0.15, 0.52, length(vLocalPos.xz));
      float alpha = clamp(0.82 * rim * vAlpha, 0.0, 1.0);
      if (alpha < 0.02) discard;
      vec3 dustCol = mix(vec3(0.95, 0.18, 0.025), vec3(2.90, 0.85, 0.11), vHeat);
      gl_FragColor = vec4(dustCol * (0.48 + 0.52 * vHeat), alpha);
    }

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function createLogeBrandsMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'loge_brands_mat',
    uniforms: UniformsUtils.merge([UniformsLib.fog]),
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: NormalBlending,
    depthWrite: false,
    depthTest: true,
    side: FrontSide,
    fog: true,
  });
}

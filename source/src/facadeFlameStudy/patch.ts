/** Isolated portable fragment patch for the five foyer facade volumes
 *  (`0, 1, 6, 7, 8`) inside `StreetStage` (`rue_le_peletier`).
 *
 *  - Zero extra `texture()`, `texelFetch()`, `n3()`, or `boil()` calls.
 *  - Zero `pow()` calls, zero screen-space randomness, zero history buffers.
 *  - Strictly preserves `FIRE_STEPS` (19 High / 9 Low), `uniforms`, bounds,
 *    power signals, time, map, water, smoke, and color/tonemapping ramp.
 *  - Leaves `ROOF_DRAFT` (indices 2, 3, 4, 5, 9), auditorium `BOX_FRONT`,
 *    interior `GalleryStage`, draperies, and all other scenes untouched.
 *
 *  NOTE: The flame silhouette is an illustrative lighting study only and
 *  is NOT presented as a documented historical fact. */

export type FacadeFlameRole = 'cornice' | 'arch';
export type FacadeSideBias = -1 | 0 | 1;

export interface FacadeVolumeSpec {
  readonly index: 0 | 1 | 6 | 7 | 8;
  readonly role: FacadeFlameRole;
  readonly bias: FacadeSideBias;
  readonly label: string;
}

export const FACADE_FOYER_INDICES = [0, 1, 6, 7, 8] as const;

export const FACADE_VOLUME_SPECS: readonly FacadeVolumeSpec[] = [
  { index: 0, role: 'cornice', bias: -1, label: 'foyer-cornice-left' },
  { index: 1, role: 'cornice', bias: 1, label: 'foyer-cornice-right' },
  { index: 6, role: 'arch', bias: -1, label: 'foyer-arch-left' },
  { index: 7, role: 'arch', bias: 0, label: 'foyer-arch-center' },
  { index: 8, role: 'arch', bias: 1, label: 'foyer-arch-right' },
] as const;

/** Verbatim `#else` block in `src/director/fire.ts` (lines 123–126). */
export const FACADE_ORIGINAL_ANCHOR = [
  '     float spread=.092+1.15*breadth+.27*h+.24*(v-.42);',
  '     float source=1.-smoothstep(.5*spread,spread,r);',
  '     float base=clamp(1.-r/(.145+1.18*breadth),0.,1.);',
  '     float energy=(base*.40+.48+1.38*(v-.49)+.7*(f-.5)-h*1.03)*source;',
].join('\n');

const fmtGlslFloat = (n: FacadeSideBias): string =>
  n < 0 ? '-1.' : n > 0 ? '1.' : '0.';

/** Builds the GLSL replacement for a specific foyer volume using compile-time
 *  role and side bias constants. Reuses only variables already computed in
 *  `src/director/fire.ts`'s raymarch loop (`v, f, bay, gutter, w, xz, height,
 *  h, sec, level, breadth, intensity`). */
export function buildFacadeFlameGlsl(
  role: FacadeFlameRole,
  bias: FacadeSideBias,
): string {
  const biasLit = fmtGlslFloat(bias);
  if (role === 'cornice') {
    return [
      `     const float FACADE_BIAS=${biasLit};`,
      '     float windK=.22*h+.68*h*h;',
      '     float xBiasBase=-.18*FACADE_BIAS*(1.-.35*h);',
      '     float zFrontBase=.24+.22*max(0.,FACADE_BIAS);',
      '     vec2 cOff=vec2(xz.x-xBiasBase,xz.y-zFrontBase)+vec2(.47,-.12)*windK;',
      '     cOff+=vec2(.38,.28)*(vec2(v,f)-.5)*(.55+.55*h);',
      '     float xSquash=.54+.52*h;',
      '     float zSquash=1.18+.50*h;',
      '     float waver=.18*sin(w.z*.82+bay*4.1-sec*.68+FACADE_BIAS*1.9)+.20*(bay-.5);',
      '     float slotMask=1.-smoothstep(.32,.99,length(vec2((cOff.x+waver)*xSquash,cOff.y*zSquash)));',
      '     float chA=.5+.5*sin(w.x*1.37+.65*w.z+bay*5.2+v*2.45-sec*1.05+FACADE_BIAS*1.4);',
      '     float chB=.5+.5*sin(w.x*2.63-.91*w.z+gutter*3.8+f*2.18+sec*.72);',
      '     float ch=.60*chA+.40*chB;',
      '     float slotJet=slotMask*(.30+.70*ch);',
      '     float breakField=.52*v+.40*f+.28*(ch-.48)+.12*(bay-.5);',
      '     float breakLo=.22+.24*smoothstep(.10,.82,h);',
      '     float airGaps=mix(1.,smoothstep(breakLo,breakLo+.30,breakField),smoothstep(.08,.52,h));',
      '     float energy=(.28+.50*slotJet+.10*(bay-.5)+1.20*(v-.50)+.62*(f-.50)-h*(.94-.18*ch));',
      '     energy*=smoothstep(.02,.38,slotJet)*(.80+.22*ch)*airGaps;',
    ].join('\n');
  }

  return [
    `     const float FACADE_BIAS=${biasLit};`,
    '     float leanX=.34*h*(.5+.5*h)+.10*FACADE_BIAS*(1.-.6*h);',
    '     float curlZ=mix(-.18+.05*FACADE_BIAS,.28,smoothstep(.20,.86,h));',
    '     vec2 aOff=vec2(xz.x+leanX,xz.y-curlZ);',
    '     aOff+=vec2(.34,.24)*(vec2(v,f)-.5)*(.55+.55*h);',
    '     float aWaver=.16*sin(w.y*1.15+bay*4.7+FACADE_BIAS*2.1-sec*.95)+.14*FACADE_BIAS;',
    '     float archShape=1.-smoothstep(.30,.98,length(vec2((aOff.x+aWaver)*(.78+.42*h),aOff.y*(1.22+.36*h))));',
    '     float archChA=.5+.5*sin(w.x*2.15+w.y*.92+bay*4.9+v*2.2-sec*1.25+FACADE_BIAS*1.7);',
    '     float archChB=.5+.5*sin(w.x*3.45-w.y*1.31+gutter*3.6+f*2.1);',
    '     float archCh=.58*archChA+.42*archChB;',
    '     float archJet=archShape*(.36+.64*archCh);',
    '     float frontCut=1.-smoothstep(.46+.32*smoothstep(.24,.82,h),.86+.22*smoothstep(.24,.82,h),xz.y+.18*(v-.5));',
    '     float aGapField=.52*v+.38*f+.26*(archCh-.48)+.14*(bay-.5);',
    '     float aGapLo=.18+.24*smoothstep(.10,.84,h);',
    '     float aGaps=mix(1.,smoothstep(aGapLo,aGapLo+.28,aGapField),smoothstep(.08,.50,h));',
    '     float energy=(.30+.48*archJet+.10*(bay-.5)+1.18*(v-.50)+.60*(f-.50)-h*(.92-.16*archCh));',
    '     energy*=smoothstep(.02,.36,archJet)*(.82+.20*archCh)*frontCut*aGaps;',
  ].join('\n');
}

export const FACADE_INTEGRATION_GUIDE = `
// Illustrative lighting study ONLY (flame shape is NOT a historical fact).
// Compile-time opt-in for StreetStage foyer facade volumes [0, 1, 6, 7, 8].
// ROOF_DRAFT (2, 3, 4, 5, 9), BOX_FRONT, GalleryStage, uniforms, and FIRE_STEPS stay unchanged.
//
// 1) In src/director/fire.ts:
//    - Extend FlameBand with optional 9th/10th entries (or small enum):
//        facadeMode?: 'cornice' | 'arch', facadeBias?: -1 | 0 | 1
//    - Compile the replacement branch into the shader via defines/template
//      (using buildFacadeFlameGlsl(facadeMode, facadeBias ?? 0) in place of
//      FACADE_ORIGINAL_ANCHOR when !roofDraft && !sideFire && facadeMode).
//    - Keep #else verbatim for every other Fire volume.
//
// 2) In src/director/streetStage.ts (bands construction):
//    - Index 0: [...pos0, 3.72*w, 4.4*w, 2.8*w, false, false, 'cornice', -1]
//    - Index 1: [...pos1, 3.72*w, 4.4*w, 2.8*w, false, false, 'cornice',  1]
//    - Index 6: [-5.2, 7.44,  .03, 3.38, 6.07, 2.1, false, false, 'arch', -1]
//    - Index 7: [   0, 7.47, -.27, 3.61, 7.71, 2.5, false, false, 'arch',  0]
//    - Index 8: [ 5.2, 7.44,  .01, 3.61, 6.60, 2.4, false, false, 'arch',  1]
//    - Leave indices 2, 3, 4, 5, 9 (ROOF_DRAFT) completely unchanged.
`.trim();

export function isFacadeFlamePatched(fragmentShader: string): boolean {
  return (
    fragmentShader.includes('const float FACADE_BIAS=') &&
    (fragmentShader.includes('float slotJet=') ||
      fragmentShader.includes('float archJet='))
  );
}

/** Exact single-occurrence replacement of `FACADE_ORIGINAL_ANCHOR`.
 *  Throws loudly if missing or duplicated. */
export function patchFacadeFlameShader(
  fragmentShader: string,
  role: FacadeFlameRole,
  bias: FacadeSideBias,
): string {
  const first = fragmentShader.indexOf(FACADE_ORIGINAL_ANCHOR);
  if (first === -1) {
    throw new Error(
      'patchFacadeFlameShader: original #else anchor not found in fragmentShader',
    );
  }
  if (fragmentShader.indexOf(FACADE_ORIGINAL_ANCHOR, first + 1) !== -1) {
    throw new Error(
      'patchFacadeFlameShader: ambiguous #else anchor (found more than once)',
    );
  }
  const replacement = buildFacadeFlameGlsl(role, bias);
  return (
    fragmentShader.slice(0, first) +
    replacement +
    fragmentShader.slice(first + FACADE_ORIGINAL_ANCHOR.length)
  );
}

/** Counts texture lookup calls inside a GLSL snippet (ignores comments). */
export function countTextureSamples(glsl: string): {
  tex3d: number;
  texelFetch: number;
} {
  const stripped = glsl
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const tex3d = (stripped.match(/\b(texture|n3|boil)\s*\(/g) ?? []).length;
  const texelFetch = (stripped.match(/\btexelFetch\s*\(/g) ?? []).length;
  return { tex3d, texelFetch };
}

export interface GlslSafetyAudit {
  tex3d: number;
  texelFetch: number;
  powCalls: number;
  screenRandomCalls: number;
  invertedSmoothsteps: number;
  smoothstepCalls: number;
}

/** Audits a GLSL snippet against A34 constraints:
 *  zero extra texture samples, zero `pow()`, zero screen-space randomness,
 *  and no inverted literal `smoothstep(a, b, x)` where `a >= b`. */
export function auditFacadeGlslSafety(glsl: string): GlslSafetyAudit {
  const stripped = glsl
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const { tex3d, texelFetch } = countTextureSamples(stripped);
  const powCalls = (stripped.match(/\bpow\s*\(/g) ?? []).length;
  const screenRandomCalls = (
    stripped.match(/\b(gl_FragCoord|rnd)\b/g) ?? []
  ).length;

  let smoothstepCalls = 0;
  let invertedSmoothsteps = 0;
  const ssRe = /\bsmoothstep\s*\(([^,]+),([^,]+),/g;
  let m: RegExpExecArray | null;
  while ((m = ssRe.exec(stripped)) !== null) {
    smoothstepCalls++;
    const aStr = m[1].trim();
    const bStr = m[2].trim();
    const numRe = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
    if (numRe.test(aStr) && numRe.test(bStr)) {
      if (Number(aStr) >= Number(bStr)) invertedSmoothsteps++;
    }
  }

  return {
    tex3d,
    texelFetch,
    powCalls,
    screenRandomCalls,
    invertedSmoothsteps,
    smoothstepCalls,
  };
}

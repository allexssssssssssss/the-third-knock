/** Minimal portable fragment patch for the `#ifdef BOX_FRONT` volumetric fire
 *  branch inside `src/director/fire.ts`.
 *  - Zero extra `texture()`, `texelFetch()`, `n3()`, or `boil()` calls.
 *  - Zero changes to `FIRE_STEPS`, `localBay` channels, stage/roof/smoke, or color ramp.
 *  - Reuses only variables already computed in the existing loop. */

export const BOX_FRONT_ORIGINAL_ANCHOR = [
  '     float gust=.48+1.38*extent*max(0.,v-.21);',
  '     float axis=abs(rootGap-.19-.49*h*gust-.48*(v-.5)-.31*(stock-.42));',
  '     float width=(.22+(.67+.29*pitch)*extent)*(.91-.40*h+.23*stock);',
  '     float mantle=1.-smoothstep(.06*width,width,axis);',
  '     float swift=.5+.5*sin(5.31*w.z+1.57*side+7.3*stock+4.8*v-.97*h);',
  '     float tips=.21*swift+.37*stock+.19*pitch+.23*sqrt(max(0.,localBay.a));',
  '     float cling=smoothstep(-.68,-.04,above+.29*(f-.5));',
  '     float envelope=cling*activeFuel*(1.-smoothstep(1.69,2.20,above));',
  '     float energy=(.33+.33*mantle+1.53*(v-.5)+1.07*(f-.5)+',
  '                    1.51*(tips-.52)-.94*h-.09*localBay.b)*mantle*sqrt(envelope);',
  '     intensity*=.64+.10*activeFuel;',
].join('\n');

export const BOX_FRONT_REFINED_GLSL = [
  '     float gust=.46+1.34*extent*max(0.,v-.22);',
  '     float rootSeat=.06+.10*(stock-.5)+.04*(grain-.5);',
  '     float axis=abs(rootGap-rootSeat-.52*h*gust-.50*(v-.5)-.24*(f-.5));',
  '     float baseW=.15+(.40+.18*pitch)*extent;',
  '     float width=baseW*(1.-.54*h+.18*stock*(1.-h));',
  '     float mantle=1.-smoothstep(.08*width,width,axis);',
  '     float patchMask=smoothstep(.30,.72,.44*stock+.30*grain+.26*bay+.14*extent);',
  '     float gapField=.54*v+.42*f+.34*(stock-.45)+.18*(gutter-.5)-.10*h;',
  '     float gapLow=.22+.24*smoothstep(.05,.75,h);',
  '     float tongues=smoothstep(gapLow,gapLow+.38,gapField);',
  '     float rootBand=smoothstep(-.22,0.,above+.16*(f-.5))*(1.-smoothstep(.12,.46,above));',
  '     float cling=smoothstep(-.26,-.01,above+.18*(f-.5));',
  '     float envelope=cling*activeFuel*(1.-smoothstep(1.56,2.14,above));',
  '     float tips=.24*grain+.30*stock+.22*pitch+.24*sqrt(max(0.,localBay.a));',
  '     float energy=(.20+.26*rootBand*patchMask+.26*mantle+1.18*(v-.48)+.84*(f-.5)+',
  '                    1.12*(tips-.50)-.96*h-.09*localBay.b)*mantle*mix(.52+.48*patchMask,tongues,smoothstep(.0,.35,h))*sqrt(envelope);',
  '     intensity*=.62+.12*activeFuel;',
].join('\n');

export function isBoxFrontPatched(fragmentShader: string): boolean {
  return fragmentShader.includes('float rootSeat=') && fragmentShader.includes('float patchMask=');
}

/** Exact single-occurrence replacement of `BOX_FRONT_ORIGINAL_ANCHOR`.
 *  Throws loudly if the anchor is missing or appears more than once. */
export function patchBoxFrontShader(fragmentShader: string): string {
  const first = fragmentShader.indexOf(BOX_FRONT_ORIGINAL_ANCHOR);
  if (first === -1) {
    throw new Error('patchBoxFrontShader: original BOX_FRONT anchor not found in fragmentShader');
  }
  if (fragmentShader.indexOf(BOX_FRONT_ORIGINAL_ANCHOR, first + 1) !== -1) {
    throw new Error('patchBoxFrontShader: ambiguous BOX_FRONT anchor (found more than once)');
  }
  return (
    fragmentShader.slice(0, first) +
    BOX_FRONT_REFINED_GLSL +
    fragmentShader.slice(first + BOX_FRONT_ORIGINAL_ANCHOR.length)
  );
}

/** Counts texture lookup calls inside a GLSL snippet (ignores comments). */
export function countTextureSamples(glsl: string): { tex3d: number; texelFetch: number } {
  const stripped = glsl.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tex3d = (stripped.match(/\b(texture|n3|boil)\s*\(/g) ?? []).length;
  const texelFetch = (stripped.match(/\btexelFetch\s*\(/g) ?? []).length;
  return { tex3d, texelFetch };
}

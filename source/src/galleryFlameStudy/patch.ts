/** Isolated portable fragment patch for the `GalleryStage` `#else` volumetric
 *  fire branch inside `src/director/fire.ts`.
 *  - Zero extra `texture()`, `texelFetch()`, `n3()`, or `boil()` calls.
 *  - Zero changes to `FIRE_STEPS`, `uniforms`, stage/hall `BOX_FRONT`, `ROOF_DRAFT`,
 *    or the color ramp / tone-mapping pass.
 *  - Reuses only variables already computed in the existing raymarch loop. */

export const GALLERY_ORIGINAL_ANCHOR = [
  '     float spread=.092+1.15*breadth+.27*h+.24*(v-.42);',
  '     float source=1.-smoothstep(.5*spread,spread,r);',
  '     float base=clamp(1.-r/(.145+1.18*breadth),0.,1.);',
  '     float energy=(base*.40+.48+1.38*(v-.49)+.7*(f-.5)-h*1.03)*source;',
].join('\n');

export const GALLERY_REFINED_GLSL = [
  '     float zDir=lo.z+.5*span.z<0.?-1.:1.;',
  '     float intoRoom=-xz.y*zDir;',
  '     float openSeed=fract(sin(dot(lo.xz,vec2(12.9898,78.233)))*43758.5453);',
  '     float asym=openSeed*2.-1.;',
  '     float highP=smoothstep(.10,.46,level);',
  '     float curlL=(v-.5)*(.62+.34*h)+(f-.5)*.30;',
  '     float curlR=(f-.5)*(.54+.32*h)-(v-.5)*.36;',
  '     float spillEdge=.48+.24*smoothstep(.22,.82,h);',
  '     float floorCut=1.-smoothstep(spillEdge,spillEdge+.32,intoRoom+.20*(v-.5)+.12*(f-.5));',
  '     float backMask=smoothstep(-1.02,-.66,intoRoom+.12*(f-.5));',
  '     float jambSeat=.58-.14*h;',
  '     float leftX=xz.x+(jambSeat-.11*asym)+curlL*.42+.07*sin(h*2.2-sec*1.3+openSeed*6.28);',
  '     float rightX=xz.x-(jambSeat+.09*asym)+curlR*.40-.07*sin(h*2.0-sec*1.6+bay*4.1);',
  '     float tW=.34+.14*(1.-.42*h)+.10*(bay-.5);',
  '     float depthJamb=exp(-pow((intoRoom-.32+.18*(v-.5))/.48,2.));',
  '     float leftTongue=(1.-smoothstep(.10*tW,tW,abs(leftX)))*depthJamb*(.90+.14*asym);',
  '     float rightTongue=(1.-smoothstep(.10*tW,tW,abs(rightX)))*depthJamb*(.90-.14*asym);',
  '     float deepShift=.26*asym+.44*(v-.5)+.22*(f-.5);',
  '     float deepCore=1.-smoothstep(.16,.62+.18*(1.-h),abs(xz.x-deepShift));',
  '     float deepDepth=smoothstep(-.98,-.58,intoRoom)*(1.-smoothstep(.04,.46,intoRoom+.16*(f-.5)));',
  '     float deepBreak=deepCore*deepDepth*(.72+.36*smoothstep(.0,.50,h));',
  '     float draftField=.54*v+.42*f+.26*(bay-.5);',
  '     float winLo=.18+.16*smoothstep(.06,.75,h);',
  '     float windows=mix(1.,smoothstep(winLo,winLo+.34,draftField),mix(.42,.86,highP));',
  '     float centerNotch=mix(1.,smoothstep(.06,.38,abs(xz.x-deepShift*.72)+.22*h),mix(.38,.78,highP)*(1.-deepBreak*.58));',
  '     float mass=max(max(leftTongue,rightTongue),deepBreak*.98);',
  '     float rootLift=smoothstep(-.02,.10,height)*(1.-smoothstep(.08,.40,height));',
  '     float structured=(.30+.34*rootLift+.54*mass+1.36*(v-.48)+.84*(f-.5)-h*.92)*mass*windows*centerNotch;',
  '     float lowGlow=1.-smoothstep(.42,.95,r);',
  '     float glimpse=(.42+.50*lowGlow+1.10*(v-.49)+.60*(f-.5)-h*.86)*lowGlow;',
  '     float energy=mix(glimpse,structured,smoothstep(.03,.11,level))*floorCut*backMask;',
  '     intensity*=mix(1.06,.92,highP);',
].join('\n');

export const GALLERY_INTEGRATION_GUIDE = `
// 1) In src/director/fire.ts:
//    - Add optional 3rd constructor parameter: galleryOpening = false
//    - In defines: ...(galleryOpening ? { GALLERY_OPENING: 1 } : {})
//    - Replace the #else branch (GALLERY_ORIGINAL_ANCHOR) with:
//        #ifdef GALLERY_OPENING
//        ${GALLERY_REFINED_GLSL}
//        #else
//        ${GALLERY_ORIGINAL_ANCHOR}
//        #endif
//
// 2) In src/director/galleryStage.ts:
//    - Pass galleryOpening = true when creating local annex fire:
//        this.fire = new Fire(quality, volumes, true);
//
// Main auditorium Stage.fire and exterior StreetStage.fire remain completely untouched.
`.trim();

export function isGalleryFlamePatched(fragmentShader: string): boolean {
  return (
    fragmentShader.includes('float intoRoom=-xz.y*zDir;') &&
    fragmentShader.includes('float deepBreak=') &&
    fragmentShader.includes('float floorCut=')
  );
}

/** Exact single-occurrence replacement of `GALLERY_ORIGINAL_ANCHOR`.
 *  Throws loudly if the anchor is missing or appears more than once. */
export function patchGalleryFlameShader(fragmentShader: string): string {
  const first = fragmentShader.indexOf(GALLERY_ORIGINAL_ANCHOR);
  if (first === -1) {
    throw new Error('patchGalleryFlameShader: original gallery #else anchor not found in fragmentShader');
  }
  if (fragmentShader.indexOf(GALLERY_ORIGINAL_ANCHOR, first + 1) !== -1) {
    throw new Error('patchGalleryFlameShader: ambiguous gallery #else anchor (found more than once)');
  }
  return (
    fragmentShader.slice(0, first) +
    GALLERY_REFINED_GLSL +
    fragmentShader.slice(first + GALLERY_ORIGINAL_ANCHOR.length)
  );
}

/** Counts texture lookup calls inside a GLSL snippet (ignores comments). */
export function countTextureSamples(glsl: string): { tex3d: number; texelFetch: number } {
  const stripped = glsl.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tex3d = (stripped.match(/\b(texture|n3|boil)\s*\(/g) ?? []).length;
  const texelFetch = (stripped.match(/\btexelFetch\s*\(/g) ?? []).length;
  return { tex3d, texelFetch };
}

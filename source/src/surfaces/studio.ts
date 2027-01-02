import type * as T from 'three';
import {bindScan,reliefGLSL,type Finish} from './scans';

// All mappings are measured on the intact members. Replaying a collapse
// or scrubbing the clock backwards cannot move the grime over the timber.
const pairs:Record<string,readonly [Finish,Finish]>={
 plaster:['balustrade','ruinWall'],gilding:['gilt','scald'],
 mineral:['plaster','ruinWall'],wall:['damask','smokePaint'],velvet:['tuft','scald'],
 walnut:['walnut','scald'],deck:['oak','sootWood'],boards:['oak','sootWood'],
 timber:['oak','scald'],charcoal:['scald','sootWood']
};
export function layeredFinish(m:T.Material,id:string){
 const [a,b]=pairs[id];
 return {finishBase:bindScan(m,a),finishDamage:bindScan(m,b)}
}
export const chalkPrep=reliefGLSL+`
 uniform sampler2D finishBase;
 uniform sampler2D finishDamage;
`;

export const layered=(id:string)=>`
 {
  vec2 at0=wall+vec2(.228*variant,.58*variant);
  vec2 at1=at0*vec2(.368,.332);
  vec2 at2=at0*vec2(.829,1.34);
  float lostS=max(saturate(.75*fall+.62*soot),.56*blister);
  float jointsS=1.;
  float shineS=0.;
  ${id==='plaster'?`
    at2=vec2(.5003*course.x+.123, .005+.239*clamp(course.y,.0,1.)+.25*floor(mod(p.y*.319,4.)));
    jointsS=step(.54,up);
  `:id==='timber'||id==='walnut'||id==='charcoal'?`
    at2=mix(p.xz,vec2(p.x-.67*p.z,p.y),1.-up);
    at2*=vec2(.73,1.21);
    at1=at2*vec2(.58,.57);
  `:id==='boards'||id==='deck'?`
    at2=p.zx*vec2(.36,1.63);
    at1=p.zx*vec2(.297,.367);
  `:id==='velvet'?`
    at2=at0*1.824+uv0*1.368;
    at1=at0*vec2(.719,.46);
  `:id==='gilding'?`
    at2=(at0+uv0)*.852;
  `:id==='wall'?`
    at2=at0*vec2(.76,.67);
  `:''}
  vec3 objColour=texture2D(finishBase,at2).rgb;
  vec3 gone=texture2D(finishDamage,at1).rgb;
  float lumaS=fibreY(objColour),greyS=fibreY(gone);
  float toothS=smoothstep(.04,.57,lumaS);
  float shadeS=clamp(.36+greyS*2.7,.28,1.51);
  float darkS=clamp(.14+.81*blister+.17*fall+.23*(stain.g-.54),0.,1.);
  float coatS=0.;
  ${id==='plaster'?`
   float crestS=clamp((objColour.r-objColour.b)*3.2,0.,1.);
   vec3 ivoryS=vec3(.984,.812,.599);
   vec3 lapisS=mix(1.*ivoryS,vec3(.068,.238,.513),early*(1.-crestS));
   vec3 gildS=mix(vec3(.73,.412,.105),vec3(.924,.661,.237),toothS);
   vec3 ageBase=mix(lapisS,gildS,crestS);
   vec3 reliefS=ageBase*(.12+.94*pow(max(.0001,lumaS),.67))*(.72+.43*cavity);
   diffuseColor.rgb=mix(diffuseColor.rgb,reliefS,(1.-jointsS)*.835*(1.-.8*lostS));
   diffuseColor.rgb*=1.-.17*smoothstep(.78,.986,course.y)-.14*(1.-smoothstep(.01,.092,course.y));
   roughnessFactor=mix(roughnessFactor,.32+.23*grit.r,crestS*.66);
   metalnessFactor=mix(metalnessFactor,.53*crestS,.65);
   coatS=.0126;
   shineS=crestS*(1.-jointsS);
  `:id==='gilding'?`
   diffuseColor.rgb*=.425+.89*objColour;
   metalnessFactor=clamp(metalnessFactor,.38,.72);
   roughnessFactor=max(.241,.82*roughnessFactor+.112*(1.-toothS));
   coatS=.0022;
   shineS=.28+.43*toothS;
  `:id==='mineral'?`
   diffuseColor.rgb*=clamp(.62+objColour*1.397,.57,1.12);
   coatS=.0084;
  `:id==='wall'?`
   diffuseColor.rgb*=.53+min(vec3(.83),vec3(5.1,3.4,4.24)*objColour);
   coatS=.00286;
  `:id==='velvet'?`
   // Absorption down in the pile and a fine glancing sheen on ridges.
   diffuseColor.rgb*=clamp(.45+lumaS*7.6,.364,1.29);
   diffuseColor.rgb*=vec3(.93,.803,.739);
   float rimS=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.14);
   diffuseColor.rgb*=1.+.66*rimS;
   roughnessFactor=clamp(.813+.24*lumaS,.57,.97);
   coatS=.002;
  `:id==='charcoal'?`
   diffuseColor.rgb=mix(diffuseColor.rgb,objColour*1.24,clamp(.73+.24*grit.r,0.,1.));
   lostS=.94;
   coatS=.0186;
  `:id==='walnut'?`
   diffuseColor.rgb*=clamp(.43+objColour*vec3(2.14,3.68,5.18),.38,1.31);
   roughnessFactor=max(.28,roughnessFactor*.82);
   coatS=.0021;
  `:`
   diffuseColor.rgb*=clamp(.26+objColour*vec3(1.34,1.87,2.48),.36,1.295);
   coatS=.0042;
  `}
  float hotMask=smoothstep(.04,.92,lostS+(stain.r-.5)*.36+(grit.r-.5)*.182);
  vec3 heel=vec3(.0086,.0073,.0068);
  vec3 damageTone=mix(vec3(.061,.059,.057)*shadeS,gone,
   ${id==='mineral'||id==='wall'||id==='plaster'?'.79':'.89'});
  damageTone=mix(damageTone,heel*.78,darkS*.59);
  damageTone*=.42+.64*shadeS;
  diffuseColor.rgb=mix(diffuseColor.rgb,damageTone,.78*hotMask);
  // Ash and streaks follow gravity down the original ribs, including on
  // tilted and detached fragments. Recessed gilding survives in small flecks.
  ${id==='mineral'||id==='wall'||id==='plaster'?`
    vec2 ruv=vec2(.39*p.x+.26*p.z,.118*p.y)+vec2(.1*variant,.189);
    vec3 runs=texture2D(finishDamage,ruv).rgb;
    float drip=smoothstep(.017,.192,fibreY(runs));
    float maskPaint=clamp(.38+.52*drip+.14*grit.r,.23,1.);
    vec3 oxide=mix(vec3(.013,.011,.012),runs*.22+vec3(.04,.034,.024),.29+.67*drip);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(oxide,damageTone,.34+.25*drip),
     hotMask*clamp(.36+.45*(1.-up),0.,1.));
    diffuseColor.rgb*=mix(1.,.44+maskPaint*.81,hotMask);
    ${id==='plaster'?`
     float remnant=smoothstep(.25,.5,objColour.r-objColour.b)*smoothstep(.01,.18,greyS)*hotMask;
     diffuseColor.rgb+=vec3(.106,.054,.017)*remnant;
    `:''}
  `:''}
  float slopeS=mix(coatS,.019,hotMask);
  normal=reliefNormal(normal,-vViewPosition,mix(lumaS,greyS,hotMask),slopeS);
  roughnessFactor=mix(roughnessFactor,clamp(.679+.99*greyS,.32,.98),hotMask);
  metalnessFactor*=1.-.85*hotMask;
  float backS=clamp(dot(normalize(normal+vec3(.001)),normalize(vViewPosition+vec3(-.56,.96,.42))),0.,1.);
  totalEmissiveRadiance+=vec3(.125,.083,.039)*shineS*pow(backS,23.)*(1.-hotMask);
 }
`;

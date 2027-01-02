import type * as T from 'three';
import {rise,tearLine} from './field';

type StageShader=Parameters<T.Material['onBeforeCompile']>[0];
const prefix='uniform float tieLoss;uniform vec4 foyerBurn;\n';

// Fold material coordinates stay attached to the unstrained dress. Let the
// gathered waist relax first, then let the unsupported centre bow inwards.
// No time animation on cold material, and no downward motion at the rod.
const sag=`
  silkPart=uv;
  // When the ceiling gives, the unburnt outer folds lose their ties.
  // Use the actual collapse signal. Neither cold tears nor dust emit light.
  if(uv.x>1.5&&tieLoss>.01){
   float localX=mod(position.x+2.6,5.2)-2.6;
   float stress=smoothstep(.04,.88,tieLoss);
   float looseHem=1.-smoothstep(3.79,5.135,position.y);
   float overhang=clamp((position.y-.25)/1.22,0.,1.);
   float side=sign(localX);
   float wind=.5+.5*sin(11.*position.x+position.y*.88);
   transformed.z-=stress*looseHem*(.135+.244*wind);
   transformed.y-=stress*looseHem*overhang*(.164+.213*wind);
   transformed.x-=stress*looseHem*side*(.17+.22*wind);
  }

  if(uv.x>1.5&&foyerBurn.x>uv.y){
   float age=foyerBurn.x-uv.y;
   float dx=mod(position.x+2.6,5.2)-2.6;
   float y=position.y;
   float sag=smoothstep(.22,2.5,age)*smoothstep(.21,1.88,y)*(1.-smoothstep(3.7,5.13,y));
   float bow=(1.-smoothstep(.38,1.88,abs(dx)));
   float loose=smoothstep(1.22,2.9,age);
   float fold=.5+.5*sin(14.3*position.x+1.7*y);
   transformed.y-=sag*(.17+.36*loose+.085*fold)
     +step(3.5,uv.x)*.37*bow*smoothstep(4.05,6.54,age)*(1.-smoothstep(4.38,5.13,y));
   transformed.z-=sag*(.12+.08*fold);
   transformed.x-=sign(dx)*sag*loose*.27;
  }
`;

// An irregular, one-way burn through. Larger voids open between the folds
// before the charred edge lets go. The cords burn off with their cloth.
const textile=`
  if(silkPart.x>1.5){
   float age=foyerBurn.x-silkPart.y;
   float upper=foyerBurn.y*smoothstep(2.12,5.19,a.y+.39*n);
   float napFall=.35+.21*stains+.41*n;
   float heat=upper*napFall;
   diffuseColor.rgb*=vec3(1.)-heat*vec3(.70,.79,.82);
   float ripped=smoothstep(.08,.92,tieLoss);
   if(ripped>.0){
    float shift=abs(mod(a.x+2.6,5.2)-2.6);
    float split=grainA(vec2(a.x*4.4+shift*.69,a.y*.16));
    float weave=grainA(vec2(a.x*59.+a.y*.66,a.y*4.7));
    // A hem unravels vertically. Threads stay fast at their upper end.
    float shredded=ripped*(.99+2.79*split+1.33*weave+1.34*stains);
    float boundary=a.y+.24*n-shredded;
    if(silkPart.x>2.5&&silkPart.x<3.5&&ripped>.39)discard;
    if(boundary<.0)discard;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.018,.019)*(.32+.91*weave),ripped*.77);
    totalEmissiveRadiance*=1.-.93*ripped;
   }
   if(age>0.){
    vec2 cutUV=vec2(a.x+.18*a.z,a.y);
    float fibre=grainA(cutUV*vec2(64.,3.));
    float voids=grainA(cutUV*vec2(5.8,3.8)+n*.28);
    // The major rip belongs to a particular warp thread all the way
    // up. No suspended clumps can be left behind as the cloth gathers.
    float bay=floor(a.x/5.2+.5)*5.2;
    float warp=silkPart.x<2.5?bay+sign(a.x-bay)*(.66+3.125*(silkPart.x-2.)):a.x;
    vec2 fray=vec2(warp,silkPart.y);
    float crest=tearLine(warp)+.39*(grainA(fray*14.)-.5)+.16*(grainA(fray*73.)-.5);
    float distanceLeft=a.y-age*${rise}+.16-crest;
    if(silkPart.x>2.5&&silkPart.x<3.5){
     // Consume the pendant before its knot, and the waist before the rail.
     distanceLeft=min(distanceLeft,1.72-age*${rise}+.06*stains);
    }
    if(silkPart.x>4.5)distanceLeft-=.24;
    float strain=smoothstep(.07,.63,age);
    float gap=mix(.35,distanceLeft,strain);
    if(gap<.0)discard;
    float delam=(1.-smoothstep(.03,.46,gap))*strain;
    float tear=grainA(cutUV*vec2(16.,10.)+.35*voids);
    if(delam>.02&&tear+delam*.397+.13*(fibre-.5)>1.04)discard;
    float brown=(1.-smoothstep(.21,1.28,gap))*strain;
    float cinder=(1.-smoothstep(.02,.28,gap))*strain;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.013,.010)*(.42+.60*stains),brown);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.041,.036)*(.24+.75*fibre),cinder);
    totalEmissiveRadiance*=1.-brown;
    totalEmissiveRadiance+=vec3(2.64,.31,.019)*foyerBurn.w
       *(1.-smoothstep(.006,.118,gap))*strain*smoothstep(.3,.82,n*.66+.54*fibre);
   }
  }
`;

// Object space on the timber leaves. Everywhere else positions are in
// gallery metres. A dark fan widens upwards from each actual source.
const wall=`
  if(foyerBurn.x>0.||foyerBurn.y>.0){
    float y=max(0.,a.y);
    float nearWall=smoothstep(1.77,2.61,abs(a.z));
    float windowSide=step(0.,a.z);
    float vent=abs(mod(a.x+2.6,5.2)-2.6);
    float port=abs(vent-1.13)*(1.-.11*min(y,4.))+.11*max(0.,abs(a.x)-11.55);
    float fold=min(abs(vent-1.39),abs(vent-1.87));
    float ring=mix(port,fold,windowSide);
    float lift=(.48+.43*n+.34*stains);
    float opening=min(abs(a.x+5.85),abs(a.x-2.6));
    float delay=windowSide*max(0.,opening-1.)*1.06;
    float advance=smoothstep(.01,3.87,foyerBurn.x-delay);
    float top=foyerBurn.y*smoothstep(3.75,5.89,y+n*.5);
    float reach=1.-smoothstep(.09+.051*y,.66+.16*y,ring+.51*(n-.54)+.35*(stains-.56));
    float plume=nearWall*advance*reach*lift;
    float coat=clamp(plume+.59*top*nearWall*lift,.0,1.);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.095,.068,.057),coat);
    totalEmissiveRadiance*=1.-.89*coat;
    float hearth=(1.-smoothstep(.31,1.74,y))*(1.-windowSide*smoothstep(.09,3.,foyerBurn.x-delay));
    totalEmissiveRadiance+=vec3(.13,.017,.001)*plume*hearth*foyerBurn.z;
  }
`;
const leaf=`
  if(foyerBurn.x>0.){
   float fuel=smoothstep(.012,3.6,foyerBurn.x);
   float stripe=abs(a.x)-.18*(n-.53)-.047*stains;
   float stripeAsh=(1.-smoothstep(.075,.65+.04*a.y,stripe))*(1.-smoothstep(1.3,3.7,a.y+.18*n));
   float bottom=1.-smoothstep(.05,.51,a.y+.34*(n-.57));
   float cooked=fuel*max(stripeAsh,bottom);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.096,.064,.05),cooked);
   totalEmissiveRadiance*=1.-.96*cooked;
  }
`;

export function stainShader(s:StageShader,kind:string){
 const silk=kind==='velvet'||kind==='gold';
 const varying=silk?'varying vec2 silkPart;\n':'';
 if(silk)s.vertexShader=prefix+varying+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+sag);
 const local=kind==='velvet'?textile:kind==='gold'?textile+' else '+wall:kind==='wood'?leaf:wall;
 s.fragmentShader=prefix+varying+(silk?tearLine:'')+s.fragmentShader.replace('#include <alphatest_fragment>',local+'\n#include <alphatest_fragment>');
}

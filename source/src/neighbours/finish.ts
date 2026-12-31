import type {Material,MeshBasicMaterial,MeshStandardMaterial} from 'three';
import type {Quality} from '../contracts';
import {oppositeFinish} from './frontFinish';

const windowFinish=/* glsl */`
 varying vec4 relief;
 // Integrate a narrow painted strip over the projected pixel. At a
 // distance this keeps the muntin without a hard one-pixel sparkle.
 float strip(float x,float r,float w){
  float a=max(.0001,w*.5);
  return max(0.,min(x+a,r)-max(x-a,-r))/(2.*a);
 }
 vec3 casement(vec3 base,vec2 p,vec2 fw,float seed,bool warm){
  float pane=step(.5,p.x);
  float lower=step(.64,p.y);
  float edge=min(p.x,1.-p.x);
  float field=fract(seed*17.27);
  float reveal=.55+.45*smoothstep(0.,.26,min(edge*1.6,1.-p.y));
  // A linen half-curtain or one loose edge, different in each dwelling.
  float s=seed<.48?p.x:1.-p.x;
  float hang=field<.45?.28+.36*pow(abs(p.y-.52)*2.,2.):.999;
  float cloth=(1.-smoothstep(hang-fw.x,hang+fw.x,s))
    *(1.-smoothstep(.46-fw.y,.475+fw.y,p.y)*step(.45,field))*(1.-step(.61,field));
  float fold=.80+.2*cos(s*35.+p.y*.76)*(1.-smoothstep(.03,.20,fw.x));
  vec3 colour;
  if(warm){
   colour=base*mix(.56,1.,pane*.29+p.y*.71)*(.73+.27*seed);
   colour*=mix(vec3(1.),vec3(.70,.78,.85)*fold,cloth);
  }else{
   vec3 sky=vec3(.068,.102,.127)*(.37+.85*seed);
   colour=mix(base*.33,sky,clamp(.24+p.y*.74+.1*pane+.1*lower,0.,1.));
   colour=mix(colour,vec3(.37,.307,.223)*fold,cloth*.89);
  }
  float sash=max(strip(p.x-.5,.032,fw.x),strip(edge,.068,fw.x));
  sash=max(sash,max(strip(p.y-.65,.021,fw.y),strip(p.y-.322,.014,fw.y)));
  vec3 paint=warm?base*.16:mix(vec3(.073,.073,.065),vec3(.24,.218,.173),field);
  return mix(colour,paint,sash)*reveal;
 }
`;

const walls=/* glsl */`
 vec3 limewash(vec3 base,vec2 metre,float fromTop,float seed,float dust){
  // Sparse washes, pigment carried down beneath the coping, and rising
  // damp at the foot. The building, not the packed instance id, sets hue.
  float bloom=fleck(metre*vec2(.31,.28));
  float wash=fleck(metre*vec2(1.59,.18));
  float top=1.-smoothstep(.03,1.52,fromTop);
  float damp=1.-smoothstep(.2,2.4,metre.y+.53*bloom);
  float tone=.58+.33*bloom+.18*wash+.13*(dust-.5);
  tone*=1.-top*(.24+.38*wash)-.35*damp;
  vec3 tint=mix(vec3(.71,.81,.94),vec3(1.05,.94,.79),seed);
  return base*tint*tone;
 }
 vec3 slatework(vec3 base,vec2 p,vec2 fw,float seed){
  float w=p.x/.88+seed;
  float run=fleck(vec2(p.x*1.7,p.y*.52));
  float seams=strip(fract(w+.5)-.5,.037,fw.x/.88);
  float join=strip(fract(p.y/.242+.5)-.5,.05,fw.y/.242)*(1.-smoothstep(.09,.23,fw.y));
  vec3 slateTint=mix(vec3(.48,.62,.75),vec3(1.04,.97,.85),seed);
  return base*slateTint*(.73+.39*run+.15*rnd8(vec2(floor(w),seed))-.37*seams-.25*join);
 }
 vec3 slats(vec3 base,vec2 p,vec2 fw,float seed){
  float edge=min(p.x,1.-p.x),e=min(p.y,1.-p.y);
  float rim=max(strip(edge,.135,fw.x),max(strip(e,.052,fw.y),strip(p.y-.38,.043,fw.y)));
  float louvers=strip(fract(p.y*18.+.5)-.5,.16,18.*fw.y)*(1.-smoothstep(.035,.106,fw.y));
  vec3 paint=mix(vec3(.47,.80,.85),vec3(1.25,1.06,.81),seed);
  return base*paint*mix(.64-.32*louvers,1.16,rim)*(.71+.51*seed);
 }
`;

function skin(q:Quality,front:boolean){
 return /* glsl */`
   vec2 hand=relief.xy,px=fwidth(hand);
   float kind=floor(relief.z+.5),unit=relief.w;
   vec2 metre=vec2(street.x+street.z,street.y);
   vec2 footprint=fwidth(metre);
   vec3 colour=diffuseColor.rgb;
   if(kind==1.){
    colour=limewash(colour,metre,hand.y,unit,dust);
   }else if(kind==2.){
    colour=slatework(colour,hand,px,unit);
    roughnessFactor=.61;
   }else if(kind==3.){
    float soot=(1.-smoothstep(.08,1.84,hand.y))*(.63+.32*dust);
    colour*=mix(vec3(.98,.82,.71),vec3(.31,.29,.26),soot)*(.69+.37*unit);
   }${q==='high'||front? `else if(kind==4.){
    colour=slats(colour,hand,px,unit);
   }`:''}else if(kind==5.){
    colour=casement(colour,hand,px,unit,false)*(.8+.2*dust);
    roughnessFactor=.31;
   }else if(kind==6.){
    float rim=max(strip(hand.y-.72,.025,px.y),strip(hand.y-.27,.023,px.y));
    colour*=mix(.48+.43*hand.y,1.2,rim);
   }else if(kind==8.){
    vec2 grid=metre*vec2(3.42,8.35);
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 g=abs(fract(grid)-.5);
    float seam=max(strip(.5-g.x,.04,footprint.x*3.42),strip(.5-g.y,.073,footprint.y*8.35));
    seam*=1.-smoothstep(.045,.17,footprint.y);
    float stain=fleck(metre*vec2(.74,.37));
    float drip=fleck(metre*vec2(2.1,.35));
    colour=colour*(.46+.47*stain+.32*drip)+vec3(.074,.065,.054)*seam;
   }else if(kind==9.){
    vec2 grid=metre*vec2(1.47,2.63);
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 g=abs(fract(grid)-.5);
    float seam=max(strip(.5-g.x,.034,footprint.x*1.47),strip(.5-g.y,.048,footprint.y*2.63));
    colour*=.60+.56*dust-.36*seam;
   }
   diffuseColor.rgb=colour;
 `
}

// Keep the street material's weather and illumination, including the one
// shared, animated colour of rooms. Curb and theatre use their old shaders.
export function finish(source:Material,q:Quality,rooms:boolean,front=false){
 const m=source.clone() as MeshBasicMaterial|MeshStandardMaterial;
 if(rooms)m.color=(source as MeshBasicMaterial).color;
 m.name=source.name+(rooms?'_inhabited':'_courts');
 m.customProgramCacheKey=()=>source.customProgramCacheKey()+'-courts-'+q+(rooms?'-rooms':front?'-street':'');
 m.onBeforeCompile=(s,r)=>{
  source.onBeforeCompile(s,r);
  s.vertexShader='attribute vec4 tenancy; varying vec4 relief;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   relief=tenancy;
   #ifdef USE_INSTANCING
    relief.w=fract(relief.w+dot(instanceMatrix[3].xz,vec2(.137,.283)));
    if(tenancy.z==1.||tenancy.z==3.)relief.y*=length(instanceMatrix[1].xyz);
   #endif
  `);
  if(rooms){
   s.fragmentShader=windowFinish+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    diffuseColor.rgb=casement(diffuseColor.rgb,relief.xy,fwidth(relief.xy),relief.w,true);
   `)
  }else{
   // In street/surface.ts fleck, rnd8 and the climate are already defined
   // before Three's material declarations, dust is local to main().
   s.fragmentShader=s.fragmentShader.replace('void main() {',windowFinish+walls+'\nvoid main() {')
    .replace('#include <normal_fragment_begin>',skin(q,front)+(front?oppositeFinish:'')+'\n#include <normal_fragment_begin>')
  }
 };
 return m
}

import * as T from 'three';
import {combustionFront,incandescent} from '../surfaces/combustion';
import {FACADE_VOLUME_SPECS,patchFacadeFlameShader} from '../facadeFlameStudy/patch';
import {roomFirePower,VISIBLE_TONGUE} from '../sim/gallerySignal';
import {SITE,type Quality} from '../contracts';
import {LINE_X_LEFT,LINE_X_RIGHT,LINE_NEAR,LINE_FAR} from '../fireline';
import {BoxFronts,volumeSampler} from './boxFronts';
import type {Flow} from './transport';
import {seeded,clamp} from './math';
import type {Weather} from './air';
import type {Thermal} from './thermal';
/** Lighting effect only. The model sees neither filtered noise nor camera positions.
 * A single world-space ignition volume. Two eaves light only on the separate hall cue. */
const vs=`
 varying vec3 atWorld;
 void main(){
   vec4 p=modelMatrix*vec4(position,1.);
   atWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
 }`;
// Compile the shaped branch only in a physical doorway or its mirror.
// Squaring via a product keeps both signs of the jamb offset defined in GLSL.
// Optical thresholds for free flames above the rail, in local power units.
// The underlying char, smoke, dose and instrument readings stay continuous.
export const RAIL_FLAME=[.10,.245] as const;
const fireShader=(doorway:boolean)=>`
 precision highp sampler3D;
 varying vec3 atWorld;
 uniform sampler3D turbulence;
 uniform float sec;
 uniform float level;
 uniform float breadth;
 uniform vec3 lo;
 uniform vec3 span;
 #ifdef BOX_FRONT
   uniform float upper;
   ${volumeSampler}
 #endif
 float rnd(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
 }
 float n3(vec3 p){return texture(turbulence,p*(1./48.)).r;}
 float boil(vec3 p){
   float big=n3(p);
   p+=(big-.5)*vec3(1.55,.25,1.1);
   return .58*big+.31*n3(p*2.19+vec3(8.1,3.6,4.4))+.11*n3(p*5.37);
 }
 void main(){
   vec3 d=normalize(atWorld-cameraPosition);
   vec3 nearT=(lo-cameraPosition)/(d+.000001),farT=(lo+span-cameraPosition)/(d+.000001);
   vec3 mind=min(nearT,farT),maxd=max(nearT,farT);
   float start=max(0.,max(mind.y,max(mind.x,mind.z)));
   float end=min(maxd.y,min(maxd.x,maxd.z));
   if(end<=start)discard;
   float dt=min(1.3,(end-start)/float(FIRE_STEPS));
   float offset=rnd(floor(gl_FragCoord.xy));
   #if defined(MAIN_STAGE) || defined(BOX_FRONT)
    // Fixed strata in world space, with a small per-pixel decorrelation.
    float gridShift=fract(start/max(.001,dt));
    offset=mix(.48,.5-(gridShift-.5)*.27,.74)+.228*(offset-.5);
   #endif
   vec3 col=vec3(0.);float tr=1.;
   for(int i=0;i<FIRE_STEPS;i++){
    float depth=start+(float(i)+offset)*dt;
    vec3 w=cameraPosition+d*depth;vec3 q=(w-lo)/span;
    float height=q.y;
    vec2 xz=(q.xz-.5)*2.;
    float side=step(0.,lo.x);
    #ifdef BOX_FRONT
     // Each tongue grows from the edge of a real tier. Short plumes
     // and longer spill fires share the same source. Neither can light an
     // unburnt bay on the other side of the room.
     float tier=bayTier(w.y);
     vec4 localBay=localSource(w.z-height*(.36+.32*sin(1.7*sec+w.z)),tier,side);
     float sourcePower=localBay.r;
     if(sourcePower<.0009)continue;
     // A newly warm pocket is a dull ember before it can support a visible
     // free flame. A strong local fire keeps emitting after the stage cools.
     float intensity=houseScale*min(1.,.74*sqrt(sourcePower)+.94*sourcePower)*smoothstep(${RAIL_FLAME[0]},${RAIL_FLAME[1]},sourcePower);
     float extent=clamp(sourcePower*1.77+.23*sqrt(sourcePower),0.,1.);
     // Five rail tops in auditorium.ts are .90, 4.05, 7.15, 10.25 and 13.30 m.
     float cap=tier*3.1+.95-.05*step(1.5,abs(tier-2.));
     float above=w.y-cap;
     float stock=n3(vec3(w.z*.83+14.1*side,5.47*tier,7.86));
     float pitch=n3(vec3(w.z*.53-10.3*side,33.2+1.7*tier,5.9));
     // The taller the timber band, the longer the flame must climb.
     // Stock is fixed in house space. Wind changes the flame, never
     // the arrival time. Open intervals leave some of the char visible.
     float grain=n3(vec3(w.z*.42+9.13*side,3.12*tier+4.24,9.61));
     float stockGroup=.49*stock+.24*pitch+.27*grain;
     float activeFuel=.22+.78*smoothstep(.394,.795,stockGroup+.132*extent);
     activeFuel=mix(.65,activeFuel,smoothstep(.064,.225,sourcePower));
     float h=max(0.,above)/(.44+(1.48+2.14*pitch)*sqrt(extent));
     if(h>=1.)continue;
     if(tier>2.5)intensity*=upper;
     float seat=7.22+.18*max(0.,tier-1.)-.1*max(0.,1.-tier);
     float arc=max(0.,(w.z-10.3)/8.6);
     seat=mix(6.46+.65*(seat-7.22),seat,smoothstep(.85,3.6,w.z))*sqrt(max(0.,1.-arc*arc));
     float rootGap=seat-abs(w.x);
     if(rootGap<-.55||rootGap>2.)continue;
    #else
     float h=height/(.19+.83*level);
     float intensity=level;
     vec2 root=vec2(-.302*(1.-breadth),0.);
     float r=length((xz-root)*vec2(1.,.96));
    #endif
    if(h>=1.)continue;
    #ifdef MAIN_STAGE
     float bay=n3(vec3(3.51+w.x*.79+w.y*.13,w.z*.67,17.29+w.y*.43-sec*.83));
    #else
     float bay=n3(vec3(3.51+7.1*side,w.z*.81,17.29));
    #endif
    float gutter=.5+.5*sin(2.59*w.z+side*2.9+4.32*bay);
    float drift=h*(.24+.51*bay);
    vec3 p=vec3(w.x*1.47+drift*(.5-side),w.y*.89-sec*2.8,w.z*1.31+drift);
    float v=boil(p+vec3(.09*sec,-.32*sec,0.));
    float f=boil(p*vec3(2.12,1.3,1.73)+vec3(2.,sec*.65,7.));
    float edge=.03+min(.18,h*.41);
    float boundaries=(1.-smoothstep(1.-edge,1.,max(abs(xz.x),abs(xz.y))));
    #ifdef BOX_FRONT
     // Hot pockets emerge from timber and cloth, under and above
     // the rail. Let distinct columns separate, break and drift inward.
     float gust=.46+1.34*extent*max(0.,v-.22);
     float rootSeat=.06+.10*(stock-.5)+.04*(grain-.5);
     float axis=abs(rootGap-rootSeat-.52*h*gust-.50*(v-.5)-.24*(f-.5));
     float baseW=.15+(.40+.18*pitch)*extent;
     float width=baseW*(1.-.54*h+.18*stock*(1.-h));
     float mantle=1.-smoothstep(.08*width,width,axis);
     float patchMask=smoothstep(.30,.72,.44*stock+.30*grain+.26*bay+.14*extent);
     float gapField=.54*v+.42*f+.34*(stock-.45)+.18*(gutter-.5)-.10*h;
     float gapLow=.22+.24*smoothstep(.05,.75,h);
     float tongues=smoothstep(gapLow,gapLow+.38,gapField);
     float rootBand=smoothstep(-.22,0.,above+.16*(f-.5))*(1.-smoothstep(.12,.46,above));
     float cling=smoothstep(-.26,-.01,above+.18*(f-.5));
     float envelope=cling*activeFuel*(1.-smoothstep(1.56,2.14,above));
     float tips=.24*grain+.30*stock+.22*pitch+.24*sqrt(max(0.,localBay.a));
     float energy=(.20+.26*rootBand*patchMask+.26*mantle+1.18*(v-.48)+.84*(f-.5)+
                    1.12*(tips-.50)-.96*h-.09*localBay.b)*mantle*mix(.52+.48*patchMask,tongues,smoothstep(.0,.35,h))*sqrt(envelope);
     intensity*=.62+.12*activeFuel;
     // A break in the upholstery leaves a cool interval, even within a
     // burning bay. The root stays on the rail while its tip bends.
     float slat=.5+.5*sin(3.73*w.z+5.2*stock+2.6*tier+2.1*side+(.24+1.4*h)*(v-.5));
     float pocket=smoothstep(.26,.73,.49*slat+.28*grain+.23*stock+.21*(f-.5));
     intensity*=.21+.86*pocket;
     energy*=.80+.32*pocket;
    #else
${doorway?`     float zDir=lo.z+.5*span.z<0.?-1.:1.;
     float intoRoom=-xz.y*zDir;
     float openSeed=fract(sin(dot(lo.xz,vec2(12.9898,78.233)))*43758.5453);
     float asym=openSeed*2.-1.;
     float highP=smoothstep(.10,.46,level);
     float curlL=(v-.5)*(.62+.34*h)+(f-.5)*.30;
     float curlR=(f-.5)*(.54+.32*h)-(v-.5)*.36;
     float spillEdge=.48+.24*smoothstep(.22,.82,h);
     float floorCut=1.-smoothstep(spillEdge,spillEdge+.32,intoRoom+.20*(v-.5)+.12*(f-.5));
     float backMask=smoothstep(-1.02,-.66,intoRoom+.12*(f-.5));
     float jambSeat=.58-.14*h;
     float leftX=xz.x+(jambSeat-.11*asym)+curlL*.42+.07*sin(h*2.2-sec*1.3+openSeed*6.28);
     float rightX=xz.x-(jambSeat+.09*asym)+curlR*.40-.07*sin(h*2.0-sec*1.6+bay*4.1);
     float tW=.34+.14*(1.-.42*h)+.10*(bay-.5);
     float offsetJamb=(intoRoom-.32+.18*(v-.5))/.48;
     float depthJamb=exp(-offsetJamb*offsetJamb);
     float leftTongue=(1.-smoothstep(.10*tW,tW,abs(leftX)))*depthJamb*(.90+.14*asym);
     float rightTongue=(1.-smoothstep(.10*tW,tW,abs(rightX)))*depthJamb*(.90-.14*asym);
     float deepShift=.26*asym+.44*(v-.5)+.22*(f-.5);
     float deepCore=1.-smoothstep(.16,.62+.18*(1.-h),abs(xz.x-deepShift));
     float deepDepth=smoothstep(-.98,-.58,intoRoom)*(1.-smoothstep(.04,.46,intoRoom+.16*(f-.5)));
     float deepBreak=deepCore*deepDepth*(.72+.36*smoothstep(.0,.50,h));
     float draftField=.54*v+.42*f+.26*(bay-.5);
     float winLo=.18+.16*smoothstep(.06,.75,h);
     float windows=mix(1.,smoothstep(winLo,winLo+.34,draftField),mix(.42,.86,highP));
     float centerNotch=mix(1.,smoothstep(.06,.38,abs(xz.x-deepShift*.72)+.22*h),mix(.38,.78,highP)*(1.-deepBreak*.58));
     float mass=max(max(leftTongue,rightTongue),deepBreak*.98);
     float rootLift=smoothstep(-.02,.10,height)*(1.-smoothstep(.08,.40,height));
     float structured=(.30+.34*rootLift+.54*mass+1.36*(v-.48)+.84*(f-.5)-h*.92)*mass*windows*centerNotch;
     float lowGlow=1.-smoothstep(.42,.95,r);
     float glimpse=(.42+.50*lowGlow+1.10*(v-.49)+.60*(f-.5)-h*.86)*lowGlow;
     float energy=mix(glimpse,structured,smoothstep(.03,.11,level))*floorCut*backMask;
     intensity*=mix(1.06,.92,highP);`:`     float spread=.092+1.15*breadth+.27*h+.24*(v-.42);
     float source=1.-smoothstep(.5*spread,spread,r);
     float base=clamp(1.-r/(.145+1.18*breadth),0.,1.);
     float energy=(base*.40+.48+1.38*(v-.49)+.7*(f-.5)-h*1.03)*source;`}
    #endif
    // A torn bay is a narrow, irregular outlet. Sheltering under the
    // pitched roof leaves tongues along the grain, then wind bends their tips.
    #ifdef ROOF_DRAFT
      vec2 off=xz+vec2(.47,-.12)*h;
      off+=vec2(.36,.28)*(vec2(v,f)-.5);
      float waver=.16*sin(w.z*1.04+bay*4.3-sec*.64)+.22*(bay-.5);
      float seam=length(vec2((off.x+waver)*(1.42+.46*h),off.y*(.76+.12*h)));
      float channels=.55+.45*sin(w.z*1.81+.92*w.x+bay*5.13+v*2.61);
      float jet=(1.-smoothstep(.36,.99,seam))*(.35+.65*channels);
      energy=(.34+.51*jet+.11*(bay-.5)+1.24*(v-.5)+.61*(f-.5)-h*.99);
      energy*=smoothstep(.02,.41,jet)*(.84+.18*channels);
    #endif
    #ifdef MAIN_STAGE
      // The broken scenery has tall hot jets and cooler gaps. Use the same
      // advected noise samples as the source, so this adds no texture taps.
      float draught=smoothstep(.25,.81,.59*bay+.28*v+.13*f);
      float rise=smoothstep(.04,.44,h);
      energy*=mix(.82,.67,rise)+mix(.30,.49,rise)*draught;
      energy+=.50*rise*source*(draught-.34);
    #endif
    ${combustionFront}
    energy*=boundaries*(1.-smoothstep(.82,1.,h))*smoothstep(0.,.041,height);
    float a=(1.-exp(-max(0.,energy-.09)*dt*2.05))*intensity;
    vec3 colour=mix(vec3(.34,.017,.001),vec3(1.9,.258,.009),smoothstep(.13,.55,energy));
    colour=mix(colour,vec3(4.7,1.98,.26),smoothstep(.55,.89,energy));
    colour=mix(colour,vec3(6.6,4.38,1.55),smoothstep(.89,1.24,energy));
    ${incandescent}
    col+=tr*a*colour;tr*=1.-a;
    if(tr<.018)break;
   }
   float alpha=1.-tr;
   if(alpha<.003)discard;
   gl_FragColor=vec4(col/max(.003,alpha),alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;
const fs=fireShader(false),doorwayFs=fireShader(true);
export type FlameBand=readonly [x:number,y:number,z:number,width:number,height:number,depth:number,roofDraft?:boolean,doorway?:boolean];
export class Fire{
 group=new T.Group();
 readonly fronts=new BoxFronts();
 private tex:T.Data3DTexture;
 get turbulence(){return this.tex}
 private volumes:T.Mesh<T.BoxGeometry,T.ShaderMaterial>[]=[];
 private cube=new T.BoxGeometry();
 constructor(q:Quality,bands?:readonly FlameBand[],facade=false){
  const N=48,rng=seeded(1873),grid=new Uint8Array(N*N*N);
  for(let i=0;i<grid.length;i++)grid[i]=Math.floor(256*rng());
  const noise=this.tex=new T.Data3DTexture(grid,N,N,N);
  noise.format=T.RedFormat;noise.unpackAlignment=1;
  noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping;
  noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true;
  const make=(x:number,y:number,z:number,w:number,h:number,d:number,sideFire:0|1|2,roofDraft=false,doorway=false)=>{
   // Screen the five front sources independently. The flue, door cuts
   // and the flames viewed from inside the building retain their fields.
   const port=facade&&!roofDraft&&!sideFire&&!doorway?FACADE_VOLUME_SPECS.find(p=>p.index===this.volumes.length):undefined;
   const fragmentShader=port?patchFacadeFlameShader(fs,port.role,port.bias):doorway&&!roofDraft&&!sideFire?doorwayFs:fs;
   const mat=new T.ShaderMaterial({vertexShader:vs,fragmentShader,
    defines:{FIRE_STEPS:q==='high'?19:9,...(roofDraft?{ROOF_DRAFT:1}:{}),...(sideFire?{BOX_FRONT:1}:!bands?{MAIN_STAGE:1}:{})},
    uniforms:{sec:{value:0},level:{value:0},breadth:{value:0},turbulence:{value:noise},
     lo:{value:new T.Vector3(x-w/2,y,z-d/2)},span:{value:new T.Vector3(w,h,d)},
     ...(sideFire?{upper:this.fronts.upper,houseTiers:this.fronts.uniform,houseScale:this.fronts.scale}:{})},
    transparent:true,depthWrite:false,side:T.FrontSide});
   const mesh=new T.Mesh(this.cube,mat);mesh.renderOrder=6;
   mesh.scale.set(w,h,d);mesh.position.set(x,y+h/2,z);
   mesh.name=sideFire?'hall-radiance':'stage-radiance';
   this.group.add(mesh);this.volumes.push(mesh)
  };
  if(bands){
   for(const [x,y,z,w,h,d,vent,doorway] of bands)make(x,y,z,w,h,d,0,vent,doorway)
  }else{
   make(-.64,.08,SITE.ignition[2],11.65,10.8,4.9,0);
   const z=(LINE_NEAR+LINE_FAR)/2,d=LINE_FAR-LINE_NEAR;
   make(LINE_X_LEFT-.42,0,z,4.34,15.6,d,1);
   make(LINE_X_RIGHT+.42,0,z,4.34,15.6,d,2);
  }
  this.group.traverse(o=>Object.assign(o.userData,{evidence:'invented',basis:'illustrative-light'}))
 }
 /** Local openings have their own thermal driver, with no auditorium fire
  * or simulated stage embedded in the smaller scene. */
 applySources(eye:T.Vector3,t:number,strengths:readonly number[]){
  for(const [i,m] of this.volumes.entries()){
   const power=clamp(strengths[i]??0);
   m.visible=power>.014;
   if(!m.visible)continue;
   const u=m.material.uniforms,lo=u.lo.value,s=u.span.value;
   u.level.value=power;u.breadth.value=.47+.53*power;u.sec.value=t+i*7.51;
   const inside=eye.x>lo.x&&eye.x<lo.x+s.x&&eye.z>lo.z&&eye.z<lo.z+s.z&&eye.y>lo.y&&eye.y<lo.y+s.y;
   m.material.side=inside?T.BackSide:T.FrontSide
  }
 }
 applyLocal(eye:T.Vector3,t:number,power:number,fall:number){
  for(const [i,m] of this.volumes.entries()){
   const u=m.material.uniforms;
   const strong=roomFirePower(power,fall,i);
   m.visible=strong>VISIBLE_TONGUE;
   if(!m.visible)continue;
   u.breadth.value=clamp(.37+strong);u.level.value=clamp(strong);u.sec.value=t+i*4.93;
   const lo=u.lo.value,s=u.span.value;
   const inside=eye.x>lo.x&&eye.x<lo.x+s.x&&eye.z>lo.z&&eye.z<lo.z+s.z&&eye.y>lo.y&&eye.y<lo.y+s.y;
   m.material.side=inside?T.BackSide:T.FrontSide
  }
 }
 apply(a:Weather,eye:T.Vector3,heat?:Thermal,flow?:Flow,hall=0){
  this.fronts.apply(flow,hall);
  for(let i=0;i<this.volumes.length;i++){
   const m=this.volumes[i],u=m.material.uniforms;
   const power=i===0?a.fire:this.fronts.peaks[i-1];
   u.breadth.value=i===0&&heat?clamp(heat.spread):0;
   m.visible=power>(i===0?.012:.0009);
   if(!m.visible)continue;
   const lo=u.lo.value,s=u.span.value;
   const inside=eye.x>lo.x&&eye.x<lo.x+s.x&&eye.z>lo.z&&eye.z<lo.z+s.z&&eye.y>lo.y&&eye.y<lo.y+s.y;
   m.material.side=inside?T.BackSide:T.FrontSide;
   u.sec.value=a.t;u.level.value=clamp(i?power:Math.pow(power,.74))
  }
 }
 dispose(){this.fronts.dispose();for(const mesh of this.volumes)mesh.material.dispose();this.cube.dispose();this.tex.dispose()}
}

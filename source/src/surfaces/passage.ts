import * as T from 'three';
import {bindScan,reliefGLSL,type Finish} from './scans';
import type {PassageMoment} from '../vision/path';

// A ray through a broken transom, in corridor coordinates in metres.
// Both the scattering integral and the light on the floor use this aperture.
export const brokenFan=`
float cutNear(vec3 p){
 float x=p.x-9.415;
 vec2 xy=vec2(p.z+1.057*x-5.235,p.y+.69*x-5.492);
 float span=.018+.147*max(x,0.);
 float edge=abs(xy.y+.025*sin(41.*xy.x)-.031*sin(14.*xy.x));
 float apertureMask=(1.-smoothstep(.085,.085+span,edge))*(1.-smoothstep(.342,.342+span,abs(xy.x)));
 float split=1.-smoothstep(.018,.036+span,abs(xy.x+.072));
 float flume=smoothstep(.014,.79,x);
 float halo=exp(-dot(xy,xy)*(6.7-.95*x))*flume;
 vec2 thin=xy+vec2(.48,.37);
 float side=exp(-abs(thin.x)*6.9-abs(thin.y)*23.);
 float flare=exp(-abs(xy.x)*3.5-abs(xy.y)*12.);
 float spill=apertureMask*(1.-.64*split)*(.96-.53*flume)+.11*halo+.34*side+.33*flare;
 return spill*(1.-smoothstep(1.69,3.63,x));
}`;

export const drifts=`
if(transomLight>.001&&passage.y>passage.x){
 // Intersect the thickness of the beam before sampling. This avoids
 // temporal banding as the observer walks through its moving edge.
 vec3 crossAxis=vec3(.69,1.,0.);
 float den=dot(dir,crossAxis);
 float x=dot(vec3(9.415,5.492,5.235)-eyePoint,crossAxis);
 float halfWidth=.61/max(.0001,abs(den));
 float anchor=x/(abs(den)<.0001?.0001:den);
 float lo=max(passage.x,anchor-halfWidth),hi=min(passage.y,anchor+halfWidth);
 if(hi>lo){
  float dt=(hi-lo)/17.,integrated=0.;
  vec3 spot=eyePoint+dir*(lo+dt*(.45+.1*speck(gl_FragCoord.xy)));
  for(int k=0;k<17;k++){
   float curl=texture(eddy,spot*.419).x;
   float air=.72+.36*curl+.11*texture(eddy,spot*1.724).x;
   float edge=cutNear(spot)*(.52+.35*smoothstep(.21,.84,curl));
   integrated+=air*edge*dt;
   spot+=dt*dir;
  }
  vec3 haze=vec3(.31,.431,.631)*(1.-exp(-.81*integrated))*transomLight;
  hall+=haze;
 }
}`;

const kind:Record<string,Finish>={plaster:'plaster',wood:'walnut',brass:'gilt',runner:'rug',floor:'parquet',globe:'plaster'};
const surface=(kind:string)=>`
 vec3 wallWorld=vPassPos;
 vec2 coordinates=scanPlane(vPassPos);
 float ageC=clamp(scar.x*.997+.59*a14SootAt(wallWorld.z),0.,1.);
 float lampC=uCue.z;
 float ceilingC=abs(vPassNrm.y);
 vec2 sharedGrain=coordinates;
 ${kind==='wood'?`
  sharedGrain=(wallWorld.y>4.02?vPassCut.yz:vPassPos.zy)*vec2(.87,1.69);
 `:kind==='plaster'?`
  sharedGrain=coordinates*.612;
 `:kind==='floor'?`
  sharedGrain=wallWorld.xz*.77;
 `:kind==='runner'?`
  sharedGrain=(wallWorld.xz-vec2(10.18,2.))*vec2(.81,.852);
 `:`
  sharedGrain=coordinates*2.4;
 `}
 vec3 pat=texture2D(coatGrain,sharedGrain).rgb;
 float valueC=fibreY(pat);
 vec2 wash=coordinates*vec2(.406,.342);
 vec3 smokeGrain=texture2D(blackFall,wash+vec2(.115,-.074)).rgb;
 float tide=fibreY(smokeGrain);

 float liftEdge=max(0.,abs(wallWorld.x-10.752)-1.221);
 float footShade=1.-smoothstep(.0,.108,wallWorld.y-3.10);

 ${kind==='runner'?`
  float gapX=abs(wallWorld.x-10.74);
  float lineC=1.-smoothstep(.427,.441,gapX);
  float ridge=fibreY(texture2D(coatGrain,sharedGrain*3.32).rgb);
  float fringe=step(.447,gapX)*step(gapX,.553);
  vec3 green=vec3(.031,.076,.056)+vec3(.31,.25,.081)*valueC;
  vec3 runnerC=mix(pat*1.9,green,lineC);
  runnerC+=fringe*vec3(.14,.104,.047)*smoothstep(.041,.132,ridge);
  float ashC=ageC*(.46+.43*smoothstep(.035,.205,tide+ridge*.3));
  diffuseColor.rgb=mix(diffuseColor.rgb,runnerC,.84-.51*ageC);
  diffuseColor.rgb*=mix(1.,.35+1.65*tide,ashC);
  valueC+=.15*ridge;
 `:kind==='wood'?`
  vec3 shadeCol=clamp(vec3(.61)+pat*vec3(1.81,5.87,8.7),.41,1.57);
  diffuseColor.rgb*=mix(shadeCol,vec3(.36+.91*tide),ageC);
  valueC*=2.18;
 `:kind==='plaster'?`
  float roughC=clamp((valueC-.19)*.77,-.14,.12);
  diffuseColor.rgb*=(1.+roughC)*vec3(.97,.99,1.072);
  diffuseColor.rgb*=mix(1.,clamp(.28+tide*2.1,.27,.98),ageC);

 `:kind==='floor'?`
  diffuseColor.rgb*=mix(.72+pat*vec3(1.46,3.2,5.9),vec3(.53+tide*1.42),ageC);
 `:`
  diffuseColor.rgb*=.79+.41*valueC;
 `}
`;

// Keep walk geometry, door hinges, scrub masks and bounce unchanged.
// Material edits run *after* the common film response has been defined.
export class PassageFinish{
 private memory={value:new T.Vector3()};
 readonly shaft={value:0};
 private restore:Array<()=>void>=[];
 constructor(root:T.Group){
  const seen=new Set<T.Material>();
  root.traverse(obj=>{
   if(!(obj instanceof T.Mesh))return;
   const m=obj.material;
   if(!(m instanceof T.MeshStandardMaterial)||seen.has(m))return;
   const id=m.name.replace('mat_passage_','');if(!kind[id])return;
   seen.add(m);
   const old=m.onBeforeCompile,key=m.customProgramCacheKey;
   const grain=bindScan(m,kind[id]),soot=bindScan(m,'smokePaint');
   const overlay:typeof old=(s,r)=>{
    old.call(m,s,r);
    if(!s.fragmentShader.includes('vPassPos')||!s.uniforms.uSconces)return;
    Object.assign(s.uniforms,{coatGrain:grain,blackFall:soot,scar:this.memory});
    const use=surface(id);
    s.fragmentShader=`uniform sampler2D coatGrain;
     uniform sampler2D blackFall;
     uniform vec3 scar;
     ${reliefGLSL}
     ${brokenFan}
     `+s.fragmentShader
    .replace('#include <roughnessmap_fragment>',use+'\n#include <roughnessmap_fragment>')
    .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     float rawHeight=mix(valueC,tide,ageC*.78);
     normal=reliefNormal(normal,-vViewPosition,rawHeight,${id==='plaster'?'.0062':id==='brass'?'.00094':'.0027'}+ageC*.0048);
    `)
    .replace('#include <opaque_fragment>',`
    {
     vec3 nCorr=normalize(vec3(vec4(normal,0.)*viewMatrix));
     vec3 sightC=normalize(cameraPosition-wallWorld);
     float wallNear=0.,glintC=0.;
     for(int i=0;i<5;i++){
      vec3 toC=uSconces[i]-wallWorld;
      float d2=dot(toC,toC);
      float flick=.96+.04*sin(scar.z*9.1+27.6*float(i));
      float I=flick/(1.+3.18*d2);
      wallNear+=I;
      vec3 halfC=normalize(sightC+normalize(toC));
      float vein=pow(max(0.,dot(halfC,nCorr)),${id==='runner'?'9.':id==='floor'?'41.':'78.'});
      glintC+=vein*I;
     }
     float patchy=clamp((.19+4.8*tide)*(.8+.92*valueC),.22,1.47);
     vec3 dawnC=vec3(.63,.8,1.09);
     float gap=cutNear(wallWorld);
     float openC=1.-smoothstep(.015,.09,wallWorld.x-9.415);

     float softC=exp(-.61*abs(wallWorld.z-4.27)-.41*abs(wallWorld.y-4.5));
     float lampsOn=smoothstep(.06,.82,lampC);
     float occlusionC=1.-.21*smoothstep(.0,.09,liftEdge)*footShade;
     float beamStrength=max(0.,dot(nCorr,normalize(vec3(-1.,.69,1.057))));
     float brokenRay=gap*(2.45*openC+.078+beamStrength*.49);
     float pools=clamp(wallNear,0.,1.);
     vec3 warm=vec3(1.,.642,.331);
     vec3 outC=outgoingLight;
     outC*=mix(vec3(1.),vec3(1.,.948,.882)*(.72+.63*pools),lampsOn);
     outC+=warm*lampC*max(glintC,0.)*${id==='wood'?'1.02':id==='brass'?'3.1':id==='floor'?'.91':'.062'};
     outC+=warm*lampC*pow(pools,2.)*diffuseColor.rgb*.16;
     outC*=mix(1.,clamp(.277+tide*2.61,.38,1.19),ageC);
     vec3 damage=outC*dawnC+vec3(.095,.146,.241)*(.005+.131*softC)*patchy;
     damage+=dawnC*brokenRay*(.49+.51*patchy);
     damage+=vec3(.07,.125,.207)*.043*smoothstep(.48,.88,valueC);
     outgoingLight=mix(outC,damage,scar.y)*occlusionC;
     ${id==='globe'?'outgoingLight*=mix(.07,1.,lampsOn);':''}
    }
    #include <opaque_fragment>
    `)
   };
   m.onBeforeCompile=overlay;
   m.customProgramCacheKey=()=>key.call(m)+'-passage-scan-'+id;
   m.needsUpdate=true;
   this.restore.push(()=>{if(m.onBeforeCompile===overlay){m.onBeforeCompile=old;m.customProgramCacheKey=key;m.needsUpdate=true}})
  })
 }
 apply(moment:PassageMoment|undefined,cold:boolean,t:number){
  const roof=moment==='ashes';
  this.shaft.value=roof?1:0;
  this.memory.value.set(cold?1:moment==='warning'?.32:0,this.shaft.value,t)
 }
 dispose(){for(const restore of this.restore.splice(0))restore()}
}

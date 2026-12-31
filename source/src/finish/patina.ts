import {Mesh,MeshStandardMaterial,Object3D,Vector3} from 'three';
import {SITE,type View} from '../contracts';
import {BLOWS} from '../director/score';
import type {Cast} from '../director/actors';

/** Object-space fibres follow the rail into every age. Its tiny projected contact
 * shade comes from the same fingertip and wrist that actually reach the mark. */
const common=`
varying vec3 vMarkedTimber;
uniform vec3 contactTip;
uniform vec3 contactWrist;
uniform float charLevel;
uniform float rawLevel;
uniform float shoePrint;
uniform float inCut;
float railHash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float woodNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(railHash(i),railHash(i+vec2(1,0)),f.x),mix(railHash(i+vec2(0,1)),railHash(i+vec2(1)),f.x),f.y);
}
float shadowOfHand(vec3 p){
 vec3 l=contactWrist-contactTip;
 float t=clamp(dot(p-contactTip,l)/(dot(l,l)+.0000001),0.,1.);
 vec3 cp=mix(contactTip,contactWrist,t);
 float alt=max(0.,cp.y-p.y);
 float r=length(p.xz-cp.xz+alt*vec2(.32,-.2));
 return 1.-(.77-.45*t)*(1.-smoothstep(0.,.012+alt*.94+.026*t,r))*(1.-smoothstep(.012,.155,alt));
}
`;
const finish=`
 vec3 local=vMarkedTimber-vec3(7.22,4.05,5.3);
 if(abs(local.x)<.096 && local.y>-.118 && local.y<.016 && abs(local.z)<1.72){
   float fade=1.-smoothstep(.31,1.2,length(local));
   vec2 b=vec2(local.x+local.y*.54,local.z);
   float w=woodNoise(b*vec2(34.,8.));
   float arc=b.x+(.0021+.0043*w)*sin(15.*b.y+1.7*w)+w*.014;
   float lay=woodNoise(vec2(arc*210.,b.y*4.2))*.64+woodNoise(vec2(arc*630.,b.y*6.8))*.36;
   float pore=woodNoise(vec2(arc*1510.,b.y*65.));
   // At baton distance the 0.66 mm pores are smaller than a pixel.
   // Preserve the long grain and let only the pore contrast fade out.
   pore=mix(pore,.5,smoothstep(.24,1.14,fwidth(arc)*1510.));
   float vein=.4+.6*smoothstep(.095,.46,pore+.22*lay);
   float ridges=.68+.31*lay+.11*pore;
   float fissure=1.-smoothstep(.019,.08,abs(woodNoise(vec2(arc*327.,b.y*13.))-.47));
   fissure=mix(fissure,.13,smoothstep(.14,.62,fwidth(arc)*327.));
   float charLayer=mix(.80,1.13,lay)*(1.-.68*fissure);
   vec3 grain=vec3(.98,.92,.81)*ridges*vein;
   vec3 dull=mix(grain,vec3(charLayer),charLevel);
   outgoingLight*=mix(vec3(1.),dull,fade);
   outgoingLight+=fade*charLevel*vec3(.049,.021,.011)*(.14+lay*.49)*charLayer;
   outgoingLight=mix(outgoingLight,outgoingLight*vec3(.92,.79,.62),fade*rawLevel);
   // The honey edge is exposed end grain. Keep a narrow, deep shadow
   // at the bottom of the V even in the cool fill of the ending.
   if(inCut>.5){
    float line=b.y+.357*local.x;
    float pit=smoothstep(.0005,.0063,.0015-local.y);
    float bright=(1.-smoothstep(-.0022,.001,line))*(1.-pit);
    outgoingLight*=mix(.56,.84,bright)*(1.-.93*pit);
    // Grazing light cannot reach beneath the bevel. The irregular darker
    // lip breaks the long highlight before the chisel groove disappears.
    float lip=smoothstep(-.008,-.0055,line+.001*(lay-.4));
    outgoingLight*=.186+.814*lip;
    outgoingLight+=vec3(.146,.069,.017)*bright*lip*(.72+.22*lay);
   }
   if(shoePrint>.0&&abs(local.z)<.022&&abs(local.x)<.022){
    // The little dent faces the viewer at the blow. It misses the wood,
    // as does the part of the ferrule which bridges the chisel cut.
    vec2 xy=local.xz;float r=length(xy);
    float dt=dot(xy/max(.00001,r),vec2(.70,.714));
    float gap=smoothstep(.961,.989,dt);
    float aa=min(.0012,max(.00019,fwidth(r)));
    float line=1.-smoothstep(.00134,.00161+aa,abs(r-.0142+.00085*(lay-.46)));
    float ink=line*(1.-gap)*smoothstep(-.0032,.0014,local.y)*shoePrint;
    outgoingLight*=1.-ink*(.94-.26*pore);
    outgoingLight+=ink*vec3(.007,.004,.002);
   }
   outgoingLight*=shadowOfHand(vMarkedTimber);
 }
`;
export class Patina{
 private end={value:new Vector3(0,200,0)};
 private wrist={value:new Vector3(0,200,0)};
 private damaged={value:0};
 private fresh={value:0};
 private print={value:0};
 private wristObject:Object3D;
 constructor(root:Object3D,private actors:Cast){
  this.wristObject=actors.hands[0].root.getObjectByName('performer_wrist')!;
  for(const name of ['hero_box_remnant','hero_box_timber','hero_notch','hero_dismantled_rail']){
   const node=root.getObjectByName(name) as Mesh;
   const material=node.material as MeshStandardMaterial;
   material.customProgramCacheKey=()=> 'ttk/family-word/4';
   material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{contactTip:this.end,contactWrist:this.wrist,charLevel:this.damaged,rawLevel:this.fresh,
     shoePrint:this.print,inCut:{value:name==='hero_notch'?1:0}});
    shader.vertexShader='varying vec3 vMarkedTimber;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMarkedTimber=position;');
    shader.fragmentShader=common+shader.fragmentShader.replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>');
   }
  }
 }
 apply(v:View){
  this.print.value=v.era==='ruin'&&v.time>=BLOWS[2]?1:0;
  this.damaged.value=v.era==='ruin'?1:v.soot.hall;this.fresh.value=v.era==='timber'?1:0;
  const grip=this.actors.hands[0].root;
  if(this.actors.group.visible&&grip.visible&&Math.abs(grip.position.x-SITE.notch[0])<.6){
   this.end.value.copy(grip.position);this.wristObject.getWorldPosition(this.wrist.value);
   if(this.wrist.value.y-this.end.value.y>.116)this.wrist.value.lerp(this.end.value,.72)
  }else{this.end.value.set(0,200,0);this.wrist.value.copy(this.end.value)}
 }
}

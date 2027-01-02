import * as T from 'three';
import {TwinCandles} from '../surfaces/accessory';
import {PassageFinish,brokenFan,drifts} from '../surfaces/passage';
import {lightPassage} from '../boxpassage/bounce';
import type {Quality,Run,View} from '../contracts';
import {createLinenProbe} from '../linenProbe';
import {rodPose} from './rodPose';
import type {ClothMotion} from '../app/clothMotion';
import {createSconceChasing} from '../sconceChasing';
import {createPassageFilm} from '../passageFilm';
import {createBoxPassage,type BoxPassage} from '../boxpassage';
import {setBoxVisit} from '../theatre/boxThreshold';
import {PASSAGE_COUNT,PASSAGE_MIN_Z,PASSAGE_MAX_Z,samplePassage} from '../passageair';
import {mountRemnant} from '../vision/deposit';
import type {PassageMoment} from '../vision/path';
import {fogShader} from './transport';
import {passageAt} from '../app/passageReading';
import {clamp,ease} from './math';

// A single observer, one open door and one depth buffer. This material
// is only constructed when a visitor steps onto the first tier.
const air=`
#define alongRay throughHall
${fogShader}
#undef alongRay
uniform float transomLight;
${brokenFan}
uniform vec4 corridor[${PASSAGE_COUNT}];
vec4 corridorAt(float z){
 float cell=clamp((z-${PASSAGE_MIN_Z})*${PASSAGE_COUNT.toFixed(1)}/${(PASSAGE_MAX_Z-PASSAGE_MIN_Z).toFixed(2)}-.5,0.,${(PASSAGE_COUNT-1).toFixed(1)});
 int j=int(cell);
 return mix(corridor[j],corridor[min(j+1,${PASSAGE_COUNT-1})],fract(cell));
}
// The box backs onto a short reveal between the last hall voxel and
// the passage. Intersect it separately, so even an oblique ray through
// the doorway gets a sample. Never integrate behind the first surface.
vec2 spanIn(vec3 a,vec3 b,vec3 inv,float d){
 vec3 l=(a-eyePoint)*inv,h=(b-eyePoint)*inv;
 vec3 low=min(l,h),high=max(l,h);
 return vec2(max(0.,max(low.x,max(low.y,low.z))),min(d,min(high.x,min(high.y,high.z))));
}
vec3 alongRay(vec3 incoming){
 float depth=texture2D(distanceA,uvq).r;
 vec4 last=inverseEye*vec4(uvq*2.-1.,depth*2.-1.,1.);
 vec3 ray=last.xyz/last.w-eyePoint;
 float d=length(ray);
 vec3 dir=ray/max(.0001,d);
 vec3 inv=mix(vec3(-1.),vec3(1.),step(vec3(0.),dir))/max(abs(dir),vec3(.00001));
 vec2 passage=spanIn(vec3(9.35,3.10,${PASSAGE_MIN_Z}),vec3(12.08,6.08,${PASSAGE_MAX_Z}),inv,d);
 vec2 reveal=spanIn(vec3(8.60,3.10,4.84),vec3(9.35,5.14,5.66),inv,d);
 float phase=smokeA.y,transparency=1.;
 vec3 cloud=vec3(0.);
 bool towardHall=dir.x<0.;
 for(int section=0;section<2;section++){
  bool neck=(section==1)==towardHall;
  vec2 span=neck?reveal:passage;
  if(span.y<=span.x||smokeA.x<.001)continue;
  int count=neck?3:gasSteps;
  float stepM=(span.y-span.x)/float(count);
  vec3 p=eyePoint+dir*(span.x+(.36+.28*speck(gl_FragCoord.xy))*stepM);
  for(int i=0;i<12;i++){
   if(i>=count)break;
   vec4 a=corridorAt(p.z);
   float signZ=clamp((p.z-5.25)*1.75,-1.,1.);
   // A warm spill curls up under the lintel and moves both ways. Eddy
   // phase translates upwards, with no change to the field readings.
   float roll=texture(eddy,(p*1.72+vec3(-.14,-.57,-.59*signZ)*phase)/32.).r;
   float fine=texture(eddy,(p*4.73+vec3(.09,-1.1,-1.37*signZ)*phase)/32.).r;
   float swirl=.72*roll+.28*fine;
   float top=smoothstep(4.85,5.81,p.y+(swirl-.5)*.65);
   float layer=mix(a.y,a.x,top)*smoothstep(3.12,4.39,p.y);
   float plume=exp(-1.65*abs(p.z-5.25)-.74*max(0.,p.x-9.35));
   float haze=layer*(.44+1.04*swirl)*(.89+.68*top+.31*plume);
   float extinction=1.32*haze;
   if(neck){
    // Match the optical density of the last auditorium voxel to
    // the two local layers. The transfer has no feedback into P15.
    float mass=texture(gasA,vec3(1.,p.y/18.5,(p.z+24.)/46.)).r;
    float density=.75*mass/max(.055,1.-mass);
    float inside=.068*density/(1.+.133*density)*(.44+1.04*swirl);
    extinction=mix(inside,extinction,smoothstep(8.60,9.35,p.x));
   }
   float opacity=1.-exp(-stepM*extinction);
   vec3 color=mix(vec3(.048,.05,.058),vec3(.16,.116,.081),clamp(2.83*a.z,0.,1.));
   color+=vec3(.28,.114,.038)*a.z*plume;
   cloud+=transparency*opacity*color*(.76+.39*swirl);
   transparency*=1.-opacity;
   p+=dir*stepM;
  }
 }
 // Order reverses when the observer looks back into the corridor.
 vec3 hall=throughHall(towardHall?incoming:incoming*transparency+cloud);
 ${drifts}
 return towardHall?hall*transparency+cloud:hall;
}`;

export class FirstTier{
 readonly model:BoxPassage;
 private remnant?:ReturnType<typeof mountRemnant>;
 private rod?:ReturnType<typeof createLinenProbe>;
 private tip=new T.Vector3();
 private grip=new T.Vector3();
 private quality:Quality;
 readonly chasing:ReturnType<typeof createSconceChasing>;
 readonly film:ReturnType<typeof createPassageFilm>;
 readonly lamplight:ReturnType<typeof lightPassage>;
 readonly post:T.ShaderMaterial;
 private finish:PassageFinish;
 private tapers:TwinCandles;
 readonly field=new Float32Array(PASSAGE_COUNT*4);
 private sootStrip=new Float32Array(PASSAGE_COUNT);
 constructor(private theatre:T.Group,q:Quality,filter:T.ShaderMaterial,compose:(s:string)=>string){
  this.quality=q;this.model=createBoxPassage(q);
  this.film=createPassageFilm(this.model.root,q);
  this.lamplight=lightPassage(this.model.root);
  this.tapers=new TwinCandles(this.model.root);
  this.chasing=createSconceChasing(this.model.root,q);
  this.finish=new PassageFinish(this.model.root);
  this.post=new T.ShaderMaterial({
   uniforms:{...filter.uniforms,corridor:{value:this.field},transomLight:this.finish.shaft},depthTest:false,depthWrite:false,
   vertexShader:filter.vertexShader,fragmentShader:compose(air)
  })
 }
 show(view:View,door:number,run?:Run,tick=0,cold=false,rub?:ClothMotion,eye?:T.Vector3,vision?:PassageMoment,visitors?:readonly T.Vector4[]){
  this.lamplight.apply(visitors);
  this.finish.apply(vision,cold,view.time);
  if(vision)(this.remnant??=mountRemnant(this.model.root)).apply(vision);
  else this.unmount();
  setBoxVisit(this.theatre,true);
  this.model.root.visible=true;
  if(run)samplePassage(run,tick,this.field);
  else this.field.fill(0);
  const soot=passageAt(this.field,5.25,3);
  const lamps=cold?0:run?(.78*(1-ease(60,415,tick))+.06)*(1-clamp(soot*2.8)):.89+.08*view.age;
  // Extinction is resolved locally in the post pass. Avoid adding the
  // isolated showcase's uniform smoky sheet over a still-clear far end.
  for(let i=0;i<PASSAGE_COUNT;i++)this.sootStrip[i]=clamp(this.field[i*4+3]*1.55);
  const state={door,age:view.age,lamps,smoke:0,soot:clamp(soot*1.55),sootStrip:this.sootStrip};
  this.model.apply(state);
  this.tapers.show(!cold&&vision==='night'&&!run,lamps,this.chasing);
  this.film.wipe(rub?.amount(0)??0,rub?.amount(1)??0);
  if(rub&&eye&&rub.side!==null&&rodPose(this.tip,this.grip,eye,rub)){
   if(!this.rod){
    this.rod=createLinenProbe(this.quality);
    this.model.root.add(this.rod.root)
   }
   const dirt=passageAt(this.field,rub.side?9.25:5.25,3)*rub.amount(rub.side);
   this.rod.pose(this.tip,this.grip,dirt,rub.press);
   this.rod.root.visible=true
  }else if(this.rod)this.rod.root.visible=false
 }
 private unmount(){
  if(this.remnant){this.remnant.dispose();this.remnant=undefined}
 }
 hide(){
  this.unmount();
  if(!this.model.root.visible)return;
  this.model.root.visible=false;
  setBoxVisit(this.theatre,false)
 }
 dispose(){
  this.hide();this.rod?.dispose();this.post.dispose();this.finish.dispose();this.chasing.dispose();this.tapers.dispose();this.lamplight.dispose();this.film.dispose();this.model.dispose()
 }
}

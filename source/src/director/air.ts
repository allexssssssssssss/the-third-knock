import * as T from 'three';
import {chalkLift} from './actors';
import {SnapCord} from './snapCord';
import {fallTime} from './score';
import {morningLight} from './nightClock';
import type {View,Frame} from '../contracts';
import {sunriseAt} from './afterlight';
import {clamp,ease,pulse,seeded} from './math';
/** Render-only cues, never inputs to the model. All motion is absolute in time. */
export type Weather={t:number,fire:number,haze:number,smoke:number,evening:number,day:number,ash:number,burn:number,glow:number};
export function atmosphere(view:View,frame?:Frame,source?:number):Weather {
 const t=view.time,night=view.era==='night',ruin=view.era==='ruin',warm=view.era==='opera';
 const ash=view.soot.hall;
 if(frame){
  const z=frame.zones;
  const out=frame.contained?1-ease(.01,.28,z.stage.heat):0;
  return {t,fire:source??clamp(z.stage.heat*1.4)*(1-out),haze:clamp(z.stage.smoke*1.4),smoke:clamp(z.hall.smoke*1.34),evening:0,day:.89*sunriseAt(frame.tick),ash,burn:ease(.26,.74,z.hall.heat)*(.12+.88*ash),glow:clamp(z.roof.heat)}
 }
 const cold=night&&t<8,first=cold?1-ease(4.09,4.73,t):0;
 // The spatial volume has faded out at dawn. Never reintroduce a full
 // bank of smoke when the renderer falls back to a little drifting ash.
 const remains=ruin?.21*ease(141,145,t):1;
 const smoke=first*.36+remains*pulse(108,118,135,150,t)*(.76-.45*pulse(114,119.4,135,141,t));
 return {t:cold?fallTime(t):t,fire:first*.86+pulse(108,119,128,141,t),haze:first*.61+remains*pulse(108,115,134,152,t)*.76,smoke,
  evening:warm||view.era==='repaired'?1:cold?1-first:0,day:ruin||night?morningLight(t):view.era==='timber'||view.era==='dismantled'?.9:0,
  ash,burn:first*.54+pulse(116,124,130,141,t)*.63,glow:first*.86+pulse(117,124,130,141,t)*.79}
}
const spriteVert=`
 attribute vec4 seed;uniform float tm;uniform float fx;uniform float pixel;uniform float range;
 varying float intensity;varying float aSeed;varying float height;
 void main(){
  float s=seed.w; vec3 p=position;
  aSeed=seed.z;float y=fract(seed.y+tm*(.036+seed.x*.047));
  if(fx<.5){
   p.y=.05+y*16.;p.x+=sin(y*5.+seed.x*21.)*.93;p.z+=cos(seed.y*15.+tm*.55)*.72;
   if(p.z<0.)p.z=min(-.42,p.z);
  }else if(fx<1.5){
   y=fract(seed.y+tm*(.074+.16*seed.x));p.y=18.-18.97*y;p.x+=sin(tm*.62+seed.z*15.)*.28;p.z+=cos(tm*.5+seed.x*13.)*.36;
  }else if(fx<2.5){
   y=fract(seed.y+tm*(.18+.17*seed.x));p.y+=y*8.3;p.x+=sin(y*4.+seed.z*15.)*.42;
  }else{
   y=fract(seed.y+tm*(.46+.27*seed.x));p.y+=y*range*(.4+seed.z*.94);p.x+=sin(y*2.8+tm*2.+seed.z*23.)*.32;
  }
  vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;float d=-eye.z;
  gl_PointSize=clamp(s*pixel/max(.02,d),1.,fx<.5?540.:fx>2.5?190.:12.);
  intensity=smoothstep(0.,.18,y)*(1.-smoothstep(.65,1.,y))*smoothstep(.32,2.,d);height=y;
 }`;
const spriteFrag=`
 uniform float tm;uniform float fx;uniform float alpha;uniform vec3 tint;
 varying float intensity;varying float aSeed;varying float height;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),a.x),a.y);}
 void main(){
  vec2 q=gl_PointCoord-.5; vec3 c=tint;
  float a=0.;
  if(fx<.5||fx>2.5){
   vec2 p=q*4.+aSeed*30.+vec2(.09*tm,.2*tm);
   float n=.6*noise(p)+.29*noise(p*2.5)+.11*noise(p*6.);
   if(fx<.5){a=(1.-smoothstep(.07,.5,length(q)))*smoothstep(.15,.75,n);c*=.54+.6*n;}
   else{q.x*=2.1;q.y*=.94;q.x+=.19*(n-.5); a=(1.-smoothstep(.03,.49,length(q)))*n;c=mix(tint,vec3(1.,.72,.19),(1.-height)*n);}
  }else{a=1.-smoothstep(.07,.48,length(q));}
  gl_FragColor=vec4(c,a*intensity*alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
function cloud(seed:number,n:number,kind:number,spread:number[],offset:number[],size:number,color:number){
 const rng=seeded(seed);const vertex:number[]=[],seeds:number[]=[];
 for(let i=0;i<n;i++){
  for(let j=0;j<3;j++)vertex.push(offset[j]+(rng()-.5)*spread[j]);
  seeds.push(rng(),rng(),rng(),size*(.35+.86*rng()))
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertex,3));geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,4));
 const mat=new T.ShaderMaterial({vertexShader:spriteVert,fragmentShader:spriteFrag,
  uniforms:{tm:{value:0},fx:{value:kind},alpha:{value:0},pixel:{value:600},range:{value:5.65},tint:{value:new T.Color(color)}},
  transparent:true,depthWrite:false,blending:kind===0?T.NormalBlending:T.AdditiveBlending});
 const p=new T.Points(geo,mat);p.frustumCulled=false;p.renderOrder=kind===0?8:9;return p
}
export class Air{
 group=new T.Group();
 private plumes=[
  cloud(81,49,0,[10,0,6],[-.3,0,-4],5.45,0x644d43),
  cloud(91,82,0,[13,0,14],[0,0,9],5.57,0x81726d),
  cloud(161,1570,1,[14,0,19],[0,0,10],.026,0xffdf9d),
  cloud(233,510,2,[13,1,14],[0,-.32,8],.032,0xff712d),
  cloud(241,168,3,[10,1,4],[-.6,.45,-3.8],2.54,0xff4b13),
  cloud(311,87,3,[2,1,12],[-6,.36,8],2.24,0xff440e),
  cloud(322,89,3,[2,1,12],[6,.52,8],2.76,0xff5013),
  cloud(410,143,2,[7,7,8],[0,6,9.95],.026,0xff812b)
 ];
 private cord=new SnapCord();
 constructor(){
  for(const p of this.plumes)this.group.add(p);
  this.group.add(this.cord.group);
 }
 apply(w:Weather,v:View,pixel:number,story:boolean,dust=0,spatial=false){
  const power=[(spatial?.065:.65)*w.haze,(spatial?0:.55)*w.smoke,.43+w.day*.38,.94*w.burn,(spatial?0:.125)*w.fire,(spatial?0:.24)*w.burn,(spatial?0:.29)*w.burn,w.glow];
  for(let i=0;i<this.plumes.length;i++){
   const p=this.plumes[i];p.visible=power[i]>.004;const u=p.material.uniforms;
   u.tm.value=w.t+(i===2?dust:0);u.alpha.value=power[i];u.pixel.value=pixel*.91;
   if(i===1)u.tint.value.set(w.day>.1?0xabaaa1:0x816856);
   if(i>=4&&i<7)u.range.value=1.1+power[i]*7.9
  }
  this.cord.group.visible=story&&w.t>=11&&w.t<18.4;
  if(this.cord.group.visible)this.cord.apply(w.t,chalkLift(w.t));
 }
 dispose(){
  this.group.traverse(obj=>{if(obj instanceof T.Mesh||obj instanceof T.Points){obj.geometry.dispose();obj.material.dispose();if(obj instanceof T.InstancedMesh)obj.dispose()}})
 }
}

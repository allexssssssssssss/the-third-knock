import {DoubleSide,Mesh,ShaderMaterial,type Group,type BufferGeometry} from 'three';
import type {Quality} from '../contracts';
import {district} from './district';

export type FoyerOutlook={update(day:number,smoke:number):void;apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Group,{quality:Quality;handle:FoyerOutlook}>();
const inert:FoyerOutlook={update(){},apply(){},dispose(){}};
const unit=(x:number)=>Number.isFinite(x)?Math.max(0,Math.min(x,1)):0;

const vertexShader=`
 attribute float signal;
 varying vec3 panePt,eye,tint;
 varying float lamp;
 void main(){
  panePt=position;
  eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
  tint=color;
  lamp=signal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const fragmentShader=`
 uniform float day,smoke;
 varying vec3 panePt,eye,tint;
 varying float lamp;
 void main(){
  // Front plane of the seven real reveals. The original depth buffer
  // clips the full thickness, muntins, railings and curtains.
  vec3 ray=panePt-eye;
  vec2 hit=eye.xy+ray.xy*((2.90-eye.z)/ray.z);
  if(abs(hit.x)>17.245 || abs(mod(hit.x+2.6,5.2)-2.6)>1.645 ||
     hit.y<.47 || hit.y>5.12)discard;
  float distanceM=length(ray);
  float elevation=smoothstep(.02,.84,ray.y/distanceM);
  vec3 haze=mix(vec3(.026,.043,.079),vec3(.69,.755,.83),day);
  vec3 zenith=mix(vec3(.006,.013,.037),vec3(.215,.464,.88),day);
  vec3 col=mix(haze,zenith,elevation);
  if(lamp>=0.){
   vec3 stone=tint*mix(vec3(.035,.062,.123),vec3(.83,.934,1.08),day);
   float warm=smoothstep(.04,.18,lamp-day*.90);
   stone=mix(stone,vec3(.91,.423,.127)*(.62+.32*lamp),warm);
   float veil=.064+.65*smoothstep(14.,53.,distanceM);
   col=mix(stone,haze,veil);
  }
  gl_FragColor=vec4(mix(col,vec3(.114,.105,.116),smoke*.58),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

// windowBay also bakes three toy rooftops per bay into joinery. Select
// their 63 boxes spatially, never by insertion order. Fail closed if
// a later revision changes the batch layout.
function withoutMiniatures(g:BufferGeometry){
 const p=g.attributes.position,id=g.index;
 if(!id)return;
 const keep:number[]=[];
 for(let i=0;i<id.count;i+=3){
  const a=id.getX(i),b=id.getX(i+1),c=id.getX(i+2);
  if(Math.min(p.getZ(a),p.getZ(b),p.getZ(c))>4.8&&
     Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<5.7&&
     Math.max(p.getY(a),p.getY(b),p.getY(c))<2.4)continue;
  keep.push(a,b,c)
 }
 if(id.count-keep.length!==63*36)return;
 const copy=g.clone();copy.setIndex(keep);return copy
}

export function createFoyerOutlook(root:Group,quality:Quality):FoyerOutlook{
 if(root.name!=='annex_foyer')return inert;
 const prior=live.get(root);
 if(prior?.quality===quality)return prior.handle;
 prior?.handle.dispose();
 const sky=root.getObjectByName('daylight'),detail=root.getObjectByName('joinery');
 if(!(sky instanceof Mesh)||!(detail instanceof Mesh)||!sky.parent||sky.parent!==detail.parent||
    sky.material.name!=='annex_sky'||sky.geometry.index?.count!==7*36)return inert;
 const original:BufferGeometry=detail.geometry,trimmed=withoutMiniatures(original);
 if(!trimmed)return inert;
 const visible=sky.visible,uniforms={day:{value:0},smoke:{value:0}};
 const mat=new ShaderMaterial({vertexShader,fragmentShader,uniforms,side:DoubleSide,vertexColors:true});
 mat.name='foyer_air';
 const block=new Mesh(district(quality),mat);
 block.name='foyer_outlook';
 block.userData={evidence:'invented',basis:'Imagined pre-1873 Paris street and roofs beyond the public foyer. No surveyed sightline.'};
 sky.parent.add(block);
 let dead=false;
 const handle:FoyerOutlook={
  update(day,smoke){
   if(dead)return;
   uniforms.day.value=unit(day);uniforms.smoke.value=unit(smoke)
  },
  apply(on){
   if(dead)return;
   block.visible=on;
   sky.visible=on?false:visible;
   if(detail.geometry===original||detail.geometry===trimmed)detail.geometry=on?trimmed:original
  },
  dispose(){
   if(dead)return;
   handle.apply(false);dead=true;live.delete(root);
   original.removeEventListener('dispose',handle.dispose);
   block.removeFromParent();block.geometry.dispose();mat.dispose();trimmed.dispose()
  }
 };
 original.addEventListener('dispose',handle.dispose);
 live.set(root,{quality,handle});handle.apply(true);
 return handle
}

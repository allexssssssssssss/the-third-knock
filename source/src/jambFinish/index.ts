import type {DataTexture,Group,Mesh,MeshStandardMaterial} from 'three';
import type {Quality} from '../contracts';
import {surface,type Finish} from './surface';
import {makeGrain} from './grain';

const parts:Record<string,Finish>={
 proscenium_frame:'stone',proscenium_gilt:'gilt',proscenium_velvet_panels:'velvet',
 device_bottom_beam:'iron',device_right_guide_channel:'iron'
};

function dress(source:MeshStandardMaterial,kind:Finish,q:Quality,grain:DataTexture,guide:Mesh){
 // Preserve the host materials and their IDs. Replacing the iron with
 // a clone changes which face wins a coplanar depth test in the hall.
 const m=source;
 const keyDescriptor=Object.getOwnPropertyDescriptor(m,'customProgramCacheKey');
 const hookDescriptor=Object.getOwnPropertyDescriptor(m,'onBeforeCompile');
 const prior=source.customProgramCacheKey,base=prior.call(source),before=source.onBeforeCompile;
 const key=()=>base+'/jamb/1/'+kind+'/'+q;
 const hook:MeshStandardMaterial['onBeforeCompile']=(s,r)=>{
  before.call(source,s,r);
  const {cut,fragment}=surface(kind,q,!!s.uniforms.benchState);
  s.uniforms.jambGrain={value:grain};
  s.vertexShader='varying vec3 jambPoint;\n'+s.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n jambPoint=position;');
  if(kind==='iron'){
   s.uniforms.jambTrack={value:guide.matrixWorld};
   const v='varying vec3 jambSeat;\n';
   s.vertexShader=v+'uniform mat4 jambTrack;\n'+s.vertexShader.replace('jambPoint=position;',
    'jambPoint=position; jambSeat=(inverse(jambTrack)*modelMatrix*vec4(position,1.)).xyz;');
   s.fragmentShader=v+s.fragmentShader
  }
  const end='#include <clearcoat_normal_fragment_begin>';
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+cut)
   .replace(end,fragment+'\n'+end)
 };
 m.customProgramCacheKey=key;m.onBeforeCompile=hook;m.needsUpdate=true;
 function release(){
  if(m.onBeforeCompile===hook){
   if(hookDescriptor)Object.defineProperty(m,'onBeforeCompile',hookDescriptor);
   else Reflect.deleteProperty(m,'onBeforeCompile')
  }
  if(m.customProgramCacheKey===key){
   if(keyDescriptor)Object.defineProperty(m,'customProgramCacheKey',keyDescriptor);
   else Reflect.deleteProperty(m,'customProgramCacheKey')
  }
  m.needsUpdate=true
 }
 return release
}

/** Install after InteriorFinish, remove before its owner. No per-frame
 * updates. Neither the device's physical datum nor its chalk is touched. */
export function createJambFinish(root:Group,q:Quality){
 const grain=makeGrain(q);
 const variants=new Map<MeshStandardMaterial,ReturnType<typeof dress>>();
 let live=true;
 function dispose(){
  if(!live)return;
  live=false;
  for(const release of variants.values())release();
  grain.dispose();variants.clear()
 }
 try{
  const guide=root.getObjectByName('device_right_guide_channel') as Mesh;
  for(const [name,kind] of Object.entries(parts)){
   const mesh=root.getObjectByName(name) as Mesh;
   const old=mesh?.material as MeshStandardMaterial;
   if(variants.has(old))continue;
   if(!old?.isMeshStandardMaterial||old.customProgramCacheKey().includes('/jamb/'))throw Error('Missing or already finished '+name);
   variants.set(old,dress(old,kind,q,grain,guide))
  }
 }catch(e){dispose();throw e}
 return {dispose}
}

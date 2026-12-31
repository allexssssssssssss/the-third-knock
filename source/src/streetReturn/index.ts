import type {Group,Material,Mesh} from 'three';
import type {Quality} from '../contracts';
import type {StreetReading} from '../director/streetTime';
import {updateField} from './field';
import {vertex,fragment,receive,shade} from './shader';

const mounted=new WeakSet<Material>();
export function createStreetReturn(root:Group,quality:Quality){
 const materials=new Set<Material>();
 for(const o of root.children){
  const mesh=o as Mesh;
  if(!/^((rental)|(rooms))_[012]$/.test(o.name)||!mesh.isMesh)continue;
  if(!mesh.geometry.hasAttribute('tenancy')||Array.isArray(mesh.material)||mounted.has(mesh.material))
   throw new Error('Street return needs the finished, unmodified neighbour batches');
  materials.add(mesh.material)
 }
 if(!materials.size)throw new Error('Missing neighbour batches');
 const lamps={value:new Float32Array(40)},enabled={value:0};
 const undo:(()=>void)[]=[];
 for(const mat of materials){
  const old=mat.onBeforeCompile,key=mat.customProgramCacheKey;
  const compile:Material['onBeforeCompile']=function(shader,r){
   old.call(mat,shader,r);
   shader.uniforms.srBands=lamps;
   shader.uniforms.srEnabled=enabled;
   shader.vertexShader=vertex+shader.vertexShader.replace('#include <project_vertex>',receive);
   shader.fragmentShader=fragment+shader.fragmentShader.replace('#include <opaque_fragment>',shade);
  };
  const cache=()=>key.call(mat)+'-street-return-1-'+quality;
  mat.onBeforeCompile=compile;mat.customProgramCacheKey=cache;mat.needsUpdate=true;
  mounted.add(mat);
  undo.push(()=>{
   if(mat.onBeforeCompile===compile)mat.onBeforeCompile=old;
   if(mat.customProgramCacheKey===cache)mat.customProgramCacheKey=key;
   mat.needsUpdate=true;mounted.delete(mat)
  })
 }
 function apply(s:StreetReading,power:readonly number[]){
  if(undo.length)enabled.value=updateField(lamps.value,s,power)
 }
 function dispose(){
  enabled.value=0;lamps.value.fill(0);
  for(const f of undo)f();
  undo.length=0;materials.clear()
 }
 return {apply,dispose}
}

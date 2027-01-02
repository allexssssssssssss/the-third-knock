import * as T from 'three';
import type {Run} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {roomFirePower,VISIBLE_TONGUE} from '../sim/gallerySignal';
import {exposure,hem,smooth,station} from './field';
import {stainShader} from './scorch';
import {tongueShader} from './tongues';

/** Attach once to the private resources of a foyer. No extra mesh,
 * transparent pass, light, GPU texture or per-frame geometry upload. */
export function createFoyerCombustion(root:T.Group,volumes:T.Group){
 const burn={value:new T.Vector4()},tieLoss={value:0},leaf={value:new T.Vector2()};
 const left=[{value:new T.Vector4()},{value:new T.Vector4()}];
 const right=[{value:new T.Vector4()},{value:new T.Vector4()}];
 const materials=new Set<T.MeshStandardMaterial>();
 root.traverse(o=>{
  if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial)materials.add(o.material)
 });
 for(const m of materials){
  const kind=m.name.slice(6);
  if(!m.name.startsWith('annex_')||!['plaster','floor','wood','velvet','gold'].includes(kind))continue;
  const old=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'_foyer_char';
  m.onBeforeCompile=function(shader,r){
   old.call(this,shader,r);
   shader.uniforms.foyerBurn=burn;shader.uniforms.tieLoss=tieLoss;
   stainShader(shader,kind)
  }
 }
 for(const o of volumes.children){
  if(!(o instanceof T.Mesh)||o.name!=='stage-radiance')continue;
  const m=o.material as T.ShaderMaterial;
  const cloth=o.position.z>0,k=o.position.x<0?0:1;
  const old=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+(cloth?'_foyer_fold':'_foyer_leaf');
  m.onBeforeCompile=function(shader,r){
   old.call(this,shader,r);
   if(cloth){shader.uniforms.foyerLeft=left[k];shader.uniforms.foyerRight=right[k]}
   else shader.uniforms.foyerLeaf=leaf;
   tongueShader(shader,cloth)
  }
 }
 const delays=[station(-5.2,-1),station(-5.2,1),station(0,1),station(5.2,-1)];
 return (run:Run|undefined,tick:number,door:number,glow:number,collapse:number)=>{
  const s=run?galleryAt(run,'foyer',tick):null;
  const seconds=run&&s?exposure(run,s):0;
  const power=roomFirePower(glow,collapse,5);
  const fire=power>VISIBLE_TONGUE?Math.sqrt(power):0;
  // Upper folds may be toasted in a hot but unignited room. A plate
  // suppresses current flame, never the earlier loss of material.
  tieLoss.value=collapse;
  burn.value.set(seconds,s?smooth(.44,7.12,s.dose):0,Math.sqrt(glow),fire);
  const rot=door*Math.PI*.5,c=Math.cos(rot),sn=Math.sin(rot);
  leaf.value.set(1.14-.13*c-.061*sn,-2.975-.13*sn+.061*c);
  for(let k=0;k<2;k++){
   hem(left[k].value,seconds-delays[2*k]);
   hem(right[k].value,seconds-delays[2*k+1])
  }
 }
}

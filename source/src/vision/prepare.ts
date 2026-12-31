import {Group,Mesh,MeshStandardMaterial,type Camera,type Scene,type WebGLRenderer,type WebGLRenderTarget} from 'three';
import {mountRemnant} from './deposit';

// Cold walk page only, before the first interactive frame. Queue programs
// against the real light rig and target. Never render the hidden tier or
// wait on the GPU. Stage owns this tier for subsequent walks and visits.
export function preparePassage(r:WebGLRenderer,root:Group,scene:Scene,camera:Camera,target:WebGLRenderTarget){
 const list=new Group(),seen=new Set<MeshStandardMaterial>();
 root.traverse(o=>{
  if(!(o instanceof Mesh))return;
  const m=o.material;
  if(!(m instanceof MeshStandardMaterial)||!m.name.startsWith('mat_passage_')||seen.has(m))return;
  // Like openingList, borrow references without changing parentage.
  seen.add(m);list.children.push(o)
 });
 // These also enter the ticket frustum behind the wall. A different
 // interior may omit them. No temporary geometry or material is needed.
 for(const name of ['store_flats_canvas_front','dome_fresco_left_breach','chalk_mark']){
  const mesh=scene.getObjectByName(name);
  if(mesh instanceof Mesh)list.children.push(mesh)
 }
 const old=r.getRenderTarget(),film=mountRemnant(root);
 try{
  r.setRenderTarget(target);
  r.compile(list,camera,scene)
 }finally{
  film.dispose();
  r.setRenderTarget(old)
 }
}

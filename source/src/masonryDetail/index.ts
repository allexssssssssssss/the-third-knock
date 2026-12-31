import {Group,Mesh,type MeshStandardMaterial,type Object3D,Vector2} from 'three';
import type {Quality} from '../contracts';
import {stoneGLSL} from './stone';

const targets=['hall_shell','stage_shell','attic','stepped_crown','fly_tower_gable'];
type Wall=Mesh<import('three').BufferGeometry,MeshStandardMaterial>;

// Both wall materials are shared by other cuts including timber and slate.
// Patch a private copy per original. Keep the street origin, damage uniforms,
// shader customisations and render state of the existing street.
function dressed(source:MeshStandardMaterial,state:Vector2,q:Quality){
 const copy=source.clone();
 copy.name=source.name+'_working_stone';
 copy.customProgramCacheKey=()=>source.customProgramCacheKey()+'|working-stone-1-'+q;
 copy.onBeforeCompile=(shader,renderer)=>{
  source.onBeforeCompile(shader,renderer);
  if(!shader.vertexShader.includes('#include <project_vertex>')||
     !shader.fragmentShader.includes('#include <common>')||
     !shader.fragmentShader.includes('#include <roughnessmap_fragment>')||
     !shader.fragmentShader.includes('float dust='))return;
  shader.uniforms.masonryWork={value:state};
  // Every cut here is made in shop coordinates, without instancing.
  shader.vertexShader='varying vec3 wallFace;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   wallFace=vec3(normal.x,normal.z,color.r);
  `);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\n'+stoneGLSL(q))
   .replace('#include <roughnessmap_fragment>',`
    diffuseColor.rgb*=dressedFace(street,dust);
    #include <roughnessmap_fragment>
   `)
 };
 return copy
}

/** Conjectural work in progress. The original mesh, indices and lights stay put. */
export function createMasonryDetail(root:Object3D,quality:Quality){
 const state=new Vector2();
 const copies=new Map<MeshStandardMaterial,MeshStandardMaterial>();
 const walls:{mesh:Wall;before:MeshStandardMaterial;working:MeshStandardMaterial}[]=[];
 for(const name of targets){
  const mesh=root.getObjectByName(name) as Wall|undefined;
  if(!mesh?.isMesh||!mesh.geometry.hasAttribute('color'))continue;
  const before=mesh.material;
  if(before?.name!=='street_hall'&&before?.name!=='street_stage')continue;
  let working=copies.get(before);
  if(!working){working=dressed(before,state,quality);copies.set(before,working)}
  walls.push({mesh,before,working})
 }
 let active=false,done=false;
 function update(enabled:boolean,progress:number){
  if(done)return;
  const on=enabled&&Number.isFinite(progress)&&progress>=.151&&progress<.987;
  if(on){
   // Limewash closes the face only after the gantry has come down.
   const t=Math.max(0,(progress-.922)/(.987-.922));
   state.set(progress,1-t*t*(3-2*t))
  }
  if(active===on)return;
  active=on;
  for(const w of walls){
   if(on&&w.mesh.material===w.before)w.mesh.material=w.working;
   if(!on&&w.mesh.material===w.working)w.mesh.material=w.before
  }
 }
 // For the existing idle r.compile(group,camera,street.scene). The renderer
 // takes the lights and fog from street.scene, the target from its current
 // render state. Never reparent the live walls. The throwaway group borrows
 // geometry owned by Street and materials owned solely by this detail.
 function preload(){
  const group=new Group();
  for(const [initial,working] of copies){
   const {mesh}=walls.find(w=>w.before===initial)!;
   const proxy=new Mesh(mesh.geometry,working);
   proxy.name=mesh.name;proxy.layers.mask=mesh.layers.mask;
   proxy.receiveShadow=mesh.receiveShadow;proxy.castShadow=mesh.castShadow;
   proxy.matrixWorld.copy(mesh.matrixWorld);
   group.add(proxy)
  }
  return group
 }
 function dispose(){
  if(done)return;
  update(false,0);done=true;
  for(const m of copies.values())m.dispose();
  copies.clear();walls.length=0
 }
 return {update,preload,dispose}
}

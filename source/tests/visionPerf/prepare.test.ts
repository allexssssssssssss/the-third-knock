import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {FirstTier} from '../../src/director/firstTier';
import {preparePassage} from '../../src/vision/prepare';
import {mountRemnant} from '../../src/vision/deposit';

type PassageMesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Shader=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];

for(const q of ['low','high'] as const)test('First-tier link borrows the real passage, never draws or owns it · '+q,()=>{
 const theatre=new T.Group(),filter=new T.ShaderMaterial();
 const tier=new FirstTier(theatre,q,filter,s=>s);
 const root=tier.model.root,scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const target=new T.WebGLRenderTarget(),old=new T.WebGLRenderTarget();
 const unrelated=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
 const optional=unrelated.clone();optional.name='chalk_mark';
 root.visible=false;root.add(unrelated);scene.add(root,optional);
 const plaster=root.getObjectByName('passage_plaster_shell') as PassageMesh;
 const mat=plaster.material,parent=plaster.parent;
 assert(parent&&parent.parent===root);
 let current=old,calls=0,fail=false,draw=0,released=0;
 const before=mat.onBeforeRender;
 mat.onBeforeRender=function(...args){draw++;before.call(this,...args)};
 const drawHook=mat.onBeforeRender,compileHook=mat.onBeforeCompile,key=mat.customProgramCacheKey;
 const original=root.children.slice();
 const standard=new Set<T.MeshStandardMaterial>();
 root.traverse(o=>{
  if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&o!==unrelated)standard.add(o.material)
 });
 const table:{uniforms?:Shader['uniforms']}={};
 const compile=()=>{
  const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}} as Shader;
  mat.onBeforeCompile(shader,r);
  return shader
 };
 const r={
  getRenderTarget:()=>current,
  setRenderTarget:(t:T.WebGLRenderTarget)=>{current=t},
  properties:{get:(m:T.Material)=>{assert(m===mat);return table}},
  compile:(items:T.Group,c:T.Camera,s:T.Scene)=>{
   calls++;
   assert.equal(current,target);assert(s===scene);assert(c===camera);
   assert(!items.children.includes(unrelated));
   assert(items.children.includes(optional));assert(optional.parent===scene);
   const linked=items.children.filter(o=>o!==optional).map(o=>(o as PassageMesh).material);
   assert.equal(linked.length,standard.size);
   for(const material of standard)assert(linked.includes(material),material.name);
   assert(plaster.parent===parent);assert(!root.visible);
   table.uniforms=compile().uniforms;
   assert.equal(table.uniforms.ttkRemnant.value,0);
   assert.deepEqual(table.uniforms.uPassageWipe.value.toArray(),[.47,.13]);
   if(fail)throw new Error('simulated link error')
  }
 } as unknown as T.WebGLRenderer;
 mat.addEventListener('dispose',()=>released++);
 const intact=()=>{
  assert.equal(current,old);assert(plaster.parent===parent);assert(root.parent===scene);
  assert(!root.visible);assert.equal(root.children.length,original.length);
  original.forEach((o,i)=>assert(root.children[i]===o));
  assert.equal(mat.customProgramCacheKey,key);assert.equal(mat.onBeforeCompile,compileHook);
  assert.equal(mat.onBeforeRender,drawHook);assert.equal(released,0)
 };
 try{
  tier.film.wipe(.47,.13);
  const clean=compile().fragmentShader;
  const link=()=>preparePassage(r,root,scene,camera,target);
  fail=true;assert.throws(link,/simulated link error/);intact();
  fail=false;link();intact();
  assert.equal(calls,2);assert.equal(draw,0);assert.equal(compile().fragmentShader,clean);
  for(const ordinary of [false,true,false]){
   // WebGLRenderer retains a program per key but a single uniform table.
   // Replace it with ordinary room uniforms as happens after a detour.
   if(ordinary){
    table.uniforms=compile().uniforms;
    assert(!table.uniforms.ttkRemnant)
   }
   const visit=mountRemnant(root);
   try{
    visit.apply('warning');
    const start:number=draw;
    mat.onBeforeRender(r,scene,camera,plaster.geometry,plaster,new T.Group());
    assert.equal(draw,start+1);assert.equal(mat.onBeforeRender,drawHook);
    const u=table.uniforms!.ttkRemnant;
    assert.equal(u.value,.32);
    for(const [moment,value] of [['night',0],['ashes',1],['warning',.32],['alarm',0],['ashes',1]] as const){
     visit.apply(moment);assert.equal(u.value,value)
    }
    visit.dispose();assert.equal(u.value,0);intact();
    assert.equal(compile().fragmentShader,clean)
   }finally{visit.dispose()}
  }
 }finally{
  unrelated.removeFromParent();unrelated.geometry.dispose();unrelated.material.dispose();
  tier.dispose();target.dispose();old.dispose();filter.dispose()
 }
 assert.equal(released,1);assert(root.parent===null);assert.equal(root.children.length,0)
});

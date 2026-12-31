import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet} from '../../src/street';
import {createMasonryDetail} from '../../src/masonryDetail';
import {createScaffold} from '../../src/scaffold';
import {historyView} from '../../src/director/score';
import {streetAt} from '../../src/director/streetTime';

const names=['hall_shell','stage_shell','attic','stepped_crown','fly_tower_gable'];
type Wall=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type HookInput=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
const source=(m:T.MeshStandardMaterial)=>{
 const s={...T.ShaderLib.standard,uniforms:{}} as HookInput;
 m.onBeforeCompile(s,{} as T.WebGLRenderer);
 return s
};
for(const q of ['high','low'] as const){
 test('Masonry '+q+' | preload borrows the exact drawing variants and leaves the scene alone',()=>{
  const model=createStreet(q),root=model.root;
  const kit=createMasonryDetail(root,q);
  try{
   const count=root.children.length;
   const original=root.getObjectByName('hall_shell') as Wall;
   const saved=original.material;
   const group=kit.preload();
   assert.equal(group.parent,null);
   assert.equal(group.children.length,2);
   assert.ok(group.children.every(o=>o instanceof T.Mesh));
   assert.equal(original.material,saved);
   assert.equal(root.children.length,count);
   let released=0,borrowed=0;
   for(const proxy of group.children as Wall[]){
    const live=root.getObjectByName(proxy.name) as Wall;
    assert.notEqual(proxy,live);assert.equal(live.parent,root);
    assert.equal(proxy.geometry,live.geometry);
    assert.equal(proxy.layers.mask,live.layers.mask);
    assert.equal(proxy.castShadow,live.castShadow);
    assert.equal(proxy.receiveShadow,live.receiveShadow);
    assert.equal(proxy.matrixWorld.equals(live.matrixWorld),true);
    assert.notEqual(proxy.material,live.material);
    assert.equal(proxy.material.vertexColors,live.material.vertexColors);
    proxy.geometry.addEventListener('dispose',()=>borrowed++);
    proxy.material.addEventListener('dispose',()=>released++)
   }
   kit.update(true,.54);
   const p=source((group.children[0] as Wall).material).uniforms.masonryWork.value as T.Vector2;
   const second=kit.preload();
   for(const m of second.children as Wall[]){
    const live=root.getObjectByName(m.name) as Wall;
    const warm=group.getObjectByName(m.name) as Wall;
    assert.equal(live.material,m.material);
    assert.equal(warm.material,live.material);
    assert.equal(warm.geometry,live.geometry)
   }
   assert.deepEqual(p.toArray(),[.54,1]);
   kit.dispose();kit.dispose();
   assert.equal(released,2);assert.equal(borrowed,0);
   assert.equal(original.material,saved);assert.equal(kit.preload().children.length,0)
  }finally{kit.dispose();model.dispose()}
 });

 test('Masonry '+q+' | actual Street meshes, construction cuts, fire and rewind',()=>{
  const model=createStreet(q),root=model.root;
  const before=new Map<Wall,T.MeshStandardMaterial>();
  root.traverse(o=>{if(o instanceof T.Mesh)before.set(o,o.material)});
  const wall=(name:string)=>root.getObjectByName(name) as Wall;
  const hall=wall('hall_shell'),stage=wall('stage_shell');
  assert.equal(wall('hall_tied_trusses').material,hall.material);
  assert.equal(wall('stage_tied_trusses').material,stage.material);
  const old=source(hall.material),key=hall.material.customProgramCacheKey();
  const kit=createMasonryDetail(root,q);
  const expectOriginal=()=>{
   for(const [m,initial] of before)assert.equal(m.material,initial,m.name);
   assert.equal(hall.material.customProgramCacheKey(),key)
  };
  const at=(time:number)=>{
   const view=historyView(time),s=streetAt({view});
   model.apply(s);
   const still=names.map(name=>{
    const mesh=wall(name);
    return {mesh,g:mesh.geometry,visible:mesh.visible,draw:{...mesh.geometry.drawRange},ix:mesh.geometry.index}
   });
   kit.update(time>=28.4&&time<37.5,s.build);
   for(const {mesh,g,visible,draw,ix} of still){
    assert.equal(mesh.geometry,g);assert.equal(mesh.visible,visible);
    assert.deepEqual(g.drawRange,draw);assert.equal(g.index,ix)
   }
   return s.build
  };
  try{
   expectOriginal();
   const build=at(33.016969696969696);
   const copies=new Set<T.Material>();
   for(const [m,original] of before){
    if(names.includes(m.name)){
     assert.notEqual(m.material,original);
     assert.equal(m.material.vertexColors,original.vertexColors);
     assert.equal(m.material.side,original.side);
     assert.equal(m.material.depthWrite,original.depthWrite);
     copies.add(m.material)
    }else assert.equal(m.material,original,m.name)
   }
   assert.equal(copies.size,2);
   assert.notEqual(hall.material,stage.material);
   assert.notEqual(hall.material.customProgramCacheKey(),key);
   const hallShader=source(hall.material);
   assert.equal(hallShader.uniforms.ember,old.uniforms.ember);
   assert.equal(hallShader.uniforms.streetOrigin.value,root.matrixWorld);
   assert.equal(hallShader.uniforms.climate,old.uniforms.climate);
   assert.match(hallShader.vertexShader,/wallFace=vec3/);
   assert.match(hallShader.fragmentShader,/diffuseColor\.rgb\*=dressedFace\(street,dust\)/);
   assert.ok(!old.fragmentShader.includes('dressedFace('));
   const phase=hallShader.uniforms.masonryWork.value as T.Vector2;
   assert.equal(phase,source(stage.material).uniforms.masonryWork.value);
   assert.deepEqual(phase.toArray(),[build,1]);
   const originalState=phase.clone(),lit=hall.material;
   at(35.65234848484849);assert.equal(phase.y,1);
   at(36.46);assert.ok(phase.y<1&&phase.y>0);
   for(const time of [36.92,40.488,111.26]){
    at(time);expectOriginal()
   }
   at(33.016969696969696);assert.equal(lit,hall.material);
   assert.deepEqual(phase,originalState);
   kit.update(false,.73);expectOriginal();
   for(const value of [-1,.15,.987,1,NaN,Infinity]){
    kit.update(true,value);expectOriginal()
   }
   kit.update(true,.59);
   let count=0;
   for(const m of copies)m.addEventListener('dispose',()=>count++);
   kit.dispose();kit.dispose();kit.update(true,.59);
   expectOriginal();assert.equal(count,2)
  }finally{kit.dispose();model.dispose()}
 });

 test('Masonry '+q+' | actual backing seats and return walls in the working cut',()=>{
  const model=createStreet(q),access=createScaffold(model.root,q);
  const kit=createMasonryDetail(model.root,q),v=T.Vector3;
  const mesh=(name:string)=>model.root.getObjectByName(name) as Wall;
  const ray=(name:string,eye:T.Vector3,way:T.Vector3)=>{
   const hit=new T.Raycaster(eye,way,0,.60).intersectObject(mesh(name),false)[0];
   assert.ok(hit,name+' at '+eye.toArray());return hit.point
  };
  try{
   const pose=streetAt({view:historyView(33.5)});
   model.apply(pose);access.update(true,pose.build);kit.update(true,pose.build);
   model.root.updateMatrixWorld(true);
   const wall='hall_shell',work='site_access';
   for(const x of [-10.4,-5.2,0,5.2]){
    const y=15.683;
    const a=ray(wall,new v(x,y,-6.34),new v(0,0,-1));
    const b=ray(work,new v(x,y,-6.87),new v(0,0,1));
    assert.ok(a.distanceTo(b)<1e-5);
    assert.ok(Math.abs(a.z+6.6)<1e-5);
    assert.ok(Math.abs(ray('attic',new v(x,18.19,-6.835),new v(0,-1,0)).y-18.0285)<1e-5)
   }
   for(const z of [-23.63,-13.91])for(const j of [1,3,4,6]){
    const y=j*3.11-.139;
    const a=ray(wall,new v(-14.86,y,z),new v(1,0,0));
    const b=ray(work,new v(-14.35,y,z),new v(-1,0,0));
    assert.ok(a.distanceTo(b)<.006);assert.ok(Math.abs(a.x+14.6)<1e-5)
   }
   assert.ok(Math.abs(ray(wall,new v(0,16,-32.1),new v(0,0,-1)).z+32.32)<1e-5);
   const late=streetAt({view:historyView(35.65234848484849)});
   model.apply(late);access.update(true,late.build);kit.update(true,late.build);
   // All fifteen stepped courses are aligned to the same face and the
   // same stone colour range, including the two shoulder blocks.
   const gable='stepped_crown',g=mesh(gable).geometry,red=g.attributes.color;
   for(let j=0;j<15;j++){
    const y=20.3815+.493*(j+.5),end=14.431-.946*j;
    for(const x of [-end+.36,0,end-.36])
     assert.ok(Math.abs(ray(gable,new v(x,y,-6.32),new v(0,0,-1)).z+6.556)<1e-5)
   }
   assert.ok(red.getX(0)>.25&&red.getX(0)<.78);
   assert.ok(red.getX(24)<.25);
   assert.equal(mesh('five_attic_lights').material.name,'street_hallGlass');
   assert.equal(mesh('hall_pitched_roof').material.name,'street_roof')
  }finally{kit.dispose();access.dispose();model.dispose()}
 })
}

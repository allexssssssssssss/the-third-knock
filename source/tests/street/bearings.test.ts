import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet,type StreetState} from '../../src/street';
import type {Quality} from '../../src/contracts';

const zero={stage:0,hall:0,roof:0};
const ready:StreetState={time:12,build:1,day:1,age:1,lamps:.1,attack:0,
 heat:zero,smoke:zero,fall:zero,soot:zero,foyer:{heat:0,fall:0,soot:0}};
const one={stage:1,hall:1,roof:1};
const damaged:StreetState={...ready,time:59,soot:one,fall:one,attack:.38,foyer:{heat:0,fall:1,soot:1}};
const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const near=(n:number,m:number,e=.002)=>assert.ok(Math.abs(n-m)<e,n+' ≠ '+m);
type Facade=ReturnType<typeof createStreet>;
function build(q:Quality){
 const scene=createStreet(q);scene.apply(ready);
 const mesh=(name:string)=>{
  const o=scene.root.getObjectByName(name);assert.ok(o instanceof T.Mesh,name);return o
 };
 const instances=(name:string)=>{
  const o=mesh(name);assert.ok(o instanceof T.InstancedMesh);return o
 };
 function hits(a:T.Vector3,b:T.Vector3,far:number,names?:string[]){
  const objects=names?names.map(mesh):scene.root.children;
  const hit=new T.Raycaster(a,b,0,far).intersectObjects(objects.filter(o=>o.visible),false);
  return hit
 }
 return {scene,mesh,instances,hits}
}
function snapshot(a:Facade){
 return (a.root.children as T.Mesh[]).map(o=>[
  o.name,o.visible,o.matrixWorld.toArray(),o.geometry.drawRange.count,
  ...(o instanceof T.InstancedMesh?[o.count,Array.from(o.instanceMatrix.array)]:[])
 ])
}
for(const q of ['high','low'] as const){
 test(q+' / front normal, nine open arches, three street entrances and the pavilion steps',()=>{
  const {scene,mesh,instances,hits}=build(q);
  try{
   const into=V(0,0,-1),up=V(0,1,0);
   assert.equal(instances('seven_arcades').count,7);
   assert.equal(instances('pavilion_portals').count,4);
   assert.equal(instances('nine_upper_archivolts').count,9);
   assert.equal(instances('eight_fluted_shafts').count,8);
   const xAxis=[-15.6,-10.4,-5.2,0,5.2,10.4,15.6,-21.9,21.9];
   for(const [i,x] of xAxis.entries()){
    for(const level of [0,1]){
     const y=level?9:2,outer=i>=7&&!level;
     const z=outer?7.05:0;
     const arch=level?'nine_upper_archivolts':outer?'pavilion_portals':'seven_arcades';
     for(const dx of [-1.15,0,1.15])assert.equal(hits(V(x+dx,y,z+2),into,4,[arch]).length,0);
     const face=hits(V(x+1.93,y,z+2),into,4,[arch])[0]?.face;assert.ok(face&&face.normal.z>.99);
     const ceiling=hits(V(x,y,z-.42),up,7,[arch])[0];assert.ok(ceiling?.face&&ceiling.face.normal.y<-.96);
     near(ceiling.point.y,level?12.563:5.55)
    }
   }
   for(const x of [0,5.2,-5.2])for(const dx of [-.45,0,.45])for(const y of [.69,1.8,2.45]){
    const h=hits(V(x+dx,y,9.59),into,12.1);assert.equal(h.length,0,x+','+y+' blocked by '+h[0]?.object.name)
   }
   for(const sign of [1,-1]){
    const heights=[9.38,8.52,7.654,7.316,6.42].map(z=>hits(V(21.9*sign,1.13,z),V(0,-1,0),1.3)[0].point.y);
    for(let i=1;i<heights.length;i++)assert.ok(heights[i]>heights[i-1]&&heights[i]-heights[i-1]<.20,heights.join(','));
    assert.ok(hits(V(27*sign,2,3.54),V(-sign,0,0),3,['pavilion_portals']).length===0)
   }
   for(const x of [-10.4,-5.2,0,5.2,10.4]){
    assert.equal(hits(V(x,18.82,0),into,8,['attic']).length,0);
    assert.ok(hits(V(x+.98,18.82,0),into,8,['attic']).length>0)
   }
   assert.ok(mesh('vestibule_stairs').visible);
   assert.equal(instances('muses_tablet').count+instances('muses_staff').count,8);
   assert.ok(scene.views[0].pos[0]<0&&scene.views[0].pos[2]>7);
   assert.ok(scene.views[3].pos[2]<0&&scene.views[3].look[2]<scene.views[3].pos[2]);
   assert.deepEqual(new Set(scene.ports.map(p=>p.zone)),new Set(['stage','hall','roof','foyer']));
   assert.ok(scene.jets.length>=2)
  }finally{scene.dispose()}
 });
 test(q+' / lift keeps the complete swing volume vacant and lands on both walls',()=>{
  const {scene,mesh,instances,hits}=build(q);
  try{
   const lift=mesh('last_truss'),fixed=instances('hall_tied_trusses'),cable=mesh('hoisting_tackle');
   const flight=new T.Box3(),frame=new T.Matrix4(),landing=V(0,0,0);
   let prev=2;
   for(let j=0;j<=144;j++){
    const build=(522+j)/1000;scene.apply({...ready,build});
    if(!lift.visible)continue;
    assert.ok(mesh('gin_poles').visible&&cable.visible);
    assert.ok(lift.rotation.x<=prev);prev=lift.rotation.x;
    flight.setFromObject(lift,true);landing.setFromMatrixPosition(lift.matrixWorld);
    for(let i=0;i<fixed.count;i++){
     fixed.getMatrixAt(i,frame);
     const z=frame.elements[14];
     assert.ok(z+.164<flight.min.z||z-.164>flight.max.z,'intersecting truss at '+build+' z='+z)
    }
    const lead=V(5.72,1,0).applyMatrix4(cable.matrixWorld);
    near(lead.z,landing.z);near(lead.y,29.29);
    for(const x of [-14.25,14.25])near(hits(V(x,20.85,landing.z),V(0,-1,0),1,['hall_shell'])[0].point.y,20.29)
   }
   assert.ok(!lift.visible&&!cable.visible);
   assert.equal(fixed.count,9);assert.equal(instances('stage_tied_trusses').count,9);
   fixed.getMatrixAt(4,frame);assert.ok(V(0,0,0).setFromMatrixPosition(frame).distanceTo(landing)<.001);
   scene.apply({...ready,build:.69});assert.ok(!mesh('gin_poles').visible);
   assert.equal(instances('hall_pitched_roof').count,0)
  }finally{scene.dispose()}
 });
 test(q+' / early façade, later shelter, separate losses and byte-stable restoration',()=>{
  const {scene,mesh,instances}=build(q);
  try{
   const initial=snapshot(scene),frames=new Map<string,ReturnType<typeof snapshot>>();
   const cases:Record<string,StreetState>={lot:{...ready,build:0},lift:{...ready,build:.604},
    first:{...ready,age:0},middle:{...ready,age:.44},late:ready,
    fire:{...damaged,day:.07,attack:1,heat:one,smoke:one},damage:damaged,
    stage:{...ready,fall:{...zero,stage:1}},repaired:{...ready,fall:{...zero,hall:.22},attack:.12}};
   for(const [name,state] of Object.entries(cases)){
    scene.apply(state);frames.set(name,snapshot(scene));
    if(name==='lot')assert.ok(!mesh('seven_arcades').visible&&!mesh('hall_tied_trusses').visible);
    if(name==='first')assert.ok(!mesh('striped_marquee').visible&&!mesh('late_shelter').visible);
    if(name==='middle')assert.ok(mesh('striped_marquee').visible&&!mesh('late_shelter').visible);
    if(name==='late')assert.ok(!mesh('striped_marquee').visible&&mesh('late_shelter').visible);
    if(name==='damage'){
     assert.equal(instances('pavilion_portals').count,4);assert.ok(mesh('adjoining_houses').visible);
     assert.equal(instances('nine_upper_archivolts').count,6);assert.ok(mesh('broken_crown').visible)
    }
    if(name==='stage'){
     assert.equal(instances('stage_pitched_roof').count,0);
     assert.equal(instances('hall_pitched_roof').count,8);
     assert.equal(instances('nine_upper_archivolts').count,9)
    }
   }
   for(let i=0;i<4;i++)for(const [name,state] of Object.entries(cases).reverse()){
    scene.apply(state);assert.deepEqual(snapshot(scene),frames.get(name))
   }
   scene.apply({...ready,time:3559.63});assert.deepEqual(snapshot(scene),initial)
  }finally{scene.dispose()}
 });
 test(q+' / evidence, finite vertices, materials, stable memory and disposal',()=>{
  const {scene}=build(q);
  const objects=scene.root.children as T.Mesh[];
  const geos=new Set<T.BufferGeometry>(),mats=new Set<T.Material>(),names=new Set<string>();
  for(const o of objects){
   assert.ok(o.name&&!names.has(o.name));names.add(o.name);
   assert.ok(['documented','estimate','invented'].includes(o.userData.evidence)&&o.userData.basis.length>8);
   const g=o.geometry;geos.add(g);mats.add(o.material as T.Material);
   assert.ok(g.boundingSphere&&Number.isFinite(g.boundingSphere.radius));
   const normals=g.getAttribute('normal'),n=V(0,0,0);
   for(const i of new Set<number>(g.index!.array)){
    n.fromBufferAttribute(normals,i);near(n.length(),1,.001)
   }
  }
  for(let j=0;j<=100;j++){
   const f=j/100;
   scene.apply({...ready,build:f,age:f,time:j*.274,fall:{hall:f,roof:f,stage:f},foyer:{heat:f,fall:f,soot:f}});
   for(const o of scene.root.children as T.Mesh[]){
    assert.ok(geos.has(o.geometry)&&mats.has(o.material as T.Material));
    assert.ok(o.matrixWorld.elements.every(Number.isFinite));
    if(o instanceof T.InstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite));
   }
  }
  let disposed=0;
  for(const thing of [...geos,...mats])thing.addEventListener('dispose',()=>disposed++);
  scene.dispose();scene.dispose();assert.equal(disposed,geos.size+mats.size);assert.equal(scene.root.children.length,0)
 });
}

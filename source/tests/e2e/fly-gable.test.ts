import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW,NIGHT,LAST_TICK,type View,type Quality} from '../../src/contracts';
import {SectionHouse} from '../../src/finish/sectionHouse';
import {loftLens} from '../../src/app/dispatch';
import {Lens} from '../../src/director/camera';
import {historyView} from '../../src/director/score';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {createCourseLine} from '../../src/courseLine';
import {createLoftFailure} from '../../src/loftFailure';
import {createProtection} from '../../src/protection';

const vec=(...v:[number,number,number])=>new T.Vector3(...v);
const eye=new Lens();
eye.set(loftLens(1280,720,819.2,110,false),1280,720);
const cameraRay=(x:number,y:number)=>{
 const rc=new T.Raycaster();
 rc.setFromCamera(new T.Vector2(x/640-1,1-y/360),eye.camera);
 return rc
};
function visible(root:T.Object3D){
 const meshes:T.Mesh[]=[];
 root.traverseVisible(o=>{if(o instanceof T.Mesh)meshes.push(o)});
 return meshes
}
function fixture(q:Quality){
 const h=new SectionHouse(q);
 const get=(name:string)=>{
  const o=h.root.getObjectByName(name);
  assert.ok(o instanceof T.Mesh);
  return o as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
 };
 const top=get('fly_gable'),lower=get('hall_sarking');
 function pose(v:View){
  h.apply(v);h.root.updateMatrixWorld(true);
  return visible(h.root).filter(m=>m===top||m===lower)
 }
 pose(EMPTY_VIEW);
 return {h,pose,top,lower,loft:get('scene_loft_walkways'),ribs:get('cut_crown_ribs'),vent:get('chimney')}
}
function hit(x:number,y:number,meshes:T.Mesh[]){
 return cameraRay(x,y).intersectObjects(meshes,false)[0]?.object.name
}
function close(a:number,b:number){
 assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)
}

for(const q of ['low','high'] as const){
 test(q+' loftLens reads the upper end, open roof bay, chimney, masonry and pull in depth order',()=>{
  const {h,top,lower,vent}=fixture(q);
  const kit=createProtection(q),line=createCourseLine(q);
  const truss=createLoftFailure(kit.root.getObjectByName('attic_open_group') as T.Group,q);
  try{
   const boards=[top,lower];
   for(const [x,y] of [[275,139],[400,120],[440,110],[430,135],[500,120],[590,105],[690,125],[150,210]])
    assert.equal(hit(x,y,boards),'fly_gable');
   for(const [x,y] of [[340,468],[400,480],[450,500],[600,575]])
    assert.equal(hit(x,y,boards),'hall_sarking');
   assert.equal(hit(500,532,[...boards,vent]),'chimney');
   for(const wall of [false,true,false]){
    kit.apply(EMPTY_VIEW,wall?{attic:'partition'}:{},{reserve:0,delivery:0});
    truss.apply(0,!wall);kit.root.updateMatrixWorld(true);
    const meshes=visible(kit.root).concat(boards);
    assert.equal(hit(440,165,meshes),wall?'attic_wall_breach_crown':'fly_gable');
    assert.equal(hit(400,480,meshes),wall?'attic_wall_surviving':'hall_sarking');
    assert.equal(hit(275,139,meshes),'fly_gable')
   }
   for(let i=0;i<=20;i++){
    line.apply(i/20);line.root.updateMatrixWorld(true);
    const p=line.grip.getWorldPosition(new T.Vector3()),d=p.distanceTo(eye.camera.position);
    const ray=new T.Raycaster(eye.camera.position,p.sub(eye.camera.position).normalize(),0,d);
    assert.equal(ray.intersectObjects(boards,false).length,0)
   }
   // The horizontal central opening and stage vent never acquire a lid.
   for(const x of [-6,-3,0,3,6])for(const y of [16.72,18,20.6]){
    const rc=new T.Raycaster(vec(x,y,-1.6),vec(0,0,1),0,1.75);
    assert.equal(rc.intersectObjects(boards,false).length,0)
   }
   const shaft=new T.Raycaster(vec(0,17,-4),vec(0,1,0));
   assert.equal(shaft.intersectObjects(boards,false).length,0)
  }finally{line.dispose();truss.dispose();kit.dispose();h.dispose()}
 });

 test(q+' actual rafter and purlin bearings support the lining, outside cutaway still reads through',()=>{
  const {h,top,lower,loft,ribs,pose}=fixture(q);
  try{
   function bed(panel:T.Mesh,timber:T.Mesh,x:number,z:number){
    const up=new T.Raycaster(vec(x,15,z),vec(0,1,0));
    const down=new T.Raycaster(vec(x,31,z),vec(0,-1,0));
    const a=up.intersectObject(panel,false)[0],b=down.intersectObject(timber,false)[0];
    assert.ok(a&&b,'missing bearing '+[panel.name,x,z]);
    close(a.point.y,b.point.y);
    assert.equal(down.intersectObject(panel,false).length,0)
   }
   for(const s of [-1,1]){
    for(const x of [1.81,4.1,7.91])for(const z of [-.53,-3.039])bed(top,loft,x*s,z);
    for(const x of [.42,1.84,2.4])for(const z of [.7,3.48,20.16])bed(lower,ribs,x*s,z);
    for(const x of [3.5,6.5,9.55])bed(lower,ribs,(x+.06999)*s,1.5)
   }
   for(const m of [top,lower]){
    assert.equal(m.userData.evidence,'invented');
    assert.equal(m.material.side,T.FrontSide);
    assert.equal(m.geometry.drawRange.count,m.geometry.index!.count)
   }
   // Even during the first roll the shaft cylinder stays inside its cut-out.
   for(let i=0;i<42;i++){
    const v={...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,roof:i/100}};
    pose(v);
    const p=lower.geometry.getAttribute('position'),idx=lower.geometry.index!;
    for(let j=0;j<lower.geometry.drawRange.count;j+=6){
     const start=new T.Vector3().fromBufferAttribute(p,idx.getX(j)).applyMatrix4(lower.matrixWorld);
     const end=new T.Vector3().fromBufferAttribute(p,idx.getX(j+2)).applyMatrix4(lower.matrixWorld);
     if(start.z>9.56||end.z<11.04)continue;
     assert.ok(start.x*end.x>0&&Math.min(Math.abs(start.x),Math.abs(end.x))>.75)
    }
   }
  }finally{h.dispose()}
 });

 test(q+' building, independent damage clocks, rewind, reassembly and disposal',()=>{
  const {h,top,lower,pose,loft,ribs}=fixture(q);
  const state=()=>[top,lower].map(m=>[m.visible,m.geometry.drawRange.count,m.material.color.r,...m.matrixWorld.elements]);
  const original=state(),buffers=[top,lower].map(m=>m.geometry.getAttribute('position').array.slice());
  let releases=0;
  for(const o of [top.geometry,top.material,lower.geometry,lower.material])o.addEventListener('dispose',()=>releases++);
  try{
   assert.equal(pose(historyView(29)).length,0);
   pose(historyView(35));
   for(const m of [top,lower])assert.ok(m.geometry.drawRange.count>0&&m.geometry.drawRange.count<m.geometry.index!.count);
   assert.equal(pose(historyView(38)).length,2);
   assert.equal(pose({...EMPTY_VIEW,era:'dismantled'}).length,0);
   assert.equal(pose({...EMPTY_VIEW,era:'ruin'}).length,0);
   for(const run of [simulate(NIGHT),simulate({...NIGHT,attic:'partition'})]){
    const heat=viewFor(run,600),warm=pose(heat),atHeat=state();
    assert.equal(hit(275,139,warm),'fly_gable');
    assert.equal(hit(400,480,warm),'hall_sarking');
    close(top.material.color.r,1-.72*heat.soot.stage);
    close(lower.material.color.r,1-.72*heat.soot.roof);
    assert.ok(top.material.color.r<lower.material.color.r&&lower.material.color.r<1);
    const broken=pose(viewFor(run,870));
    assert.equal(hit(275,139,broken),undefined);
    assert.equal(hit(400,480,broken),'hall_sarking');
    const end=pose(viewFor(run,LAST_TICK));
    assert.equal(end.includes(lower),run.input.attic==='partition');
    assert.ok(!end.includes(top));
    pose(heat);assert.deepEqual(state(),atHeat)
   }
   for(let i=0;i<=64;i++){
    const t=i/100;
    pose({...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,stage:t,roof:t*.65}});
    assert.deepEqual(top.matrixWorld.elements,loft.matrixWorld.elements);
    assert.deepEqual(lower.matrixWorld.elements,ribs.matrixWorld.elements);
   }
   pose(EMPTY_VIEW);assert.deepEqual(state(),original);
   [top,lower].forEach((m,i)=>assert.deepEqual(m.geometry.getAttribute('position').array,buffers[i]))
  }finally{h.dispose()}
  assert.equal(releases,4);
  const next=fixture(q);
  try{
   [next.top,next.lower].forEach((m,i)=>assert.deepEqual(m.geometry.getAttribute('position').array,buffers[i]))
  }finally{next.h.dispose()}
 })
}

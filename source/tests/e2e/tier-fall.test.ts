import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LAST_TICK,NIGHT,SITE,type View} from '../../src/contracts';
import {viewFor} from '../../src/app/experiment';
import {simulate} from '../../src/sim';
import {historyView} from '../../src/director/score';
import {releaseTimes,type ReleaseTimes} from '../../src/director/fracture';
import {auditCredits} from '../../src/director/provenance';
import {TierFall} from '../../src/director/tierFall';
import {planBays} from '../../src/director/tierFallMotion';
import {cutPassages} from '../../src/finish/openings';
import {createTheatre} from '../../src/theatre';
import {sampleHorseshoeArc} from '../../src/theatre/geometry';

const control=simulate(NIGHT);
const spared=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
const loss=control.events.find(e=>e.zone==='hall'&&e.kind==='lost')!.tick;

function snapshot(root:T.Group){
 return root.children.map(o=>{
  assert.ok(o instanceof T.Mesh);
  const inst=o instanceof T.InstancedMesh;
  const data=inst?o.instanceMatrix.array.slice(0,o.count*16):o.geometry.getAttribute('position').array.slice();
  assert.ok(data.every(Number.isFinite));
  return {name:o.name,visible:o.visible,count:o.count,data}
 })
}
function lowest(mesh:T.Mesh){
 const pt=new T.Vector3(),m=new T.Matrix4(),p=mesh.geometry.getAttribute('position');
 let low=Infinity;
 for(let i=0;i<mesh.count;i++){
  if(mesh instanceof T.InstancedMesh)mesh.getMatrixAt(i,m);
  for(let j=0;j<p.count;j++)low=Math.min(low,pt.fromBufferAttribute(p,j).applyMatrix4(m).y)
 }
 return low
}

for(const quality of ['low','high'] as const){
 test(quality+' / local bearings remain on the wall; some gilded fronts tear away while others hang on',()=>{
  const bays=planBays(quality),v=new T.Vector3();
  const count=bays.length;
  assert.ok(count>=20&&bays.some(b=>b.loose&&b.onset>3.3));
  const late=bays.find(b=>b.loose&&b.onset>3.3)!;
  const shell=sampleHorseshoeArc(2.35,{zStartRight:.85,zEndLeft:.85,arcSteps:quality==='high'?28:18,flankSteps:quality==='high'?6:4});
  const segment=new T.Line3();
  const identity=new T.Matrix4();
  for(const b of bays){
   assert.ok(shell.slice(1).some((pt,i)=>{
    segment.start.set(shell[i].x,b.anchor.y,shell[i].z);
    segment.end.set(pt.x,b.anchor.y,pt.z);
    return segment.closestPointToPoint(b.anchor,true,v).distanceTo(b.anchor)<1e-8
   }),'pivot off the wall '+b.id);
   b.apply(-1);assert.ok(b.deck.equals(identity)&&b.rail.pose.equals(identity));
   const last=b.front.clone();
   for(let k=0;k<450;k++){
    b.apply(k/60);
    assert.ok(v.copy(b.anchor).applyMatrix4(b.deck).distanceTo(b.anchor)<1e-10);
    v.copy(b.front).applyMatrix4(b.rail.pose);
    assert.ok(last.distanceTo(v)<.4,'motion discontinuity in bay '+b.id);
    last.copy(v)
   }
   const atRest=b.rail.pose.clone();
   assert.ok(b.loose?last.y<1:last.y>5.4);
   b.apply(150);assert.deepEqual(b.rail.pose,atRest)
  }
  late.apply(late.onset+.14);
  assert.ok(!late.column.pose.equals(identity));
  assert.deepEqual(late.rail.pose,late.deck);
  late.apply(late.onset+.36);assert.ok(!late.rail.pose.equals(late.deck))
 });

 test(quality+' / upper loges restore across loss, split, rewind, era boundaries and disposal',()=>{
  const theatre=createTheatre(quality),scene=new T.Group();
  cutPassages(theatre.root);
  const layer=new TierFall(theatre.root,quality);
  scene.add(theatre.root,layer.root);
  const source=theatre.root.getObjectByName('hall_upper_ivory') as T.Mesh;
  const pristine=source.geometry.attributes.position.array.slice();
  const originals=['hall_columns','hall_bay_ornaments','hall_sconce_brackets','hall_sconce_globes','hall_box_swags'].map(name=>{
   const mesh=theatre.root.getObjectByName(name) as T.InstancedMesh;
   return {mesh,count:mesh.count,matrices:mesh.instanceMatrix.array.slice()}
  });
  // Top-row cloth changes batch on release, but samples its old bay.
  const swags=originals.find(o=>o.mesh.name==='hall_box_swags')!.mesh;
  const falling=layer.root.getObjectByName('tier_hall_box_swags') as T.InstancedMesh;
  const cloth=swags.geometry.getAttribute('clothBay');
  const rests=falling.geometry.getAttribute('clothBay');
  assert.equal(cloth.count,swags.count);
  assert.ok(rests.count===falling.count&&rests.count>0&&rests.count<cloth.count);
  assert.deepEqual(rests.array,cloth.array.slice((swags.count-falling.count)*3));
  const pin=new T.Matrix4();
  for(let i=0;i<swags.count;i++){
   swags.getMatrixAt(i,pin);
   const e=pin.elements;
   assert.equal(cloth.getX(i),e[14]);assert.equal(cloth.getY(i),e[2]);
   assert.equal(cloth.getZ(i),Math.sign(e[12])*e[13])
  }
  const frame=theatre.root.getObjectByName('hall_timber_ribs')!;
  const m=new T.Matrix4();
  const apply=(v:View,times:ReleaseTimes=releaseTimes(v))=>{
   theatre.apply(v);layer.apply(v,times)
  };
  const branch=(run:typeof control,tick:number)=>{
   const v=viewFor(run,tick);apply(v,releaseTimes(v,run,run.at(tick)))
  };
  const unchanged=()=>{
   assert.ok(!layer.root.visible&&source.visible&&frame.visible);
   for(const {mesh,count,matrices} of originals){
    assert.equal(mesh.count,count);assert.deepEqual(mesh.instanceMatrix.array,matrices)
   }
   assert.deepEqual(source.geometry.attributes.position.array,pristine)
  };
  let disposed=0;
  source.geometry.addEventListener('dispose',()=>disposed++);
  (source.material as T.Material).addEventListener('dispose',()=>disposed++);
  try{
   assert.equal(auditCredits(layer.root).documented,0);
   assert.ok(layer.root.children.length<=10);
   for(const t of [0,1.54,2.8,3.28,4.61,7.9,8,28,40,128.3]){apply(historyView(t));unchanged()}
   branch(control,loss-1);unchanged();
   branch(control,loss);unchanged();
   branch(control,loss+1);
   assert.ok(layer.root.visible&&!frame.visible&&!source.visible);
   for(const {mesh,count} of originals){
    assert.ok(mesh.count>0&&mesh.count<count);
    mesh.getMatrixAt(mesh.count-1,m);assert.ok(m.elements[13]<9.3);
    mesh.getMatrixAt(mesh.count,m);assert.ok(m.elements[13]>9.3)
   }
   for(const t of [128.35,129.8,132.03,133.8,134.66,135.28,137.4]){
    const a=historyView(t);
    apply(a);const left=snapshot(layer.root);
    branch(spared,LAST_TICK);unchanged();
    apply(a);assert.deepEqual(snapshot(layer.root),left);
    branch(control,loss+110);apply(a);assert.deepEqual(snapshot(layer.root),left)
   }
   branch(control,LAST_TICK);
   const rest=snapshot(layer.root);
   const wood=layer.root.getObjectByName('tier_sockets_and_torn_wood') as T.InstancedMesh;
   assert.ok(wood.count-wood.userData.fixedCount>=60);
   for(const o of layer.root.children){
    assert.ok(o instanceof T.Mesh);
    assert.ok(lowest(o)>=SITE.floor-1e-5,'below floor '+o.name)
   }
   apply(historyView(150));assert.deepEqual(snapshot(layer.root),rest);
   apply(historyView(2.41));unchanged();
   apply(historyView(150));assert.deepEqual(snapshot(layer.root),rest)
  }finally{
   layer.dispose();
   try{unchanged();assert.equal(disposed,0);assert.equal(layer.root.parent,null)}
   finally{theatre.dispose()}
  }
 })
}

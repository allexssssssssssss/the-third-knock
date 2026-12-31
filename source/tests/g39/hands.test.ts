import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Vector3} from 'three';
import {measure} from '../../tools/g39/measure';
import {createMakerMark} from '../../src/makerMark';
import {createFirstInvitation} from '../../src/firstInvitation';

for(const q of ['high','low'] as const){
 test(q+' / distinct fingers, rounded thumb, bearing on card and grip',()=>{
  const {ticket,knife}=measure(q);
  assert.deepEqual(ticket.crossings,[]);
  assert.deepEqual(knife.crossings,[]);
  assert.ok(ticket.thumbCapRatio>.60&&ticket.thumbCapRatio<1);
  for(const stop of ticket.stops){
   assert.ok(Math.abs(stop.gap)<1e-8&&stop.otherGap>.005);
   assert.ok(stop.areaMM2[0]>75&&stop.areaMM2[1]>30);
   const [a,b]=stop.centres;
   assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.006);
  }
  assert.ok(knife.maxTiltDeg<45);
  assert.equal(knife.fit.length,5);
  for(const pad of knife.fit)assert.ok(pad.gapMM<.56&&pad.nearAreaMM2>30);
  assert.deepEqual([ticket.draws,knife.draws],[5,11]);
  assert.deepEqual([ticket.triangles,knife.triangles],q==='high'?[13272,21052]:[7896,10078])
 });
 test(q+' / normals, plates, squeeze and rigid stroke on rewind',()=>{
  const m=createMakerMark(q),t=createFirstInvitation(q);
  try{
   const find=(id:string)=>m.scene.getObjectByName('mark.'+id) as Mesh;
   const digits=find('grasp'),nails=find('nails');
   // Modelled plates and procedural nail beds must not both be present.
   assert.equal(digits.material,find('palm').material);
   assert.ok(nails.geometry.attributes.position.count>0);
   const v=new Vector3();
   for(const mesh of [digits,nails,find('palm'),find('cuff')]){
    const n=mesh.geometry.attributes.normal;
    for(let i=0;i<n.count;i++)assert.ok(Math.abs(v.fromBufferAttribute(n,i).length()-1)<1e-5)
   }
   function pose(u:number){
    m.apply(u*2.4);t.apply(1-u,u);
    m.scene.updateMatrixWorld(true);
    const plates=(t.root.getObjectByName('nails') as Mesh).geometry;
    const points=plates.attributes.position;
    for(let i=0;i<points.count;i++)assert.ok(plates.boundingSphere!.containsPoint(v.fromBufferAttribute(points,i)));
    const z=(t.root.getObjectByName('hand') as Mesh).geometry.attributes.position.array;
    return [digits.matrixWorld.toArray(),nails.matrixWorld.toArray(),z.slice(),digits.geometry.attributes.position.array.slice()]
   }
   const frames=Array.from({length:13},(_,i)=>pose(i/12));
   assert.notDeepEqual(frames[0][2],frames[12][2]);
   for(let i=12;i>=0;i--){
    assert.deepEqual(frames[i][0],frames[i][1]);
    assert.deepEqual(frames[i][3],frames[0][3]);
    assert.deepEqual(pose(i/12),frames[i])
   }
  }finally{m.dispose();t.dispose()}
 })
}

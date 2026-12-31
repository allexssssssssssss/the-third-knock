import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createTheatre} from '../../src/theatre';
import {EMPTY_VIEW} from '../../src/contracts';
import {RoomSet} from '../../src/finish/room';
import {failure} from '../../src/finish/parterre';
import {portals,threshold,rows,seats,ordinate} from '../../src/finish/survey';
import {historyView} from '../../src/director/score';

test('Le Peletier half of the drawing, with a central run of continuous curved benches',()=>{
 assert.deepEqual(['wing','stalls','pit','amphitheatre'].map(k=>rows.filter(r=>r.kind===k).length),[4,2,14,4]);
 for(const r of rows){
  const c=seats.filter(s=>s.row===r);
  assert.ok(c.length>0);
  for(const p of c){
   assert.ok(Math.abs(ordinate(r,p.x)-p.z)<.007);
   assert.ok(c.some(q=>q.x===-p.x&&q.z===p.z&&q.yaw===-p.yaw));
   assert.ok(Math.abs(p.x)<=r.end);
  }
  if(r.start===0)assert.ok(c.some(p=>Math.abs(p.x)<=p.w*.501),'the bench spans the axis')
 }
 const under=seats.filter(c=>Math.hypot(c.x,c.z-10.3)<1.1);
 assert.ok(under.length>=8);
 for(const c of under){
  assert.equal(failure(c,.912,0),0);
  assert.equal(failure(c,1,0),1)
 }
});
for(const quality of ['high','low'] as const)test(quality+' • route passes through actual ground-tier mesh and opens on a landing',()=>{
 const t=createTheatre(quality),scene=new T.Group();scene.add(t.root);
 const set=new RoomSet(scene,t.root,quality);
 try{
  const show=(v:typeof EMPTY_VIEW)=>{t.apply(v);set.apply(v);scene.updateMatrixWorld(true)};
  show(EMPTY_VIEW);
  assert.equal(portals.length,5);
  const mesh=scene.getObjectByName('continuous_benches_joinery') as T.InstancedMesh;
  const before=mesh.instanceMatrix.array.slice();
  for(const door of portals)for(const side of [-.41,0,.41])for(const h of [.77,1.32,1.94]){
   const a=threshold(door,side,-.61);
   const ray=new T.Raycaster(new T.Vector3(a.x,door.floor+h,a.z),new T.Vector3(Math.sin(door.yaw),0,Math.cos(door.yaw)),0,3.50);
   const hits=ray.intersectObject(scene,true).filter(hit=>{
    for(let n:T.Object3D|null=hit.object;n;n=n.parent)if(!n.visible)return false;
    return true
   });
   assert.deepEqual(hits.map(h=>h.object.name),[],door.id+' blocked');
  }
  show(historyView(133));assert.notDeepEqual(mesh.instanceMatrix.array,before);
  show(EMPTY_VIEW);assert.deepEqual(mesh.instanceMatrix.array,before);
  for(const n of ['stalls_seat_cushions','stalls_seat_frames','broken_seats'])assert.equal(scene.getObjectByName(n)?.visible,false);
  assert.equal(scene.getObjectByName('ground_floor_passages')!.visible,true);
  show(historyView(21));assert.equal(scene.getObjectByName('debret_parterre')!.visible,false);
  assert.equal(scene.getObjectByName('ground_floor_passages')!.visible,false)
 }finally{set.dispose();t.dispose()}
})

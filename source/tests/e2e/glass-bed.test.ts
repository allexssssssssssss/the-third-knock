import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GlassBed} from '../../src/director/glassBed';
import {Parterre} from '../../src/finish/parterre';
import {historyView} from '../../src/director/score';

function close(value:number,expected:number,epsilon=1e-7){
 assert.ok(Math.abs(value-expected)<epsilon,`${value} != ${expected}`)
}
function table(g:T.BufferGeometry){
 const root=new T.Group(),room=new T.Group(),rail=new T.InstancedMesh(g,new T.MeshBasicMaterial(),1);
 room.name='debret_parterre';rail.name='continuous_benches_joinery';
 rail.setMatrixAt(0,new T.Matrix4().makeTranslation(0,-.6,10));
 root.add(room);room.add(rail);
 return {root,rail}
}

test('GlassBed clips crossing edges even with no vertex inside the other footprint',()=>{
 const {root,rail}=table(new T.BoxGeometry(.06,.08,.42));
 const shard=new T.BoxGeometry(.4,.04,.05),m=new T.Matrix4().makeTranslation(0,0,10),copy=m.clone();
 const bed=new GlassBed(root);
 close(bed.lift(shard,m),-.54);
 assert.ok(m.equals(copy));
 m.elements[13]-=1;
 close(bed.lift(shard,m),.46);
 m.elements[13]+=bed.lift(shard,m);
 close(bed.lift(shard,m),0,1e-10);
 rail.setMatrixAt(0,new T.Matrix4().makeTranslation(2,-.6,10));
 close(new GlassBed(root).lift(shard,m),new GlassBed(new T.Group()).lift(shard,m));
 close(bed.lift(shard,m),0,1e-10)
});

test('GlassBed rejects empty space in a bin and in a triangle bounding box',()=>{
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.4,0,0,0,0,.4],3));
 const {root}=table(g);
 const bed=new GlassBed(root),floor=new GlassBed(new T.Group());
 const shard=new T.BoxGeometry(.03,.02,.03).toNonIndexed(),m=new T.Matrix4();
 m.makeTranslation(.33,0,10.33);
 assert.equal(bed.lift(shard,m),floor.lift(shard,m));
 m.makeTranslation(.07,0,10.07);
 close(bed.lift(shard,m),-.59);
 m.makeTranslation(.18,0,10.2499);
 close(bed.lift(shard,m),-.59);
 m.makeTranslation(.18,0,10.2501);
 assert.equal(bed.lift(shard,m),floor.lift(shard,m))
});

test('GlassBed ignores an unused low corner and hidden triangles in indexed glass',()=>{
 const {root}=table(new T.BoxGeometry(.4,.1,.4)),bed=new GlassBed(root);
 const shard=new T.BufferGeometry();
 shard.setAttribute('position',new T.Float32BufferAttribute([
  0,0,0,.03,0,0,0,0,.06,0,-1,0,0,-2,0
 ],3));
 shard.setIndex([0,1,2,1,2,3]);shard.setDrawRange(0,3);
 const m=new T.Matrix4().makeScale(-1,.8,1).setPosition(0,0,10);
 close(bed.lift(shard,m),-.55)
});

function parterre(q:'low'|'high'){
 const root=new T.Group(),scene=new T.Scene();
 for(const n of ['stalls_seat_frames','stalls_seat_cushions','broken_seats']){
  const g=new T.Group();g.name=n;root.add(g)
 }
 const rows=new Parterre(root,q);
 scene.add(root,rows.root);
 return {root,rows,scene}
}

test('GlassBed without the finish follows the true slope above the level floor',()=>{
 const {rows,scene}=parterre('low');
 try{
  scene.updateMatrixWorld(true);
  const boards=rows.root.getObjectByName('raked_boards')!,shard=new T.OctahedronGeometry(.087);
  const ray=new T.Raycaster(),p=new T.Vector3(),down=new T.Vector3(0,-1,0);
  const bare=new GlassBed(new T.Group()),a=shard.getAttribute('position');
  for(const z of [6,7.77,8.16,11,14.95]){
   const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(.34,.55,-.33)).setPosition(.83,-.8,z);
   let delta=-Infinity;
   for(let i=0;i<a.count;i++){
    p.fromBufferAttribute(a,i).applyMatrix4(m);
    ray.set(new T.Vector3(p.x,1,p.z),down);
    const top=ray.intersectObject(boards).find(h=>h.instanceId===0)?.point.y??-1;
    delta=Math.max(delta,Math.max(-1,top)-p.y)
   }
   close(bare.lift(shard,m),delta,2e-7)
  }
 }finally{rows.dispose()}
});

for(const q of ['low','high'] as const)test('GlassBed '+q+' snapshots both endpoints without mutating live matrices',()=>{
 const {rows,root}=parterre(q),v=historyView(124);
 try{
  v.fall.lamp=1;v.fall.hall=.42;rows.apply(v);
  const state=()=>rows.root.children.map(o=>{
   const a=(o as T.InstancedMesh).instanceMatrix;
   return [o.visible,o.matrixWorldNeedsUpdate,o.matrixWorld.toArray(),a.version,a.array.slice()]
  });
  const prior=state(),before=new GlassBed(root),a=new GlassBed(root,0),b=new GlassBed(root,1);
  assert.deepEqual(state(),prior);
  const g=new T.CylinderGeometry(.036,.087,.33,7),samples=Array.from({length:24},(_,i)=>
   new T.Matrix4().makeRotationFromEuler(new T.Euler(.4+i,.21*i,.22)).setPosition(
    -3.2+(i%6)*1.24,-.91,7.38+.313*i));
  const read=(bed:GlassBed)=>samples.map(m=>bed.lift(g,m));
  const mid=read(before),start=read(a),end=read(b);
  assert.notDeepEqual(start,end);
  for(const h of [1,0,1,.42]){
   v.fall.hall=h;rows.apply(v);
   assert.deepEqual(read(new GlassBed(root)),h===0?start:h===1?end:mid)
  }
  assert.deepEqual(read(a),start);assert.deepEqual(read(b),end);
  assert.deepEqual(read(before),mid)
 }finally{rows.dispose()}
});

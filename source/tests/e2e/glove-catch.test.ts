import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {rig} from '../../tools/gloveCatch/probe';

for(const q of ['high','low'] as const){
 test(q+' | glove rolls on the crown, pulls a real lip, then leaves two ends',()=>{
  const f=rig(q);
  const witness=f.cord.geometry;
  try{
   assert.equal(f.cord.material,f.silk.material);
   assert(witness.index&&witness.index.count/3<=300);
   for(const stable of [false,true]){
    const peg=new Vector3();
    const previous=new Vector3();
    for(let i=0;i<200;i++){
     const t=50+i*.025;
     f.silk.visible=true; // reset by the opera view before the cast each frame
     f.pose(t,stable);
     assert.equal(f.silk.visible,false,'a distant static snag must not duplicate the live fibre');
     const now=f.atThumb();
     if(t>51.35&&t<54.16)assert(now.distanceTo(previous)<.014,'discontinuous thumb at '+t);
     previous.copy(now);
     assert(f.gap()>-.00005,'glove inside the wood at '+t+' by '+(-1000*f.gap())+' mm');
     assert.equal(f.cord.visible,t>=53.48);
     if(!f.cord.visible)continue;
     const a=f.ring(0),b=f.ring(12);
     if(!peg.x)peg.copy(a);
     assert(a.distanceTo(peg)<1e-6);
     assert(Math.abs(f.top(a.x,a.z)-a.y)<1e-6);
     assert(b.distanceTo(now)<1e-6);
     if(t<53.94)assert(f.ring(11).distanceTo(f.ring(23))<1e-6);
     if(t>54.15)assert(f.ring(11).distanceTo(f.ring(23))>.015);
     assert.equal(f.cord.geometry,witness);
     const n=witness.attributes.normal;
     for(let j=0;j<n.count;j++)assert(Math.abs(Math.hypot(n.getX(j),n.getY(j),n.getZ(j))-1)<1e-5);
    }
    const a=f.notch.geometry.attributes.position;
    let min=Infinity;
    for(let j=0;j<a.count;j++)min=Math.min(min,new Vector3().fromBufferAttribute(a,j).applyMatrix4(f.notch.matrixWorld).distanceTo(peg));
    assert(min<1e-6,'attachment must be an actual groove vertex');
    for(const [w,h] of [[1280,720],[390,844]]){
     f.pose(53.8,stable,w,h);
     const frame=f.inspect(w,h);
     assert(frame.px>(w>400?30:21));
     assert(frame.clear20>=17);
     f.pose(54.95,stable,w,h);
     assert(f.inspect(w,h).railTailPx>10);
    }
   }
  }finally{f.dispose()}
 });

 test(q+' | reverse seek and disposal restore the same stitch without leaking to other scenes',()=>{
  const f=rig(q),geo=f.cord.geometry,original=f.silk.geometry;
  const snapshot=(t:number)=>{
   f.pose(t);
   return [geo.attributes.position.array.slice(),geo.attributes.normal.array.slice(),f.hand.matrixWorld.toArray()];
  };
  let released=0,railReleased=0;
  geo.addEventListener('dispose',()=>released++);
  original.addEventListener('dispose',()=>railReleased++);
  try{
   const taut=snapshot(53.83),parted=snapshot(54.2);
   for(const t of [50,52,55,59.42,69.53,154.53]){
    f.pose(t);
    assert(!f.hand.visible||!f.cord.visible);
   }
   assert.deepEqual(snapshot(53.83),taut);
   f.pose(52);
   assert.deepEqual(snapshot(54.2),parted);
   f.cast.apply(f.camera,3.8,'present');
   assert(!f.cord.visible);
   f.cast.dispose();f.cast.dispose();
   assert.equal(released,1);
   assert.equal(railReleased,0);
   assert.equal(f.silk.geometry,original);
  }finally{f.dispose()}
 });
}

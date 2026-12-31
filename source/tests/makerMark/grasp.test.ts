import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMakerMark} from '../../src/makerMark';

type Face={triangle:T.Triangle;bounds:T.Box3};
const V=T.Vector3;
function faces(m:T.Mesh,range?:[number,number],clip?:T.Box3){
  const p=m.geometry.getAttribute('position'),ix=m.geometry.index!,out:Face[]=[];
  const points=Array.from({length:p.count},(_,i)=>new V().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));
  const bounds=new T.Box3();
  for(let i=0;i<ix.count;i+=3){
    const v=ix.getX(i);
    if(range&&(v<range[0]||v>=range[1]))continue;
    const a=points[v],b=points[ix.getX(i+1)],c=points[ix.getX(i+2)];
    bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
    if(clip&&!clip.intersectsBox(bounds))continue;
    out.push({bounds:bounds.clone(),triangle:new T.Triangle(a,b,c)});
  }
  return out;
}
function crossing(left:Face[],right:Face[]){
  const ray=new T.Ray(),hit=new V();
  const edge=(a:T.Vector3,b:T.Vector3,t:T.Triangle)=>{
    ray.origin.copy(a);ray.direction.subVectors(b,a);
    if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
    const d=hit.distanceToSquared(a);
    return d>1e-16&&d<ray.direction.lengthSq()-1e-16;
  };
  const pierces=(p:T.Triangle,q:T.Triangle)=>edge(p.a,p.b,q)||edge(p.b,p.c,q)||edge(p.c,p.a,q);
  for(const a of left)for(const b of right){
    if(!a.bounds.intersectsBox(b.bounds))continue;
    if(pierces(a.triangle,b.triangle)||pierces(b.triangle,a.triangle))return true;
  }
  return false;
}

for(const q of ['high','low'] as const){
 test(q+' / actual fingers clasp the scales without piercing the wood or blade',()=>{
  const mark=createMakerMark(q),{scene}=mark;
  const part=(n:string)=>scene.getObjectByName('mark.'+n) as T.Mesh;
  const hand=part('grasp'),stroke=part('stroke');
  const ranges=hand.userData.digits as [number,number][];
  const grip=['scales','fitting'].map(part),steel=part('iron');
  const body=[hand,part('nails'),part('palm'),part('cuff')];
  try{
   // Their common transform is the stroke, so one relative pose suffices.
   const members=[...body,...grip,steel];
   const relative=members.map(m=>[m.position.toArray(),m.quaternion.toArray(),m.scale.toArray()]);
   for(const t of [0,.35,.69,1.59,1.7,2.15,2.4,1]){
    mark.apply(t);scene.updateMatrixWorld(true);
    members.forEach((m,i)=>{
     assert.equal(m.parent===stroke,true,m.name+' has left the rigid grip');
     assert.deepEqual([m.position.toArray(),m.quaternion.toArray(),m.scale.toArray()],relative[i])
    })
   }
   for(const m of body)for(const n of [...grip,steel]){
    const a=new T.Box3().setFromObject(m,true),b=new T.Box3().setFromObject(n,true);
    if(!a.intersectsBox(b))continue;
    assert.ok(!crossing(faces(m,undefined,b),faces(n,undefined,a)),m.name+' intersects '+n.name)
   }
   assert.equal(ranges.length,5);
   const wood=faces(part('scales')),v=new V(),hit=new V();
   const p=hand.geometry.getAttribute('position');
   const gaps=ranges.map(([lo,hi])=>{
    let min=.001;
    for(let i=lo;i<hi;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(hand.matrixWorld);
     for(const f of wood)if(f.bounds.distanceToPoint(v)<min)
      min=Math.min(min,f.triangle.closestPointToPoint(v,hit).distanceTo(v))
    }
    return min
   });
   gaps.forEach((mm,i)=>assert.ok(mm<.00065,'floating digit '+i+' (m) '+mm));
   // The first fifth forms the web beneath the palm. Check the free lengths.
   const distal=ranges.map(([lo,hi])=>faces(hand,[lo+Math.ceil((hi-lo)*.20),hi]));
   for(let j=0;j<distal.length;j++)for(let i=0;i<j;i++)
    assert.ok(!crossing(distal[i],distal[j]),'crossed digits '+i+' and '+j);
   if(process.env.MARK_REPORT)console.log(JSON.stringify({q,gaps}))
  }finally{mark.dispose()}
 })
}

for(const q of ['high','low'] as const){
 test(q+' / shaving lifts clear of the back of the tool',()=>{
  const mark=createMakerMark(q),{scene}=mark;
  const blade=scene.getObjectByName('mark.iron') as T.Mesh;
  const chip=scene.getObjectByName('mark.shaving') as T.Mesh;
  const a=new T.Box3(),b=new T.Box3();
  try{
   for(let i=0;i<=2.4*240;i++){
    const t=i/240;
    mark.apply(t);scene.updateMatrixWorld(true);
    if(!chip.visible)continue;
    a.setFromObject(blade,true);b.setFromObject(chip,true);
    if(!a.intersectsBox(b))continue;
    assert.ok(!crossing(faces(blade,undefined,b),faces(chip,undefined,a)),'chip caught in steel at '+t)
   }
  }finally{mark.dispose()}
 })
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,BufferGeometry,Float32BufferAttribute} from 'three';
import {contactField as reference} from '../../tools/contactField/reference';
import {contactField} from '../../src/heirloom/contact';

for(const q of ['high','low'] as const){
 test(q+' | unrolled baton shadows match the fine raster, including the seam and radius steps',()=>{
  const rig=new Group(),arm=new Group(),baton=new Group(),other=new Group();
  const finger=new Mesh(new BufferGeometry()),thumb=new Mesh(new BufferGeometry());
  finger.name='finger_index_skin';thumb.name='finger_thumb_skin';
  arm.add(finger);other.add(thumb);rig.add(arm,other,baton);
  function put(mesh:Mesh,x:number[]){
   mesh.geometry.setAttribute('position',new Float32BufferAttribute(x,3))
  }
  put(finger,[0,.21,-.019]);put(thumb,[0,.405,.017]);
  const a=reference(rig,q),b=contactField(rig,q);
  let seed=7331;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const bytes=b.texture.image.data;
  const compare=()=>{
   a.sample(baton);b.sample(baton);
   assert.equal(b.texture.image.data,bytes);
   assert.deepEqual(bytes,a.texture.image.data)
  };
  try{
   compare();
   const w=b.texture.image.width;
   assert.ok(bytes.some((x,i)=>x>0&&i%w===0));
   assert.ok(bytes.some((x,i)=>x>0&&i%w===w-1));
   const boundary=[.099,.124999,.125,.12501,.209999,.21,.210001,.404999,.405,.405001,.509,.532,.8,-.4];
   // A change of geometry after installation exceeds the original capacity.
   for(let n=0;n<53;n++){
    const xyz:number[]=[];
    for(let i=0;i<164;i++){
     const y=i<boundary.length?boundary[i]:.08+rand()*.46;
     const r=(y<.21?.0184:y<.405?.0181:.0165)+[-.002,.00001,.001,.012,.01594,.01699,.017,.024][i%8];
     const theta=i%3?rand()*Math.PI*2:Math.PI+(rand()-.5)*.0001;
     xyz.push(r*Math.sin(theta),y,r*Math.cos(theta))
    }
    put(finger,xyz);
    arm.rotation.y=n*.763;baton.rotation.y=-n*.031;
    arm.position.x=n%3*.00043;baton.position.z=n%4*.00011;
    arm.visible=n%12!==2;other.visible=n%7!==0;
    compare()
   }
   arm.visible=false;other.visible=false;compare();
   assert.ok(bytes.every(x=>x===0));
   arm.visible=other.visible=true;arm.rotation.y=baton.rotation.y=arm.position.x=baton.position.z=0;
   put(finger,[0,.21,-.019]);compare()
  }finally{
   a.texture.dispose();b.texture.dispose();finger.geometry.dispose();thumb.geometry.dispose();
   for(const material of [finger.material,thumb.material].flat())material.dispose()
  }
 })
}

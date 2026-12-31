import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Matrix4,Mesh,Quaternion,Vector3} from 'three';
import {createJoiners} from '../../src/joiners';

// Art-direction bounds for the two fictional carpenters. The coat can lean
// freely. Angles below are in its own frame (+Z forward, +X wearer's left).
// These are intentionally independent of the construction of the neck loft.
const rad=180/Math.PI;
const actors=['planeMan','gauge'] as const;
const limits={tilt:35,roll:20,yaw:66} as const;
type Key=keyof typeof limits;
function measure(m:Matrix4){
 const x=new Vector3().setFromMatrixColumn(m,0).normalize();
 const y=new Vector3().setFromMatrixColumn(m,1).normalize();
 const z=new Vector3().setFromMatrixColumn(m,2).normalize();
 return {
  tilt:rad*Math.atan2(Math.hypot(y.x,y.z),y.y),
  roll:rad*Math.atan2(x.y,y.y), // positive = left ear rises
  yaw:rad*Math.atan2(z.x,z.z)
 };
}
for(const q of ['low','high'] as const)test('Joiners keep the head over the coat through the stroke and glance, '+q,()=>{
 const pair=createJoiners(q);
 try{
  const probes=actors.map(name=>{
   const coat=pair.root.getObjectByName(name+'.coat') as Mesh;
   const head=pair.root.getObjectByName(name+'.portrait') as Mesh;
   assert.ok(coat?.isMesh&&head?.isMesh);
   const pose=()=>coat.matrixWorld.clone().invert().multiply(head.matrixWorld);
   return {name,coat,head,pose,peaks:{tilt:0,roll:0,yaw:0},at:{tilt:0,roll:0,yaw:0}};
  });
  for(let i=0;i<=480;i++){
   const t=i/60;
   pair.apply(t);
   for(const probe of probes){
    const angles=measure(probe.pose());
    for(const key of Object.keys(limits) as Key[]){
     const v=angles[key];
     assert.ok(Number.isFinite(v));
     if(Math.abs(v)>Math.abs(probe.peaks[key])){
      probe.peaks[key]=v;probe.at[key]=t;
     }
    }
   }
  }
  // The camera cuts, the body does not. Check the loop boundary too.
  for(const t of [0,1.95,3.68,5.14,5.84,5.96,6.28,6.81,6.92,7.52]){
   pair.apply(t-.00001);
   const before=probes.map(p=>p.pose());
   pair.apply(t+.00001);
   probes.forEach((p,i)=>{
    const a=before[i],b=p.pose();
    const angle=new Quaternion().setFromRotationMatrix(a).angleTo(new Quaternion().setFromRotationMatrix(b));
    assert.ok(rad*angle<.05,p.name+' discontinuous rotation at '+t);
    assert.ok(new Vector3().setFromMatrixPosition(a).distanceTo(new Vector3().setFromMatrixPosition(b))<.0001,
      p.name+' discontinuous joint at '+t);
   });
  }
  // A delayed skin update can leave the neck twisted for one rendered frame,
  // even when the head matrices are right. Include the real vertex buffers.
  const signature=(t:number)=>{
   pair.apply(t);
   const h=createHash('sha256');
   for(const p of probes)for(const m of [p.coat,p.head]){
    h.update(new Float64Array(m.matrixWorld.elements));
    for(const key of ['position','normal'])h.update(m.geometry.getAttribute(key).array);
   }
   return h.digest('hex');
  };
  const a=signature(.78),b=signature(6.34),rest=signature(8);
  assert.equal(rest,signature(0));assert.equal(b,signature(6.34));assert.equal(a,signature(.78));
  const failed:string[]=[];
  for(const p of probes)for(const key of Object.keys(limits) as Key[]){
   const v=p.peaks[key];
   if(Math.abs(v)>limits[key]+1e-5)failed.push(p.name+' '+key+' '+v.toFixed(2)+'° at '+p.at[key].toFixed(3)+' s');
  }
  assert.equal(failed.length,0,failed.join(', '));
 }finally{pair.dispose()}
});

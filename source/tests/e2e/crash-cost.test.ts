import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {NIGHT,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {releaseTimes} from '../../src/director/fracture';
import {motionFingerprints,motionRig} from '../../tools/crash-cost';

// Combined C43 fingerprints for nine 30-frame camera paths. In the archived
// C40 comparison, substituting only the four brass/iron tints restores
// every previous fingerprint.
// The sampler
// covers the visible attributes, instance colors and matrices, uniforms,
// visibility, counts and transforms on both halves of the split.
const expected={
 low:'c77956c611e6215b0fc0609b7a67100fcd47bea1f2ae6bda431c61548d855543',
 high:'5b1a740294a405c916d8d49f6fbc969fd3e86cebaadf81ee9b9f898082332212'
};
const base=simulate(NIGHT),spared=simulate({...NIGHT,store:'depot'});
for(const q of ['low','high'] as const){
 test(q+' / C43 camera and split passes have identical draw inputs',()=>{
  const traces=motionFingerprints(q);
  assert.equal(Object.keys(traces).length,9);
  assert.equal(createHash('sha256').update(JSON.stringify(traces)).digest('hex'),expected[q])
 });

 test(q+' / intact pass restores pendants, repeated wreck reuses geometry and updates sparks',()=>{
  const rig=motionRig(q);
  const crystals=rig.node('lamp_crystal_prisms') as T.InstancedMesh;
  const globes=rig.node('lamp_gas_globes') as T.InstancedMesh;
  const loose=rig.node('cascade_loose_prisms') as T.InstancedMesh;
  const sparks=(rig.node('cascade_sparks').material as T.ShaderMaterial).uniforms;
  const skin=rig.node('suspension_fallen');
  const apply=(r:Run,tick:number,h=720)=>{
   const v=viewFor(r,tick);
   rig.draw({v,h,impact:releaseTimes(v,r,r.at(tick)).lamp,story:false})
  };
  const pendantPose=()=>[crystals.instanceMatrix.array.slice(),globes.instanceMatrix.array.slice()];
  const version=(g:T.BufferGeometry,k:string)=>(g.getAttribute(k) as T.BufferAttribute).version;
  try{
   apply(base,0);
   const original=pendantPose();
   apply(base,1626);
   const folded=rig.brass.geometry,initial=pendantPose();
   const positionVersion=version(folded,'position'),normalVersion=version(folded,'normal');
   const colorVersion=loose.instanceColor!.version,matVersion=loose.instanceMatrix.version;
   const poseVersion=crystals.instanceMatrix.version;
   assert.notDeepEqual(initial,original);assert.notEqual(folded,rig.original);
   assert.ok(skin.visible&&rig.cascade.root.visible);
   apply(spared,1626);
   assert.equal(rig.brass.geometry,rig.original);
   assert.deepEqual(pendantPose(),original);
   assert.ok(!skin.visible&&!rig.cascade.root.visible);
   apply(base,1626,1080);
   assert.equal(rig.brass.geometry,folded);assert.deepEqual(pendantPose(),initial);
   assert.ok(skin.visible&&rig.cascade.root.visible&&loose.visible&&loose.count>0);
   assert.equal(sparks.pixel.value,1080);
   assert.equal(version(folded,'position'),positionVersion);
   assert.equal(version(folded,'normal'),normalVersion);
   assert.equal(loose.instanceColor!.version,colorVersion);
   assert.equal(loose.instanceMatrix.version,matVersion);
   assert.equal(crystals.instanceMatrix.version,poseVersion+2);
   for(const tick of [1618,1621,1626,1633,1649,1660,1800]){
    apply(base,tick);
    const geo=rig.brass.geometry;
    assert.equal(geo.index,null);
    for(const key of ['position','normal']){
     const attr=geo.getAttribute(key);
     assert.ok(attr.array instanceof Float32Array);
     assert.equal(attr.normalized,false)
    }
    const rebuilt=geo.clone();
    try{
     rebuilt.computeVertexNormals();
     assert.deepEqual(geo.getAttribute('normal').array,rebuilt.getAttribute('normal').array)
    }finally{rebuilt.dispose()}
   }
   const rest=pendantPose(),v=version(folded,'position');
   for(let j=0;j<12;j++){
    apply(spared,1800);assert.deepEqual(pendantPose(),original);
    apply(base,1800);assert.deepEqual(pendantPose(),rest);
    assert.ok(skin.visible&&!rig.cascade.root.visible)
   }
   assert.equal(version(folded,'position'),v);
   apply(base,0);assert.deepEqual(pendantPose(),original);
   apply(base,1626);assert.deepEqual(pendantPose(),initial);
   assert.ok(version(folded,'position')>v);
  }finally{rig.dispose()}
 })
}

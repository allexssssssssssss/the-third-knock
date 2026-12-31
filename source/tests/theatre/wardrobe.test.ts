import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh} from 'three';
import {createPerformer} from '../../src/theatre/performer';
import {measure} from '../../tools/wardrobe';

const calls:Record<string,number>={
 'carpenter-baton':17,'stagehand-baton':18,'researcher-baton':18,
 'carpenter-cord':14,'carpenter-point':14,'father-rope':16,'stagehand-rope':15,
 'researcher-point':15,'patron-palm':12,'today-point':13,'today-phone':15
};
for(const q of ['low','high'] as const){
 test(q+' | articulated wrist stays outward, rolled cloth respects its folds and fastenings remain seated',()=>{
  for(const left of [true,false]){
   const pose=measure(q,left);
   assert.equal(pose.poses,121);
   assert.equal(pose.skin.inverted,0);
   assert.ok(pose.skin.worstGapMm<0.0001);
   assert.ok(pose.skin.wristAlignment>.9999&&pose.skin.wristOrientation>.6);
   assert.ok(pose.skin.triangleAreaMm2>1&&pose.skin.shortestMm>.8);
   for(const [name,garment] of Object.entries(pose.cloth)){
    assert.equal(garment.crossings,0,name);
    assert.ok(garment.seamMm<.0001&&garment.alignment>.9999,name);
   }
   // The wood tapers from 15.7 to 15.6 mm inside the wrap. Include
   // the 16.5 mm shoulders as a conservative bound for contact.
   for(const grip of pose.grips)for(const [key,d] of Object.entries(grip.axisMm)){
    assert.ok(d>16.5&&d<19.1,grip.person+' '+key+' nearest edge '+d);
   }
   assert.equal(pose.buttons.length,3);
   for(const pin of pose.buttons){
    assert.ok(pin.centreMm>.8&&pin.centreMm<2.1);
    assert.ok(pin.shankMm>1.4&&pin.shankMm<2.5);
   }
   for(const [name,count] of Object.entries(calls)){
    assert.equal(pose.budget[name].calls,count,name);
    assert.ok(pose.budget[name].triangles<(q==='low'?13500:27000),name);
   }
  }
 });
 test(q+' | skin rest coordinates, lit normals and wrist position survive a reverse seek',()=>{
  const actor=createPerformer(q);
  try{
   const snapshot=()=>{
    actor.apply({person:'carpenter',grip:'baton',flex:.96,time:22.53});
    const data:Float32Array[]=[];
    for(const id of ['performer_palm','performer_forearm']){
     const m=actor.root.getObjectByName(id);
     assert.ok(m instanceof Mesh);
     for(const source of ['position','actorRest','normal']){
      const a=m.geometry.getAttribute(source);
      assert.ok(a&&a.array.every(Number.isFinite));
      data.push(a.array.slice());
     }
    }
    return data;
   };
   const first=snapshot();
   actor.apply({person:'today',grip:'phone',flex:.45,time:.4});
   actor.apply({person:'father',grip:'rope',flex:0,time:60.5});
   assert.deepEqual(snapshot(),first);
  }finally{actor.dispose()}
 });
}

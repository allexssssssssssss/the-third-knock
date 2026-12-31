import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Float32BufferAttribute,Mesh,type BufferAttribute,type InterleavedBufferAttribute} from 'three';
import {createBoxPassage,SCONCE_POSITIONS_Z} from '../../src/boxpassage';
import {createPassageFilm} from '../../src/passageFilm';
import {createSconceChasing} from '../../src/sconceChasing';

for(const q of ['high','low'] as const)test('Original glass, full UVs, no folded relief and exact passage reset · '+q,()=>{
 const room=createBoxPassage(q),root=room.root,film=createPassageFilm(root,q);
 const parts=['passage_brass_and_mark','passage_sconce_globes'].map(n=>root.getObjectByName(n) as Mesh);
 const original=parts.map(p=>p.geometry),buffers=original.map(g=>g.attributes.position.array.slice());
 const app=createSconceChasing(root,q);assert.equal(app,createSconceChasing(root,q));
 const fitted=parts.map(p=>p.geometry);let tris=0,freed=0;
 for(const [i,g] of fitted.entries()){
  assert.notEqual(g,original[i]);g.addEventListener('dispose',()=>{freed++});
  const p=g.attributes.position,uv=g.attributes.uv;
  tris+=(p.count-original[i].attributes.position.count)/3;
  const meta=g.userData.sconceChasing;
  assert.equal(meta.evidence,'invented');
  assert.equal(meta.spans.length,SCONCE_POSITIONS_Z.length);
  for(const key of ['color','uv','normal']){
   assert.equal(g.attributes[key].count,p.count);
   assert.ok(g.attributes[key].array.every(Number.isFinite))
  }
  for(const [j,{z,start,count}] of meta.spans.entries()){
   assert.equal(z,SCONCE_POSITIONS_Z[j]);
   assert.ok(start>=0&&count>0&&start+count<=p.count);
   assert.ok(uv.array.subarray(start*2,(start+count)*2).some(x=>Math.abs(x)>.01));
   if(i===1)continue;
   let grooves=0;
   for(let n=start;n<start+count;n++){
    const u=(p.getZ(n)-z)*1e3,h=(p.getY(n)-4.84)*1e3;
    const relief=(12.08-p.getX(n))*1e3;
    if(Math.abs(relief-17)<.001){
     // The return of an inward-fluted petal must lie outside its rib.
     assert.ok(Math.hypot(u/29,h/51)>1);grooves++
    }
   }
   assert.ok(grooves>0)
  }
  assert.deepEqual(original[i].attributes.position.array,buffers[i]);
  if(i===0){
   // The hanger shares the lamp's footprint. Its original vertices and
   // the casting must survive upgrading the five fittings, including UVs.
   const [start,end]=original[i].userData.sconceRange;
   assert.ok(start>=7950*3 && end>start && end<=original[i].attributes.position.count);
   for(const k of ['position','normal','uv','color']){
    const src:BufferAttribute|InterleavedBufferAttribute=original[i].attributes[k];
    const n:number=start*src.itemSize;
    assert.deepEqual(g.attributes[k].array.slice(0,n),src.array.slice(0,n))
   }
   assert.equal(g.userData.sconceRange,undefined)
  }
 }
 assert.equal(tris,q==='high'?9920:3562);
 for(const on of [false,true,false,true]){
  app.apply(on);
  for(const [i,p] of parts.entries())assert.equal(p.geometry,(on?fitted:original)[i])
 }
 app.dispose();app.dispose();app.apply(true);
 assert.equal(freed,2);for(const [i,p] of parts.entries())assert.equal(p.geometry,original[i]);
 film.dispose();room.dispose()
});

test('Do not replace either surface when the paired UV buffer is incomplete',()=>{
 const room=createBoxPassage('low'),root=room.root;
 const a=root.getObjectByName('passage_brass_and_mark') as Mesh;
 const b=root.getObjectByName('passage_sconce_globes') as Mesh;
 const brass=a.geometry,glass=b.geometry;
 const uv=glass.getAttribute('uv');
 glass.setAttribute('uv',new Float32BufferAttribute([0,0],2));
 const app=createSconceChasing(root,'low');app.apply(true);
 assert.equal(a.geometry,brass);assert.equal(b.geometry,glass);app.dispose();
 glass.setAttribute('uv',uv);room.dispose()
});

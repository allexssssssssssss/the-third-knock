import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {createStreet} from '../../src/street';
import {viewFor} from '../../src/app/experiment';
import {OneChange} from '../../src/app/oneChange';
import {RoofLine} from '../../src/director/roofLine';
import {streetAt,type StreetReading} from '../../src/director/streetTime';
import {strip,openingAt} from '../../src/director/roofMotion';

const comparison=new OneChange(simulate({...NIGHT,store:'depot'}));
comparison.choose('store');
const {control,losses}=comparison.selected,trial=comparison.trial;
const cue=(tick:number,run:Run=control)=>streetAt({run,view:viewFor(run,tick),frame:run.at(tick)});
const gate=(mesh:T.InstancedMesh)=>mesh.geometry.getAttribute('roofBreak') as T.InstancedBufferAttribute;
const sum=(a:T.InstancedBufferAttribute,offset:number)=>{
 let count=0;
 for(let k=offset;k<a.array.length;k+=4)count+=a.array[k];
 return count;
};

for(const q of ['low','high'] as const){
 test(q+' / local exposure requires real loss, aperture and measured heat',()=>{
  const model=createStreet(q),roof=new RoofLine(q,model.root);
  const [cover,,truss]=roof.root.children as T.InstancedMesh[];
  const sheets=gate(cover),members=gate(truss);
  const measure=(s:StreetReading)=>{
   model.apply(s);roof.apply(s);
   return {hot:sum(sheets,0)+sum(members,0),sky:sum(sheets,1)+sum(members,1)};
  };
  const empty={hot:0,sky:0};
  try{
   assert.deepEqual(losses.roof,{a:1561,b:null});
   for(const tick of [1546,1561,1568]){
    const s=cue(tick);
    assert.ok(s.embers.hall>.5);
    assert.deepEqual(measure(s),empty);
   }
   for(const tick of [1546,1596,1620,1666,1710,1800]){
    assert.equal(trial.at(tick).zones.roof.damage,'repairable');
    assert.deepEqual(measure(cue(tick,trial)),empty);
   }
   const before=cue(1596);
   assert.ok(measure(before).hot>0);
   const n=q==='low'?16:32;
   let active=0;
   for(const [side,sign] of [-1,1].entries())for(let i=0;i<n;i++)for(let j=0;j<4;j++){
    const p=strip('hall',sign,i,j,n),offset=4*(8*n+4*n*side+4*i+j);
    if(!sheets.array[offset])continue;
    assert.ok(openingAt(before.release.hall,'hall',p.z,sign)>0&&before.release.hall>p.delay);
    active++;
   }
   assert.ok(active>0&&active<8*n);
   const middle=measure(cue(1620)),s=cue(1666),late=measure(s);
   assert.ok(middle.hot>0&&late.hot>0&&late.sky>0);
   // No extra fire is inferred when a neighbouring cover burns. In
   // daylight the cool component only reweights the actual lit colour.
   const cold={...s,embers:{stage:1,hall:0},heat:{hall:0,roof:0,stage:1}};
   assert.deepEqual(measure({...cold,day:0}),empty);
   const day=measure(cue(1800));
   assert.ok(day.hot===0&&day.sky>late.sky);
   assert.equal(measure(cue(1710)).hot,0);
   assert.deepEqual(measure({...s,release:{...s.release,hall:-Infinity}}),empty);
   assert.deepEqual(measure(s),late);
  }finally{roof.dispose();model.dispose()}
 });

 test(q+' / repeated split scrubs keep the same buffers, count and active bytes',t=>{
  const model=createStreet(q),roof=new RoofLine(q,model.root);
  const children=roof.root.children as T.InstancedMesh[];
  const [cover,,truss]=children,attributes=[gate(cover),gate(truss)];
  const storage=attributes.map(a=>a.array),bytes=storage.reduce((n,a)=>n+a.byteLength,0);
  assert.ok(bytes<6000&&attributes.every(a=>a.normalized&&a.array instanceof Uint8Array));
  assert.equal(children.length,5);
  const materials=children.map(o=>o.material),geometries=children.map(o=>o.geometry);
  const sample=(s:StreetReading)=>{
   roof.apply(s);
   return attributes.map(a=>a.array.slice());
  };
  try{
   const a=cue(1666),b=cue(1666,trial),first=sample(a);
   const repaired=sample(b);
   assert.notDeepEqual(first,repaired);
   assert.deepEqual(sample(a),first);
   const path=Array.from({length:81},(_,i)=>cue(1546+i*3));
   const expected=path.map(x=>sample(x));
   for(let i=0;i<243;i++){
    const j=(79*i+9)%path.length;
    assert.deepEqual(sample(path[j]),expected[j]);
    assert.deepEqual(sample(b),repaired);
   }
   assert.deepEqual(sample(a),first);
   for(let k=0;k<children.length;k++){
    assert.equal(children[k].material,materials[k]);
    assert.equal(children[k].geometry,geometries[k]);
   }
   for(let j=0;j<attributes.length;j++)assert.equal(attributes[j].array,storage[j]);
   t.diagnostic('Two fixed normalized attributes, '+bytes+' bytes total. No extra roof meshes.');
  }finally{roof.dispose();model.dispose()}
 });
}

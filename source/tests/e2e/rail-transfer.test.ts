import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh} from 'three';
import {createTheatre} from '../../src/theatre';
import {historyView} from '../../src/director/score';
import {chisel} from '../../src/finish/chisel';
import {HALL_PLAN} from '../../src/theatre/geometry';
import {EMPTY_VIEW} from '../../src/contracts';

for(const q of ['high','low'] as const)test(q+' | one carved plank during construction, supporting frame stays on rewind',()=>{
 const house=createTheatre(q);
 const blank=house.root.getObjectByName('hero_box_timber'),rail=house.root.getObjectByName('hero_box_remnant');
 assert.ok(blank instanceof Mesh&&rail instanceof Mesh);
 const {plank,groove}=chisel(HALL_PLAN.heroZStart,HALL_PLAN.heroZEnd,q);
 try{
  const xy=plank.getAttribute('position');
  for(const node of [blank,rail]){
   const g=node.geometry;
   assert.equal(g.index,null);
   const p=g.getAttribute('position');
   assert.ok(p.count>xy.count);
   // Derive the offset from actual matching geometry rather than a quality constant.
   assert.deepEqual(p.array.slice(0,xy.count*3),xy.array)
  }
  let both=0;
  for(const t of [7,26,32,33.88,34,35.27,35.28,56,110,145,35,34,28,8]){
   house.apply(historyView(t));
   const range:{start:number;count:number}=blank.geometry.drawRange;
   const dual:boolean=rail.visible&&blank.visible;
   if(dual)both++;
   assert.equal(range.start,dual?xy.count:0);
   assert.ok(range.count>=blank.geometry.getAttribute('position').count-range.start);
   assert.equal(Number(rail.visible)+Number(blank.visible&&range.start===0),1);
  }
  assert.ok(both>=3);
  house.apply({...EMPTY_VIEW,era:'repaired'});
  assert.equal(rail.visible,true);assert.equal(blank.visible,false);
  assert.equal(blank.geometry.drawRange.start,0)
 }finally{plank.dispose();groove.dispose();house.dispose()}
});

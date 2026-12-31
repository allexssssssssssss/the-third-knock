import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openingYear,openingWatch,screenTime} from '../../src/director/score';

test('The dated watch holds for the fall, never for a different Paris year',()=>{
 const seen=new Set<number>();
 let year=1873;
 for(let i=2800;i<=8000;i++){
  const t=i/1000,d=openingYear(t);
  assert.ok(d<=year&&d>=1821);
  if(openingWatch(t,false))assert.equal(d,1873);
  assert.ok(!openingWatch(t,true));
  seen.add(d);year=d
 }
 assert.equal(seen.size,53);
 assert.equal(openingWatch(2.799,false),false);
 assert.ok(openingWatch(2.8,false)&&openingWatch(3.349,false));
 assert.ok(!openingWatch(3.35,false));
 assert.ok(screenTime(3.35)-screenTime(2.8)>1.5)
});

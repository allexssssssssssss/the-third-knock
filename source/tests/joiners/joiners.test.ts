import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from './inspect';
import {createJoiners} from '../../src/joiners';
for(const q of ['high','low'] as const){
  test(q+' 481 poses, contacts, reach, visibility, time reversal, bounds, ownership',()=>{inspect(q)});
}
test('independent instances and frame rates',()=>{
  const a=createJoiners('high'),b=createJoiners('low');
  try{
    for(let i=0;i<240;i++)a.apply(i/24);
    for(let i=0;i<127;i++)b.apply(i/60);
    for(const t of [0,1.11,1.47,4.57,6.88,5.11,15.98]){
      a.apply(t);b.apply(t);
      for(const name of ['plane','gauge.portrait','planeMan.R.hand','planeMan.L.forearm','gauge.R.hand']){
        const x=a.root.getObjectByName(name)!,y=b.root.getObjectByName(name)!;
        assert.notEqual(x,y);assert.deepEqual(x.matrixWorld.elements,y.matrixWorld.elements);
      }
    }
  }finally{a.dispose();b.dispose()}
});

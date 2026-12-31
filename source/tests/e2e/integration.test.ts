import test from 'node:test';
import assert from 'node:assert/strict';
import {Experiment} from '../../src/app/experiment';
import {LAST_TICK,BASELINE} from '../../src/contracts';
import {impulse,trace} from '../../src/audio/impulse';
import {createTheatre} from '../../src/theatre';
test('no forecast leak, controls, proof of null effect and real preservation',()=>{
 const e=new Experiment();e.run('mark-first');assert.equal(e.verdict,'boxes');
 const stamp=e.view('choice');const events=e.choice.events;
 e.seek(LAST_TICK);e.seek(0);e.run('smoke-first');
 assert.deepEqual(e.choice.events,events);assert.deepEqual(e.view('choice'),stamp);assert.equal(e.answerReady,false);
 e.input.initialFit=1;e.run('smoke-first');assert.ok(e.stats.costOnlyNullResult);
 e.input={...BASELINE,work:'hire',care:'repair',fabric:'treated'};assert.equal(e.run('mark-first'),false);
 e.input.work='delay';e.run('mark-first');assert.equal(e.verdict,'saved');assert.ok(e.choice.saved);
 e.seek(LAST_TICK);assert.equal(e.answerReady,true);assert.equal(e.result?.outcome,'mark-first');
});
test('one room, two histories, replaying arbitrary poses is stable',()=>{
 const model=createTheatre('low'),exp=new Experiment();exp.run('mark-first');
 function pose(t:number,which:'control'|'choice'){
  exp.seek(t);model.apply(exp.view(which));model.root.updateMatrixWorld(true);
  const state:number[]=[];
  model.root.traverse(o=>{state.push(+o.visible,...o.matrixWorld.elements)});
  return state
 }
 const reference=pose(600,'choice');
 for(const i of [0,90,240,600,990,1548,1800])pose(i,'control');
 assert.deepEqual(pose(600,'choice'),reference);
 assert.notDeepEqual(pose(1800,'control'),pose(1800,'choice'));model.dispose()
});
test('common strike and trace, acoustic null control, absent ruin tail',()=>{
 const a=impulse('opera'),b=impulse('relic'),c=impulse('opera','box','timber');
 assert.deepEqual(a.subarray(0,202),b.subarray(0,202));
 assert.ok(b.subarray(5400).every(x=>x===0));
 assert.notDeepEqual(trace(a,600),trace(c,600));
 assert.deepEqual(trace(a,600),trace(impulse('opera','box','velvet'),600));
 assert.notDeepEqual(a,impulse('opera','rose'));
 assert.ok(a.every(x=>Math.abs(x)<1));
});

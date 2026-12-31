import test from 'node:test';
import assert from 'node:assert/strict';
import {Walk} from '../../src/app/walk';
import {routes} from '../../src/app/ways';
import {Stride,underfoot,type Strike} from '../../src/audio/stride';
import {Game} from '../../src/app/session';
import {Inspection} from '../../src/app/inspection';
import {LAST_TICK,NIGHT} from '../../src/contracts';

function sample(w:Walk,pace:Stride,hz:number,duration:number){
 const hits:Strike[]=[];
 for(let i=0;i<Math.round(duration*hz);i++){
  pace.begin(w);w.advance(1/hz);
  const beat=pace.end(w,1/hz);
  if(beat)hits.push(beat)
 }
 return hits
}

test('actual horizontal travel drives contacts at rest, on stairs, and after the landing',()=>{
 for(const hz of [24,60,120]){
  const w=new Walk('staircase',false),pace=new Stride();
  assert.deepEqual(sample(w,pace,hz,1),[]);
  w.key('KeyW',true);
  const hits=sample(w,pace,hz,11);
  assert.ok(hits.length>=24&&hits.length<=26,String(hits.length));
  assert.ok(hits.every((b,i)=>b.surface==='stone'&&b.variation===i%4));
  assert.ok(w.z< -4.72);
  assert.deepEqual(sample(w,pace,hz,2),[],'a wall gives no extra contacts');
  w.stop();w.key('KeyQ',true);
  assert.deepEqual(sample(w,pace,hz,2),[],'turning does not move the feet')
 }
});

test('interrupted moves, crossing cuts, visits and fire playback are not footfalls',()=>{
 const w=new Walk('house',true),pace=new Stride();
 pace.begin(w);w.visit('staircase/lower');assert.equal(pace.end(w,.05),undefined);
 pace.begin(w);w.relocate(-1.68,3.5);assert.equal(pace.end(w,.05),undefined);
 w.observe();w.toggle();assert.deepEqual(sample(w,pace,24,2),[]);assert.ok(w.tick>0);
 w.observe();w.visit('house/front');
 const link=routes.house[4];w.relocate(link.x,link.z);
 pace.begin(w);assert.ok(w.pass(link,true));assert.equal(pace.end(w,.1),undefined);
 assert.equal(underfoot(w),'carpet');
 w.crossing!.x=.84;assert.equal(underfoot(w),'stone');
 pace.begin(w);w.finishCrossing();assert.equal(pace.end(w,.1),undefined);
 assert.deepEqual(sample(w,pace,24,1),[]);
 w.visit('library/door');assert.equal(underfoot(w),'boards');
 w.relocate(.35,.65);assert.equal(underfoot(w),'carpet')
});

test('plaster follows actual destruction without replacing the floor of a saved auditorium',()=>{
 const game=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>{});
 game.pair.input={...NIGHT,work:'hire',fabric:'treated'};
 game.pair.run('smoke-first');game.pair.seek(LAST_TICK);
 const t=new Inspection(game,'finish'),w=new Walk('house',false,0,t);
 t.switch(w,'before');assert.equal(underfoot(w),'boards');
 t.switch(w,'base');assert.equal(underfoot(w),'plaster');
 t.switch(w,'after');assert.equal(underfoot(w),'boards');
 w.visit('library/door');assert.equal(underfoot(w),'boards');
 w.visit('box/passage');assert.equal(underfoot(w),'carpet');
 assert.equal(t.found.size,0)
});

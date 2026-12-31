import test from 'node:test';
import assert from 'node:assert/strict';
import {StoryClock,GATES,END,BLOWS,historyView,toShort,screenTime} from '../../src/director/score';
const full=()=>new StoryClock({quick:false,replay:false});
test('unaltered historical prologue, every gate exactly in order and unlock only on contact',()=>{
 const cues:string[]=[];const s=full();s.cue=i=>cues.push(i);
 for(const g of GATES){
  s.advance(500);assert.equal(s.t,g.at);assert.equal(s.hold,g.kind);assert.equal(s.canReturn,false);
  if(g.kind==='air')assert.equal(s.act(),false);
  s.act('portal')
 }
 s.advance(0.4);assert.equal(s.canReturn,false);s.advance(.2);assert.equal(s.canReturn,true);
 s.advance(100);assert.equal(s.t,END);
 for(const name of ['wood','opera','relic'])assert.equal(cues.filter(c=>c===name).length,1);
});
test('clamped seek and partial swipe do not forge progress',()=>{
 const s=full();s.seek(155);assert.equal(s.hold,'step');s.act();s.advance(10);
 s.drag(.5,true);assert.equal(s.t,5.6);assert.equal(s.hold,'scar');
 s.drag(.91,true);assert.equal(s.t,8);assert.equal(s.hold,null);
 s.seek(2);const old=s.t;s.advance(7);assert.equal(s.t,old);s.pause=false;s.advance(55);assert.equal(s.hold,'line');
});
test('quick route stops at ruins until third strike and coordinates map both ways',()=>{
 const s=new StoryClock({quick:true,replay:false});s.advance(25);assert.equal(s.hold,'knock3');
 assert.equal(historyView(s.t).era,'ruin');assert.equal(s.canReturn,false);
 s.act();s.advance(3);assert.equal(s.finished,true);assert.equal(s.canReturn,true);
 for(let t=0;t<END;t+=.33)assert.ok(Math.abs(toShort(toShort(t,true))-t)<1e-7)
});
test('pure seek, free replay, independent paused state',()=>{
 const s=new StoryClock({quick:false,replay:true});const before=screenTime(BLOWS[2])-.01;
 s.advance(before);assert.ok(!s.canReturn);
 s.advance(screenTime(END)-before);assert.equal(s.t,END);assert.ok(s.canReturn);
 const a=historyView(126);s.seek(BLOWS[0]);s.seek(126);assert.deepEqual(historyView(s.t),a);
 assert.equal(historyView(1.8).fall.lamp,1);assert.equal(historyView(63).fall.lamp,0);
});
test('replay lands on the last frame across clock conversions without skipping the preceding frame',()=>{
 for(const quick of [true,false]){
  const duration=quick?toShort(END,true):screenTime(END);
  for(const rate of [24,30,60,120]){
   const hits:string[]=[];
   const clock=new StoryClock({quick,replay:true},id=>hits.push(id));
   const steps=Math.floor(duration*rate)-1;
   for(let i=0;i<steps;i++)clock.advance(1/rate);
   assert.equal(clock.finished,false);
   clock.advance(duration-steps/rate);
   assert.equal(clock.t,END);assert.equal(clock.finished,true);
   clock.advance(1);
   assert.equal(hits.filter(x=>x==='relic').length,1)
  }
 }
});
test('the short route is silent for eight seconds then plays the three dry contacts once',()=>{
 const events:string[]=[];
 const s=new StoryClock({quick:true,replay:false},cue=>events.push(cue));
 s.advance(8);assert.deepEqual(events,[]);
 s.advance(21);assert.equal(s.hold,'knock3');assert.deepEqual(events,['wood','opera','tear']);
 s.act();s.advance(4);assert.deepEqual(events,['wood','opera','tear','relic']);
 s.seek(0);s.seek(151);assert.equal(events.length,4)
})


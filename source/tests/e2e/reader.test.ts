import test from 'node:test';
import assert from 'node:assert/strict';
import {clipAt,ReadingClock,type Line} from '../../src/audio/narration';
import {Game} from '../../src/app/session';
import {StoryClock,screenTime} from '../../src/director/score';
import {applyDecision} from '../../src/app/studio';
import {ledger,loftNote} from '../../src/ui/studio';
import {setLang,type Lang} from '../../src/ui/print';

function theatre(lang:Lang='ru'){
 return new Game({quick:false,replay:false,cinema:true},{lang,quality:'high',stable:true,audio:false},()=>{})
}
test('Cinematic scrub never stops at an invisible manual gesture and respects the last decision',()=>{
 const g=theatre();
 g.step(8);assert.equal(g.story.hold,'step');
 g.story.act();g.step(10.6);
 const at=g.story.t;
 for(const time of [18,128,45,120,95,18,at,0,143.75]){
  g.seek(time);
  assert.equal(g.story.t,time);assert.equal(g.story.hold,null);assert.equal(g.story.pause,true);
  assert.equal(g.unlocked,false)
 }
 g.seek(166);assert.equal(g.story.hold,'knock3');assert.equal(g.story.t,154);
 assert.equal(g.unlocked,false);
 const manual=new StoryClock({quick:false,replay:false,cinema:false});
 manual.seek(128);assert.equal(manual.hold,'step');manual.act();
 manual.seek(128);assert.equal(manual.hold,'scar')
});

test('A spoken line belongs to one half-open interval on exactly one clock',()=>{
 const lines:Line[]=[{id:'walk',scene:'walk',at:0,duration:1,fromSec:.3},
  {id:'hall',scene:'story',at:0,duration:4,fromSec:3},
  {id:'other',scene:'walk',at:1,duration:3,fromSec:8}];
 assert.equal(clipAt(lines,'plan',0),undefined);
 assert.equal(clipAt(lines,'walk',0)?.id,'walk');
 assert.equal(clipAt(lines,'story',1)?.id,'hall');
 assert.equal(clipAt(lines,'walk',1)?.id,'other');
 assert.equal(clipAt(lines,'walk',4),undefined);
 assert.equal(clipAt(lines,'walk',NaN),undefined)
});
test('Fire, choice, timed return, overlay, editing and the drawing cannot share the same cue',()=>{
 const g=theatre(),r=new ReadingClock();
 g.step(5);assert.ok(Math.abs(r.point(g)!.at-5)<1e-8);
 g.step(4);assert.equal(r.point(g),null);
 g.story.act();g.step(3);assert.equal(r.point(g)!.at,screenTime(g.story.t));
 const pos=r.point(g);
 g.story.toChoice();assert.deepEqual(r.point(g),{part:'choice',at:0});
 g.step(4);assert.deepEqual(r.point(g),{part:'choice',at:4});
 g.overlay='options';g.step(55);g.overlay=null;assert.equal(r.point(g)!.at,4);
 g.story.backToStory();assert.deepEqual(r.point(g),pos);
 g.story.toChoice();assert.deepEqual(r.point(g),{part:'choice',at:0});
 g.story.act();g.step(2.4);assert.deepEqual(r.point(g),{part:'plan',at:0});
 g.step(1);assert.equal(r.point(g)!.at,1);
 g.station='joint';assert.equal(r.point(g),null);
 g.station='overview';assert.equal(r.point(g),null);
 g.start(true);assert.equal(r.point(g),null)
});

for(const lang of ['ru','en'] as const){
 test(lang+' / the loft uses only the witnessed gap for this job, including a closed curtain',()=>{
  const prev=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{}}});
  try{
   setLang(lang);
   const g=theatre(lang);
   g.story.toChoice();g.story.act();g.step(2.47);
   const a=ledger(g);
   assert.match(a,/1821 .*<\/h1>/);assert.match(a,/1873/);
   assert.match(a,/class="edit-inspection".*10/);assert.equal(g.pair.estimate.cost,10);
   const change=(key:string,value:string)=>{
    assert.ok(applyDecision(g,key,value));g.test.configure(g.pair.input)
   };
   const fresh=()=>assert.match(loftNote(g),lang==='ru'?/Проверьте его отдельно/:/Test the curtain separately/);
   change('attic','partition');g.station='attic';
   fresh();g.test.pull(1);assert.match(loftNote(g),/5[.,]57/);
   change('work','hire');fresh();g.test.pull(1);assert.match(loftNote(g),/1[.,]52/);
   change('work','delay');change('care','repair');fresh();g.test.pull(1);
   assert.equal(g.test.value.gapM,0);
   assert.match(loftNote(g),lang==='ru'?/закрыл щель/:/closed the gap/);
   assert.doesNotMatch(ledger(g),/дым всё ещё|Smoke can still pass|1[.,]52|5[.,]57/i);
   change('care','neglect');fresh();
   change('care','repair');g.test.pull(1);
   change('attic','keep');assert.doesNotMatch(ledger(g),/закрыл щель|closed the gap/)
  }finally{
   setLang('ru');
   if(prev)Object.defineProperty(globalThis,'document',prev);
   else Reflect.deleteProperty(globalThis,'document')
  }
 })
}

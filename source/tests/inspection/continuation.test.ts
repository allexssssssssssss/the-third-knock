import assert from 'node:assert/strict';
import test from 'node:test';
import {LAST_TICK,NIGHT,type Inputs} from '../../src/contracts';
import {Inspection,availableInspection,finds} from '../../src/app/inspection';
import {Game} from '../../src/app/session';
import {Walk,walkable} from '../../src/app/walk';
import {walkPage} from '../../src/ui/walk';

function game(){
 return new Game({premiere:true,quick:true,replay:false},{lang:'en',quality:'low',audio:false,stable:true},()=>{})
}
function open(g:Game){
 const origin=availableInspection(g);assert.ok(origin);
 const t=new Inspection(g,origin),w=new Walk('house',false,0,t);
 g.overlay='walk';g.walk=w;
 return {g,w,t}
}
function trial(input:Partial<Inputs>={}){
 const g=game();g.unlocked=true;
 g.pair.input={...NIGHT,...input};g.pair.guess='smoke-first';assert.ok(g.run());
 g.pair.seek(LAST_TICK);g.end();g.step(5);
 return open(g)
}
function settle(w:Walk){
 const t=w.tour!;let n=0;
 while(w.walking&&n++<700){
  w.advance(.025);
  assert.ok(walkable(w.room,w.x,w.z)&&t.permits(w.room,w.x,w.z));
  if(w.room==='box')assert.ok(w.door.allows(w.x,w.z))
 }
 assert.ok(!w.walking&&!t.blocked,t.target?.id)
}
function read(w:Walk){
 const t=w.tour!,f=t.target??t.nearest(w)!;
 const count=t.found.size;
 if(!w.walking&&!t.close(w,f))t.examine(w,undefined,true);
 settle(w);
 assert.equal(t.found.size,count);assert.equal(t.reading,null);
 assert.ok(t.close(w,f),f.id);
 t.examine(w,undefined,true);
 assert.equal(t.reading,f);return f
}
function complete({g,t,w}:ReturnType<typeof open>){
 const p=g.pair,signed=[p.choice,p.base,p.tick,p.guess,g.mode,g.story.hold,g.story.t,g.experimentCount];
 let count=t.found.size;
 while(count<finds.length){
  const f=read(w);
  assert.equal(t.found.size,++count,f.id);
  const dest=t.nextTrace(w),remaining=finds.filter(item=>!t.found.has(item.id));
  if(count===finds.length){
   assert.equal(dest,null);t.cycle(w);assert.equal(t.reading,f);
   assert.equal(g.overlay,'walk');break
  }
  assert.ok(dest&&remaining.includes(dest));
  if(remaining.some(item=>item.room===w.room))assert.equal(dest.room,w.room);
  t.cycle(w,count%2===0);
  assert.equal(t.target,dest);assert.equal(t.reading,null);assert.equal(t.found.size,count);
  assert.equal(g.overlay,'walk');assert.equal(g.traceMark,null)
 }
 assert.deepEqual([...t.found].sort(),finds.map(f=>f.id).sort());
 assert.deepEqual([p.choice,p.base,p.tick,p.guess,g.mode,g.story.hold,g.story.t,g.experimentCount],signed)
}

test('The pencil is outside the persistent walk controls. A cycle from the inspected beam heads to the fire watch',()=>{
 const {g,t,w}=trial({work:'hire',fabric:'treated'});
 const html=walkPage(w),header=html.slice(0,html.indexOf('</header>')),footer=html.slice(html.indexOf('<footer>'));
 assert.match(header,/data-act="tracePlan"/);assert.doesNotMatch(footer,/data-act="tracePlan"/);
 assert.match(footer,/data-act="surveyCycle"/);assert.match(footer,/data-act="close" class="trace-done"/);
 assert.ok(t.fromTicket(w,'beam',true));assert.equal(t.nextTrace(w)?.id,'post');
 assert.equal(read(w).id,'beam');assert.equal(t.nextTrace(w)?.id,'post');
 t.rewind(w,'en',true);const clip=t.replay;assert.ok(clip);
 t.cycle(w);assert.equal(t.replay,clip);assert.equal(t.reading?.id,'beam');t.returnToTrace();
 t.cycle(w,true);assert.ok(w.walking);assert.equal(t.target?.id,'post');
 t.cycle(w);assert.ok(w.walking);assert.equal(t.target?.id,'post');
 w.advance(.15);w.key('KeyA',true);w.advance(.12);w.stop();
 assert.ok(!w.walking);assert.equal(t.found.size,1);assert.equal(g.traceMark,null);
 assert.equal(g.overlay,'walk');assert.equal(g.experimentCount,1)
});

test('Walk through all 13 traces on foot and via map cuts from different rooms and signed results',()=>{
 const cases:[string,Partial<Inputs>][]=[
  ['house/front',{}],['backstage/curtain',{work:'hire'}],['box/rail',{store:'depot'}],
  ['backstage/stage',{water:'pump'}],['library/door',{work:'hire',fabric:'treated'}],
  ['box/lamp',{work:'delay',care:'repair',store:'depot',attic:'partition',water:'pump'}]
 ];
 for(const [door,input] of cases){
  const a=trial(input);assert.ok(a.w.visit(door));complete(a);
  a.g.overlay='finish';const b=open(a.g);assert.equal(b.t.found.size,13);
  assert.ok(b.w.visit('backstage/curtain'));b.t.cycle(b.w);
  assert.equal(read(b.w).id,'post');assert.equal(b.t.nextTrace(b.w),null);
  assert.equal(b.t.found.size,13);assert.equal(b.g.traceMark,null)
 }
});

test('An unexamined detour stays available, the displayed side persists, and before the fire nothing is collected',()=>{
 const a=trial({work:'hire',fabric:'treated'}),{t,w}=a;
 t.switch(w,'before');read(w);t.cycle(w);read(w);assert.equal(t.found.size,0);
 t.switch(w,'base');assert.equal(t.found.size,0);assert.ok(t.needsInspection);
 const pending=t.reading!;assert.ok(t.examine(w,undefined,true));assert.equal(t.found.size,1);
 assert.equal(t.reading,pending);assert.ok(!t.needsInspection);
 t.examine(w,undefined,true);assert.equal(t.reading,null);
 assert.ok(w.visit('backstage/curtain'));read(w);t.cycle(w);
 assert.equal(t.target?.id,'post');assert.ok(w.walking);assert.ok(w.visit('dance/dance'));
 complete(a);assert.equal(t.layer,'base')
});

test('The historical question and memory share the standalone book without authorizing a purchase or consuming the decision',()=>{
 const g=game();g.story.jump();const a=open(g);
 assert.equal(a.t.origin,'question');assert.equal(read(a.w).id,'lamp');
 a.t.cycle(a.w);assert.equal(read(a.w).id,'rail');assert.equal(g.story.hold,'knock3');
 assert.equal(g.unlocked,false);assert.equal(g.traceMark,null);
 g.overlay=null;g.keepHistory=true;g.story.act();g.step(30);
 assert.equal(g.mode,'memory');
 const b=open(g);assert.equal(b.t.origin,'memory');assert.equal(b.t.found.size,2);
 assert.ok(b.w.visit('backstage/curtain'));complete(b);
 assert.equal(g.mode,'memory');assert.equal(g.experimentCount,0);assert.equal(g.traceMark,null)
});

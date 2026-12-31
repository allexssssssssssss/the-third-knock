import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,selected,type Inputs} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,walkable} from '../../src/app/walk';
import {ticketStop,Inspection,finds,readFind,availableInspection} from '../../src/app/inspection';
import {markTrace,revisitTrace} from '../../src/app/markedTrace';
import {firstStop,pairedNote,type Stop} from '../../src/app/ticketWalk';
import {computeEstimate} from '../../src/sim';
import {COINS} from '../../src/app/experiment';

function game(){
 return new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'))
}
function run(g:Game,delta:Partial<Inputs>){
 g.pair.input={...NIGHT,...delta};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';g.unlocked=true;
 assert.equal(availableInspection(g),'finish')
}
function enter(g:Game,stop:Stop,steady=false){
 const t=new Inspection(g,'finish'),w=new Walk('house',false,0,t);
 assert.ok(t.fromTicket(w,stop,steady));
 g.walk=w;g.overlay='walk';
 return {t,w}
}

test('Tickets use the signed design, not price, pending changes, or the end of an unfinished comparison',()=>{
 const g=game();
 assert.equal(ticketStop(g),null);
 run(g,{work:'hire'});
 assert.equal(g.pair.choice.estimate.cost,40);
 assert.equal(ticketStop(g),'beam');
 g.pair.input={...NIGHT,water:'pump'};
 assert.equal(ticketStop(g),'beam');
 g.pair.seek(LAST_TICK-1);assert.equal(ticketStop(g),null);
 run(g,{fabric:'treated',store:'depot'});
 assert.equal(g.pair.choice.estimate.cost,40);
 assert.equal(ticketStop(g),'notch');
 run(g,{});assert.equal(ticketStop(g),null);
 run(g,{attic:'partition'});assert.equal(ticketStop(g),'lamp');
 g.mode='salvage';assert.equal(ticketStop(g),null);
 g.mode='memory';g.overlay=null;
 assert.equal(availableInspection(g),'memory');assert.equal(ticketStop(g),null)
});

test('All funded bills lead to a visible object on free ground, without collecting it or touching the trial',()=>{
 const g=game();
 const counts={post:0,beam:0,lamp:0,notch:0,none:0};
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost>COINS)continue;
  run(g,i);
  const own=g.pair.choice,base=g.pair.base,stop=ticketStop(g);
  counts[stop??'none']++;
  if(!stop){assert.deepEqual(i,NIGHT);continue}
  const f=finds.find(f=>f.id===stop)!;
  const {w,t}=enter(g,stop,!!(k&1));
  assert.equal(ticketStop(g),null);
  assert.equal(t.found.size,0);assert.equal(t.reading,null);
  for(let n=0;w.walking&&n<280;n++){
   w.advance(.05);
   assert.ok(walkable(w.room,w.x,w.z)&&t.permits(w.room,w.x,w.z))
  }
  assert.equal(w.walking,false);assert.equal(t.blocked,null);assert.equal(t.target,f);assert.ok(t.close(w,f),stop);
  assert.equal(t.found.size,0);assert.equal(t.reading,null);
  assert.ok(t.examine(w,undefined,true));assert.equal(t.reading,f);assert.equal(t.found.size,1);
  assert.ok(t.note(f,'ru').length>10);assert.ok(t.note(f,'en').length>10);
  if(stop!=='lamp')assert.ok(t.moment('en'),stop);
  const note=t.note(f,'en');
  t.switch(w,'base',true);assert.equal(t.run,base);assert.equal(t.note(f,'en'),readFind(f,base,'en'));
  t.switch(w,'after',true);assert.equal(t.run,own);assert.equal(t.note(f,'en'),note);
  assert.equal(t.found.size,1);assert.equal(g.pair.tick,LAST_TICK);assert.equal(g.pair.choice,own)
 }
 assert.deepEqual(counts,{post:47,beam:50,lamp:1,notch:6,none:1})
});

test('Same smoke time can have two outcomes. Time, side and personal pencil mark survive a new trial',()=>{
 const g=game();run(g,{store:'depot'});
 const {w,t}=enter(g,'notch');
 assert.ok(t.examine(w,undefined,true));const f=t.reading!;
 assert.equal(g.pair.choice.smokeTick,452);assert.equal(g.pair.base.smokeTick,452);
 assert.match(t.note(f,'en'),/15\.07 s.*lost.*repaired/);
 assert.match(t.note(f,'ru'),/15,07 с.*утрачен.*отремонтировать/);
 assert.equal(pairedNote('notch',t.own,t.own,'en'),null);
 t.rewind(w,'en',true);assert.equal(t.replay?.tick,452);
 t.switch(w,'base');assert.equal(t.replay?.tick,452);
 t.returnToTrace();
 const mark=markTrace(g);assert.ok(mark);g.traceMark=mark;
 assert.equal(mark.en,readFind(f,t.own,'en'));
 run(g,{water:'pump'});
 assert.equal(firstStop(g.pair.base,g.pair.choice),'post');assert.equal(ticketStop(g),null);
 const t2=new Inspection(g,'finish'),w2=new Walk('house',false,0,t2);
 assert.equal(t2.fromTicket(w2,'post'),false);assert.ok(revisitTrace(w2,mark));
 assert.deepEqual([w2.room,w2.x,w2.z,t2.target,t2.reading,t2.found.size],['box',w.x,w.z,f,null,0])
});

test('Before inspection B follows the beam up and back. Turning and stepping cancel this framing',()=>{
 for(const manual of ['turn','walk','cycle']){
  const g=game();run(g,{work:'hire',fabric:'treated'});
  const {w,t}=enter(g,'beam',true);const pitch=w.pitch;
  t.switch(w,'base',true);assert.ok(w.pitch-pitch>.8);assert.equal(t.target?.id,'beam');
  t.switch(w,'after',true);assert.equal(w.pitch,pitch);assert.equal(t.found.size,0);
  if(manual==='turn')w.look(.24,.13);
  else if(manual==='walk'){w.key('KeyD',true);w.advance(.1);w.stop()}
  else t.cycle(w);
  const pose=[w.pitch,w.yaw];
  t.switch(w,'base',true);assert.deepEqual([w.pitch,w.yaw],pose);
  assert.equal(t.reading,null);assert.equal(t.found.size,0)
 }
});

test('The route to the pump can be stopped and never examines it on arrival',()=>{
 const g=game();run(g,{water:'pump'});
 const {w,t}=enter(g,'post');assert.ok(w.walking);
 w.advance(.1);const place=[w.x,w.z];
 assert.equal(t.examine(w,undefined),false);assert.equal(w.walking,false);
 for(let i=0;i<200;i++)w.advance(.05);
 assert.deepEqual([w.x,w.z],place);assert.equal(t.found.size,0);assert.equal(t.reading,null)
});

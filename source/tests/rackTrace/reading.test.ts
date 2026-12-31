import test from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,selected,type Run} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk} from '../../src/app/walk';
import {finds,Inspection,ticketStop} from '../../src/app/inspection';
import {markTrace,revisitTrace} from '../../src/app/markedTrace';
import {simulate,computeEstimate,getRunTelemetry} from '../../src/sim';
import {registerRunTelemetry} from '../../src/sim/telemetry';
import {COINS} from '../../src/app/experiment';
import {dyingTick,rackNote,liveRack} from '../../src/rackTrace/reading';
import {rackPoint,rackStand} from '../../src/rackTrace/pose';
import {traceMoment} from '../../src/traceMoment';

test('a late flare makes the first dip unreliable, even with no heat at the end',()=>{
 const source=simulate(NIGHT),actual=getRunTelemetry(source)!;
 const trial=(fire:Float64Array)=>{
  const copy={...source};
  registerRunTelemetry(copy,{...actual,fire});
  return copy
 };
 const event=(r:Run)=>traceMoment('rack',r,'en')?.tick??null;
 const fire=new Float64Array(LAST_TICK+1);
 assert.equal(event({...source}),null);
 assert.equal(event(trial(fire.slice())),null);
 fire.fill(.61,10,484);fire.fill(.5,705,721);
 assert.equal(event(trial(fire.slice())),721);
 fire[LAST_TICK]=.56;assert.equal(event(trial(fire)),null);
 assert.equal(liveRack(source,NaN,'ru'),'');
 assert.equal(liveRack(source,LAST_TICK+1,'en'),'');
});

test('the rack reads the final crossing on each of 105 unchanged fire and fuel records',()=>{
 let total=0,racks=0,second=0;
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost>COINS)continue;
  const r=simulate(i),tel=getRunTelemetry(r)!,start=tel.service!.fuel[0];
  const end=r.at(LAST_TICK),prior=tel.fire.slice(),fuel=tel.service!.fuel.slice();
  assert.equal(start,i.store?.59:1);
  let t=-1,first=-1;
  for(let n=1;n<=LAST_TICK;n++){
   if(prior[n-1]>=.5&&prior[n]<.5){
    t=n;if(first<0)first=n
   }
  }
  assert.ok(t>0);if(t>first)second++;
  assert.equal(dyingTick(r),t);assert.equal(traceMoment('rack',r,'ru')!.tick,t);
  assert.equal(traceMoment('rack',r,'en')!.tick,t);
  for(const lang of ['ru','en'] as const){
   const note=rackNote(r,lang);assert.ok(note.length<=86);
   assert.ok(note.includes(i.store?'59%':'100%'));
   const readings=[t,LAST_TICK,0,t-1,t].map(t=>liveRack(r,t,lang));
   assert.equal(readings[0],readings[4]);assert.ok(readings.every(x=>x.length>5&&x.length<=36));
   assert.ok(!readings.some(x=>x.includes('NaN')))
  }
  assert.deepEqual(tel.fire,prior);assert.deepEqual(tel.service!.fuel,fuel);assert.deepEqual(r.at(LAST_TICK),end);
  total++;if(i.store)racks++
 }
 assert.deepEqual([total,racks],[105,48]);
 assert.ok(second>0)
});

test('move from the box to the order and back. The two visits reveal different stages of the same experiment',()=>{
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.unlocked=true;g.pair.input={...NIGHT,store:'depot'};assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 assert.equal(ticketStop(g),'notch');
 const trip=new Inspection(g,'finish'),w=new Walk('house',false,0,trip);
 const rack=finds.find(f=>f.id==='rack')!,own=g.pair.choice,base=g.pair.base,receipt=g.pair.result;
 const advance=(n:number)=>{for(let i=0;i<60*n;i++)g.step(1/60)};
 g.walk=w;g.overlay='walk';
 assert.ok(trip.fromTicket(w,'notch',true));
 assert.equal(trip.followPartner(w),false);assert.ok(trip.examine(w,'notch'));
 assert.equal(own.smokeTick,base.smokeTick);assert.equal(own.smokeTick,452);
 assert.equal(trip.partner,'rack');assert.ok(trip.followPartner(w));assert.ok(w.walking);
 advance(.35);assert.ok(w.x<0&&w.x>rackStand.x);
 assert.equal(trip.examine(w,undefined),false);const halt=w.x;advance(2);assert.equal(w.x,halt);
 assert.equal(trip.found.size,1);assert.equal(trip.reading,null);
 trip.approach(w,rack);advance(4);assert.ok(trip.close(w,rack));
 assert.ok(Math.hypot(w.x-rackStand.x,w.z-rackStand.z)<.01);
 assert.equal(trip.found.size,1);assert.ok(trip.examine(w,'rack'));advance(1);
 const pos=[w.x,w.z];assert.equal(trip.partner,'notch');assert.equal(trip.found.size,2);
 const mark=markTrace(g)!;assert.equal(mark.link.station,'store');
 trip.switch(w,'before',true);assert.deepEqual(trip.point(rack),rackPoint(true,0));
 assert.equal(trip.partner,null);assert.equal(markTrace(g),null);
 trip.switch(w,'base',true);assert.deepEqual(trip.point(rack),rackPoint(false,1));
 trip.switch(w,'after',true);assert.deepEqual(trip.point(rack),rackPoint(true,1));
 trip.rewind(w,'en',true);const clip=trip.replay!;
 assert.equal(clip.tick,905);assert.equal(trip.partner,null);
 assert.equal(trip.followPartner(w),false);
 const camera=clip.shot(w.shot);
 trip.switch(w,'base',true);assert.equal(clip.tick,905);
 assert.deepEqual(clip.shot(w.shot),camera);assert.equal(clip.jumpCue?.tick,1450);
 clip.jump();assert.equal(clip.tick,1450);assert.equal(trip.found.size,2);
 trip.returnToTrace();assert.deepEqual([w.x,w.z],pos);
 // Looking at the other replay is temporary. Only a second B at the note
 // changes which post-fire building the visitor is walking through.
 assert.equal(trip.layer,'after');trip.switch(w,'base',true);
 assert.ok(trip.followPartner(w,true));assert.equal(w.room,'box');
 assert.equal(trip.layer,'base');assert.equal(trip.reading,null);assert.equal(trip.found.size,2);
 assert.equal(trip.examine(w,'notch'),false);assert.equal(trip.reading,finds.find(f=>f.id==='notch'));
 assert.equal(g.pair.choice,own);assert.equal(g.pair.base,base);assert.equal(g.pair.result,receipt);assert.equal(g.pair.tick,LAST_TICK);
 g.pair.input={...NIGHT};assert.ok(g.pair.run('smoke-first'));g.pair.seek(LAST_TICK);
 const back=new Inspection(g,'finish'),again=new Walk('house',false,0,back);g.walk=again;
 assert.ok(revisitTrace(again,mark));assert.equal(back.found.size,0);
 assert.ok(back.examine(again,'rack'));assert.equal(back.partner,null)
});

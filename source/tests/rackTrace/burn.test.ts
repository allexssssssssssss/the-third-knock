import test from 'node:test';
import assert from 'node:assert/strict';
import {EMPTY_VIEW,FPS,LAST_TICK,NIGHT,selected,type Run,type View} from '../../src/contracts';
import {computeEstimate,getRunTelemetry,simulate} from '../../src/sim';
import {CONTAIN_FIRE_THRESHOLD,DOSE_LOST,DOSE_REPAIRABLE,HEAT_DAMAGE_ONSET} from '../../src/sim/constants';
import {COINS,viewFor} from '../../src/app/experiment';
import {chronicleSource,openFlow} from '../../src/director/transport';
import {burnFront,dressFlats} from '../../src/finish/flatBurn';

const state={
 damage:-1,light:-1,writes:0,
 apply(damage:number,light:number){this.damage=damage;this.light=light;this.writes++},
 read(){return [this.damage,this.light]}
};
function visit(run:Run,tick:number,stock=!run.input.store,live=true){
 const frame=run.at(tick),v=viewFor(run,tick);
 dressFlats(state,v,stock,live?{run,frame,scale:1,phase:tick/FPS}:undefined,frame);
 return state.read()
}
test('stock follows irreversible exposure on every tick, warm edge requires active stage fire',()=>{
 let count=0,empty=0,hot=0,cold=0;
 const start=state.writes;
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost>COINS)continue;
  const run=simulate(i),tel=getRunTelemetry(run)!,v=viewFor(run,0),stock=!i.store;
  let previous=0;
  count++;if(!stock)empty++;
  for(let n=0;n<=LAST_TICK;n++){
   const frame=run.at(n),z=frame.zones.stage;
   dressFlats(state,v,stock,{run,frame,scale:1,phase:n/FPS});
   const {damage,light}=state;
   assert.ok(damage>=previous&&damage<=1&&light>=0&&light<=1);
   assert.equal(damage,stock?burnFront(z.dose):0);
   if(!stock||!damage||z.heat<=HEAT_DAMAGE_ONSET.stage||tel.fire[n]<=CONTAIN_FIRE_THRESHOLD)assert.equal(light,0);
   if(light>0)hot++;
   if(!light&&damage) cold++;
   previous=damage
  }
  assert.equal(state.light,0)
 }
 assert.deepEqual([count,empty],[105,48]);
 assert.equal(state.writes-start,count*(LAST_TICK+1));
 assert.ok(hot>0&&cold>0);
 assert.equal(burnFront(DOSE_REPAIRABLE.stage),0);
 assert.equal(burnFront(2*DOSE_LOST.stage),1)
});

test('one material for both bills, the observation plate, replay and the clean workshop',()=>{
 const full=simulate(NIGHT),moved=simulate({...NIGHT,store:selected.store});
 const repaired=simulate({...NIGHT,work:'hire',fabric:'treated'});
 const [loss,glow]=visit(full,905);
 assert.ok(loss>.6&&loss<.66&&glow>.98);
 assert.deepEqual(visit(moved,905),[0,0]);
 assert.deepEqual(visit(full,905,true,false),[loss,0]);
 assert.deepEqual(visit(full,0),[0,0]);
 assert.deepEqual(visit(full,LAST_TICK),[1,0]);
 const [small,after]=visit(repaired,LAST_TICK);
 assert.ok(small>.35&&small<.45);assert.equal(after,0);
 assert.deepEqual(visit(full,905),[loss,glow]);
 dressFlats(state,EMPTY_VIEW,true,undefined,full.at(905));
 assert.deepEqual(state.read(),[0,0])
});

test('the opening restores fabric, the same dimmer at dawn leaves a cold hole',()=>{
 const run=chronicleSource(),frame=run.at(905);
 const entry:View={...EMPTY_VIEW,era:'night',time:4.4,device:null};
 const live={run,frame,scale:.3,phase:entry.time};
 const atDawn={...entry,time:137};
 dressFlats(state,entry,true,live);const [early,glint]=state.read();
 dressFlats(state,atDawn,true,live);
 assert.ok(state.damage>0&&glint>0);
 assert.equal(state.light,glint);assert.equal(early,.3*state.damage);
 dressFlats(state,{...entry,era:'ruin',time:146},true);
 assert.deepEqual(state.read(),[burnFront(run.at(LAST_TICK).zones.stage.dose),0]);
 for(const time of [0,4.2,4.69,4.75,52,108,116,125,133,141]){
  const shot={...entry,time};
  dressFlats(state,shot,true,openFlow(shot));
  if(time>4.73&&time<108)assert.deepEqual(state.read(),[0,0]);
  if(time>=141)assert.equal(state.light,0)
 }
});

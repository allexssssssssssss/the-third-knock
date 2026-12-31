import test from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,selected,type Inputs} from '../../src/contracts';
import {computeEstimate,simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {VISIBLE_TONGUE,roomFirePower} from '../../src/sim/gallerySignal';
import {roomChronicle} from '../../src/roomChronicle';

const keys=['work','care','fabric','store','water','attic'] as const;
const sign=(i:Inputs)=>keys.map(k=>i[k]??'').join('/');

test('P31: every gallery entry matches all 1801 live samples for each standard plan',()=>{
 const plans=new Map<string,Inputs>();
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i:Inputs={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost<=65)plans.set(sign(i),i)
 }
 assert.equal(plans.size,105);

 let rooms=0,withFlame=0;
 for(const i of plans.values()){
  const run=simulate(i),chron=roomChronicle(run);
  assert.ok(chron.available);assert.equal(chron.rooms.length,3);
  assert.equal(chron.roofLostTick,run.events.find(e=>e.kind==='lost'&&e.zone==='roof')?.tick??null);
  for(const id of ['foyer','vestibule','dance'] as const){
   const entry=chron.byId[id],end=galleryAt(run,id,LAST_TICK);
   assert.equal(entry.id,id);assert.equal(entry.damageTick,end.lost);
   assert.equal(entry.firstSmokeTick,end.arrived);assert.equal(entry.firstSustainedTick,end.ignited);
   let peak=VISIBLE_TONGUE,at:number|null=null,found:number[]=[];
   for(let t=0;t<=LAST_TICK;t++){
    const g=galleryAt(run,id,t),level=roomFirePower(g.glow,g.collapse);
    if(level>VISIBLE_TONGUE)found.push(t);
    if(level>peak){peak=level;at=t}
   }
   const visible=entry.visibleIntervals.flatMap(x=>Array.from({length:1+x.end-x.start},(_,n)=>x.start+n));
   assert.deepEqual(visible,found,sign(i)+' '+id);
   assert.equal(entry.firstVisibleTick,found[0]??null);
   assert.equal(entry.brightestTick,at);assert.equal(entry.lastVisibleTick,found.at(-1)??null);
   assert.equal(entry.visibleAtEnd,found.at(-1)===LAST_TICK);rooms++;
   if(found.length)withFlame++
  }
 }
 assert.equal(rooms,315);assert.ok(withFlame>0&&withFlame<rooms)
});

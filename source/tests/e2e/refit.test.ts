import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,ORIGINAL_ROOM,PLACES,LAST_TICK,seats,hangings,aisles,roomOf,roomDelta,roomCode,readRoomCode,refitCost,type Inputs,type Room} from '../../src/contracts';
import {computeEstimate,simulate} from '../../src/sim';
import {contents,dressing,secondary} from '../../src/sim/furnishing';
import {layouts,seatCount} from '../../src/stalls/plan';
import {compareRuns} from '../../src/engineering/compare';
import {explainDecisions} from '../../src/engineering/lab';
import {encodeReceipt,decodeReceipt} from '../../src/engineering/receipt';
import {Experiment,controlFor} from '../../src/app/experiment';
import {parseBookmark,replayBookmark,bookmark} from '../../src/app/revisit';
import {Game} from '../../src/app/session';

const variants:Room[]=seats.flatMap(seating=>aisles.flatMap(aisles=>hangings.map(drape=>({seating,aisles,drape}))));
const ticket=(input:Inputs)=>encodeReceipt({input,tick:671,guess:'smoke-first',split:.335,angle:'bird'});
const full:Inputs={...BASELINE,work:'delay',care:'repair',fabric:'treated',seating:'cane',aisles:'cross',drape:'short'};

test('the 27 estimates count actual chair instances and charge for each decision once',()=>{
 assert.equal(variants.length,27);
 const cost0=computeEstimate(BASELINE).cost;
 for(const v of variants){
  const i={...BASELINE,...v},t=computeEstimate(i),load=contents(i);
  assert.equal(PLACES[v.aisles],seatCount(v.aisles));
  assert.equal(new Set(layouts[v.aisles].map(c=>c.id)).size,PLACES[v.aisles]);
  assert.equal(t.cost-cost0,refitCost(v));
  assert.equal(t.finalFit,computeEstimate(BASELINE).finalFit);
  assert.equal(t.delayDays,0);
  assert.equal(load.stalls,({velvet:1,oak:.73,cane:.54})[v.seating]*PLACES[v.aisles]/168);
  assert.ok(load.cloth>=0&&load.cloth<=1);
  assert.deepEqual(controlFor(i),BASELINE);
 }
 assert.equal(computeEstimate(full).cost,65);
 assert.equal(computeEstimate(full).delayDays,21);
});
test('v1 still denotes the reference house, v2 is canonical and rejects aliases, typos and overspending',()=>{
 const ids=new Set<string>();
 assert.equal(ticket({...BASELINE,...ORIGINAL_ROOM}),ticket(BASELINE));
 for(const v of variants){
  const code=ticket({...BASELINE,...v}),r=decodeReceipt(code)!;
  assert.ok(code.startsWith(roomCode(v)?'ttk2-':'ttk1-'));
  assert.deepEqual(roomOf(r.input),v);
  assert.equal(ticket(r.input),code);
  assert.deepEqual(r.input,{...BASELINE,...roomDelta(v)});
  assert.deepEqual(parseBookmark('#'+code),r);
  ids.add(code)
 }
 assert.equal(ids.size,27);
 for(const invalid of ['','000','2222','12','320','1e1',' 1 ','０１２'])assert.equal(readRoomCode(invalid),null);
 const ok=ticket(full);
 for(const bad of [ok.replace('ttk2','ttk1'),ok.replace('121','000'),ok.replace('121','123'),ok.replace('drt','hrt')])assert.equal(decodeReceipt(bad),null);
 assert.throws(()=>ticket({...full,work:'hire'}));
 assert.throws(()=>ticket({...full,aisles:'other' as Room['aisles']}));
});
test('the reference trajectory is invariant at all ticks, even with redundant work and explicit default room',()=>{
 const i={...BASELINE,initialFit:1},a=simulate(i),b=simulate({...i,...ORIGINAL_ROOM,work:'hire'});
 assert.ok(b.estimate.cost>a.estimate.cost);assert.ok(compareRuns(a,b).isPhysicallyIdentical);
 for(let t=0;t<=LAST_TICK;t++)assert.deepEqual(b.at(t),a.at(t));
 assert.equal(roomCode(b.input),'');
});
test('material can only change heat after local heating and never moves the guide directly',()=>{
 const base=simulate(BASELINE);
 assert.equal(dressing(.145,0),1);assert.equal(secondary(.105,0),0);
 assert.equal(secondary(.8,1),0);assert.equal(dressing(.7,1),1);
 for(const v of [{drape:'stored'},{drape:'short'},{seating:'oak'},{seating:'cane'},{aisles:'cross'},{aisles:'side'}] as const){
  const r=simulate({...BASELINE,...v});
  const tick=compareRuns(base,r,{eps:0}).firstPhysicalDivergence!.tick;
  assert.ok(tick>1);
  for(let t=0;t<tick;t++)assert.deepEqual(r.at(t),base.at(t));
  const z='drape' in v?'stage':'hall';
  assert.ok(base.at(tick-1).zones[z].heat>=('drape' in v?.145:.105));
  assert.ok(r.at(tick).zones[z].heat<base.at(tick).zones[z].heat);
  assert.ok(r.at(LAST_TICK).zones[z].dose<base.at(LAST_TICK).zones[z].dose);
  for(let t=0;t<=LAST_TICK;t++){
   assert.equal(r.at(t).closure,base.at(t).closure);
   assert.equal(r.at(t).jammed,base.at(t).jammed);
  }
 }
 assert.equal(simulate({...BASELINE,drape:'stored'}).at(LAST_TICK).zones.hall.damage,'repairable');
 assert.equal(simulate({...BASELINE,seating:'cane'}).at(LAST_TICK).zones.hall.damage,'lost')
});
test('all room arrangements conserve tracer mass and seek without history',()=>{
 for(const v of variants){
  const i={...BASELINE,...v},r=simulate(i),repeated=simulate(i);
  for(let t=LAST_TICK;t>=0;t--){
   const f=r.at(t),b=f.balance;
   assert.ok(Math.abs(b.emitted-b.inside-b.removed)<1e-8);
   if(t%90===0)assert.deepEqual(f,repeated.at(t))
  }
 }
});
test('an over-budget trial is blocked while an exact-budget trial can reopen',()=>{
 const p=new Experiment();p.input={...full,work:'hire'};assert.equal(p.run('smoke-first'),false);
 p.input=full;assert.equal(p.run('mark-first'),true);
 assert.equal(p.choice.saved,true);assert.equal(p.base.saved,false);
 const lab=explainDecisions(p.choice);
 assert.equal(lab.changes.length,6);
 assert.deepEqual(lab.minimal,[['work','care','fabric']]);
 assert.equal(lab.changes.find(x=>x.key==='aisles')!.necessary,false);
 assert.equal(lab.changes.find(x=>x.key==='care')!.necessary,true)
});
test('restore and revise a signed six-decision trial without copying stale previews',()=>{
 const game=new Game({quick:false,replay:false},{lang:'en',stable:true,audio:false,quality:'low'},()=>{},undefined,true);
 const code=ticket(full);assert.ok(replayBookmark(game,code));
 assert.equal(bookmark(game),code);assert.deepEqual(game.pair.choice.input,full);
 game.pair.seek(LAST_TICK);game.overlay='lab';
 game.pair.input={...BASELINE,work:'hire'};
 for(const key of ['seating','aisles','drape'] as const){
  const i=game.revision(key)!;assert.ok(i);assert.ok(!(key in i));
  assert.deepEqual({...i,[key]:full[key]},full)
 }
 assert.equal(game.revision('seed'),null);assert.equal(game.revision('work')!.work,'accept')
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Experiment} from '../../src/app/experiment';
import {inspectRoom,inspectPrediction,leavePrediction} from '../../src/app/sighting';
import {roomRecord} from '../../src/ui/roomRecord';
import {roomChronicle} from '../../src/roomChronicle';

const done=()=>{
 const p=new Experiment();p.input={...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(p.run('smoke-first'));p.seek(LAST_TICK);return p
};
const eye=()=>({yaw:.28,pitch:-.19,zoom:1.13});
test('Every enabled room link lands on the measured tick and restores the exact receipt and camera',()=>{
 const p=done(),lens=eye(),base=p.base,trial=p.choice;
 p.history=true;p.split=.72;p.angle='backstage2';
 const receipt=roomRecord(p);
 const links=Array.from(receipt.matchAll(/data-act="roomTime:([^"]+)"/g),m=>m[1]);
 assert.equal(new Set(links).size,14);
 for(const id of links){
  const [place,side,kind]=id.split('-');
  const log=roomChronicle(side==='a'?base:trial);
  const event=log.rooms.find(row=>row.id===place)!;
  const tick=kind==='peak'?event.brightestTick:kind==='smoke'?event.firstSmokeTick:event.firstVisibleTick;
  assert.notEqual(tick,null);assert.ok(inspectRoom(p,lens,id,334.75));
  assert.equal(p.tick,tick);assert.equal(p.history,false);assert.equal(p.angle,place);
  assert.equal(p.playing,false);assert.equal(p.split,.5);assert.equal(p.earlierFlame('a'),null);
  assert.equal(p.sighting?.room?.at,tick);assert.equal(inspectPrediction(p,lens,null),false);
  assert.deepEqual(lens,{yaw:0,pitch:0,zoom:1});p.seek(19,true);
  lens.yaw=1.1;const back=leavePrediction(p,lens);
  assert.equal(back?.resultScroll,334.75);assert.equal(p.tick,LAST_TICK);
  assert.equal(p.history,true);assert.equal(p.angle,'backstage2');assert.equal(p.split,.72);
  assert.equal(p.base,base);assert.equal(p.choice,trial);assert.deepEqual(lens,eye());
  assert.equal(roomRecord(p),receipt)
 }
});
test('A quiet room has no phantom peak. No future landmarks are exposed during a trial',()=>{
 const p=done(),lens=eye();
 for(const id of ['foyer-b-flame','foyer-b-peak','vestibule-b-peak','roof-a-peak','dance-a-peak-x','foyer-z-smoke','foyer-a-foo','']){
  assert.equal(inspectRoom(p,lens,id,0),false);
  assert.equal(p.sighting,null);assert.equal(p.tick,LAST_TICK);assert.deepEqual(lens,eye())
 }
 p.seek(850);assert.equal(roomRecord(p),'');assert.equal(inspectRoom(p,lens,'foyer-a-peak',0),false);
 p.seek(LAST_TICK);assert.ok(inspectRoom(p,lens,'dance-a-smoke',0));
 p.seek(2);assert.equal(p.sighting,null)
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE, NIGHT, LAST_TICK, FPS, type Inputs,parseEquipment,nightCode} from '../../src/contracts';
import {nightCues,nightReading,chronicleTime,recordTick} from '../../src/director/nightClock';
import {landing} from '../../src/ui/hours';
import {streetAt} from '../../src/director/streetTime';
import {historyView} from '../../src/director/score';
import {flowAt,openFlow} from '../../src/director/transport';
import {reading} from '../../src/director/thermal';
import {atmosphere} from '../../src/director/air';
import {Experiment,viewFor} from '../../src/app/experiment';
import {encodeReceipt,decodeReceipt} from '../../src/engineering/receipt';
import {simulate, getRunTelemetry} from '../../src/sim';
import {plotFirst} from '../../src/app/first';
test('a journal jump always lands inside the attested shot, including both pairs of simultaneous views',()=>{
 for(const e of nightCues){
  const target=landing(e);
  assert.equal(nightReading(target).event,e.event);
  if(target>=108)assert.equal(nightReading(chronicleTime(recordTick(target)/LAST_TICK)).event,e.event)
 }
 assert.equal(nightReading(120.59).hhmm,nightReading(122.55).hhmm);
 assert.equal(nightReading(124.91).hhmm,nightReading(128.04).hhmm);
 assert.equal(nightReading(136.48).hhmm,'04:30');assert.equal(nightReading(140.86).hhmm,null)
});
test('there is a burning foyer in the street view as its roofline starts to fail',()=>{
 const sample=(t:number)=>streetAt({view:historyView(t)});
 assert.ok(sample(119.35).release.stage<0);
 const start=sample(119.65);
 assert.equal(start.release.stage,0);
 assert.ok(start.foyer.heat>.1);
 for(let i=0;i<=169;i++){
  const t=119.65+i/100,a=sample(t);
  assert.ok(a.foyer.heat>.1&&a.foyer.fall===0);
  assert.equal(nightReading(t).hhmm,'02:30')
 }
 assert.equal(sample(124.9).foyer.fall,0);assert.ok(sample(128).foyer.fall>0);
 assert.equal(sample(140.95).foyer.heat,0)
});
const receiptFromInput=(input:Inputs)=>({input,tick:924,guess:'mark-first',split:.516,angle:'bird'} as const);
test('chronicle anchors follow Lanet and Lasalle through midnight without driving the experiment clock',()=>{
 const expected=['20:30','22:00','23:00','23:15','23:25','00:30','00:45','01:30','02:00','02:30','02:30','03:00','03:00','04:00','04:30',null];
 assert.deepEqual(nightCues.map(c=>nightReading(c.shot).hhmm),expected);
 assert.equal(nightReading(112).day,28);
 assert.equal(nightReading(114).day,29);
 assert.equal(nightReading(114).minute,180);
 assert.equal(nightReading(124).hour,90);
 const held=nightReading(124.87),impact=nightReading(125.7);
 assert.equal(held.minutes,impact.minutes);assert.ok(held.tick<impact.tick);
 assert.equal(chronicleTime(1),146);assert.equal(chronicleTime(0),108);
 let last=0,tick=-1;
 for(let i=0;i<=1140;i++){
  const r=nightReading(108+i/30);
  assert.ok(r.minutes>=last&&r.tick>=tick);assert.ok(expected.includes(r.hhmm));
  tick=r.tick;last=r.minutes
 }
 assert.ok(nightReading(125.65).staged);assert.ok(!nightReading(119).staged);
 const pit=openFlow(historyView(114))!,blaze=openFlow(historyView(119))!;
 assert.equal(reading(pit).burn,0);assert.ok(pit.frame.zones.hall.smoke>.5);
 assert.ok(reading(blaze).burn>.66);assert.equal(reading(openFlow(historyView(132))!).burn,0);
 for(const time of [141,141.4,142,144,147,154,166]){
  const v=historyView(time),w=atmosphere(v);
  assert.equal(openFlow(v),undefined);
  assert.equal(w.burn+w.fire+w.glow,0)
 }
});
test('measures have three separate physical onsets and preserve the initial and history runs',()=>{
 for(const [edit,key,t,metric] of [
  [{store:'depot'},'store',815,'zones.stage.heat'],[{water:'pump'},'water',253,'zones.stage.heat'],
  [{attic:'partition'},'attic',83,'zones.roof.heat']
 ] as const){
  const p=new Experiment();p.input={...NIGHT,...edit};assert.ok(p.run('mark-first'));
  const plot=plotFirst(p)!;
  assert.deepEqual(plot.keys,[key]);assert.equal(plot.tick,t);assert.equal(plot.metric,metric);
  assert.equal(p.base.input.period,'1873');assert.equal(nightCode(p.base.input),'000');
  assert.ok(Math.abs(plot.at(t-1).difference)<=1e-6);assert.ok(Math.abs(plot.at(t).difference)>1e-6);
  assert.notEqual(openFlow(historyView(114))!.run,p.base)
 }
});
test('trial codes distinguish current works from legacy purchases even when their bits match',()=>{
 for(let k=0;k<8;k++){
  const bit=k.toString(2).padStart(3,'0'),input:Inputs={...NIGHT,...parseEquipment(bit)!};
  const r=receiptFromInput(input),code=encodeReceipt(r);
  assert.ok(code.startsWith('ttk4-aio'+bit));assert.deepEqual(decodeReceipt(code),r);
  assert.equal(decodeReceipt(code.replace('aio'+bit,'aio002')),null);
  const mixed={...input,drape:'stored'} as const;
  assert.throws(()=>encodeReceipt(receiptFromInput(mixed)))
 }
 const legacy={...BASELINE,aisles:'side',seating:'cane',drape:'short'} as const;
 const original=encodeReceipt(receiptFromInput(legacy));
 assert.ok(original.startsWith('ttk2-'));assert.deepEqual(decodeReceipt(original)?.input,legacy);
 assert.ok(encodeReceipt(receiptFromInput(BASELINE)).startsWith('ttk1-'))
});
test('the pump can run dry and a suppressed source can flare up again',()=>{
 const r=simulate({...NIGHT,water:'pump'}),m=getRunTelemetry(r)!,s=m.service!;
 const first=s.delivery.findIndex(q=>q>0),empty=s.reserve.findIndex(q=>q===0);
 assert.equal(first,8.4*FPS+1);assert.ok(empty>first+FPS*12&&empty<LAST_TICK);
 assert.equal(s.delivery[empty+1],0);
 assert.ok(m.fire[empty+FPS*5]>m.fire[empty]);
 assert.equal(s.reserve[0],1);assert.ok(m.fire[LAST_TICK]<.001);
 assert.ok(m.fire[800]<m.fire[200]);
});
test('residual heat, accumulated dose and visible flames are separate',()=>{
 for(const edits of [{},{attic:'partition'},{water:'pump'},{store:'depot'},{work:'delay',care:'repair',fabric:'treated'}] as const){
  const r=simulate({...NIGHT,...edits}),end=r.at(LAST_TICK);
  const q=reading(flowAt(viewFor(r,LAST_TICK),r,end)!);
  assert.equal(q.burn,0);assert.ok(q.fire<.001);
  assert.ok(end.zones.stage.dose>0);
  const a=r.at(1044);r.at(0);assert.deepEqual(r.at(1044),a);
  assert.deepEqual(end,r.at(LAST_TICK));
  if(!Object.keys(edits).length)assert.ok(end.zones.roof.heat>.05)
 }
});

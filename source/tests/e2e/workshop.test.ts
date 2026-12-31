import test from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,NIGHT,nightCode,type Inputs} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {applyDecision,change,isStation} from '../../src/app/studio';
import {plotFirst,differentMoment,sample,tolerance} from '../../src/app/first';
import {Experiment} from '../../src/app/experiment';
import {drawing} from '../../src/ui/drawing';
import {recordFor} from '../../src/printshop/record';
import {firstPlate} from '../../src/ui/first';

const make=()=>new Game({quick:false,replay:false},{lang:'en',stable:true,quality:'high',audio:false},()=>{},undefined,true);
test('workshop input is locked during the chronicle, on covered pages and during playback',()=>{
 const g=make();
 assert.ok(!isStation('unknown')&&isStation('water')&&!isStation('aisles'));
 g.unlocked=false;assert.ok(!applyDecision(g,'water','pump'));g.unlocked=true;
 g.start(false);assert.ok(!applyDecision(g,'work','hire'));
 g.begin();g.overlay='options';assert.ok(!applyDecision(g,'water','pump'));g.overlay=null;
 g.pair.guess='mark-first';
 for(const [k,v] of [['fabric','velvet'],['care','delay'],['work','1'],['aisles','2'],['drape','undefined'],['fit','4'],['model','1'],['seating','grand'],['drape','stored'],['water','stored'],['store','pump'],['attic','depot']]){
  assert.equal(change(g.pair.input,k,v),null);assert.equal(applyDecision(g,k,v),false)
 }
 assert.equal(g.pair.guess,'mark-first');
 assert.ok(applyDecision(g,'water','pump'));assert.equal(g.pair.guess,null);
 g.pair.guess='smoke-first';assert.equal(applyDecision(g,'water','pump'),false);
 assert.equal(g.pair.guess,'smoke-first');assert.ok(g.run());
 assert.ok(!applyDecision(g,'work','accept'));assert.ok(!applyDecision(g,'water','keep'));
 assert.equal(g.pair.choice.input.water,'pump');
 g.begin();assert.ok(applyDecision(g,'water','keep'));assert.equal(nightCode(g.pair.input),'000');
 assert.deepEqual(g.pair.input,NIGHT)
});
test('the submitted print and plan preserve circulation and use the exact works in the receipt',()=>{
 for(const mask of ['000','001','010','011','100','101','110','111']){
  const g=make();
  if(mask[0]==='1')applyDecision(g,'store','depot');
  if(mask[1]==='1')applyDecision(g,'water','pump');
  if(mask[2]==='1')applyDecision(g,'attic','partition');
  g.pair.guess='mark-first';assert.ok(g.run());g.pair.seek(1800);g.pair.input={...NIGHT};
  const r=recordFor(g);assert.equal(r.kind,'run');assert.ok(r.code?.startsWith('ttk4-aio'+mask+'-'),r.code??'missing code');
  assert.equal(r.terms[6][1],mask[0]==='1'?'Separate store':'By the stage');
  assert.equal(r.terms[7][1],mask[1]==='1'?'Pump & tank':'Fire watch');
  assert.equal(r.terms[8][1],mask[2]==='1'?'Loft fire wall':'Shared loft');
  const sheet=drawing(g.pair.choice.input);
  assert.equal(sheet.match(/data-access=/g)?.length,5);assert.equal(sheet.match(/data-bench=/g)?.length,24)
 }
});
test('the microscope reports the first measured quantity, not always the same mechanism',()=>{
 const inputs:[Partial<Inputs>,number,string,string[]][]=[
  [{work:'hire'},25,'closure',['work']],
  [{seating:'oak'},132,'zones.hall.heat',['seating']],
  [{aisles:'side'},132,'zones.hall.heat',['aisles']],
  [{drape:'short'},89,'zones.stage.smoke',['drape']],
  [{work:'delay',care:'repair',fabric:'treated',drape:'short',seating:'cane',aisles:'cross'},13,'zones.hall.heat',['fabric']]
 ];
 const p=new Experiment();
 for(const [edits,tick,metric,keys] of inputs){
  p.input={...BASELINE,...edits};assert.equal(p.run('mark-first'),true);
  const plot=plotFirst(p)!;
  assert.equal(plot.tick,tick);assert.equal(plot.metric,metric);assert.deepEqual(plot.keys,keys);
  assert.ok(Math.abs(plot.at(tick).difference)>tolerance);assert.ok(Math.abs(plot.at(tick-1).difference)<=tolerance);
  assert.equal(plot.at(tick).difference,p.stats.firstPhysicalDivergence?.delta);
  assert.deepEqual(plot.points,plotFirst(p)?.points);
  const event=differentMoment(p)!;
  assert.equal(event.tick,p.consequence);assert.equal(Math.min(event.base??1800,event.revision??1800),event.tick);
  assert.ok(event.tick>tick);assert.notEqual(event.base,event.revision);
  const t=p.tick;plot.at(tick+4);assert.equal(p.tick,t);
 }
 assert.throws(()=>sample(p.base.at(0),'rating'))
});
test('the zero effect case does not fabricate a first changed tick',()=>{
 const g=make();g.pair.input={...BASELINE,initialFit:1,work:'hire'};g.pair.guess='mark-first';g.run();
 assert.equal(plotFirst(g.pair),null);assert.equal(differentMoment(g.pair),null);
 assert.ok(g.pair.stats.costOnlyNullResult);assert.ok(!firstPlate(g).includes('undefined'))
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {LAST_TICK as end,NIGHT,ZONES,type Inputs,type Run} from '../../src/contracts';
import {getRunTelemetry,simulate} from '../../src/sim';
import {registerRunTelemetry} from '../../src/sim/telemetry';
import {Game} from '../../src/app/session';
import {returnState,type ReturnState} from '../../src/app/returnState';
import {companyOutcome,containmentDetail,missedOpening,planDates,reasonForReturn} from '../../src/ui/companyOutcome';
import {finish,resultLabel} from '../../src/ui/pair';
import {setLang,type Lang} from '../../src/ui/print';

function result(input:Partial<Inputs>){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:true},()=>{},()=>{},true);
 g.pair.input={...NIGHT,...input};g.begin();g.pair.guess='smoke-first';assert.ok(g.run());
 g.pair.seek(end);g.end();g.step(4.45);assert.equal(g.overlay,'finish');
 return g
}
function checkDocument(read:(lang:Lang)=>void){
 const before=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{}}});
 try{
  setLang('en');read('en')
 }finally{
  setLang('en');
  if(before)Object.defineProperty(globalThis,'document',before);
  else Reflect.deleteProperty(globalThis,'document')
 }
}
function page(g:Game,lang:Lang){
 g.prefs.lang=lang;
 const html=finish(g),above=html.split('<table class="outcomes">')[0];
 assert.ok(above.length<html.length);
 assert.match(above,/data-act="survey"/);
 assert.equal(above.includes('data-act="encore"'),g.pair.choice.saved);
 assert.doesNotMatch(above,/Reopening uncertain|undefined|NaN/);
 return above
}

test('An intact hall and roof cannot hide a hole in the lowered curtain on the signed 63-coin page',()=>{
 const g=result({work:'delay',care:'repair',attic:'partition',store:'depot',water:'pump'});
 const r=g.pair.choice,f=r.at(end);
 assert.equal(r.estimate.cost,63);
 assert.deepEqual(ZONES.map(z=>f.zones[z].damage),['repairable','intact','intact']);
 assert.equal(f.gapM,0);assert.equal(f.contained,false);assert.equal(returnState(r),'breach');
 assert.equal(Math.round(1000*getRunTelemetry(r)!.breach[end]),226);
 const other=result({work:'delay',care:'repair',water:'pump'});
 assert.equal(other.pair.choice.estimate.cost,40);
 checkDocument(lang=>{
  const body=page(g,lang);
  assert.match(body,/<h2>Fire curtain burned through<\/h2>.*floor.*22\.6%.*wasn’t contained.*can’t return/);
  assert.match(body,/miss the 16 August premiere.*6 September, 21 days late/);
  assert.doesNotMatch(body,/over budget|roof heat/i);
  assert.match(page(other,lang),/23\.5%/);
  assert.match(companyOutcome(r,g.pair.base),/left can be repaired/);
  assert.match(companyOutcome(r,r),/both fire curtains/);
  assert.equal(page(g,lang),body)
 });
 assert.equal(g.pair.choice,r);assert.equal(g.pair.tick,end)
});

test('Keeping the venue and meeting the opening date are independent, including on an identical fire',()=>{
 const onTime=result({work:'hire',fabric:'treated'}),late=result({work:'delay',fabric:'treated'});
 const same=result({}),short=result({work:'delay',initialFit:1});
 assert.deepEqual([onTime,late,same,short].map(g=>g.pair.choice.estimate.cost),[62,32,10,10]);
 assert.ok(onTime.pair.choice.saved&&late.pair.choice.saved);
 assert.equal(same.pair.verdict,'nothing');assert.equal(short.pair.verdict,'nothing');
 checkDocument(lang=>{
  assert.match(page(onTime,lang),/data-goal="won"/);
  assert.doesNotMatch(page(onTime,lang),/6 September|days late/);
  assert.match(page(late,lang),/after repairs.*miss the 16 August premiere.*6 September/);
  assert.match(page(late,lang),/data-goal="missed"/);
  assert.match(page(same,lang),/both designs.*Stage lost/);
  assert.match(page(short,lang),/Same fire, later opening.*23 August, 7 days late/);
  assert.equal(missedOpening(onTime.pair.choice),'');
  short.mode='salvage';assert.doesNotMatch(finish(short),/23 August|class="outcomes"/);short.mode='pair'
 })
});

test('A delay belongs to its own column even for reversed or identical designs',()=>{
 const late=simulate({...NIGHT,work:'delay',fabric:'treated'}),due=simulate({...NIGHT,fabric:'treated'});
 assert.equal(late.estimate.cost,due.estimate.cost);
 checkDocument(lang=>{
  assert.match(planDates(late,false),/6 September.*21 days late/);
  assert.match(planDates(due,true),/16 August.*on time/);
  assert.equal(planDates(due,false),'');
  assert.match(companyOutcome(due,late),/right is 21 days later/);
  assert.match(companyOutcome(late,due),/left is 21 days later/);
  assert.match(companyOutcome(late,late),/Both plans miss/);
  assert.doesNotMatch(companyOutcome(due,due),/miss/)
 })
});

test('Each fallback names the actual final blocker without manufacturing a hole',()=>{
 // Named edge cases are isolated copies. Only the three real outcomes above
 // are expected with the standard affordable opening-night inputs.
 const g=result({work:'hire',fabric:'treated'}),r=g.pair.choice,f=r.at(end),raw=getRunTelemetry(r)!;
 const names:Record<ReturnState,string>={
  return:'Fire contained',stage:'Stage lost',
  hall:'Hall lost',roof:'Roof lost',
  breach:'Fire curtain burned through',fire:'Fire still too strong',
  hotHall:'Hall still too hot',hotRoof:'Roof still too hot',
  waiting:'Containment unconfirmed'
 };
 for(const why of Object.keys(names) as ReturnState[]){
  const zones=structuredClone(f.zones);
  if(why==='hotHall')zones.hall.heat=.19;
  if(why==='hotRoof')zones.roof.heat=.19;
  if(why==='stage'||why==='hall'||why==='roof')zones[why].damage='lost';
  const trial:Run={...r,saved:why==='return',at:t=>t===end?{...f,zones,contained:why==='return'}:r.at(t)};
  const fire=raw.fire.slice(),breach=raw.breach.slice();
  if(why==='fire')fire[end]=.051;
  if(why==='breach')breach[end]=.00001;
  registerRunTelemetry(trial,{...raw,fire,breach});
  g.pair.choice=trial;assert.equal(returnState(trial),why);
  checkDocument(lang=>{
   const name=names[why];
   assert.equal(reasonForReturn(trial),name);
   if(g.pair.verdict==='smoulder'){
    assert.equal(resultLabel(g),name);
    const detail=containmentDetail(trial);
    if(why==='breach')assert.match(detail,/less than 0\.1%/);
    else assert.doesNotMatch(detail,/burned through|%/);
    if(why==='waiting')assert.match(detail,/2 seconds/)
   }
  })
 }
 assert.equal(returnState(r),'return');assert.equal(raw.breach[end],0)
});

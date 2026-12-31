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
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:true},()=>{},()=>{},true);
 g.pair.input={...NIGHT,...input};g.begin();g.pair.guess='smoke-first';assert.ok(g.run());
 g.pair.seek(end);g.end();g.step(4.45);assert.equal(g.overlay,'finish');
 return g
}
function bilingual(read:(lang:Lang)=>void){
 const before=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{}}});
 try{
  for(const lang of ['ru','en'] as const){setLang(lang);read(lang)}
 }finally{
  setLang('ru');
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
 assert.doesNotMatch(above,/Reopening uncertain|Исход под вопросом|undefined|NaN/);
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
 bilingual(lang=>{
  const en=lang==='en',body=page(g,lang);
  assert.match(body,en?/<h2>Fire curtain burned through<\/h2>.*floor.*22\.6%.*wasn’t contained.*can’t return/:
   /<h2>Противопожарный занавес прогорел<\/h2>.*пола.*22,6%.*не локализован.*не вернётся/);
  assert.match(body,en?/miss the 16 August premiere.*6 September, 21 days late/:/16 августа не состоялась бы.*6 сентября.*21 дн/);
  assert.doesNotMatch(body,/over budget|превышен бюджет|roof heat|нагрев кровли/i);
  assert.match(page(other,lang),en?/23\.5%/:/23,5%/);
  assert.match(companyOutcome(r,g.pair.base),en?/left can be repaired/:/Слева здание можно отремонтировать/);
  assert.match(companyOutcome(r,r),en?/both fire curtains/:/оба занавеса/);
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
 bilingual(lang=>{
  const en=lang==='en';
  assert.match(page(onTime,lang),/data-goal="won"/);
  assert.doesNotMatch(page(onTime,lang),/6 September|6 сентября|days late|Новая дата/);
  assert.match(page(late,lang),en?/after repairs.*miss the 16 August premiere.*6 September/:/ремонта.*16 августа.*6 сентября/);
  assert.match(page(late,lang),/data-goal="missed"/);
  assert.match(page(same,lang),en?/both designs.*Stage lost/:/в обоих проектах.*Сцена утрачена/);
  assert.match(page(short,lang),en?/Same fire, later opening.*23 August, 7 days late/:/Тот же пожар, премьера позже.*23 августа.*7 дн/);
  assert.equal(missedOpening(onTime.pair.choice),'');
  short.mode='salvage';assert.doesNotMatch(finish(short),/23 August|23 августа|class="outcomes"/);short.mode='pair'
 })
});

test('A delay belongs to its own column even for reversed or identical designs',()=>{
 const late=simulate({...NIGHT,work:'delay',fabric:'treated'}),due=simulate({...NIGHT,fabric:'treated'});
 assert.equal(late.estimate.cost,due.estimate.cost);
 bilingual(lang=>{
  const en=lang==='en';
  assert.match(planDates(late,false),en?/6 September.*21 days late/:/6 сентября.*21 дн/);
  assert.match(planDates(due,true),en?/16 August.*on time/:/16 августа.*в срок/);
  assert.equal(planDates(due,false),'');
  assert.match(companyOutcome(due,late),en?/right is 21 days later/:/справа на 21 дн/);
  assert.match(companyOutcome(late,due),en?/left is 21 days later/:/слева на 21 дн/);
  assert.match(companyOutcome(late,late),en?/Both plans miss/:/Обе премьеры/);
  assert.doesNotMatch(companyOutcome(due,due),/miss|позже|отложены/)
 })
});

test('Each fallback names the actual final blocker without manufacturing a hole',()=>{
 // Named edge cases are isolated copies. Only the three real outcomes above
 // are expected with the standard affordable opening-night inputs.
 const g=result({work:'hire',fabric:'treated'}),r=g.pair.choice,f=r.at(end),raw=getRunTelemetry(r)!;
 const names:Record<ReturnState,[string,string]>={
  return:['Пожар локализован','Fire contained'],stage:['Сцена утрачена','Stage lost'],
  hall:['Зал утрачен','Hall lost'],roof:['Крыша утрачена','Roof lost'],
  breach:['Противопожарный занавес прогорел','Fire curtain burned through'],fire:['Огонь ещё силён','Fire still too strong'],
  hotHall:['В зале слишком жарко','Hall still too hot'],hotRoof:['Крыша перегрета','Roof still too hot'],
  waiting:['Локализация ещё не подтверждена','Containment unconfirmed']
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
  bilingual(lang=>{
   const name=names[why][lang==='en'?1:0];
   assert.equal(reasonForReturn(trial),name);
   if(g.pair.verdict==='smoulder'){
    assert.equal(resultLabel(g),name);
    const detail=containmentDetail(trial);
    if(why==='breach')assert.match(detail,/less than 0\.1%|менее 0,1%/);
    else assert.doesNotMatch(detail,/прогорел|burned through|%/);
    if(why==='waiting')assert.match(detail,/2 seconds|2 с подряд/)
   }
  })
 }
 assert.equal(returnState(r),'return');assert.equal(raw.breach[end],0)
});

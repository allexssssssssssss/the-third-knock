import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FPS,LAST_TICK as end,ZONES,type Run,type Zone} from '../../src/contracts';
import {DOSE_LOST,DOSE_REPAIRABLE,getRunTelemetry,simulate} from '../../src/sim';
import {decodeReceipt,encodeReceipt} from '../../src/engineering/receipt';
import {OneChange,type Change} from '../../src/app/oneChange';
import {openingResult} from '../../src/app/premiere';
import {returnState} from '../../src/app/returnState';
import {companyOutcome,planDates,reasonForReturn} from '../../src/ui/companyOutcome';
import {comparisonPage,updateComparison} from '../../src/ui/oneChange';
import {setLang,type Lang} from '../../src/ui/print';

// Small, playable witnesses from the C37 audit. Recompute from receipts,
// without loading the audit report, a comparison result or a saved verdict.
const code=(id:string)=>'ttk4-'+id+'-2_3-12.6-1873-1800-s-500-house';
function inspect(id:string,key:Change){
 const receipt=decodeReceipt(code(id));assert.ok(receipt);
 const d=new OneChange(simulate(receipt.input));
 assert.ok(d.choose(key));
 return {d,a:d.selected.control,b:d.trial}
}
function loss(r:Run,z:Zone){
 for(let t=0;t<=end;t++)if(r.at(t).zones[z].dose>=DOSE_LOST[z])return t;
 return null
}
// The last 60 consecutive model ticks have to pass all four tests. A
// contained theatre can still have lost a room. Neither test sets a price.
function verify(r:Run){
 const raw=getRunTelemetry(r)!;
 let contained=true;
 for(let t=end-59;t<=end;t++){
  const z=r.at(t).zones;
  if(raw.breach[t]>0||raw.fire[t]>.05||z.hall.heat>.18||z.roof.heat>.18)contained=false
 }
 const saved=contained&&ZONES.every(z=>loss(r,z)===null);
 const status=r.estimate.cost>65?'over':r.estimate.delayDays?'late':'on-time';
 assert.equal(r.at(end).contained,contained);
 assert.equal(r.saved,saved);
 assert.equal(returnState(r)==='return',saved);
 assert.deepEqual(openingResult(r),{status,reopen:saved,won:saved&&status==='on-time'});
 return {contained,saved,status}
}
function maximum(delta:(t:number)=>number){
 let tick=0;
 for(let t=1;t<=end;t++)if(delta(t)>delta(tick))tick=t;
 return tick
}

// Run the real bilingual updater against text and attribute sinks. Check
// that each destination it writes is present in the corresponding template.
function line(d:OneChange,lang:Lang='en'){
 const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{}}});
 try{
  setLang(lang);
  const html=comparisonPage(d);
  const field=()=>({textContent:'',value:'',hidden:false,childElementCount:0,
   dataset:{} as Record<string,string>,attributes:{} as Record<string,string>,
   style:{setProperty(){}},classList:{toggle(){}},
   setAttribute(key:string,value:string){this.attributes[key]=value}});
  const cells=new Map<string,ReturnType<typeof field>>();
  function get(selector:string){
   const k=selector.slice(1);
   assert.ok(html.includes(selector.startsWith('#')?'id="'+k+'"':k),selector);
   if(!cells.has(selector))cells.set(selector,field());
   return cells.get(selector)!
  }
  const current=Object.assign(get('.one-change'),{querySelector:get,querySelectorAll:()=>[]});
  updateComparison({querySelector:()=>current} as unknown as HTMLElement,d);
  const text=(key:string)=>get(key).textContent;
  return {left:text('#oc-read-a'),right:text('#oc-read-b'),a:text('#oc-choice-a'),b:text('#oc-choice-b'),
   whyA:get('#oc-why-a'),whyB:get('#oc-why-b'),tell:text('.oc-tell'),jump:text('.oc-jump'),
   timeline:get('#oc-tick'),clock:text('#oc-time')}
 }finally{
  setLang('ru');
  if(prior)Object.defineProperty(globalThis,'document',prior);
  else Reflect.deleteProperty(globalThis,'document')
 }
}

test('Equal 34-coin plans separate a return after repair from opening 21 days late',()=>{
 const {d,a,b}=inspect('dnt010','work');
 assert.deepEqual([a.estimate.cost,b.estimate.cost,a.estimate.delayDays,b.estimate.delayDays],[34,34,0,21]);
 assert.deepEqual([verify(a).saved,verify(b).saved,openingResult(b).won],[false,true,false]);
 assert.equal(loss(a,'stage'),1228);assert.equal(loss(b,'stage'),null);
 assert.match(planDates(a,true),/в срок/);assert.match(planDates(b,true),/21 дн/);
 assert.match(companyOutcome(a,b),/Только справа.*той же цене.*21 дн/);
 d.move('end');
 const en=line(d);
 assert.match(en.a,/34 coins.*on time/);assert.match(en.b,/34 coins.*21 days late/);
 assert.match(en.tell,/Only .*right.*after repairs.*same price.*21 days later/);
 assert.deepEqual([en.whyA.dataset.ready,en.whyB.dataset.ready],['false','true']);
 assert.match(en.whyA.textContent,/Stage lost/);assert.match(en.whyB.textContent,/Fire contained/)
});

test('A budget violation can change the commission even when both companies can return',()=>{
 const {d,a,b}=inspect('hnt010','care');
 assert.deepEqual([a.estimate.cost,b.estimate.cost],[74,64]);
 assert.deepEqual([verify(a).saved,verify(b).saved],[true,true]);
 assert.deepEqual([openingResult(a).won,openingResult(b).won],[false,true]);
 d.move('end');
 const en=line(d),ru=line(d,'ru');
 assert.match(en.a,/74 coins.*over budget/);assert.doesNotMatch(en.b,/over budget/);
 assert.match(en.tell,/Both designs.*return.*left exceeds the budget/);
 assert.match(ru.tell,/обоих проектах.*вернуться.*слева превышает бюджет/i)
});

test('An unaffordable control can reopen while a contained trial has lost its stage',()=>{
 const {d,a,b}=inspect('hnt100','care');
 assert.deepEqual([a.estimate.cost,b.estimate.cost],[70,60]);
 assert.deepEqual(verify(a),{contained:true,saved:true,status:'over'});
 assert.deepEqual(verify(b),{contained:true,saved:false,status:'on-time'});
 assert.equal(loss(b,'stage'),856);assert.equal(loss(b,'hall'),null);
 assert.ok(b.at(end).zones.hall.dose>=DOSE_REPAIRABLE.hall);
 assert.equal(returnState(b),'stage');
 d.move('end');
 const en=line(d);
 assert.match(en.right,/Hall.*Repairable/);assert.match(en.whyB.textContent,/Stage lost/);
 assert.match(en.tell,/Only .*left.*return.*left exceeds the budget/);
 assert.deepEqual([en.whyA.hidden,en.whyB.hidden],[false,false]);
 d.seek(end-1);const rewind=line(d);
 assert.ok(rewind.whyA.hidden&&rewind.whyB.hidden)
});

test('Burn-through despite a repairable stage and intact hall prevents a return',()=>{
 const {d,a,b}=inspect('dro010','care');
 assert.deepEqual([a.estimate.cost,b.estimate.cost],[22,40]);
 assert.deepEqual([verify(a).saved,verify(b).saved],[false,false]);
 assert.equal(loss(a,'stage'),1434);assert.ok(a.at(end).zones.hall.dose>=DOSE_REPAIRABLE.hall);
 assert.ok(getRunTelemetry(a)!.breach[end]>0);
 assert.ok(ZONES.every(z=>loss(b,z)===null));
 const z=b.at(end).zones,raw=getRunTelemetry(b)!;
 assert.ok(z.stage.dose>=DOSE_REPAIRABLE.stage&&z.hall.dose<DOSE_REPAIRABLE.hall);
 assert.ok(raw.fire[end]<.05&&z.hall.heat<.18&&z.roof.heat<.18);
 assert.equal(Math.round(raw.breach[end]*10000),2348);
 assert.deepEqual([returnState(a),returnState(b)],['stage','breach']);
 assert.match(reasonForReturn(b),/занавес прогорел/);
 d.move('end');const en=line(d),ru=line(d,'ru');
 assert.match(en.left,/Hall.*Repairable/);assert.match(en.right,/Hall.*Intact/);
 assert.match(en.whyA.textContent,/Stage lost/);assert.match(en.whyB.textContent,/curtain burned through/);
 assert.match(en.tell,/right can be repaired.*curtain failed.*Neither design/);
 assert.match(ru.tell,/отремонтировать.*занавес прогорел.*ни в один театр/);
 assert.match(ru.a,/21 дн/);assert.match(ru.b,/21 дн/)
});

test('The curtain reading jumps past an invisible difference to the largest displayed burn-through gap',()=>{
 const {d,a,b}=inspect('ant011','fabric');
 const x=getRunTelemetry(a)!,y=getRunTelemetry(b)!;
 const delta=(t:number)=>Math.abs(Math.round(100*x.breach[t])-Math.round(100*y.breach[t]));
 const first=d.selected.cue.tick;
 assert.equal(first,13);
 assert.ok(Math.abs(a.at(first).zones.hall.heat-b.at(first).zones.hall.heat)>1e-6);
 d.seek(first);
 const early=line(d);
 assert.deepEqual([early.left,early.right],['Burn-through 0%','Burn-through 0%']);
 assert.equal(maximum(delta),814);
 d.move('cue');assert.equal(d.tick,814);assert.equal(d.view,'detail');
 const shown=line(d);
 assert.deepEqual([shown.left,shown.right],['Burn-through 26%','Burn-through 0%']);
 assert.match(shown.tell,/differ most/);assert.match(early.jump,/Burn-through.*27\.13 s/);
 d.view='wings';
 assert.equal(d.selected.fire,null);
 assert.deepEqual([loss(a,'stage'),loss(b,'stage')],[1236,1236]);
 assert.match(line(d).tell,/Both designs lose the stage at 41\.20 s/)
});

test('Different raw roof temperatures can print the same percentage before a legible contrast',()=>{
 const {d,a,b}=inspect('dnt011','attic');
 const heat=(r:Run,t:number)=>r.at(t).zones.roof.heat;
 const pct=(r:Run,t:number)=>Math.round(100*heat(r,t));
 const first=d.selected.cue.tick;
 assert.equal(first,86);assert.notEqual(heat(a,first),heat(b,first));
 d.seek(first);const early=line(d);
 assert.deepEqual([early.left,early.right],['Roof heat 2%','Roof heat 2%']);
 const best=maximum(t=>Math.abs(pct(a,t)-pct(b,t)));
 assert.equal(best,303);d.move('cue');assert.equal(d.tick,best);
 const en=line(d),ru=line(d,'ru');
 assert.deepEqual([en.left,en.right],['Roof heat 19%','Roof heat 14%']);
 assert.match(ru.jump,/Нагрев.*10,10 с/);assert.match(en.tell,/roof heat peaks here/)
});

test('The gap contrast uses displayed centimetres, even with two delayed plans and one overrun',()=>{
 const {d,a,b}=inspect('dnt111','care');
 assert.deepEqual([a.estimate.cost,b.estimate.cost,a.estimate.delayDays,b.estimate.delayDays],[67,57,21,21]);
 assert.deepEqual([verify(a).saved,verify(b).saved],[true,true]);
 assert.ok(!openingResult(a).won&&!openingResult(b).won);
 const first=d.selected.cue.tick;
 assert.equal(first,28);assert.notEqual(a.at(first).gapM,b.at(first).gapM);
 d.seek(first);const early=line(d);
 assert.deepEqual([early.left,early.right],['Gap 13.51 m','Gap 13.51 m']);
 const cm=(r:Run,t:number)=>Math.round(100*r.at(t).gapM);
 const delta=(t:number)=>Math.abs(cm(a,t)-cm(b,t));
 d.move('cue');const shown=line(d);
 // Compare as integer centimetres. Floating subtraction used to promote
 // the second identical 261 cm reading above the first.
 assert.equal(maximum(delta),494);assert.equal(d.tick,494);
 assert.deepEqual([delta(494),delta(495)],[261,261]);
 assert.match(shown.tell,/difference is greatest/);
 d.view='wings';d.move('cue');
 assert.ok(getRunTelemetry(a)!.fire[d.tick]<getRunTelemetry(b)!.fire[d.tick]);
 assert.match(line(d).tell,/weaker on the left/);
 d.move('end');assert.match(line(d).tell,/Both miss opening night.*left plan is over budget/)
});

test('Stage loss, backstage fire contrast, a manual rewind and the original receipt stay independent',()=>{
 const {d,a,b}=inspect('dnt010','work');
 const signed=()=>encodeReceipt({input:b.input,angle:'house',tick:end,guess:'smoke-first',split:.5});
 const before=signed();assert.equal(before,code('dnt010'));
 const fireA=getRunTelemetry(a)!.fire,fireB=getRunTelemetry(b)!.fire;
 const best=maximum(t=>Math.abs(fireA[t]-fireB[t]));
 assert.equal(best,1380);assert.ok(fireA[best]>fireB[best]);
 const failure=loss(a,'stage')!;
 assert.match(line(d).jump,/See stage.*40\.93 s/);
 d.move('cue',true);
 assert.deepEqual([d.tick,d.view,d.zone,d.running],[failure,'wings','stage',true]);
 const atLoss=line(d);
 assert.match(atLoss.left,/Stage lost/);assert.match(atLoss.right,/Stage needs repair/);
 assert.match(atLoss.tell,/left.*stage is lost.*right.*stage can be repaired/i);
 assert.match(atLoss.jump,/Fire.*46\.00 s/);
 d.advance(4);assert.deepEqual([d.tick,d.running],[failure+3.5*FPS,false]);
 d.move('cue',true);
 assert.deepEqual([d.tick,d.view,d.running],[best,'wings',false]);
 const atPeak=line(d);
 assert.match(atPeak.tell,/weaker on the right/);
 assert.match(atPeak.left,/Fire 99%/);assert.match(atPeak.right,/Fire 47%/);
 assert.equal(atPeak.timeline.value,String(best));
 assert.equal(atPeak.timeline.attributes['aria-valuetext'],atPeak.clock);
 d.toggleSheet();assert.equal(d.part,'stage');d.split(.18);d.locate('a');
 assert.deepEqual([d.tick,d.view,d.fraction,d.running],[failure,'wings',.5,true]);
 d.advance(.5);d.seek(failure-1);d.advance(9);
 assert.deepEqual([d.tick,d.running],[failure-1,false]);assert.doesNotMatch(line(d).left,/Stage lost/);
 d.seek(failure);assert.equal(line(d).tell,atLoss.tell);
 d.move('end');d.move('start');assert.equal(d.tick,0);assert.equal(d.view,'detail');
 assert.equal(d.selected.control,a);assert.equal(signed(),before)
});

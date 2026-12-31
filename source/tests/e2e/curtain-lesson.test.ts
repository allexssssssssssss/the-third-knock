import assert from 'node:assert/strict';
import test from 'node:test';
import {Game} from '../../src/app/session';
import {applyDecision} from '../../src/app/studio';
import {LAST_TICK,NIGHT,SITE,type Inputs} from '../../src/contracts';
import {controls,dropLead,paintDrop,stopReport,testPin} from '../../src/ui/drop';
import {ledger} from '../../src/ui/studio';
import {setLang,type Lang} from '../../src/ui/print';

function workshop(lang:Lang='ru'){
 const g=new Game({quick:true,premiere:true,replay:false},{lang,quality:'low',audio:false,stable:true},()=>{},undefined,true);
 g.begin();g.station='joint';
 function choose(field:string,value:string){
  assert.equal(applyDecision(g,field,value),true);
  g.test.configure(g.pair.input)
 }
 return {g,d:g.test,choose,report:()=>stopReport(g.test,g.pair.input).join('\n')}
}
function localized(lang:Lang,run:()=>void){
 const before=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{}}});
 try{setLang(lang);run()}finally{
  setLang('ru');
  if(before)Object.defineProperty(globalThis,'document',before);
  else Reflect.deleteProperty(globalThis,'document')
 }
}

for(const lang of ['ru','en'] as const){
 const ru=lang==='ru';
 test(lang+' · the ring, action, manual pause and test read the same position',()=>localized(lang,()=>{
  const {g,d,report}=workshop(lang);
  const paper=ledger(g);
  assert.equal(paper.match(/data-act="lower"/g)?.length,2);
  assert.match(paper,/id="dropGrip" aria-label="[^"]+"/);
  assert.match(paper,/id="test-time"[^>]*aria-label="[^"]+"/);
  assert.match(paper,/id="lower" aria-describedby="openingSize test-caption"/);
  assert.match(paper,ru?/Дождитесь остановки/:/Wait for the curtain to stop/);
  assert.match(paper,/id="test-caption" aria-live="polite"/);
  assert.match(paper,ru?/кольцо вниз.*«Опустить»/:/ring down.*“Lower”/);
  assert.match(report(),ru?/До пола 13,80 м/:/floor 13\.80 m/);
  assert.match(report(),ru?/щель.*дым/:/gap.*smoke/i);
  d.go();d.advance(.45);
  assert.match(controls(g),ru?/>Стоп</:/>Stop</);
  assert.match(report(),ru?/0,55 м/:/0\.55 m/);
  assert.equal(testPin(g),'');
  d.go();assert.match(dropLead(d),ru?/Продолжить/:/Continue/);
  d.go();d.advance(8);
  assert.match(controls(g),ru?/>Поднять</:/>Raise</);
  assert.match(report(),ru?/Щель у пола · 5,57 м/:/Floor gap · 5\.57 m/);
  assert.doesNotMatch(report(),/Базовый|Base|→/);
  d.go();assert.equal(d.value.gapM,SITE.portalHeight);
  assert.match(controls(g),ru?/>Опустить</:/>Lower</)
 }));
 test(lang+' · early edit shows the left-hand calculation only after a real stop',()=>localized(lang,()=>{
  const {g,d,choose,report}=workshop(lang);
  d.go();d.advance(.7);choose('work','hire');
  assert.equal(g.pair.estimate.cost,40);
  d.seek(d.last-1);
  assert.doesNotMatch(report(),/Базовый|Base|→/);
  assert.equal(d.reading.previous,null);
  d.pull(1);
  const proof=report();
  assert.match(proof,ru?/Базовый расчёт 5,57 м → ваша проба 1,52 м/:/Base estimate 5\.57 m → your test 1\.52 m/);
  assert.match(proof,ru?/может пройти дым/:/Smoke could/);
  assert.match(controls(g),ru?/«Поднять».*«Опустить»/:/“Raise”.*“Lower”/);
  assert.doesNotMatch(proof,/30|Было|Was /);
  assert.equal(d.reading.previous,null);
  assert.equal(d.reading.deltaM,null);
  assert.equal(d.carpenterCost,null);
  assert.match(testPin(g),ru?/1,52/:/1\.52/);
  assert.equal(report(),proof)
 }));
 test(lang+' · two real marks override the reference, including reverse and closure',()=>localized(lang,()=>{
  const {g,d,choose,report}=workshop(lang);
  d.pull(1);choose('work','hire');
  assert.match(report(),ru?/5,57/:/5\.57/);
  d.pull(1);
  assert.match(report(),ru?/4,05 м.*\n.*30.*Было 5,57 м, стало 1,52 м/:/4\.05 m.*\n.*30.*Was 5\.57 m, now 1\.52 m/);
  assert.doesNotMatch(report(),/Базовый|Base/);
  const mark=d.reading.current;
  choose('fabric','treated');
  assert.equal(g.pair.estimate.cost,62);
  assert.equal(d.reading.current,mark);
  assert.doesNotMatch(report(),/30/);
  choose('work','delay');
  assert.equal(d.reading.current,mark);
  assert.equal(g.pair.estimate.delayDays,21);
  choose('care','repair');d.seek(d.last);
  assert.match(report(),ru?/Было 1,52 м, стало 0,00 м\n.*прогореть/:/Was 1\.52 m, now 0\.00 m\n.*burn through/);
  choose('work','accept');d.pull(1);
  assert.match(report(),ru?/больше.*\nБыло 0,00 м, стало 4,60 м/:/widened.*\nWas 0\.00 m, now 4\.60 m/);
  assert.doesNotMatch(report(),/Базовый|Base|5[,.]57/);
  g.station='service';
  const page=ledger(g);
  assert.match(page,ru?/износ.*прогар.*щель/:/wear on the rails.*burn-through.*gap/);
  for(const key of ['care:neglect','care:inspect','care:repair','fabric:ordinary','fabric:treated','station:joint']){
   assert.ok(page.includes('data-act="'+key+'"'))
  }
 }))
}

test('restarting with new drawings and seeds cannot reuse a prior control',()=>{
 const {g,d,report}=workshop();
 for(const partial of [{initialFit:.5},{initialFit:.79,seed:100,portalWidth:9.75},{initialFit:1},{initialFit:.5}]){
  const input:Inputs={...NIGHT,...partial,work:'hire'};
  g.pair.input=input;d.configure(input,true);d.pull(1);
  assert.equal(g.pair.run('mark-first'),true);
  const expected=g.pair.base.at(LAST_TICK).gapM;
  assert.equal(d.value.gapM,g.pair.choice.at(LAST_TICK).gapM);
  const show=(x:number)=>x.toFixed(2).replace('.',',')+' м';
  const text=report();
  assert.ok(text.includes(show(d.value.gapM)));
  if(Math.abs(expected-d.value.gapM)>=.005){
   assert.ok(text.includes('Базовый расчёт '+show(expected)+' → ваша проба '+show(d.value.gapM)))
  }else{
   assert.doesNotMatch(text,/Базовый|меньше|больше/);
   assert.match(ledger(g),/Стык уже подогнан/)
  }
  assert.equal(d.previous,null)
 }
});

test('the moving ruler reaches the projected floor, including below the chalk line',()=>localized('en',()=>{
 const {g,d}=workshop('en');
 d.go();d.advance(.6);
 const labels=new Map<string,string>(),lines:number[][]=[];
 const el={style:{setProperty(){}},classList:{toggle(){}},setAttribute:(k:string,v:string)=>labels.set(k,v)};
 document.getElementById=()=>el as unknown as HTMLElement;
 const project=([x,y]:number[])=>({x:.5+x/20,y:.91-y/18});
 const stage={lens:{project}} as unknown as Parameters<typeof paintDrop>[0];
 const ctx={save(){},restore(){},setLineDash(){},beginPath(){},moveTo(){},stroke(){},fillText(){},
  lineTo(x:number,y:number){lines.push([x,y])}} as unknown as CanvasRenderingContext2D;
 const width=1280,height=720;
 paintDrop(stage,g,ctx,width,height);
 const end=project([0,0]).y*height,mark=project([0,SITE.chalk[1]]).y*height;
 assert.ok(end>mark);
 assert.equal(lines.at(-1)![1],end);
 assert.equal(lines[0][1],mark);
 assert.equal(labels.get('aria-valuetext'),'Distance to floor '+d.value.gapM.toFixed(2)+' m')
}));

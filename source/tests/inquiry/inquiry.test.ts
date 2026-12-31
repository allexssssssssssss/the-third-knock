import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/app/session';
import {COINS} from '../../src/app/experiment';
import {BASELINE,FPS,LAST_TICK,ZONES,type Run,type Inputs} from '../../src/contracts';
import {simulate,computeEstimate,DOSE_LOST,DOSE_REPAIRABLE} from '../../src/sim';
import {instrument} from '../../src/engineering/instrument';
import {compareRuns} from '../../src/engineering/compare';
import {computeMatrixLayout} from '../../src/engineering/matrix';
import {inquiry} from '../../src/inquiry';
import {inspect,summarize,reverted,assumption,hit,type Summary} from '../../src/inquiry/model';
import {language} from '../../src/inquiry/text';
import {transfer,comparison} from '../../src/inquiry/sheet';

const win={work:'delay',care:'repair',fabric:'treated'} as const;
const keys=['work','care','fabric'] as const;
function create(input:Partial<Inputs>){
  const g=new Game({quick:true,replay:false},{lang:'en',quality:'high',stable:true,audio:false},()=>{},undefined,true);
  g.pair.input={...BASELINE,...input};
  g.pair.guess='mark-first';
  assert.ok(g.run());
  g.pair.seek(LAST_TICK);g.overlay='lab';
  return g;
}
function check(s:Summary,r:Run){
  const e=computeEstimate(r.input),f=r.at(LAST_TICK),i=instrument(r,LAST_TICK);
  assert.deepEqual([s.cost,s.days,s.remaining,s.built,s.fit],[e.cost,e.delayDays,COINS-e.cost,e.builtFit,e.finalFit]);
  assert.deepEqual([s.open,s.breach,s.fire,s.gap,s.jam],[i.effectiveM2,i.breach,i.fire,f.gapM,f.jammed]);
  const m=r.markTick,b=r.smokeTick;
  const order=m===b?m===null?'neither':'tie':m===null||b!==null&&b<m?'smoke-first':'mark-first';
  assert.deepEqual([s.mark,s.smoke,s.first,s.saved],[m,b,order,r.saved]);
  for(const z of ZONES){
    const {dose}=f.zones[z];
    assert.equal(s.zones[z].dose,dose);
    assert.equal(s.zones[z].damage,dose>=DOSE_LOST[z]?'lost':dose>=DOSE_REPAIRABLE[z]?'repairable':'intact');
  }
  assert.equal(s.since!==null,f.contained);
}
const cases:[string,Partial<Inputs>,number,number,number|null,number|null,string[],(number|null)[]][]=[
  ['base',{},10,0,null,452,['lost','lost','lost'],[]],
  ['part',{work:'hire'},40,0,null,484,['lost','repairable','repairable'],[25]],
  ['extra',{work:'hire',initialFit:1},28,0,null,484,['lost','repairable','repairable'],[null]],
  ['smoulder',{work:'delay',fabric:'treated'},32,21,null,487,['repairable','repairable','repairable'],[25,13]],
  ['saved',win,50,21,347,null,['repairable','intact','intact'],[26,36,13]]
];
for(const [name,input,cost,days,mark,smoke,damage,first] of cases){
  test(name+' | original, matched controls, price, order, immutable Game',()=>{
    const g=create(input),run=g.pair.choice;
    g.pair.input={...BASELINE,seed:888,portalWidth:12}; // draft differs from committed trial
    const snapshot=()=>JSON.stringify([g,[...g.read]]);
    const before=snapshot(),file=inspect(run),s=file.mine;
    const html=inquiry(g);
    assert.equal(inquiry(g),html);
    assert.equal(file,inspect(run));
    check(s,simulate({...BASELINE,...input}));
    assert.deepEqual([s.cost,s.days,s.mark,s.smoke],[cost,days,mark,smoke]);
    assert.deepEqual(ZONES.map(z=>s.zones[z].damage),damage);
    assert.deepEqual(file.checks.map(x=>x.change.firstTick),first);
    assert.equal(s.since,name==='saved'?838:null);
    assert.equal(html.includes('Sufficient in this trial'),s.saved);
    assert.equal(html.match(/data-act="reconsider:/g)?.length??0,first.length?1:0);
    assert.deepEqual(file.checks.map(x=>x.change.key),keys.filter(k=>run.input[k]!==BASELINE[k]));
    for(const {change:d,control:v} of file.checks){
      const x={...BASELINE,...input,[d.key]:BASELINE[d.key]};
      assert.deepEqual(reverted(run.input,d.key),x);
      const other=simulate(x),cmp=compareRuns(other,run);
      check(v,other);
      assert.equal(d.costDelta,cost-v.cost);
      assert.equal(d.daysDelta,days-v.days);
      assert.equal(d.physicallyNull,cmp.isPhysicallyIdentical);
      assert.equal(d.firstTick,cmp.firstPhysicalDivergence?.tick??null);
      assert.equal(d.necessary,s.saved&&!v.saved);
      assert.equal(d.deltaBoxTicks,smoke===null||v.smoke===null?null:smoke-v.smoke);
      assert.ok(Math.abs(d.deltaStageDose-(s.zones.stage.dose-v.zones.stage.dose))<=.00000051);
      const content=comparison(g,d.key,language('en'));
      assert.ok(content.includes('reconsider:'+d.key));
      assert.equal(content.includes('No physical change'),d.physicallyNull);
    }
    if(name==='extra')assert.match(html,/Extra cost 18 coins/);
    if(name==='smoulder')assert.match(html,/The fire still smoulders/);
    if(name==='saved')assert.equal(file.wins,6);
    assert.equal(snapshot(),before);
  });
}
test('nonstandard seed, width, neglect and discount stay in the correct columns',()=>{
  const run=create({work:'hire',care:'neglect',fabric:'treated',seed:912,portalWidth:13.2,initialFit:.5}).pair.choice;
  const file=inspect(run);
  assert.equal(file.checks[1].change.costDelta,-10);
  for(const {control,change:{key}} of file.checks)check(control,simulate({...run.input,[key]:BASELINE[key]}));
});
test('containment needs two full seconds within all ceilings, not a smoke reading',()=>{
  const r=simulate({...BASELINE,...win});
  let streak=0;
  for(let k=0;k<=LAST_TICK;k++){
    const {fire,breach}=instrument(r,k),{zones,contained}=r.at(k);
    streak=k>=15*FPS&&fire<=.05&&breach===0&&zones.hall.heat<=.18&&zones.roof.heat<=.18?streak+1:0;
    assert.equal(contained,streak>=2*FPS);
  }
  assert.equal(summarize(r).since,838);
  const broken={...r,at:(k:number)=>({...r.at(k),contained:k>=838&&k!==1700})};
  assert.equal(summarize(broken).since,1701);
  assert.equal(summarize({...r,at:(k:number)=>({...r.at(k),contained:k!==LAST_TICK})}).since,null);
});
test('zero, missing and simultaneous events',()=>{
  const r=simulate(BASELINE);
  for(const [markTick,smokeTick,order] of [[0,0,'tie'],[null,null,'neither'],[0,null,'mark-first'],[1,0,'smoke-first'],[2,3,'mark-first']] as const){
    const s=summarize({...r,markTick,smokeTick});
    assert.deepEqual([s.mark,s.smoke,s.first],[markTick,smokeTick,order]);
  }
  {
   const lang='en' as const;
    const c=language(lang);
    assert.notEqual(c.tick(0),c.tick(null));
    assert.notEqual(c.order('tie'),c.order('neither'));
  }
});
test('budget boundary removes command even in markup',()=>{
  let peak=0;
  for(const initialFit of [0,2/3,1])
    for(const work of ['accept','hire','delay'] as const)
      for(const care of ['inspect','neglect','repair'] as const)
        for(const fabric of ['ordinary','treated'] as const){
          const input={...BASELINE,initialFit,work,care,fabric};
          if(computeEstimate(input).cost>COINS)continue;
          for(const k of keys)if(input[k]!==BASELINE[k])
            peak=Math.max(peak,computeEstimate(reverted(input,k)).cost);
        }
  assert.equal(peak,62);
  for(const key of keys){
    assert.match(transfer(key,COINS,language('en')),new RegExp('data-act="reconsider:'+key+'"'));
    const over=transfer(key,COINS+1,language('en'));
    assert.match(over,/disabled/);assert.doesNotMatch(over,/data-act/);
  }
  const r=simulate({...BASELINE,initialFit:1,work:'delay'});
  const {change}=inspect(r).checks[0];
  assert.ok(change.physicallyNull&&change.daysDelta>0&&change.costDelta===0);
});
for(const initialFit of [0,2/3,1]){
  test('P4 independent cells and compact cache at fit '+initialFit,()=>{
    const r=simulate({...BASELINE,...win,initialFit,portalWidth:13.2,seed:902});
    const file=inspect(r),rows=initialFit===2/3?3:2;
    assert.equal(file.columns,3);assert.equal(file.cells.length,3*rows);
    const layout=computeMatrixLayout(314,196,rows,3);
    const {gridX:x,gridY:y,gridW:w,gridH:h,cellW,cellH}=layout;
    assert.equal(hit(layout,x-1,y),null);assert.equal(hit(layout,x+w,y),null);assert.equal(hit(layout,x,y+h),null);
    let wins=0;
    file.cells.forEach((row,k)=>{
      const j=Math.floor(k/3),col=k%3;
      assert.equal(hit(layout,x+cellW*(col+.5),y+cellH*(j+.5)),k);
      assert.equal(row.width,[12,12.6,13.2][col]);
      if(j)assert.ok(row.fit<file.cells[k-3].fit);
      const alt=simulate({...r.input,portalWidth:row.width,initialFit:row.fit});
      const s=assumption(r,k);check(s,alt);
      if(s.saved)wins++;
      assert.equal(s,assumption(r,k));
      assert.deepEqual([row.saved,row.markTick,row.smokeTick],[s.saved,s.mark,s.smoke]);
      for(const [a,b] of [[row.breach,s.breach],[row.stageDose,s.zones.stage.dose],[row.roofDose,s.zones.roof.dose],[row.hallDose,s.zones.hall.dose]])assert.ok(Math.abs(a-b)<.00000051);
    });
    assert.equal(wins,file.wins);
    assert.throws(()=>assumption(r,-1),RangeError);
    const compact=JSON.stringify(file,(_,v)=>v instanceof Map?[...v]:v);
    assert.ok(compact.length<32000);assert.doesNotMatch(compact,/telemetry|frames|events/);
  });
}

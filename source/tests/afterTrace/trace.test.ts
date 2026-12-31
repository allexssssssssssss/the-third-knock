import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FPS,LAST_TICK,NIGHT,SITE,type Inputs,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {instrument} from '../../src/engineering/instrument';
import {fractureAt,LAMP_FREEFALL_SEC,LAMP_RELEASE_DELAY_SEC} from '../../src/kinetics/fracture';
import {passageAt} from '../../src/app/passageReading';
import {PASSAGE_COUNT,samplePassage} from '../../src/passageair';
import {debrisAllows} from '../../src/afterFloor';
import {walkable} from '../../src/app/walk';
import {positionTrace,readTrace,traces} from '../../src/afterTrace';

const ordinary:Inputs={...NIGHT,work:'hire'};
const treated:Inputs={...ordinary,fabric:'treated'};
const runs=[simulate(NIGHT),simulate(ordinary),simulate(treated)];
const trace=(id:string)=>traces.find(t=>t.id===id)!;
const snapshot=(r:Run)=>traces.map(t=>[positionTrace(t,r),readTrace(t.id,r,'ru'),readTrace(t.id,r,'en')]);

test('The same eight objects and two languages survive A → B → A without mutating the runs',()=>{
 assert.deepEqual(runs.map(r=>r.estimate.cost),[10,40,62]);
 assert.equal(new Set(traces.map(t=>t.id)).size,8);
 for(const room of ['house','backstage','box'])assert.equal(traces.filter(t=>t.room===room).length,room==='backstage'?4:2);
 const catalogue=JSON.stringify(traces);
 const before=runs.map(r=>r.at(LAST_TICK));
 const snapshots=runs.map(snapshot);
 for(const i of [2,0,1,2,0]){
  const r=runs[i];
  assert.deepEqual(snapshot(r),snapshots[i]);
  assert.deepEqual(r.at(LAST_TICK),before[i]);
  for(const t of traces){
   const {x,y,z}=positionTrace(t,r);
   assert.ok(Number.isFinite(x+y+z)&&t.radius>0);
   for(const lang of ['ru','en'] as const){
    const text=readTrace(t.id,r,lang);
    assert.ok(t[lang].trim().split(/\s+/).length<=3);
    assert.ok(text.length>0&&text.length<=86,text);
    assert.doesNotMatch(text,/undefined|NaN|Infinity|\n/);
    if(lang==='en')assert.doesNotMatch(text,/[а-яё]/i);
   }
  }
  assert.equal(readTrace('unknown',r,'ru'),'');
 }
 assert.equal(JSON.stringify(traces),catalogue);
});

test('The two jammed beams have the same low end but different physical breaches',()=>{
 const [,ordinary,treated]=runs;
 const beam=trace('beam');
 assert.deepEqual(positionTrace(beam,ordinary),positionTrace(beam,treated));
 for(const r of runs){
  const f=r.at(LAST_TICK),p=positionTrace(beam,r);
  const a=f.jammed ? .012*(2-r.estimate.finalFit) : 0;
  assert.ok(Math.abs(p.y-.14*Math.cos(a)-(SITE.portalWidth+.28)*.5*Math.sin(a)-f.gapM)<1e-8);
  assert.ok(readTrace('beam',r,'ru').includes(f.gapM.toFixed(2).replace('.',',')));
  assert.ok(readTrace('beam',r,'en').includes(f.gapM.toFixed(2)));
 }
 assert.equal(instrument(ordinary,LAST_TICK).breach,.26);
 assert.equal(instrument(treated,LAST_TICK).breach,0);
 assert.match(readTrace('beam',ordinary,'en'),/26%/);
 assert.match(readTrace('beam',treated,'ru'),/прогара в полотне нет/);
 // A closed frame can also carry a burnt-through cloth.
 const closed=simulate({...ordinary.input,care:'repair'});
 assert.equal(closed.at(LAST_TICK).gapM,0);
 assert.match(readTrace('beam',closed,'ru'),/дошёл до пола.*26%/);
});

test('Bench tilt follows the stage. Bare wood follows the house. The crystal can still hang over a lost stage',()=>{
 for(const r of runs){
  const f=r.at(LAST_TICK),bench=positionTrace(trace('bench'),r);
  const stage=r.events.find(e=>e.kind==='lost'&&e.zone==='stage');
  if(stage){
   // The corner drops with its broken leg. Check the actual contact
   // position, including the rake and the two axes of the tilt.
   assert.ok(Math.abs(bench.y-1.42577455)<1e-6);
   assert.ok(Math.abs(bench.x+4.27940022)<1e-6);
   assert.ok(Math.abs(bench.z+16.84004694)<1e-6);
   assert.ok(readTrace('bench',r,'en').includes((stage.tick/FPS).toFixed(1)));
  }else{
   assert.equal(bench.y,17.35/24+.86);
   assert.match(readTrace('bench',r,'ru'),/восстановить/);
  }
  const lamp=positionTrace(trace('lamp'),r);
  const {lampBenchContact}=fractureAt(r,LAST_TICK);
  assert.equal(positionTrace(trace('rail'),r).z,f.zones.hall.damage==='lost'?3.96:4.02);
  if(lampBenchContact!==null){
   assert.ok(lamp.y<1);
   assert.ok(readTrace('lamp',r,'en').includes((lampBenchContact/FPS).toFixed(1)));
  }else{
   assert.ok(lamp.y>11);
   assert.match(readTrace('lamp',r,'ru'),/Люстра на месте/);
  }
 }
});

test('A loss near the last tick cannot report future release or bench contact',()=>{
 const r=runs[2];
 const late=(age:number):Run=>({...r,events:[...r.events,{kind:'lost',zone:'roof',tick:LAST_TICK-Math.round(age*FPS),cause:'fixture'}]});
 const hung=late(.2),inAir=late(.88),landed=late(2);
 assert.match(readTrace('lamp',hung,'en'),/still hangs/);
 assert.match(readTrace('lamp',inAir,'en'),/yet to hit/);
 assert.match(readTrace('lamp',landed,'en'),/struck/);
 const y=(r:Run)=>positionTrace(trace('lamp'),r).y;
 assert.ok(y(hung)>y(inAir)&&y(inAir)>y(landed));
 for(let d=-.25;d<1.8;d+=1/FPS){
  const p=positionTrace(trace('lamp'),late(d+LAMP_RELEASE_DELAY_SEC+LAMP_FREEFALL_SEC));
  assert.ok(Number.isFinite(p.x+p.y+p.z));
 }
});

test('The box probe and the local corridor deposit are independent readings',()=>{
 const shut=simulate({...treated,work:'delay',care:'repair'});
 assert.equal(shut.smokeTick,null);
 assert.match(readTrace('notch',shut,'en'),/No detectable smoke/);
 for(const r of [...runs,shut]){
  if(r.smokeTick!==null)assert.ok(readTrace('notch',r,'en').includes((r.smokeTick/FPS).toFixed(1)));
  const field=new Float32Array(PASSAGE_COUNT*4),z=trace('soot').z;
  samplePassage(r,LAST_TICK,field);
  const less=Math.round(100*(1-passageAt(field,z+4,3)/passageAt(field,z,3)));
  for(const lang of ['ru','en'] as const)assert.ok(readTrace('soot',r,lang).includes(less+'%'));
 }
});

test('Collision-free approaches are inside their true horizontal radii in all three trials',()=>{
 const observers:Record<string,[number,number]>={
  lamp:[-1,5.88],rail:[-.30,5.23],bench:[-3.10,-15.92],beam:[0,-3.30],post:[9.08,-3.60],rack:[-4.45,-2.67],notch:[7.93,5.33],soot:[10.82,5.25]
 };
 for(const r of runs)for(const t of traces){
  const [x,z]=observers[t.id],p=positionTrace(t,r);
  assert.ok(walkable(t.room,x,z)&&debrisAllows(r,t.room,x,z),t.id);
  assert.ok(Math.hypot(x-p.x,z-p.z)<t.radius,t.id);
 }
});

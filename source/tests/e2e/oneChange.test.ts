import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,NIGHT,FPS,LAST_TICK,type Inputs} from '../../src/contracts';
import {COINS,Experiment} from '../../src/app/experiment';
import {OneChange,alternate,changes} from '../../src/app/oneChange';
import {encodeReceipt} from '../../src/engineering/receipt';
import {instrument} from '../../src/engineering/instrument';
import {simulate} from '../../src/sim';
import {openingResult} from '../../src/app/premiere';

test('Only the signed-off 1873 choices are available, never the opening fit or a legacy room',()=>{
 for(const i of [NIGHT,{...BASELINE,work:'hire' as const},{...NIGHT,seed:0,initialFit:.38,portalWidth:9}]){
  const run=simulate(i);
  assert.deepEqual(changes(run),[]);
  assert.throws(()=>new OneChange(run),RangeError);
  assert.throws(()=>alternate(run,'fabric'),RangeError)
 }
 const p=new OneChange(simulate({...NIGHT,water:'pump'}));
 assert.equal(p.choose('store'),false);
 assert.equal(p.choose('__proto__'),false);
 assert.equal(p.selected.key,'water')
});

test('Six isolated controls preserve every other input and match the independent P8 measurements',()=>{
 const pick:Inputs={...NIGHT,store:'depot',attic:'partition',water:'pump',work:'delay',fabric:'treated',care:'neglect'};
 const run=simulate(pick),d=new OneChange(run);
 assert.deepEqual(d.options,['store','water','attic','work','fabric','care']);
 for(const k of d.options){
  assert.ok(d.choose(k));
  const {control,traces}=d.selected;
  assert.deepEqual([...new Set([...Object.keys(pick),...Object.keys(control.input)])].filter(key=>pick[key as keyof Inputs]!==control.input[key as keyof Inputs]),[k]);
  assert.equal(control.input[k],BASELINE[k]);assert.deepEqual(run.input,pick);
  if(k==='store'||k==='water'||k==='attic'){
   assert.ok(traces);
   assert.equal(traces.cost,run.estimate.cost-control.estimate.cost);
   assert.equal(Object.hasOwn(control.input,k),false);
   for(const t of [0,1,200,814,1035,LAST_TICK]){
    const f=traces.at(t);
    assert.equal(f.withWork.roofHeat,run.at(t).zones.roof.heat);
    assert.equal(f.withoutWork.stageHeat,control.at(t).zones.stage.heat);
    assert.equal(f.withoutWork.fire,instrument(control,t).fire)
   }
  }else assert.equal(traces,null);
  d.split(.14);d.move('end');d.choose(k);
  assert.equal(d.selected.control,control);assert.deepEqual([d.tick,d.fraction,d.view],[0,.5,'detail'])
 }
});

test('The store delays a different physical signal before it prevents the loss of the hall and roof',()=>{
 const d=new OneChange(simulate({...NIGHT,store:'depot'}));
 assert.equal(d.selected.traces!.firstTick,814);
 assert.deepEqual(d.jump,{kind:'loss',zone:'hall',tick:1482,view:'house'});
 d.move('cue');
 assert.deepEqual([d.tick/FPS,d.view,d.zone],[49.4,'house','hall']);
 assert.notEqual(d.selected.control.at(d.tick-1).zones.hall.damage,'lost');
 assert.equal(d.selected.control.at(d.tick).zones.hall.damage,'lost');
 assert.equal(d.trial.at(LAST_TICK).zones.hall.damage,'repairable');
 d.view='roofs';assert.equal(d.jump.zone,'roof');
 d.move('cue');assert.equal(d.tick,1561);
 assert.equal(d.selected.control.at(d.tick).zones.roof.damage,'lost');
 assert.equal(d.trial.at(LAST_TICK).zones.roof.damage,'repairable');
 assert.deepEqual(d.selected.losses.stage,{a:795,b:795});
 assert.equal(d.trial.saved,false)
});

test('The inspection can cost too much in the control and cannot change the winning estimate or receipt',()=>{
 const exp=new Experiment();exp.input={...NIGHT,work:'hire',care:'neglect',water:'pump',fabric:'treated'};
 assert.ok(exp.run('smoke-first'));exp.seek(LAST_TICK);
 const receipt=()=>encodeReceipt({input:exp.input,angle:exp.angle,guess:exp.guess!,tick:exp.tick,split:exp.split});
 const before=receipt(),r=exp.choice;
 assert.equal(r.estimate.cost,64);assert.ok(openingResult(r).won);
 const d=new OneChange(r);d.choose('care');
 assert.ok(d.selected.control.estimate.cost>COINS);
 assert.equal(openingResult(d.selected.control).status,'over');
 d.seek(17);d.split(.96);d.toggle();d.advance(9);d.move('cue');d.move('end');
 assert.equal(r,exp.choice);assert.ok(openingResult(exp.choice).won);assert.equal(receipt(),before)
});

test('The comparison transport pauses on seek, respects endpoints and reproduces the same frame on rewind',()=>{
 const d=new OneChange(simulate({...NIGHT,water:'pump'}));
 d.split(-1);assert.equal(d.fraction,0);d.split(2);d.split(NaN);assert.equal(d.fraction,1);
 d.toggle();d.advance(-1);d.advance(Infinity);assert.equal(d.tick,0);
 for(let n=0;n<60;n++)d.advance(1/60);
 assert.equal(d.tick,FPS);const id=d.id,frame=d.trial.at(d.tick);
 d.advance(70);assert.equal(d.tick,LAST_TICK);assert.equal(d.running,false);
 d.toggle();assert.equal(d.tick,0);d.advance(3);d.seek(FPS);d.advance(2);
 assert.equal(d.running,false);assert.equal(d.id,id);assert.deepEqual(d.trial.at(d.tick),frame);
 d.seek(-1);d.seek(NaN);assert.equal(d.tick,0);
 d.seek(LAST_TICK+1);assert.equal(d.tick,LAST_TICK)
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,type Inputs} from '../../src/contracts';
import {computeEstimate} from '../../src/sim/estimate';
import {normalizeSeed} from '../../src/sim/prng';
import {createGateState,stepGate} from '../../src/sim/gate';
import {DropWitness,EMPTY_READING} from '../../src/dropWitness';
import {dryRun,type Motion} from '../../src/app/dropTest';
import {Game} from '../../src/app/session';
import {applyDecision} from '../../src/app/studio';
import {checkPaths,pairs} from './cases';

const first:Inputs={...NIGHT},second:Inputs={...first,work:'hire'},closed:Inputs={...second,care:'repair'};
const stop=(i:Inputs)=>dryRun(i).at(-1)!;
function complete(w:DropWitness,i:Inputs){
  const final=stop(i);w.select(i);
  assert(w.record(i,final));return w.read(i);
}
test('all affordable estimates reach the actual first mechanical stop on the exact script tick',()=>{
  const report=checkPaths();
  assert.equal(report.cases,105);assert.equal(report.keys,6);
});
test('all ordered transitions and reversals compare unrounded metres',()=>{
  assert.deepEqual(pairs(),{better:15,worse:15,repeated:6});
});
test('price-only substitutions, interrupted configuration and return to the last tested fit',()=>{
  const w=new DropWitness();
  complete(w,first);const result=complete(w,second);
  const variants:Partial<Inputs>[]=[{work:'delay'},{fabric:'treated'},{water:'pump'},{store:'depot'},{attic:'partition'},
    {work:'accept',initialFit:1}];
  for(const variant of variants){
    const i={...second,...variant};w.select(i);
    assert.deepEqual(w.read(i),result);
    assert(w.record(i,stop(i)));
  }
  w.select(closed);assert(!w.record(closed,dryRun(closed).at(-2)!));
  assert.deepEqual(w.read(closed),{previous:result.current,current:null,deltaM:null});
  w.select(second);assert.deepEqual(w.read(second),result);
  assert(Object.isFrozen(result.current)&&Object.isFrozen(result.previous));
  assert.throws(()=>Object.assign(result.current!,{gapM:0}));
  w.select(second,true);assert.deepEqual(w.read(second),EMPTY_READING);
});
test('width and seed changes cannot recover incomparable marks',()=>{
  for(const other of [{portalWidth:first.portalWidth+.0000001},{portalWidth:18},{seed:1874},{seed:1873+2**32}]){
    const w=new DropWitness(),input={...first,...other};
    complete(w,first);w.select(input);
    assert.deepEqual(w.read(input),EMPTY_READING);
    w.select(first);assert.deepEqual(w.read(first),EMPTY_READING);
  }
});
test('reject malformed, stale, slightly displaced, forged and still moving stops without mutating either mark',()=>{
  const w=new DropWitness(),real=stop(second),sealed=stop(closed);
  const old=complete(w,first);
  w.select(second);
  const waiting=w.read(second);
  for(const m of [undefined,null,{},stop(first),sealed,dryRun(second).at(-2),{...real,tick:real.tick-1},
    {...real,tick:real.tick+.1},{...real,gapM:NaN},{...real,closure:Infinity},{...real,jammed:1},
    {...real,jammed:false},{...real,closure:real.closure-.000001},{...real,gapM:real.gapM-.0001}]){
    assert.equal(w.record(second,m as Motion),false,JSON.stringify(m));
    assert.deepEqual(w.read(second),waiting);
  }
  w.select(closed);
  assert(!w.record(closed,{...sealed,gapM:-1e-8}));
  assert(!w.record(closed,{...sealed,closure:1+1e-8}));
  assert(!w.record(second,real));
  assert.deepEqual(w.read(first),old);
  for(const bad of [null,undefined,{}, {...first,portalWidth:0},{...first,seed:NaN},{...first,initialFit:Infinity},
    {...first,work:'miss'},{...first,care:'miss'},{...first,fabric:'miss'}]){
    const i=bad as Inputs;
    w.select(i);assert(!w.record(i,stop(first)));
    assert.deepEqual(w.read(i),EMPTY_READING);
    assert.deepEqual(w.read(first),old);
  }
  assert.equal(w.record(closed,sealed),true);
  assert.equal(w.read(closed).previous,old.current);
});
test('terminal array index alone does not prove a stop, and near-by valid stops cannot stand in for one another',()=>{
  const unfinished={...first,portalWidth:1e12};
  const w=new DropWitness();
  w.select(unfinished);
  // The workshop now clamps imported widths just like simulate. Rebuild
  // the old unbounded input directly at the gate to exercise the witness.
  assert.deepEqual(stop(unfinished),stop({...first,portalWidth:24}));
  const seed=normalizeSeed(unfinished.seed);
  const gate=createGateState({finalFit:computeEstimate(unfinished).finalFit,portalWidth:unfinished.portalWidth,seed});
  for(let t=1;t<=LAST_TICK;t++)stepGate(gate,t,seed);
  const end:Motion={tick:LAST_TICK,closure:gate.closure,gapM:gate.gapM,jammed:gate.jammed};
  assert(!end.jammed&&end.gapM>0);
  assert(!w.record(unfinished,end));
  assert(!w.record(unfinished,{...end,jammed:true}));
  assert.deepEqual(w.read(unfinished),EMPTY_READING);
  const changed={...first,initialFit:first.initialFit+.00001};
  const a=stop(first),b=stop(changed);
  assert.equal(a.tick,b.tick);assert.notEqual(a.gapM,b.gapM);
  assert.equal(a.gapM.toFixed(2),b.gapM.toFixed(2));
  w.select(first);assert(!w.record(first,b));assert(w.record(first,a));
  w.select(changed);assert(!w.record(changed,a));assert(w.record(changed,b));
  assert.equal(w.read(changed).deltaM,a.gapM-b.gapM);
});
test('actual studio edits, timed release, departure, manual seek, pull, interrupted test, rewind and new visit',()=>{
  const heard:string[]=[];
  const g=new Game({quick:true,replay:false,premiere:true},{lang:'ru',quality:'low',audio:false,stable:true},e=>heard.push(e));
  g.unlocked=true;g.begin();g.station='joint';
  const d=g.test;
  function edit(a:string,b:string){
    assert(applyDecision(g,a,b));
    d.configure(g.pair.input);
  }
  d.go();g.step(.4);assert(!d.done&&d.playing);
  d.go();
  g.station='service';const tick=d.value.tick;g.step(7);
  assert.equal(d.value.tick,tick);assert.equal(d.reading.current,null);
  g.station='joint';d.configure(g.pair.input);d.go();g.step(7);
  assert(d.done);const mark=d.reading.current!;
  assert.deepEqual(heard,['tear']);
  assert.equal(mark.tick,stop(first).tick);
  d.go();assert(!d.done);assert.equal(d.readingFor(first).current,mark);
  edit('work','hire');assert.equal(d.reading.previous,mark);
  d.seek(d.last-1);assert.equal(d.reading.current,null);
  d.seek(d.last);const result=d.reading;
  assert.equal(result.deltaM,mark.gapM-stop(second).gapM);
  d.seek(0);d.pull(1);assert.deepEqual(d.reading,result);
  edit('work','delay');assert.deepEqual(d.reading,result);
  edit('work','accept');d.pull(.15);assert.equal(d.reading.current,null);
  edit('work','hire');assert.deepEqual(d.reading,result);
  edit('care','repair');d.go();g.step(7);
  assert.deepEqual(heard,['tear','chalk']);
  assert.equal(d.reading.current!.gapM,0);assert.equal(d.previous,result.current!.gapM);
  d.seek(0);d.seek(d.last);assert.equal(d.reading.current!.gapM,0);
  g.begin();assert.deepEqual(d.reading,EMPTY_READING);
});

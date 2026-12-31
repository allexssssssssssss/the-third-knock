import assert from 'node:assert/strict';
import {NIGHT,parseEquipment,type Inputs} from '../../src/contracts';
import {computeEstimate,simulate} from '../../src/sim';
import {COINS} from '../../src/app/experiment';
import {dryRun} from '../../src/app/dropTest';
import {DropWitness} from '../../src/dropWitness';

export function estimates(){
  const allowed:Inputs[]=[];
  for(const work of ['accept','delay','hire'] as const)for(const care of ['inspect','neglect','repair'] as const){
    for(const fabric of ['ordinary','treated'] as const)for(let mask=0;mask<8;mask++){
      const input={...NIGHT,work,care,fabric,...parseEquipment(mask.toString(2).padStart(3,'0'))};
      if(computeEstimate(input).cost<=COINS)allowed.push(input);
    }
  }
  return allowed;
}
export function classes(){
  const groups=new Map<number,Inputs[]>();
  for(const i of estimates()){
    const k=computeEstimate(i).finalFit;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k)!.push(i);
  }
  return [...groups.values()].map(group=>({input:group[0],count:group.length,stop:dryRun(group[0]).at(-1)!}));
}

// Independent oracle for tests only. Read the script's gate kinematics,
// without reading thermal data or treating the cold trial as an outcome.
export function checkPaths(){
  const cases=estimates(),keys=new Set<string>();
  let ticks=0;
  for(const input of cases){
    const w=new DropWitness();
    w.select(input);
    const track=dryRun(input),run=simulate(input);
    for(const motion of track){
      const f=run.at(motion.tick);ticks++;
      assert.equal(f.tick,motion.tick);assert.equal(f.closure,motion.closure);
      assert.equal(f.gapM,motion.gapM);assert.equal(f.jammed,motion.jammed);
      assert.equal(w.record(input,motion),motion===track.at(-1));
    }
    const stop=track.at(-1)!;
    assert(stop.jammed||stop.gapM===0);
    const mark=w.read(input).current!;
    assert.equal(mark.tick,stop.tick);assert.equal(mark.gapM,stop.gapM);
    assert.equal(mark.closure,stop.closure);assert.equal(mark.jammed,stop.jammed);
    keys.add(mark.key);
  }
  return {cases:cases.length,keys:keys.size,ticks};
}

export function pairs(){
  const plans=classes();
  let better=0,worse=0,repeated=0;
  for(const a of plans)for(const b of plans){
    const w=new DropWitness();
    w.select(a.input);assert(w.record(a.input,a.stop));
    const first=w.read(a.input).current!;
    w.select(b.input);
    const waiting=w.read(b.input);
    if(a===b){
      repeated++;assert.deepEqual(waiting,{current:first,previous:null,deltaM:null});
    }else{
      assert.deepEqual(waiting,{current:null,previous:first,deltaM:null});
    }
    assert(w.record(b.input,b.stop));
    const r=w.read(b.input),delta=a.stop.gapM-b.stop.gapM;
    assert.equal(r.deltaM,a===b?null:delta);
    if(delta>0)better++;
    if(delta<0)worse++;
    assert.equal(r.current!.gapM,b.stop.gapM);
    assert.equal(r.previous,a===b?null:first);
    assert(w.record(b.input,b.stop));assert.deepEqual(w.read(b.input),r);
    if(a!==b){
      w.select(a.input);
      assert.equal(w.read(a.input).current,null);
      assert(w.record(a.input,a.stop));
      assert.deepEqual(w.read(a.input),{current:first,previous:r.current,deltaM:-delta});
    }
  }
  return {better,worse,repeated};
}

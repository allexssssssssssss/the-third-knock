import {LAST_TICK,ZONES,type Inputs,type Run,type Damage,type Zone} from '../contracts';
import {computeEstimate} from '../sim/estimate';
import {simulate} from '../sim';
import {lookupOutcome} from '../planOutcomes';
import {COINS} from './experiment';
import {changes,revertDecision,type Change} from './oneChange';

type End={saved:boolean,damage:Readonly<Record<Zone,Damage>>};
export type Effect={key:Change,coins:number,removed:End,lost:Zone[],restored:Zone[],altered:Zone[],returnChange:boolean};
const final=(r:Run):End=>{
 const f=r.at(LAST_TICK).zones;
 return {saved:r.saved,damage:{stage:f.stage.damage,hall:f.hall.damage,roof:f.roof.damage}}
};
/** Reference is the player's own plan with exactly one term back at its base value.
 * An unaffordable reference is never presented as a purchase the player could make.
 * Stage loss and loss of containment are distinct findings. */
export function assess(run:Run,key:Change,lookup:(i:Inputs)=>End|null):Effect|null{
 if(!changes(run).includes(key))return null;
 const plan=revertDecision(run.input,key),cost=computeEstimate(plan).cost;
 if(cost>COINS)return null;
 const removed=lookup(plan);
 if(!removed)return null;
 const actual=final(run),altered=ZONES.filter(z=>actual.damage[z]!==removed.damage[z]);
 const lost=altered.filter(z=>removed.damage[z]==='lost');
 const restored=altered.filter(z=>actual.damage[z]==='lost');
 return {key,coins:cost-run.estimate.cost,removed,lost,restored,altered,returnChange:actual.saved!==removed.saved}
}
export const effectKeys=(run:Run)=>changes(run).filter(k=>computeEstimate(revertDecision(run.input,k)).cost<=COINS);
const index=new WeakMap<Run,Map<Change,Effect>>();
export function knownEffects(run:Run){
 let map=index.get(run);
 if(!map){
  index.set(run,map=new Map<Change,Effect>());
  // Never mix a custom receipt with the nearest standard plan. If the
  // proof book is stale, use the measured result for this run instead.
  const ref=lookupOutcome(run.input),actual=final(run);
  if(ref&&ref.saved===actual.saved&&ZONES.every(z=>ref.damage[z]===actual.damage[z])){
   for(const k of effectKeys(run)){
    const row=assess(run,k,lookupOutcome);
    if(row)map.set(k,row)
   }
  }
 }
 return map
}
export function measureEffect(run:Run,key:Change){
 const map=knownEffects(run),cached=map.get(key);
 if(cached)return cached;
 const answer=assess(run,key,i=>final(simulate(i)));
 if(answer)map.set(key,answer);
 return answer
}

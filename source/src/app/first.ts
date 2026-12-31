import {BASELINE,LAST_TICK, type Frame,type Inputs,type Run,type Zone} from '../contracts';
import {simulate} from '../sim';
import type {DecisionKey} from '../engineering/lab';
import {comparisonTolerance} from '../engineering/compare';
import type {Experiment} from './experiment';

/** The first reported frame is a numerical threshold, not a photograph.
 * Keep this in lockstep with the tolerance in compareRuns. */
export const tolerance=comparisonTolerance;
export function sample(f:Frame,metric:string):number{
 const [group,z,field]=metric.split('.');
 if(group==='zones'){
  const zone=f.zones[z as Zone];
  if(field==='damage')return ['intact','repairable','lost'].indexOf(zone.damage);
  if(field==='smoke'||field==='heat'||field==='dose')return zone[field]
 }
 if(group==='balance'&&(z==='inside'||z==='emitted'||z==='removed'))return f.balance[z];
 if(group==='closure'||group==='gapM'||group==='openM2'||group==='jammed'||group==='contained')return Number(f[group]);
 throw Error('Unexpected reading '+metric)
}
const keys:DecisionKey[]=['work','care','fabric','drape','seating','aisles','store','water','attic'];
const cache=new WeakMap<Run,{metric:string,tick:number,keys:DecisionKey[]}>();
/** Test each actual choice on the reported measurement at this instant.
 * This does not predict eventual loss or claim to isolate coincident causes. */
export function contributors(run:Run,metric:string,tick:number){
 const memo=cache.get(run);
 if(memo?.metric===metric&&memo.tick===tick)return memo.keys;
 const value=sample(run.at(tick),metric);
 const result=keys.filter(k=>{
  if(run.input[k]===BASELINE[k])return false;
  const input:Inputs={...run.input,[k]:BASELINE[k]};
  const control=simulate(input);
  return Math.abs(sample(control.at(tick),metric)-value)>tolerance
 });
 cache.set(run,{metric,tick,keys:result});
 return result
}
export function plotFirst(p:Experiment){
 const f=p.stats.firstPhysicalDivergence;
 if(!f)return null;
 const {metric,tick}=f;
 const at=(n:number)=>{
  const a=sample(p.base.at(n),metric),b=sample(p.choice.at(n),metric);
  return {tick:n,base:a,revision:b,difference:b-a}
 };
 const from=Math.max(0,tick-8),until=Math.min(LAST_TICK,tick+5);
 const points=Array.from({length:until-from+1},(_,index)=>at(index+from));
 return {metric,tick,points,from,until,keys:contributors(p.choice,metric,tick),at}
}
export function differentMoment(p:Experiment){
 const first=p.stats.firstMaterialConsequence;
 if(!first)return null;
 const [scope,detail]=first.metric.split('.');
 if(scope!=='event')return null;
 const [kind,where]=detail.split(':');
 const find=(r:Run)=>r.events.find(e=>e.kind===kind&&e.zone===where)?.tick??null;
 return {kind,zone:where as Zone,base:find(p.base),revision:find(p.choice),tick:first.tick}
}

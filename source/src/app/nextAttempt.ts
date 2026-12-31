import {type Run,type Inputs} from '../contracts';
import {sameOpeningPlan} from './premiere';
import type {Game,Station} from './session';
import {createRevisionSearch,type RevisionKey,type RevisionResult,type RevisionStepReason} from '../revisions';

export type HintGoal='deadline'|'return';
export type Clue=Readonly<{group:RevisionKey;reason:RevisionStepReason;count:number;goal:HintGoal}>;
export const stationFor:Record<RevisionKey,Station>={
 work:'joint',care:'service',fabric:'service',attic:'attic',water:'water',store:'store'
};

function modern(i:Readonly<Inputs>){
 return i.period==='1873'&&!i.legacyRoof&&!i.seating&&!i.drape&&!i.aisles
}
/** An open receipt never counts as a win. Read the fresh run and the
 * commission of the current game. Custom experiments have no deadline. */
export function hintGoal(g:Game):HintGoal|null{
 if(!g.unlocked||g.mode!=='pair'||g.overlay!=='finish'||!g.pair.finished||!g.pair.result)return null;
 const r=g.pair.choice;
 if(!modern(r.input))return null;
 if(g.premiere&&sameOpeningPlan(r.input)){
  return r.saved&&r.estimate.delayDays===0?null:'deadline'
 }
 return r.saved?null:'return'
}

/** Keep only a direction. Neither the winning plan nor a command that
 * applies a decision is returned to the presenter. */
export function firstClue(answer:RevisionResult,goal:HintGoal):Clue|null{
 const first=answer.path[0];
 if(answer.status!=='found'||!first||!answer.done)return null;
 if(goal==='deadline'&&answer.daysAfter!==0)return null;
 return {group:first.key,reason:first.reason,count:answer.path.length,goal}
}

// Cache a tiny public clue per live run. Nothing persisted into a save
// file, the estimate or a second attempt. No background search at all
// until the player asks for one.
const found=new WeakMap<Run,Clue>();
export function findClue(run:Run,goal:HintGoal,deliver:(value:Clue|null)=>void){
 const memo=found.get(run);
 if(memo?.goal===goal){deliver(memo);return ()=>{}}
 const search=createRevisionSearch(run.input,{onTime:goal==='deadline'});
 let active=true,raf=0;
 const progress=()=>{
  if(!active)return;
  if(!search.step(1)){raf=requestAnimationFrame(progress);return}
  active=false;
  const clue=firstClue(search.result(),goal);
  if(clue)found.set(run,clue);
  deliver(clue)
 };
 raf=requestAnimationFrame(progress);
 return ()=>{
  if(!active)return;
  active=false;cancelAnimationFrame(raf);search.cancel()
 }
}

import {BASELINE,LAST_TICK,ZONES,type Run,type Inputs} from '../contracts';
import {COINS} from '../app/experiment';
import {simulate} from '../sim';
import {explainDecisions,robustness,type DecisionKey} from '../engineering/lab';
import {evaluatePrediction} from '../engineering/prediction';
import {instrument} from '../engineering/instrument';
import type {MatrixLayout} from '../engineering/matrix';

export function reverted(input:Inputs,key:DecisionKey):Inputs {
  return {...input,[key]:BASELINE[key]};
}

export function summarize(run:Run){
  const last=run.at(LAST_TICK),sensor=instrument(run,LAST_TICK);
  let since:number|null=null;
  if(last.contained){
    since=LAST_TICK;
    while(since>0&&run.at(since-1).contained)since--;
  }
  return {
    cost:run.estimate.cost,remaining:COINS-run.estimate.cost,days:run.estimate.delayDays,
    built:run.estimate.builtFit,fit:run.estimate.finalFit,
    mark:run.markTick,smoke:run.smokeTick,first:evaluatePrediction(run).outcome,
    jam:last.jammed,gap:last.gapM,breach:sensor.breach,open:sensor.effectiveM2,
    fire:sensor.fire,since,saved:run.saved,
    containedOnce:run.events.some(e=>e.kind==='contain'),
    zones:last.zones,lost:ZONES.filter(z=>last.zones[z].damage==='lost')
  };
}
export type Summary=ReturnType<typeof summarize>;

function compute(run:Run){
  const report=explainDecisions(run),rob=robustness(run);
  const mine=summarize(run);
  // One independent control per changed key. No Run, frame series or
  // telemetry is stored in the results, only terminal figures.
  const checks=report.changes.map(change=>{
    const control=summarize(simulate(reverted(run.input,change.key)));
    const preserved=control.lost.filter(z=>!mine.lost.includes(z));
    const sacrificed=mine.lost.filter(z=>!control.lost.includes(z));
    return {change,control,preserved,sacrificed};
  });
  // P4 paints high fit at the top and narrow openings at the left.
  const cells=[...rob.rows].sort((a,b)=>b.fit-a.fit||a.width-b.width);
  const columns=new Set(cells.map(c=>c.width)).size;
  const nominal=cells.findIndex(c=>Math.abs(c.fit-run.input.initialFit)<1e-7&&c.width===run.input.portalWidth);
  return {mine,report,checks,cells,columns,nominal:Math.max(0,nominal),wins:rob.saved,
    selected:new Map<number,Summary>()};
}

const cache=new WeakMap<Run,ReturnType<typeof compute>>();
export function inspect(run:Run){
  let file=cache.get(run);
  if(!file){file=compute(run);cache.set(run,file)}
  return file;
}
export type Check=ReturnType<typeof inspect>['checks'][number];

// P4 rounds doses to six decimals. Recheck only the requested cell for the
// exact damage classes, containment interval and effective opening in m².
export function assumption(run:Run,index:number){
  const {cells,selected,mine}=inspect(run);
  const row=cells[index];
  if(!row)throw new RangeError('Unknown matrix cell');
  let result=selected.get(index);
  if(!result){
    result=row.fit===run.input.initialFit&&row.width===run.input.portalWidth?mine:
      summarize(simulate({...run.input,initialFit:row.fit,portalWidth:row.width}));
    selected.set(index,result);
  }
  return result;
}

export function hit(layout:MatrixLayout,x:number,y:number):number|null{
  const dx=x-layout.gridX,dy=y-layout.gridY;
  if(!(dx>=0&&dx<layout.gridW&&dy>=0&&dy<layout.gridH))return null;
  return Math.floor(dy/layout.cellH)*layout.colCount+Math.floor(dx/layout.cellW);
}


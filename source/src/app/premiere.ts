import {NIGHT, equipment, type Inputs, type Run, type Estimate} from '../contracts';
import {COINS} from './experiment';

/** The competition study uses the same simulation as an ordinary run. A receipt
 * supplies choices only. Neither a win nor a timestamp comes from the viewer. */
export function sameOpeningPlan(i:Readonly<Inputs>){
 return i.period===NIGHT.period&&i.seed===NIGHT.seed&&i.portalWidth===NIGHT.portalWidth&&
   i.initialFit===NIGHT.initialFit&&!i.drape&&!i.aisles&&!i.seating
}
export function restoreOpeningPlan(i:Readonly<Inputs>):Inputs{
 const {care,work,fabric}=i;
 return {...NIGHT,...equipment(i),work,care,fabric}
}
export function openingCondition(i:Readonly<Inputs>,bill:Readonly<Estimate>){
 if(!sameOpeningPlan(i))return 'custom';
 if(bill.cost>COINS)return 'over';
 if(bill.delayDays!==0)return 'late';
 return 'on-time'
}
export function openingResult(r:Pick<Run,'input'|'estimate'|'saved'>){
 const status=openingCondition(r.input,r.estimate);
 return {status,reopen:r.saved,won:status==='on-time'&&r.saved}
}

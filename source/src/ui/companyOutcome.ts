import {LAST_TICK,type Run} from '../contracts';
import {COINS,dateOf} from '../app/experiment';
import {instrument} from '../engineering/instrument';
import {CONTAIN_SUSTAIN_SECONDS} from '../sim/constants';
import {returnState} from '../app/returnState';

// Comparison labels refresh on the timeline. Only the opening day changes
// with the estimate, and the year already appears on the ticket.
const calendar=new Map<number,string>();
function openingDay(n:number){
 let day=calendar.get(n);
 if(!day){
  day=dateOf(n,'en').split(/\s\d{4}/,1)[0];
  calendar.set(n,day)
 }
 return day
}
export function missedOpening(r:Run){
 const n=r.estimate.delayDays;
 if(!n)return '';
 const due=openingDay(0),late=openingDay(n);
 return 'The theatre would miss the '+due+' premiere and open on '+late+', '+n+' days late.'
}
export function planDates(r:Run,compareDates:boolean){
 const n=r.estimate.delayDays;
 if(!compareDates&&!n)return '';
 return ' · '+openingDay(n)+(n?(' ('+n+' days late)'):' · on time')
}

/** The local meter can say “Repairable” while the company is still locked out.
 * The short line belongs to this design, independently of the selected room. */
export function reasonForReturn(r:Run){
 switch(returnState(r)){
  case 'return':return 'Fire contained';
  case 'stage':return 'Stage lost';
  case 'hall':return 'Hall lost';
  case 'roof':return 'Roof lost';
  case 'breach':return 'Fire curtain burned through';
  case 'fire':return 'Fire still too strong';
  case 'hotHall':return 'Hall still too hot';
  case 'hotRoof':return 'Roof still too hot';
  case 'waiting':return 'Containment unconfirmed'
 }
}
/** The verdict “smoulder” groups several different containment failures.
 * Keep the hole in the cloth distinct from a gap beneath the beam. */
export function containmentDetail(r:Run){
 const why=returnState(r);
 if(why==='breach'){
  const atFloor=r.at(LAST_TICK).gapM===0;
  const percent=100*instrument(r,LAST_TICK).breach;
  const amount=percent<.05?'less than 0.1%':percent.toFixed(1)+'%';
  const position=atFloor?'The beam reached the floor, but ':'';
  return position+amount+' of the cloth burned through. The fire wasn’t contained. The company can’t return yet.'
 }
 if(why==='waiting')return 'The fire must stay contained for '+CONTAIN_SUSTAIN_SECONDS+' seconds before the company can return. The trial ended too soon.';
 return 'The building can be repaired. The company cannot return until the fire is contained.'
}
export function companyOutcome(a:Run,b:Run){
 const x=a.saved,y=b.saved,delay=b.estimate.delayDays-a.estimate.delayDays;
 const over=a.estimate.cost>COINS;
 if(!x&&!y){
  const left=returnState(a)==='breach',right=returnState(b)==='breach';
  if(left&&right)return 'Both theatres can be repaired, but both fire curtains burned through. The company can’t return yet.';
  if(left||right)return 'The theatre on the '+(left?'left':'right')+' can be repaired, but its fire curtain failed. Neither design lets the company return yet.';
  if(a.at(LAST_TICK).zones.stage.damage==='lost'&&b.at(LAST_TICK).zones.stage.damage==='lost')
   return 'Both designs lose the stage. The company has nowhere to perform.';
  return 'The company cannot return to either theatre yet. Compare what stopped it on each side.'
 }
 const result=x&&y?'Both designs let the company return after repairs.':
  y?'Only the design on the right lets the company return after repairs.':
    'Only the design on the left lets the company return after repairs.';
 if(over&&b.estimate.delayDays&&a.estimate.delayDays===b.estimate.delayDays)
  return result+' Both miss opening night. The left plan is over budget.';
 if(over)return result+' The design on the left exceeds the budget.';
 if(delay&&a.estimate.cost===b.estimate.cost){
  const side=delay>0?'right':'left',days=Math.abs(delay);
  return result+(' For the same price, opening night on the '+side+' is '+days+' days later.')
 }
 if(b.estimate.delayDays&&a.estimate.delayDays===b.estimate.delayDays)
  return result+' Both plans miss opening night.';
 return result
}

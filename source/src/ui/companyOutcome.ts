import {LAST_TICK,type Run} from '../contracts';
import {COINS,dateOf} from '../app/experiment';
import {instrument} from '../engineering/instrument';
import {CONTAIN_SUSTAIN_SECONDS} from '../sim/constants';
import {returnState} from '../app/returnState';
import {l} from './print';

// Comparison labels refresh on the timeline. Only the opening day changes
// with the estimate, and the year already appears on the ticket.
const calendar=new Map<number,[string,string]>();
function openingDay(n:number){
 let pair=calendar.get(n);
 if(!pair){
  const day=(lang:'ru'|'en')=>dateOf(n,lang).split(/\s\d{4}/,1)[0];
  calendar.set(n,pair=[day('ru'),day('en')])
 }
 return l(...pair)
}
export function missedOpening(r:Run){
 const n=r.estimate.delayDays;
 if(!n)return '';
 const due=openingDay(0),late=openingDay(n);
 return l('Премьера '+due+' не состоялась бы. Новая дата — '+late+' (+'+n+' дн.).',
  'The theatre would miss the '+due+' premiere and open on '+late+', '+n+' days late.')
}
export function planDates(r:Run,compareDates:boolean){
 const n=r.estimate.delayDays;
 if(!compareDates&&!n)return '';
 return ' · '+openingDay(n)+(n?l(' (+'+n+' дн.)',' ('+n+' days late)'):l(' · в срок',' · on time'))
}

/** The local meter can say “Repairable” while the company is still locked out.
 * The short line belongs to this design, independently of the selected room. */
export function reasonForReturn(r:Run){
 switch(returnState(r)){
  case 'return':return l('Пожар локализован','Fire contained');
  case 'stage':return l('Сцена утрачена','Stage lost');
  case 'hall':return l('Зал утрачен','Hall lost');
  case 'roof':return l('Крыша утрачена','Roof lost');
  case 'breach':return l('Противопожарный занавес прогорел','Fire curtain burned through');
  case 'fire':return l('Огонь ещё силён','Fire still too strong');
  case 'hotHall':return l('В зале слишком жарко','Hall still too hot');
  case 'hotRoof':return l('Крыша перегрета','Roof still too hot');
  case 'waiting':return l('Локализация ещё не подтверждена','Containment unconfirmed')
 }
}
/** The verdict “smoulder” groups several different containment failures.
 * Keep the hole in the cloth distinct from a gap beneath the beam. */
export function containmentDetail(r:Run){
 const why=returnState(r);
 if(why==='breach'){
  const atFloor=r.at(LAST_TICK).gapM===0;
  const percent=100*instrument(r,LAST_TICK).breach;
  const amount=percent<.05?l('менее 0,1%','less than 0.1%'):percent.toFixed(1).replace('.',l(',','.'))+'%';
  const position=atFloor?l('Брус дошёл до пола, но прогорело ','The beam reached the floor, but '):l('Прогорело ','');
  return position+amount+l(' полотна. Пожар не локализован. Труппа пока не вернётся.',
    ' of the cloth burned through. The fire wasn’t contained. The company can’t return yet.')
 }
 if(why==='waiting')return l('Для возвращения труппы огонь нужно сдерживать '+CONTAIN_SUSTAIN_SECONDS+' с подряд. В конце опыта этого времени не хватило.',
   'The fire must stay contained for '+CONTAIN_SUSTAIN_SECONDS+' seconds before the company can return. The trial ended too soon.');
 return l('Театр можно отремонтировать. Пока пожар не локализован, труппа не вернётся.',
  'The building can be repaired. The company cannot return until the fire is contained.')
}
export function companyOutcome(a:Run,b:Run){
 const x=a.saved,y=b.saved,delay=b.estimate.delayDays-a.estimate.delayDays;
 const over=a.estimate.cost>COINS;
 if(!x&&!y){
  const left=returnState(a)==='breach',right=returnState(b)==='breach';
  if(left&&right)return l('Оба здания можно отремонтировать, но оба занавеса прогорели. Труппа пока не вернётся.',
   'Both theatres can be repaired, but both fire curtains burned through. The company can’t return yet.');
  if(left||right)return l((left?'Слева':'Справа')+' здание можно отремонтировать, но занавес прогорел. Труппа пока не вернётся ни в один театр.',
   'The theatre on the '+(left?'left':'right')+' can be repaired, but its fire curtain failed. Neither design lets the company return yet.');
  if(a.at(LAST_TICK).zones.stage.damage==='lost'&&b.at(LAST_TICK).zones.stage.damage==='lost')
   return l('В обоих проектах сцена потеряна. Труппе негде играть.','Both designs lose the stage. The company has nowhere to perform.');
  return l('Труппа пока не может вернуться ни в один театр. Сравните, что помешало в каждом проекте.',
   'The company cannot return to either theatre yet. Compare what stopped it on each side.')
 }
 const result=x&&y?l('В обоих проектах труппа сможет вернуться после ремонта.','Both designs let the company return after repairs.'):
  y?l('Только справа труппа сможет вернуться после ремонта.','Only the design on the right lets the company return after repairs.'):
    l('Только слева труппа сможет вернуться после ремонта.','Only the design on the left lets the company return after repairs.');
 if(over&&b.estimate.delayDays&&a.estimate.delayDays===b.estimate.delayDays)
  return result+l(' Обе премьеры отложены, слева превышен бюджет.',' Both miss opening night. The left plan is over budget.');
 if(over)return result+l(' Смета слева превышает бюджет.',' The design on the left exceeds the budget.');
 if(delay&&a.estimate.cost===b.estimate.cost){
  const side=delay>0?l('справа','right'):l('слева','left'),days=Math.abs(delay);
  return result+l(' При той же цене премьера '+side+' на '+days+' дн. позже.',' For the same price, opening night on the '+side+' is '+days+' days later.')
 }
 if(b.estimate.delayDays&&a.estimate.delayDays===b.estimate.delayDays)
  return result+l(' Обе премьеры отложены.',' Both plans miss opening night.');
 return result
}

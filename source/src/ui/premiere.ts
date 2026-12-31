import type {Game} from '../app/session';
import {COINS,dateOf} from '../app/experiment';
import {openingCondition,openingResult} from '../app/premiere';
import {btn,icon,cap} from './print';

export function openingLine(t:number){
 if(t<2.8)return 'Paris · The night of the fire, 1873';
 if(t<8)return '52 years earlier. The theatre is still going up.';
 if(t<39)return 'I was the carpenter who marked this rail.';
 if(t<55.36)return 'On opening night, I sat in the audience.';
 if(t<62.7)return 'Years later, I passed the staff to my son.';
 // The son's knock has a moment to itself before the fire.
 if(t<98)return '';
 if(t<143)return 'In 1873, the theatre burned down.';
 return ''
}
export function openingQuestion(challenge=true){
 const title=challenge?'Can you save the theatre and open on time?':
  'Could we have saved the theatre?';
 const legend=challenge?('Opening 16 August 1821 &nbsp; / &nbsp; '+COINS+' coins'):
  'III &nbsp; / &nbsp; The third knock';
 const task=challenge?'Change the plans. Test them in the fire of 1873.':
  ('Go back to the 1821 plans. Spend up to '+COINS+' coins and compare two outcomes of the 1873 fire.');
 return '<div class="last-question" role="group" aria-labelledby="rescue-question" aria-describedby="rescue-aim">'+
 '<span>'+legend+'</span><h1 id="rescue-question">'+title+'</h1><p id="rescue-aim">'+task+'</p>'+
 '<div>'+btn('act','Change the plans'+icon('arr'),'action to-night')+
 btn('survey',icon('step')+'Walk through the ruins','tool survey-start')+
 btn('keep','Let history stand','tool')+'</div></div>'
}
export function openingPrompt(g:Game,preview=false){
 const p=g.pair,e=p.estimate,s=openingCondition(p.input,e);
 if(s==='custom')return {title:'Free experiment',body:'The challenge uses the original drawing.',action:btn('originalPlan','Restore drawing','tool recent')};
 if(s==='over')return {title:'Over budget',body:'Reduce spending to '+COINS+' coins.',action:''};
 if(s==='late')return {title:'Opening delayed',body:'A '+e.delayDays+'-day delay misses the deadline. You can still test the fire.',action:''};
 return {title:'Bring the company back',body:preview?
   'Open on 16 August. Contain the fire and keep the stage, hall and roof repairable.':
   'Open on 16 August 1821. Contain the fire in 1873.',action:''}
}
export function openingTicket(g:Game){
 const r=g.pair.choice,{status,won,reopen}=openingResult(r);
 const free=status==='custom'||status==='over';
 const title=free?'Free experiment':won?'Both goals met':'Opening and return';
 const left=status==='late'?(r.estimate.delayDays+' days late'):dateOf(r.estimate.delayDays,g.prefs.lang);
 const right=reopen?'After repairs':'Not yet possible';
 const check=(k:string,v:string,pass:boolean)=>'<div data-pass="'+pass+'"><small>'+k+'</small><strong><i aria-hidden="true">'+(pass?'✓':'×')+'</i>'+v+'</strong></div>';
 return cap(title+' &nbsp; · &nbsp; '+r.estimate.cost+' / '+COINS+' coins')+
 '<div class="opening-ticket" data-goal="'+(free?'free':won?'won':'missed')+'">'+
 check('1821 · Open on time',left,r.estimate.delayDays===0)+
 check('1873 · Can they return?',right,reopen)+'</div>'
}

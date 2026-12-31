import type {Game} from '../app/session';
import {COINS,dateOf} from '../app/experiment';
import {openingCondition,openingResult} from '../app/premiere';
import {l,btn,icon,cap} from './print';

export function openingLine(t:number){
 if(t<2.8)return l('Париж · Ночь пожара, 1873','Paris · The night of the fire, 1873');
 if(t<8)return l('На 52 года назад. Мы ещё строим театр.','52 years earlier. The theatre is still going up.');
 if(t<39)return l('Я плотник. На поручне я оставил зарубку.','I was the carpenter who marked this rail.');
 if(t<55.36)return l('А в день премьеры сел в зал.','On opening night, I sat in the audience.');
 if(t<62.7)return l('Спустя годы я передал жезл сыну.','Years later, I passed the staff to my son.');
 // The son's knock has a moment to itself before the fire.
 if(t<98)return '';
 if(t<143)return l('В 1873 году театр сгорел.','In 1873, the theatre burned down.');
 return ''
}
export function openingQuestion(challenge=true){
 const title=challenge?l('Спасёте театр и откроетесь в срок?','Can you save the theatre and open on time?'):
  l('А если бы театр удалось спасти?','Could we have saved the theatre?');
 const legend=challenge?l('Премьера 16 августа 1821 &nbsp; / &nbsp; '+COINS+' монет','Opening 16 August 1821 &nbsp; / &nbsp; '+COINS+' coins'):
  l('III &nbsp; / &nbsp; Третий удар','III &nbsp; / &nbsp; The third knock');
 const task=challenge?l('Измените проект. Испытайте его пожаром 1873 года.','Change the plans. Test them in the fire of 1873.'):
  l('Вернитесь к чертежу 1821 года. Потратьте до '+COINS+' монет и сравните два исхода пожара 1873 года.','Go back to the 1821 plans. Spend up to '+COINS+' coins and compare two outcomes of the 1873 fire.');
 return '<div class="last-question" role="group" aria-labelledby="rescue-question" aria-describedby="rescue-aim">'+
 '<span>'+legend+'</span><h1 id="rescue-question">'+title+'</h1><p id="rescue-aim">'+task+'</p>'+
 '<div>'+btn('act',l('Изменить проект','Change the plans')+icon('arr'),'action to-night')+
 btn('survey',icon('step')+l('Пройти по руинам','Walk through the ruins'),'tool survey-start')+
 btn('keep',l('Оставить всё как было','Let history stand'),'tool')+'</div></div>'
}
export function openingPrompt(g:Game,preview=false){
 const p=g.pair,e=p.estimate,s=openingCondition(p.input,e);
 if(s==='custom')return {title:l('Свободный опыт','Free experiment'),body:l('Для испытания нужен исходный чертёж.','The challenge uses the original drawing.'),action:btn('originalPlan',l('Вернуть чертёж','Restore drawing'),'tool recent')};
 if(s==='over')return {title:l('Не хватает монет','Over budget'),body:l('Сократите смету до '+COINS+' монет.','Reduce spending to '+COINS+' coins.'),action:''};
 if(s==='late')return {title:l('Премьера отложена','Opening delayed'),body:l('Перенос на '+e.delayDays+' дн. Можно проверить пожар, но срок уже сорван.','A '+e.delayDays+'-day delay misses the deadline. You can still test the fire.'),action:''};
 return {title:l('Верните труппу на сцену','Bring the company back'),body:preview?
   l('Открытие 16 августа. Локализуйте огонь и сохраните сцену, зал и крышу хотя бы для ремонта.','Open on 16 August. Contain the fire and keep the stage, hall and roof repairable.'):
   l('Откройтесь 16 августа 1821 года. Сдержите огонь в 1873-м.','Open on 16 August 1821. Contain the fire in 1873.'),action:''}
}
export function openingTicket(g:Game){
 const r=g.pair.choice,{status,won,reopen}=openingResult(r);
 const free=status==='custom'||status==='over';
 const title=free?l('Свободный опыт','Free experiment'):won?l('Обе цели достигнуты','Both goals met'):l('Премьера и возвращение','Opening and return');
 const left=status==='late'?l('Перенос на '+r.estimate.delayDays+' дн.',r.estimate.delayDays+' days late'):dateOf(r.estimate.delayDays,g.prefs.lang);
 const right=reopen?l('После ремонта','After repairs'):l('Пока невозможно','Not yet possible');
 const check=(k:string,v:string,pass:boolean)=>'<div data-pass="'+pass+'"><small>'+k+'</small><strong><i aria-hidden="true">'+(pass?'✓':'×')+'</i>'+v+'</strong></div>';
 return cap(title+' &nbsp; · &nbsp; '+r.estimate.cost+' / '+COINS+l(' монет',' coins'))+
 '<div class="opening-ticket" data-goal="'+(free?'free':won?'won':'missed')+'">'+
 check(l('Открытие в 1821','1821 · Open on time'),left,r.estimate.delayDays===0)+
 check(l('Возвращение после пожара','1873 · Can they return?'),right,reopen)+'</div>'
}

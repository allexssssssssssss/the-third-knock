import {reserveMark} from '../firePost';
import {FPS,LAST_TICK,type Run,type Zone} from '../contracts';
import type {OneChange,Change} from '../app/oneChange';
import {COINS} from '../app/experiment';
import {btn,icon,l} from './print';
import {measureName} from './roomLabels';
import {job,cloth,upkeep,labelZone} from './pair';
import {markLabel,updateSheet} from './trussPlate';
import {instrument} from '../engineering/instrument';
import {companyOutcome,planDates,reasonForReturn} from './companyOutcome';

const time=(t:number)=>(t/FPS).toFixed(2).replace('.',l(',','.'))+l(' с',' s');
const goals=(key:Change)=>({
 store:l('Запас декораций','Spare scenery'),water:l('Тушение','Firefighting'),attic:l('Чердак','Loft'),
 work:l('Направляющие','Curtain guides'),fabric:l('Полотно','Curtain fabric'),care:l('Уход','Upkeep')
})[key];
const label=(k:Change,r:Run)=>k==='work'?job(r.input.work):k==='fabric'?cloth(r.input.fabric):k==='care'?upkeep(r.input.care):measureName(k,!!r.input[k],l);
const money=(r:Run)=>l('смета ','bill ')+r.estimate.cost+l(' мон.',' coins')+(r.estimate.cost>COINS?l(' · сверх сметы',' · over budget'):'');
export function comparisonPage(d:OneChange){
 const views=([['detail',l('Вблизи','Detail')],['wings',l('Закулисье','Backstage')],['house',l('Зал','Hall')],['roofs',l('Крыши','Roofs')]] as const).map(([k,s])=>btn('proofView:'+k,s,'','data-look="'+k+'"')).join('');
 const title=l('Меняется одно решение','Only one choice changes');
 const pair=(name:string,tag:string)=>'<div class="oc-side"><small>'+name+'</small><strong id="oc-choice-'+tag+'"></strong><span id="oc-read-'+tag+'"></span><b class="oc-why" id="oc-why-'+tag+'" hidden></b></div>';
 return '<section class="one-change" aria-label="'+title+'">'+
  '<div class="oc-top">'+btn('close',icon('back')+l('Итог','Result'),'oc-return')+
  '<label><span>'+title+'</span><select id="oc-item" aria-label="'+title+'">'+
  d.options.map(k=>'<option value="'+k+'"'+(k===d.selected.key?' selected':'')+'>'+goals(k)+'</option>').join('')+'</select></label>'+
  btn('lab',icon('rule')+l('Все расчёты','All figures'),'oc-figures')+'</div>'+
  '<div class="oc-labels">'+pair(l('Другой вариант','One change'),'a')+pair(l('Ваш проект','Your design'),'b')+'</div>'+
  '<div class="oc-slide"><div class="oc-blade"><div>'+icon('slip')+'</div></div>'+
  '<input id="oc-split" type="range" min="0" max="1000" step="1" value="500" aria-label="'+l('Сдвинуть границу проектов','Move comparison divider')+'"></div>'+
  '<div class="oc-plate" hidden></div>'+
  '<div class="oc-foot"><p class="oc-tell"></p><div class="oc-controls">'+
  '<div class="oc-switch">'+btn('proofTo:start',l('Решение','Decision'))+btn('proofTo:cue','', 'oc-jump')+btn('proofTo:end',l('Исход','Outcome'))+'</div>'+
  '<div class="oc-switch oc-views">'+views+btn('proofSheet',l('Разрез','Cutaway'),'oc-study','aria-pressed="false"')+'</div></div>'+
  '<div class="oc-track">'+btn('proofPlay',icon('play'),'mini oc-play')+
  '<small>'+l('Модель','Model')+'</small><output id="oc-time"></output><input type="range" id="oc-tick" min="0" max="'+LAST_TICK+'" step="1" value="'+d.tick+'" aria-label="'+l('Ход опыта','Trial time')+'"></div></div></section>'
}
function status(r:Run,t:number,z:Zone){
 const f=r.at(t).zones[z].damage;
 if(f==='repairable')return l('Нужен ремонт','Repairable');
 if(z==='hall')return f==='lost'?l('Утрачен','Lost'):l('Цел','Intact');
 return f==='lost'?l('Утрачена','Lost'):l('Цела','Intact')
}
function describe(d:OneChange){
 const {cue,control:a,key:k}=d.selected,b=d.trial;
 if(d.tick===LAST_TICK)return companyOutcome(a,b);
 if(d.view==='detail'){
  if(cue.kind==='same')return l('Этот выбор изменил смету. Ход пожара в обоих опытах совпадает.','The bill changed. The fire follows the same course in both trials.');
  if(d.tick===d.selected.observation.tick&&d.selected.observation.kind==='difference'){
   if(k==='fabric')return l('Здесь лучше всего виден прогар. Сравните, какая доля противопожарного занавеса сгорела.',
    'This is where the two fire curtains differ most. Compare how much of each has burned through.');
   if(k==='attic')return l('Здесь разница в нагреве крыши самая большая. Справа чердак разделяет каменная стена.',
    'The difference in roof heat peaks here. A masonry wall divides the loft on the right.');
   if(k==='care'||k==='work')return l('Сравните зазор под занавесом. Здесь разница самая большая.',
    'Compare the gaps below the fire curtain. The difference is greatest here.')
  }
  return k==='store'?l('Запасные декорации убрали. На сцене осталось меньше горючего.','Moving the spare sets leaves less fuel on stage.'):
   k==='water'?l('Справа у той же команды есть насос. Следите, как убывает вода в баке.','On the right, the same crew has a pump. Watch the water level in the tank.'):
   k==='attic'?l('Справа каменная стена разделяет чердак. Сравните нагрев кровли.','A masonry wall divides the loft on the right. Compare the heat at the roof.'):
   k==='work'?l('Слева мастер оставил стык как есть. Сравните зазор под опускающимся занавесом.','On the left the carpenter left the joint unfinished. Compare the gap under the falling curtain.'):
   k==='care'?l('Прошло 52 года. Слева направляющую только осматривали. Сравните зазор.','52 years have passed. The guide on the left was only inspected. Compare the gap.'):
   l('Слева ткань не обработана. Следите за прогаром противопожарного занавеса.','The cloth on the left is untreated. Watch for burn-through in the fire curtain.')
 }
 if(d.view==='wings'&&d.selected.fire?.tick===d.tick){
  const right=instrument(b,d.tick).fire<instrument(a,d.tick).fire;
  return right?l('Здесь разница в силе огня самая большая. Справа огонь слабее. Сравните зал.','The difference in fire intensity peaks here. The fire is weaker on the right. Compare the hall.'):
   l('Здесь разница в силе огня самая большая. Слева огонь слабее. Сравните зал.','The difference in fire intensity peaks here. The fire is weaker on the left. Compare the hall.')
 }
 const z=d.zone;
 const {a:x,b:y}=d.selected.losses[z];
 if(x!==y){
  const before=x===null?false:y===null||x<y;
  const early=before?x!:y!,late=before?y:x;
  const subject=labelZone(z).toLowerCase();
  if(late!==null){
   const side=before?l('справа','right'):l('слева','left');
   return l('В обоих вариантах '+subject+' потерян'+(z==='hall'?'':'а')+'. На '+time(late-early)+' дольше держится '+side+'.',
    'Both designs lose the '+subject+'. It lasts '+time(late-early)+' longer on the '+side+'.')
  }
  const side=before?l('Слева','On the left'):l('Справа','On the right');
  const other=before?l('Справа','On the right'):l('Слева','On the left');
  const intact=(before?b:a).at(LAST_TICK).zones[z].damage==='intact';
  const part=z==='hall'?'зал':z==='stage'?'сцену':'крышу';
  return l(side+' '+subject+' потерян'+(z==='hall'?'':'а')+' на отметке '+time(early)+'. '+other+(intact?' повреждений нет.':' '+part+' можно восстановить.'),
   side+', the '+subject+' is lost at '+time(early)+'. '+other+(intact?', it survives intact.':', the '+subject+' can be repaired.'))
 }
 if(d.view==='wings'&&x!==null&&x===y)return l('В обоих проектах сцена потеряна на отметке ','Both designs lose the stage at ')+time(x)+l('. Сравните зал и крышу.','. Compare the hall and roof.');
 if(cue.kind==='contain')return l('К концу опыта только один вариант локализует пожар.','Only one design contains the fire by the end of the trial.');
 if(cue.kind==='same')return l('По измеряемым параметрам ход пожара совпадает.','The measured fire behaviour is the same.');
 if(d.view==='roofs'&&x===null&&a.at(LAST_TICK).zones.roof.damage===b.at(LAST_TICK).zones.roof.damage)return l('В обоих проектах крыша выдержит. Сравните повреждения внутри театра.','The roof holds in both designs. Compare the damage inside the theatre.');
 return l('Один очаг и одно время. Двигайте границу, чтобы сравнить проекты.','Same ignition, same moment. Drag the divider to compare the two designs.')
}
function reading(d:OneChange,b:boolean){
 const {control,key,traces,cue}=d.selected,t=d.tick,r=b?d.trial:control,frame=r.at(t);
 const pct=(v:number)=>Math.round(v*100)+'%';
 if(d.view==='detail'){
  if(traces){
   const v=traces.at(t)[b?'withWork':'withoutWork'];
   if(key==='attic')return l('Нагрев кровли ','Roof heat ')+pct(v.roofHeat);
   if(key==='water')return (b?l('Вода ','Water ')+reserveMark(v.reserve):l('Без насоса','No pump'))+l(' · Огонь ',' · Fire ')+pct(v.fire);
   return l('Горючее ','Fuel ')+pct(v.fuel)+l(' · Огонь ',' · Fire ')+pct(v.fire)
  }
  if(key==='fabric')return l('Прогар ','Burn-through ')+pct(instrument(r,t).breach);
  return (frame.jammed?l('Заело · ','Stuck · '):l('Зазор ','Gap '))+frame.gapM.toFixed(2).replace('.',l(',','.'))+l(' м',' m')
 }
 if(d.view==='wings'){
  const damage=frame.zones.stage.damage;
  const stage=damage==='repairable'?l('Сцена требует ремонта','Stage needs repair'):damage==='lost'?l('Сцена утрачена','Stage lost'):l('Сцена цела','Stage intact');
  return l('Огонь ','Fire ')+pct(instrument(r,t).fire)+' · '+stage
 }
 if(cue.kind==='contain'&&d.view==='house')return frame.contained?l('Пожар локализован','Fire contained'):l('Пожар не локализован','Fire not contained');
 const z=d.zone;
 return labelZone(z)+' · '+status(r,t,z)
}
export function updateComparison(root:HTMLElement,d:OneChange){
 const current=root.querySelector<HTMLElement>('.one-change');if(!current)return;
 const {key,control}=d.selected,cue=d.jump;
 const q=<T extends HTMLElement=HTMLElement>(id:string)=>current.querySelector<T>(id)!;
 const put=(sel:string,v:string)=>{const e=q(sel);if(e.textContent!==v)e.textContent=v};
 current.style.setProperty('--split',d.fraction*100+'%');
 const bar=q<HTMLInputElement>('#oc-split'),tick=q<HTMLInputElement>('#oc-tick');
 bar.value=String(Math.round(d.fraction*1000));
 bar.setAttribute('aria-valuetext',Math.round(d.fraction*100)+l('% слева','% left'));
 tick.value=String(d.tick);tick.style.setProperty('--p',100*d.tick/LAST_TICK+'%');tick.setAttribute('aria-valuetext',time(d.tick));
 put('#oc-time',time(d.tick));
 const compareDates=control.estimate.delayDays!==d.trial.estimate.delayDays;
 const signed=(r:Run)=>label(key,r)+' · '+money(r)+planDates(r,compareDates);
 put('#oc-choice-a',signed(control));put('#oc-choice-b',signed(d.trial));
 const final=!d.sheet&&d.tick===LAST_TICK;
 for(const side of ['a','b'] as const){
  const el=q('#oc-why-'+side),r=side==='a'?control:d.trial;
  el.hidden=!final;
  if(final){el.dataset.ready=String(r.saved);put('#oc-why-'+side,reasonForReturn(r))}
 }
 const sheet=q('.oc-plate'),handle=q('.oc-slide'),toggle=q('.oc-study');
 toggle.setAttribute('aria-pressed',String(d.sheet));
 sheet.hidden=!d.sheet;handle.hidden=d.sheet;
 current.classList.toggle('with-plate',d.sheet);
 let explanation:string;
 if(d.sheet){
  explanation=updateSheet(sheet,d);
  const line=(r:Run)=>labelZone(d.part)+' · '+status(r,d.tick,d.part);
  put('#oc-read-a',line(control));put('#oc-read-b',line(d.trial));
 }else{
  if(sheet.childElementCount)sheet.replaceChildren();
  explanation=describe(d);
  put('#oc-read-a',reading(d,false));put('#oc-read-b',reading(d,true))
 }
 put('.oc-tell',explanation);
 const meter=key==='attic'?l('Нагрев','Roof heat'):key==='fabric'?l('Прогар','Burn-through'):
  key==='work'||key==='care'?l('Зазор','Gap'):l('Деталь','Detail');
 put('.oc-jump',d.sheet?markLabel(d.studyMoment):cue.kind==='same'?l('Совпадают','Same'):cue.kind==='fire'?l('Огонь · ','Fire · ')+time(cue.tick):cue.kind==='difference'?meter+' · '+time(cue.tick):l('К ','See ')+(cue.view==='wings'?l('сцене','stage'):cue.view==='roofs'?l('крыше','roof'):cue.view==='house'?l('залу','hall'):l('детали','detail'))+' · '+time(cue.tick));q<HTMLButtonElement>('.oc-jump').disabled=!d.sheet&&cue.kind==='same';
 for(const b of current.querySelectorAll<HTMLElement>('[data-look]'))b.setAttribute('aria-pressed',String(!d.sheet&&b.dataset.look===d.view));
 const play=q('.oc-play'),tag=d.running?'pause':d.tick===LAST_TICK?'replay':'play';
 if(play.dataset.tag!==tag){play.dataset.tag=tag;play.innerHTML=icon(tag);play.setAttribute('aria-label',d.running?l('Пауза','Pause'):d.tick===LAST_TICK?l('Заново','Replay'):l('Продолжить','Play'))}
}

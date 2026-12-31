import {FPS,LAST_TICK,type Protection} from '../contracts';
import {type Experiment,seen,seconds} from '../app/experiment';
import {witnessed,workAt} from '../app/sighting';
import {getRunTelemetry} from '../sim/telemetry';
import {rackPercent} from '../rackTrace/reading';
import {roomNotice} from './roomRecord';
import {btn,icon,l} from './print';

export function findingSlot(){
 return '<div class="prediction finding-now" id="bet"><div class="finding-note" role="status" aria-atomic="true"></div>'+
 btn('witness','','finding-jump','hidden')+'</div>'
}

const clock=(tick:number)=>seconds(tick,2).replace('.',l(',','.'))+l(' с',' s');
const owner=(p:Experiment)=>!p.history&&p.stats.isPhysicallyIdentical?
 l('Оба проекта','Both designs'):l('Ваш проект','Your design');

/** Compare only events the player has already seen in both runs. */
export function smokeDifference(p:Experiment){
 if(p.history||p.sighting||p.angle!=='house'||!p.answerReady||p.result?.outcome!=='smoke-first')return '';
 const a=p.base.smokeTick,b=p.choice.smokeTick;
 if(a===null||b===null||a===b||p.tick<Math.max(a,b)+3*FPS)return '';
 const ticks=Math.abs(a-b);
 const gap=seconds(ticks,ticks<FPS?2:1).replace('.',l(',','.'))+l(' с',' s');
 return '<small>'+l('Опыт · Первый дым в ложе','Trial · First smoke in the box')+'</small><span>'+
  l('У вас на ','')+'<strong>'+gap+'</strong>'+(
   b>a?l(' позже',' later with your design'):l(' раньше',' earlier with your design'))+'</span>'
}

export function findingText(p:Experiment){
 const ready=p.answerReady;
 const pick=ready?p.result!.outcome:p.guess;
 const detail=pick==='smoke-first'?l('Дым пришёл в ложу первым','Smoke reached the box first'):
  pick==='mark-first'?l('Занавес дошёл до черты первым','Curtain reached the line first'):
  pick==='tie'?l('В один такт','On the same tick'):l('Нет ни одного события','Neither event occurred');
 const prediction=pick==='mark-first'?l('Занавес дойдёт первым','Curtain first'):l('Дым придёт первым','Smoke first');
 const result=pick==='tie'||pick==='neither'?'':pick===p.guess?
  l(' · Верно',' · Correct prediction'):l(' · Не угадали',' · Prediction missed');
 const prompt=ready?owner(p)+result:l('Ваш прогноз','Your prediction')+
  (p.stats.isPhysicallyIdentical&&!p.history?l(' · Оба проекта',' · Both designs'):'');
 return '<small>'+prompt+'</small><span>'+(ready?detail:prediction)+'</span>'
}

const label=(p:Experiment,target:'box'|'guide',at:number)=>{
 const text=target==='box'?l('Увидеть дым в ложе','See the smoke in the box'):
  l('Увидеть занавес у черты','See the curtain at the chalk line');
 return text+' · '+owner(p)+' · '+clock(at)
}

export function reportJump(p:Experiment,detail:string){
 const event=witnessed(p);
 if(!event)return '<b>'+detail+'</b>';
 const title=label(p,event.target,event.at);
 return btn('witness','<span>'+detail+'</span><b>'+icon('camera')+clock(event.at)+'</b>',
  'finding-link','aria-label="'+detail+' · '+title+'" title="'+title+'"')
}

// One work, two live readings. A cooler roof can already have lost its
// support and an empty tank can be followed by renewed fire. Never infer
// survival from the instantaneous level or name the eventual winner here.
export function workReading(p:Experiment,work:Protection){
 const {base,choice,tick}=p;
 const a=getRunTelemetry(base),b=getRunTelemetry(choice);
 if(!a?.service||!b?.service)return '';
 const report=(label:string,value:string)=>'<small>'+label+'</small><span>'+value+'</span>';
 const pct=(x:number)=>rackPercent(x).replace('<','&lt;');
 const pair=(x:number,y:number)=>l('База ','Base ')+pct(x)+l(' · У вас ',' · Yours ')+pct(y);
 if(work==='attic'){
  const x=base.at(tick).zones.roof,y=choice.at(tick).zones.roof;
  if(x.damage==='lost'&&y.damage!=='lost')return report(l('Опора крыши','Roof support'),
   l('В базе рухнула · У вас держится','Base failed · Yours holds'));
  return report(l('Нагрев крыши сейчас','Roof heat now'),pair(x.heat,y.heat))
 }
 if(work==='store'){
  const x=base.at(tick).zones.hall,y=choice.at(tick).zones.hall;
  if(x.damage==='lost'&&y.damage==='repairable')return report(l('В базе зал утрачен','Hall now'),
   l('Ваш зал можно восстановить','Base lost · Yours repairable'));
  if(Math.abs(a.fire[tick]-b.fire[tick])<.03)
   return report(l('Остаток горючего','Fuel remaining'),pair(a.service.fuel[tick],b.service.fuel[tick]))
 }
 const empty=work==='water'&&b.service.reserve[tick]===0;
 return report(empty?l('Бак пуст · сила огня','Tank empty · fire intensity'):l('Сила огня на сцене','Stage fire intensity'),pair(a.fire[tick],b.fire[tick]))
}

export function updateFinding(p:Experiment,container:HTMLElement){
 const note=container.querySelector<HTMLElement>('.finding-note')!;
 const work=workAt(p);
 const text=(work&&workReading(p,work))||roomNotice(p)||smokeDifference(p)||findingText(p);
 // Let a screen reader read the clock on demand, not on every tick.
 const aria=work&&p.playing?'off':'polite';
 if(note.getAttribute('aria-live')!==aria)note.setAttribute('aria-live',aria);
 if(note.innerHTML!==text)note.innerHTML=text;
 const btn=container.querySelector<HTMLButtonElement>('.finding-jump')!;
 const event=witnessed(p),back=p.sighting?.back;
 const live=work&&!back;
 const action=live?'workView':'witness';
 if(btn.dataset.act!==action)btn.dataset.act=action;
 if(live){
  const tag=work==='store'?l('К декорациям','See scenery'):work==='water'?l('К насосу','See pump'):l('На чердак','See loft');
  const title=tag+l(' · остановить оба проекта в этот момент',' · pause both designs at this instant');
  if(!btn.hidden&&btn.title===title)return;
  btn.title=title;btn.setAttribute('aria-label',title);btn.hidden=false;
  btn.innerHTML=icon('camera')+tag;return
 }
 if(!event&&!back){if(!btn.hidden){btn.hidden=true;btn.replaceChildren();btn.removeAttribute('aria-label');btn.removeAttribute('title')}return}
 const title=back?back.resultScroll!==null?l('Назад к итогу','Back to the outcome'):
  l('Назад к ','Back to ')+clock(back.tick):label(p,event!.target,event!.at);
 if(!btn.hidden&&btn.title===title)return;
 btn.title=title;btn.setAttribute('aria-label',title);btn.hidden=false;
 btn.innerHTML=back?icon('back')+(back.resultScroll!==null?l('К итогу','Outcome'):l('Назад','Back')):
  icon('camera')+clock(event!.at)
}

/** Put ticks on the ruler only when a reading has actually been witnessed.
 * No mark from a simulated control on the historical side. */
export function pastMarks(p:Experiment){
 const times=[p.choice.smokeTick,p.choice.markTick];
 if(!p.history)times.push(p.base.smokeTick,p.base.markTick,p.divergence,p.consequence);
 return Array.from(new Set(times.filter((n):n is number=>seen(n,p.tick)))).sort((a,b)=>a-b)
}
export function updateMarks(p:Experiment){
 const rail=document.querySelector<HTMLElement>('.pair-foot .tracks');
 if(!rail)return;
 const marks=pastMarks(p),key=marks.join('.');
 if(rail.dataset.readings===key)return;
 rail.dataset.readings=key;
 rail.innerHTML=marks.map(n=>'<i style="left:'+100*n/LAST_TICK+'%"></i>').join('')
}

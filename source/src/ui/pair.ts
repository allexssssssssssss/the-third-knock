import {findingSlot,reportJump,updateFinding,updateMarks} from './finding';
import {availableInspection,ticketStop} from '../app/inspection';
import {stopLabel} from '../app/ticketWalk';
import {canVisit} from '../app/encore';
import {costLinks} from './billEffects';
import {roomRecord} from './roomRecord';
import {hintLine} from './retryHint';
import {containmentDetail,missedOpening,reasonForReturn} from './companyOutcome';
import {echoReady} from '../phonautograph/source';
import {changes} from '../app/oneChange';
import {btn,mini,icon,l,tab,cap,row} from './print';
import {showTimepiece} from './watch';
import {openingTicket} from './premiere';
import {chronicleTime} from '../director/nightClock';
import {header,playButton,rail} from './story';
import {placeLabel,localStatus,closer} from './places';
import {COINS,dateOf,seen,seconds} from '../app/experiment';
import {BASELINE,isCrewView,FPS,SITE,LAST_TICK,ZONES,type Damage,type Zone,type Run,type Work,type Care,type Fabric} from '../contracts';
import {roomLines} from './roomLabels';
import {instrument} from '../engineering/instrument';
import type {Game} from '../app/session';

export const labelZone=(z:Zone)=>({stage:l('Сцена','Stage'),hall:l('Зал','Hall'),roof:l('Кровля','Roof')})[z];
export const condition=(x:Damage)=>({lost:l('Утрачено','Lost'),intact:l('Цело','Intact'),repairable:l('Нужен ремонт','Repairable')})[x];
export const job=(w:Work)=>({hire:l('Второй мастер','Second carpenter'),accept:l('Сдать как есть','Open as is'),delay:l('Дать время','Delay opening')})[w];
export const upkeep=(c:Care)=>({neglect:l('Без ухода','No service'),inspect:l('Осмотр','Inspect'),repair:l('Ремонт','Repair')})[c];
export const cloth=(f:Fabric)=>f==='ordinary'?l('Обычное','Untreated'):l('Обработанное','Treated');
export const spot=placeLabel;
const pct=(v:number)=>Math.round(v*100)+'%';
export function resultLabel(g:Game){
 if(g.mode==='salvage')return l('Временный театр','A temporary theatre');
 const verdict=g.pair.verdict;
 if(verdict==='smoulder')return reasonForReturn(g.pair.choice);
 if(verdict==='nothing'&&g.pair.choice.estimate.delayDays)return l('Тот же пожар, премьера позже','Same fire, later opening');
 return ({
  saved:l('Можно играть снова','A house that can reopen'),nothing:l('Без перемен','Nothing changed'),
  time:l('Вы выиграли время','You bought time'),boxes:l('Ложи уцелели','The boxes survived'),
  lost:l('Зал утрачен','The house was lost'),roof:l('Купол ещё держится','The dome still stands'),
  change:l('Другая судьба','A different fate')
 })[verdict]
}
export const whoFirst=(k:string)=>({['smoke-first']:l('Первым пришёл дым','Smoke came first'),['mark-first']:l('Занавес первым дошёл до мела','Curtain reached the chalk first'),tie:l('Один такт','The same tick'),neither:l('Оба события за пределами опыта','Neither within this run')})[k]||'';
export function facts(g:Game){
 const p=g.pair,e=p.estimate,i=p.input;
 return row(l('Стройка','Construction'),job(i.work))+row(l('Содержание','Upkeep'),upkeep(i.care))+
 row(l('Ткань занавеса','Fire curtain'),cloth(i.fabric))+roomLines(i,l).map(([a,b])=>row(a,b)).join('')+row(l('Цена','Cost'),e.cost+' / '+COINS)+
 row(l('Открытие','Opening'),dateOf(e.delayDays,g.prefs.lang))+row(l('Подгонка при сдаче → к пожару','Fit at opening → at fire'),pct(e.builtFit)+' → '+pct(e.finalFit))
}
function prediction(g:Game){
 const p=g.pair;
 if(!p.history&&p.angle.startsWith('street')&&p.choice.input.period){
  if(p.followingCrew){
   const pin=l('Остаться здесь','Hold this view');
   return '<div class="prediction roof-jumps city-jump">'+btn('pinCrew',icon('camera')+pin,'tool')+'</div>'
  }
  const t=p.cityCue();
  if(t!==null){
   const when=seconds(t).replace('.',l(',','.'))+l(' с',' s');
   const title=l('Пожарные за работой','Watch the fire crew');
   return '<div class="prediction roof-jumps city-jump">'+
    btn('cuePump',icon('play')+title+'<small>'+when+'</small>','tool','aria-label="'+title+' · '+l('Момент опыта ','Trial time ')+when+'"')+'</div>'
  }
 }
 if(!p.history&&p.angle.startsWith('court')&&p.choice.input.period){
  const jumps=(['stage','roof'] as const).map(zone=>{
   const t=p.roofCue(zone);if(t===null)return '';
   const place=zone==='stage'?l('Над сценой','Stage roof'):l('Над залом','Hall roof');
   const when=seconds(t).replace('.',l(',','.'))+l(' с',' s');
   const label=place+' · '+when+' · '+l('Смотреть обвал в замедлении','Watch the collapse at half speed');
   return btn('collapse:'+zone,icon('play')+place+'<small>'+when+'</small>','tool','aria-label="'+label+'"')
  }).join('');
  if(jumps)return '<div class="prediction roof-jumps"><span>'+l('Обвал','Collapse')+' · ½×</span>'+jumps+'</div>'
 }
 return findingSlot()
}
export function pair(g:Game){
 const p=g.pair,first=p.history?l('Хроника','Chronicle'):l('Базовый проект','Base design');
 const recall=(side:'a'|'b')=>btn('recall:'+side,'','earlier-flame','id="recall-'+side+'" hidden');
 return '<div class="shade compare"></div>'+header(g,'','',true,p.history?'chronicle':'trial')+
 '<div class="segments"><div class="branch left"><b>'+first+'</b><span id="readA"></span>'+recall('a')+'</div><div class="branch right"><b>'+l('Ваш проект','Your design')+'</b><span id="readB"></span>'+recall('b')+'</div></div>'+
 '<div class="cut" id="divider" tabindex="0" role="slider" aria-label="'+l('Граница версий','Comparison split')+'" aria-valuemin="0" aria-valuemax="100"><i>'+icon('slip')+'</i></div>'+
 '<div class="pair-foot"><div class="pair-side">'+btn('ledger',icon('pen')+l('Смета','Revise'),'tool')+
 btn('history',icon('book')+(p.history?l('К расчётам','Models'):l('Хроника','Chronicle')),'tool')+btn('analysis',icon('rule')+l('Разрез','Section'),'tool')+
 btn('acoustic',icon('wave')+l('Звук','Echo'),'tool')+'</div>'+
 '<div class="viewbar">'+btn('angle',icon('camera')+'<span>'+spot(p.angle)+' ▾</span>','tool','aria-haspopup="dialog" aria-label="'+l('Точки обзора','Viewpoints')+' · '+spot(p.angle)+'"')+
 closer(p.angle)+btn('first',icon('first')+l('Первое отличие','First difference'),'tool')+
 btn('consequence',l('Последствие','First effect'),'tool auxiliary')+'</div>'+
 prediction(g)+
 '<div class="transport">'+playButton(p.playing,p.finished)+'<output id="clock"></output>'+rail(LAST_TICK,p.tick,[])+
 btn('speed',p.rate+'×','mini rate')+mini('end','next',l('Увидеть итог','See outcome'))+'</div></div>'
}
export function boxStatus(current:number,threshold:number,arrived:boolean){
 if(current>=threshold)return l('Дым в ложе','Smoke in box');
 return arrived?l('Дым отступил','Smoke receded'):l('Дым ниже порога','Smoke below threshold')
}
function status(r:Run,t:number,reading?:'box'|'guide'){
 const f=r.at(t),sensor=instrument(r,t);
 if(reading==='box'){
  // Keep the percentage below 100 until the very first measured crossing.
  const pct=Math.floor(100*sensor.box/sensor.detect);
  return boxStatus(sensor.box,sensor.detect,seen(r.smokeTick,t))+'<br>'+
   l(pct+'% от порога',pct+'% of threshold')
 }
 if(reading==='guide'){
  const metres=(y:number)=>y.toFixed(2).replace('.',l(',','.'))+l(' м',' m');
  return l('Зазор ','Gap ')+metres(f.gapM)+'<br>'+l('Черта ','Chalk line ')+metres(SITE.chalk[1])
 }
 const gap=f.gapM.toFixed(2).replace('.',l(',','.'))+l(' м',' m');
 const readingNow=seen(r.smokeTick,t);
 const stamp=readingNow&&sensor.box>=sensor.detect?l(' · с отметки ',' · first at ')+seconds(r.smokeTick,2).replace('.',l(',','.'))+l(' с',' s'):'';
 return (f.jammed?l('Заело · зазор ','Stuck · gap '):seen(r.markTick,t)?l('За чертой · ','Past chalk · '):l('Зазор ','Gap '))+
 gap+'<br>'+boxStatus(sensor.box,sensor.detect,readingNow)+stamp+(sensor.breach>.0001?'<br>'+l('Прогар полотна ','Cloth breach ')+(100*sensor.breach).toFixed(0)+'%<br>'+l('Открыто ','Open ')+sensor.effectiveM2.toFixed(1)+l(' м²',' m²'):'')
}
export function updatePair(g:Game){
 const p=g.pair,t=p.tick;
 showTimepiece(chronicleTime(t/LAST_TICK),isCrewView(p.angle)?'city':false,!p.history);
 const bar=document.getElementById('divider');if(!bar)return;
 bar.style.left=p.split*100+'%';bar.setAttribute('aria-valuenow',String(Math.round(p.split*100)));
 const a=document.getElementById('readA')!,b=document.getElementById('readB')!;
 const updateRecall=(side:'a'|'b')=>{
  const action=document.getElementById('recall-'+side),at=p.earlierFlame(side);
  if(!action)return false;
  action.hidden=!at;
  if(!at)return false;
  const when=seconds(at.tick).replace('.',l(',','.'))+l(' с',' s');
  const label=at.back?l('Назад к ','Back to ')+when:l('Здесь был огонь','See earlier flames');
  if(action.textContent!==label){
   action.textContent=label;
   action.classList.toggle('return',at.back);
   const name=side==='a'?l('Базовый проект','Base design'):l('Ваш проект','Your design');
   action.setAttribute('aria-label',name+' · '+(at.back?label:l('Показать огонь на ','Show earlier flames at ')+when))
  }
  return !at.back
 };
 const recallA=updateRecall('a'),recallB=updateRecall('b');
 const reading=p.sighting?.room||p.sighting?.work?undefined:p.sighting?.target;
 const note=p.history?(isCrewView(p.angle)?l('Париж, 1873<br>Реконструкция','Paris, 1873<br>Reconstruction'):l('Париж, 1873<br>По свидетельствам','Paris, 1873<br>From the accounts')):localStatus(p.base,t,p.angle,recallA)||status(p.base,t,reading);
 if(a.innerHTML!==note)a.innerHTML=note;
 const other=localStatus(p.choice,t,p.angle,recallB)||status(p.choice,t,reading);if(b.innerHTML!==other)b.innerHTML=other;
 document.getElementById('clock')!.textContent=l('Опыт ','Trial ')+seconds(t)+l(' с',' s');
 updateMarks(p);
 const slot=document.getElementById('bet');
 if(slot)updateFinding(p,slot)
}
export function salvageYard(g:Game){
 const spots={
  marks:[l('Балки','Timbers'),l('На каждом брусе свой номер. Из них можно построить что-то ещё.','Every beam is numbered. We can build something else.')],
  plan:[l('Контур','Footprint'),l('Здесь сидели зрители. Труппа осталась без сцены.','The audience sat here. The company has lost its stage.')],
  rail:[l('Зарубка','Notch'),l('Этот поручень я попросил оставить.','I asked them to keep this rail.')]
 };
 const change=Object.entries(spots).map(([id,[name]])=>btn('yard:'+id,name,'tool','aria-pressed="'+(id===g.yard)+'"')).join('');
 return '<div class="shade"></div>'+header(g,l('До пожара · Разборка','Dismantled before the fire'),l('Вымышленная судьба','Imagined outcome'))+
  '<footer class="yard-controls"><p role="status">'+spots[g.yard][1]+'</p><div>'+change+'</div><div>'+
  btn('ledger',icon('back')+l('Смета','Estimate'),'tool')+btn('end',icon('camera')+l('Итог','Outcome'),'tool')+'</div></footer>'
}
function summary(g:Game){
 const p=g.pair,r=p.choice;
 const time=(t:number)=>seconds(t,2).replace('.',l(',','.'))+l(' с',' s');
 const cost=(trial:Run)=>trial.estimate.cost+l(' мон.',' coins');
 const damage=(trial:Run,z:Zone)=>{
  const tag=trial.at(LAST_TICK).zones[z].damage;
  const loss=tag==='lost'?trial.events.find(e=>e.zone===z&&e.kind==='lost')?.tick:null;
  return '<td data-state="'+tag+'">'+condition(tag)+(loss!=null?'<span> · '+time(loss)+'</span>':'')+'</td>'
 };
 const outcome=p.result!.outcome;
 const forecast=outcome==='tie'||outcome==='neither'?l('Итог прогноза','Prediction'):
  outcome===p.guess?l('Вы угадали','You were right'):l('Прогноз не сбылся','Prediction missed');
 const budget='<tr class="amount"><th scope="row">'+l('Затраты','Spent')+'</th><td>'+cost(p.base)+'</td><td>'+cost(r)+'</td></tr>';
 const table='<table class="outcomes"><thead><tr><th scope="col">'+l('К концу опыта','At the end')+'</th><th scope="col">'+l('Базовый проект','Base design')+'</th><th scope="col">'+l('Ваш проект','Your design')+'</th></tr></thead>'+
  '<tbody>'+ZONES.map(z=>'<tr><th scope="row">'+labelZone(z)+'</th>'+damage(p.base,z)+damage(r,z)+'</tr>').join('')+budget+'</tbody></table>';
 return table+costLinks(g)+'<div class="finish-reading"><div class="datum"><span>'+forecast+'</span>'+reportJump(p,whoFirst(outcome))+'</div>'+
  (p.divergence===null?row(l('Ход пожара','Fire progression'),l('Совпадает','Identical')):
   btn('first',l('Первое различие','First difference')+'<b>'+time(p.divergence)+icon('arr')+'</b>','to-difference'))+'</div>'+roomRecord(p)
}
function fate(g:Game){
 const p=g.pair,r=p.choice;
 if(g.mode==='salvage')return l('На месте зрительного зала лежат пронумерованные балки. Материал уцелел. У труппы больше нет этой сцены.','Numbered beams lie where the audience sat. The timbers survive. The company loses its stage.');
 if(r.saved&&r.smokeTick!==null)return l('Дым попал в ложу, но огонь удалось сдержать. После ремонта труппа вернётся. Ваша зарубка уцелела.',
  'Smoke reached the box, but the fire was contained. The company can return after repairs. Your mark survives.');
 if(r.saved)return l('Пожар локализован. После ремонта труппа сможет вернуться. Под пальцами зрителя останется ваша зарубка.','The fire is contained. The company can return after repairs. A hand on the rail will still find your mark.');
 if(p.verdict==='smoulder')return containmentDetail(r);
 const blocked=reasonForReturn(r)+l('. Труппа пока не вернётся.','. The company can’t return yet.');
 if(p.verdict==='nothing')return l('Ход пожара в обоих проектах совпал. ','The fire followed the same course in both designs. ')+blocked;
 if(p.verdict==='boxes')return r.input.store?
  l('Поручень с вашей зарубкой уцелел. Запасные декорации вы успели вывезти, но сцену придётся строить заново.','Your mark is still on the rail. You moved the spare scenery out in time, but the stage must be rebuilt.'):
  l('Поручень с вашей зарубкой уцелел. По ту сторону проёма потеряна сцена. Труппе пока негде играть.','Your mark is still on the rail. Across the opening, the stage is gone. The company has nowhere to perform.');
 if(p.verdict==='roof')return l('Опора люстры выдержала. ','The chandelier support held. ')+blocked;
 if(p.verdict==='time')return (r.smokeTick===null?l('Дым не достиг контрольной отметки в ложе. ','Smoke stayed below the threshold in the box. '):
  l('Дым достиг ложи позже. ','Smoke reached the box later. '))+blocked;
 return blocked
}
export function finish(g:Game){
 const salvage=g.mode==='salvage',visit=canVisit(g);
 const future=visit?btn('encore',icon('play')+l('Ваш театр · 2026','Your theatre · 2026'),'action ink',
  'aria-label="'+l('Ваш театр · 2026, один из возможных вечеров','Your theatre · 2026, one possible evening')+'"'):'';
 const late=salvage?'':missedOpening(g.pair.choice);
 const walk=availableInspection(g),mark=g.traceMark;
 const stop=ticketStop(g),place=stop&&stopLabel(stop);
 const explore=mark?l('К отметке','Revisit')+' · '+l(mark.find.ru,mark.find.en):
  place?l(place.ru,place.en):l('Осмотреть театр','Explore on foot');
 const headline=g.premiere&&g.pair.choice.saved&&late?
  l('Премьера перенесена','Opening night postponed'):resultLabel(g);
 return (g.premiere&&!salvage?openingTicket(g):cap(l('Альтернативная история','Alternative history')))+
 (walk||visit?'<div class="survey-head"><h2>'+headline+'</h2>'+
 (walk?btn('survey',icon('step')+explore,(visit?'action outline':'action ink')+' survey-start'):'')+future+'</div>':'<h2>'+headline+'</h2>')+
 '<p class="lead">'+fate(g)+(late?'<br><strong>'+late+'</strong>':'')+'</p>'+
 (salvage?'':summary(g))+
 '<p class="fine">'+(salvage?l('Это вымышленный вариант до пожара.','This is an imagined decision before the fire.'):
 l('Оба проекта рассчитаны в игре. В таблице — секунды от начала опыта.','Both designs are simulated. Loss times are seconds into the trial.'))+'</p>'+
 hintLine(g)+
 '<div class="finding with-map">'+(salvage?'':btn(g.premiere&&changes(g.pair.choice).length?'proof':'lab',icon('rule')+(g.premiere&&changes(g.pair.choice).length?l('Проверить вклад работ','Test each change'):l('Что изменило исход?','What made a difference?'))+icon('arr'),'study'))+
 (!echoReady(g)?'':btn('echo',icon('wave')+l('Третий удар','Third knock')+icon('arr'),'study'))+
 btn('city',icon('compass')+l('Карта Парижа','Paris map')+icon('arr'),'study')+'</div>'+
 '<div class="dialog-actions">'+
 btn('print',icon('camera')+l('Моя карточка','My print'),visit?'under':'action ink')+
 btn('ledger',l('Изменить решение','Revise decisions'),'action outline')+(salvage?'':btn('return',l('К сравнению','Back to comparison'),'under')+btn('receipt',l('Код сохранения','Save code'),'under'))+'</div>'
}

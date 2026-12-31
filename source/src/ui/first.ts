import {plotFirst,differentMoment,tolerance} from '../app/first';
import {language} from '../inquiry/text';
import type {Game} from '../app/session';
import {FPS,type Zone} from '../contracts';
import {SPREAD_HEAT_THRESHOLD} from '../sim/constants';
import {btn,l,cap,icon} from './print';
import {labelZone} from './pair';

type Trace=NonNullable<ReturnType<typeof plotFirst>>;
const amount=(n:number,precision=2)=>n.toFixed(precision).replace('.',l(',','.'));
const moment=(t:number|null)=>t===null?l('Нет','None'):amount(t/FPS)+l(' с',' s');
function name(metric:string){
 const [group,z,key]=metric.split('.');
 const labels:Record<string,string>={
  heat:l('Нагрев','Heat'),smoke:l('Дым','Smoke'),dose:l('Тепловая доза','Heat dose'),damage:l('Повреждение','Damage'),
  closure:l('Ход занавеса','Fire curtain travel'),gapM:l('Зазор','Gap'),openM2:l('Проём','Opening'),
  jammed:l('Заедание','Jam'),contained:l('Локализация','Containment'),emitted:l('Выброс дыма','Tracer emitted'),
  removed:l('Удалённый дым','Tracer removed'),inside:l('Дым внутри','Tracer inside')
 };
 return group==='zones'?labelZone(z as Zone)+' · '+labels[key]:labels[group==='balance'?z:group]
}
function eventLabel(kind:string,z:Zone){
 const labels:Record<string,string>={
  jam:l('Заело занавес','Fire curtain jams'),smoke:l('Дым дошёл до ложи','Smoke reaches the box'),
  mark:l('Занавес дошёл до мела','Curtain reaches the line'),contain:l('Очаг локализован','Fire contained'),
  lost:labelZone(z)+l(' · утрата',' · loss'),repairable:labelZone(z)+l(' · нужен ремонт',' · repairs needed')
 };
 if(kind==='spread'&&z!=='stage')return labelZone(z)+l(' · нагрев до ',' · heat reaches ')+amount(SPREAD_HEAT_THRESHOLD[z]);
 return labels[kind]??labelZone(z)
}
/** A reading at the tolerance boundary never implies that the outcome is known. */
function explain(f:Trace){
 const {difference}=f.at(f.tick),neg=difference<0;
 if(!f.keys.length)return l('Ни одна мера в отдельности не объясняет показание с такой точностью.','No single change explains this reading at this precision.');
 if(f.metric==='closure')return neg?
  l('Занавес отстаёт. Проверьте износ и подгонку стыка под лупой.','The curtain is falling behind. Inspect the worn guide under the loupe.'):
  l('Занавес опустился чуть ниже. Под лупой уже виден сдвиг края.','The fire curtain has dropped a little farther. The loupe shows the shift at its edge.');
 if(f.keys.includes('attic'))return l('Над сценой появилась каменная стена. Через чердак к крыше зала проходит меньше жара.','The masonry wall interrupts the heat path across the loft to the auditorium roof.');
 if(f.keys.includes('water'))return l('Заработал насос. Вода охлаждает очаг. Когда бак опустеет, пламя может вернуться.','The pump is cooling the source. The fire may grow again once the tank runs dry.');
 if(f.keys.includes('store'))return l('Запас декораций вынесли. Огонь исчерпывает доступное ему топливо раньше.','The spare sets are in a separate store. The fire runs short of fuel sooner.');
 if(f.metric==='zones.hall.heat'&&neg){
  if(f.keys.includes('fabric'))return l('Обработанное полотно пропускает в зал чуть меньше тепла. Ход занавеса пока тот же.','The treated cloth lets a little less heat through. Both fire curtains are still moving together.');
  if(f.keys.includes('aisles')&&f.keys.includes('seating'))return l('В партере меньше кресел и изменилась обивка. Теперь нагрев здесь растёт медленнее.','Both seat count and upholstery changed. The stalls are heating up more slowly.');
  if(f.keys.includes('aisles'))return l('Ради прохода убрали кресла. Меньше материала поддерживает нагрев партера.','Making room for the aisle removed seats. There is less material to feed the heat in the stalls.');
  if(f.keys.includes('seating'))return l('Новые кресла дают меньше горючего материала. Нагрев зала растёт медленнее.','The new chairs supply less fuel. The auditorium is heating up more slowly.')
 }
 if(f.keys.includes('drape')&&neg&&f.metric==='zones.stage.smoke')return l('На сцене меньше ткани. В этом такте модель уже улавливает разницу в дыме.','There is less cloth on stage. The model can now detect a small difference in smoke.');
 return neg?l('В вашем проекте показание немного ниже.','Your reading is slightly lower.'):l('В вашем проекте показание немного выше.','Your reading is slightly higher.')
}
function changePlot(f:Trace){
 const w=512,h=118;
 const x=(t:number)=>24+(t-f.from)/(f.until-f.from)*(w-48);
 const y0=49,limit=Math.max(tolerance*2,...f.points.map(p=>Math.abs(p.difference)));
 const y=(d:number)=>y0-37*d/limit;
 const path=f.points.map(p=>x(p.tick)+','+y(p.difference)).join(' ');
 const numbers=f.points.filter(p=>p.tick===f.from||p.tick===f.tick||p.tick===f.until);
 const rule=(v:number)=>'<path stroke="#9b7c58" d="M24 '+y(v)+'H488" stroke-dasharray="2 3"/>';
 return '<svg class="difference-plot" role="img" aria-label="'+l('Разность показаний по тактам','Difference in readings over successive ticks')+
  '" viewBox="0 0 '+w+' '+h+'"><path stroke="#9b7c58" d="M24 49H488"/>'+rule(-tolerance)+rule(tolerance)+
  '<path d="M'+x(f.tick)+' 4V90" stroke="#954131" stroke-dasharray="3 2"/>'+
  '<polyline fill="none" stroke="#235752" stroke-width="2" points="'+path+'"/>'+
  f.points.map(p=>'<circle cx="'+x(p.tick)+'" cy="'+y(p.difference)+'" r="'+(p.tick===f.tick?5:2.8)+'" fill="'+(p.tick===f.tick?'#922c16':'#26514d')+'"/>').join('')+
  numbers.map(p=>'<text x="'+x(p.tick)+'" y="112" text-anchor="middle" font-size="16" fill="'+(p.tick===f.tick?'#922c16':'#533722')+'">'+p.tick+'</text>').join('')+
  '<circle id="delta-here" r="7" fill="none" stroke="#452804" stroke-width="1.7"/></svg>'
}
export function firstPlate(g:Game){
 const p=g.pair,f=plotFirst(p),m=differentMoment(p),c=language(g.prefs.lang);
 const money=p.stats.estimateDelta.cost;
 const shell='<section id="detecting">'+cap(l('Сравнение расчётов','Comparing the simulations'));
 if(!f)return shell+'<h3>'+l('Ход пожара совпал','The fire followed the same course')+'</h3><p>'+
 (p.stats.costOnlyNullResult?l('Изменилась смета. Когда стык готов, лишняя работа уже не улучшит подгонку.','Only the estimate changed. Once the joint fits, more labour cannot improve it.'):
  l('Оба проекта дали одинаковые показания во все 1 801 такт.','Both designs gave matching readings across all 1,801 ticks.'))+
  '</p><b>'+l('Разница в цене ','Change in cost ')+(money>0?'+':'')+money+l(' мон.',' coins')+'</b></section>';
 const keys=f.keys.map(k=>c.choice(k,p.choice.input)).join(' · ');
 const matched='<p class="why-now">'+(keys?'<strong>'+keys+'</strong> ':'')+explain(f)+'</p>';
 return shell+'<h3>'+name(f.metric)+'</h3><div class="detect-grid"><div>'+
 '<b>'+l('Первое отличие','First difference')+' · '+moment(f.tick)+'</b>'+
 changePlot(f)+'<div class="plot-key">'+l('По тактам показана разница между вашим и базовым проектами. Точка отмечает первое превышение порога ±0,000001.','Each tick shows your reading minus the base reading. Red marks the first value outside ±0.000001.')+'</div></div>'+
 '<div><div class="sample-live" id="readingPair"></div>'+matched+'</div></div>'+
 '<div class="couple">'+btn('prevTick',l('− Такт','− Tick'),'tab')+btn('firstTick',l('К отличию','First change'),'tab')+btn('nextTick',l('+ Такт','+ Tick'),'tab')+'</div>'+
 (m?'<div class="first-event">'+btn('consequence',icon('first')+eventLabel(m.kind,m.zone),'under')+'<b>'+
 moment(m.base)+' → '+moment(m.revision)+'</b></div>':'')+
 '<details class="detector-method"><summary>'+l('Как проверена причина?','How was this checked?')+'</summary><p>'+
 l('Мы отменяем по одному решению и повторяем тот же опыт. Выше названы те решения, без которых показание на красной отметке меняется больше чем на одну миллионную. Это первое измеримое отличие. Судьба здания решается позднее.','We undo each change separately and rerun the trial. We list the choices whose removal shifts the reading at the red mark by more than a millionth. This is the first measurable difference. The fate of the building is decided later.')+
 '</p></details></section>'
}
export function readFirst(g:Game){
 const live=document.getElementById('readingPair');if(!live)return;
 const p=g.pair,f=plotFirst(p);if(!f)return;
 const n=f.at(p.tick),entry=(t:string,v:number)=>'<div><span>'+t+'</span><b>'+amount(v,8)+'</b></div>';
 live.innerHTML=entry(l('База','Base design'),n.base)+entry(l('Ваш проект','Your design'),n.revision)+entry('Δ · '+l('такт ','tick ')+n.tick,n.difference);
 const point=document.getElementById('delta-here')!;
 point.style.display=n.tick<f.from||n.tick>f.until?'none':'';
 const limit=Math.max(tolerance*2,...f.points.map(x=>Math.abs(x.difference)));
 point.setAttribute('cx',String(24+(p.tick-f.from)/(f.until-f.from)*464));
 point.setAttribute('cy',String(49-37*n.difference/limit))
}

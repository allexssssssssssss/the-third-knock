import {LAST_TICK} from '../contracts';
import type {Game} from '../app/session';
import {NIGHT_START,nightCues,nightReading,chronicleTime,type Landmark} from '../director/nightClock';
import {l,btn,icon} from './print';

type Name=Landmark['event'];
export const stamp=(hhmm:string|null)=>hhmm?'≈ '+hhmm:l('Рассвет','Dawn');
const sources={
 laloy:'Louis Laloy · L’Opéra · 1874–1925',
 employee:'Albert de Lasalle · 1875 · p. 275',
 illustration:'L’Illustration · 8 XI 1873',
 lanet:'Lanet · L’Illustration · 8 XI 1873',
 relative:'L’Illustration · 8 XI 1873',
 lasalle:'Albert de Lasalle · 1875 · p. 274',
 gazette:'Revue et Gazette musicale de Paris · 2 XI 1873',
 morning:'Musée Carnavalet · F. L. Méaulle / L’Illustration · 8 XI 1873'
};
const labels:Record<Name,[string,string]>={
 rehearsal:['Репетиция «Жанны д’Арк»','Jeanne d’Arc rehearsal'],
 exit:['После репетиции','After rehearsal'],
 neighbours:['Дым с улицы Россини','Smoke on rue Rossini'],
 brigade:['Первые признаки огня','First signs of fire'],
 alarm:['Крик со сцены','A shout from the stage'],
 orchestra:['Лане у оркестра','Lanet reaches the pit'],
 warning:['Предупреждение директору','A warning to the director'],
 house:['Огонь в зале','Fire in the house'],
 rescue:['Спасают бумаги','Papers carried to safety'],
 streetRoof:['Обвал со стороны Россини','Roof falls on rue Rossini'],
 foyer:['Огонь в фойе','Fire in the foyer'],
 lamp:['Падает люстра','The chandelier falls'],
 ceiling:['Потолок фойе','The foyer ceiling falls'],
 walls:['Стены особняка','The mansion walls'],
 contained:['Пожар сдержан','The fire is contained'],
 dawn:['Утро после пожара','The morning after']
};
export const eventName=(e:Name)=>l(...labels[e]);
const record:Record<Name,[string,string]>={
 rehearsal:['По поздней хронике, в половине девятого Риве и Огез пришли в театр репетировать оперу Мерме. Публики в зале не было.','A later account places Rivet and Auguez here at half past eight to rehearse Mermet’s opera. The house was empty.'],
 exit:['Сотрудник Оперы рассказал Ласалю, что около десяти они вышли из театра. Ничего необычного он тогда не заметил.','An employee told Lasalle they left the theatre at about ten. He had noticed nothing unusual.'],
 neighbours:['На улице Россини заметили дым около одиннадцати. По другой версии, на полчаса раньше. Мы смотрим изнутри вестибюля. Причина пожара неизвестна.','Passers-by on rue Rossini noticed smoke around eleven. One account places it half an hour earlier. Our view is from inside the lobby. The cause is uncertain.'],
 brigade:['По письму Лане, дежурные обнаружили признаки пожара и пытались удержать огонь на складе декораций.','In his letter, Lanet recalls the firemen spotting the first signs and trying to contain the blaze in the scenery store.'],
 alarm:['Лалуа описывает, как дежурный сержант сбежал со сцены с криком «Пожар!». Привратники снова открыли двери. Когда начала работать уличная помпа, неизвестно.','Laloy describes the duty sergeant running down from the stage shouting “Fire!” The porters reopened the doors. The time the street pump went into action is unknown.'],
 orchestra:['Лане вошёл с улицы Ле-Пелетье. Дым уже стоял густой, но он сумел дойти до оркестровой ямы.','Lanet came in from rue Le Peletier. The smoke was thick, yet he reached the orchestra pit.'],
 warning:['По Лалуа, командир пожарных предупредил директора, что ещё через полчаса уже ни за что не поручится.','Laloy reports that the fire chief warned the director he could guarantee nothing beyond the next half hour.'],
 house:['По сообщению журнала, через час после прихода Лане горел уже сам зал. Время отсчитано от половины первого.','The magazine reports that the auditorium was burning an hour after Lanet entered. This time is estimated from his arrival at half past midnight.'],
 rescue:['Пока горел зал, служащие выносили бумаги из контор на улице Друо. Это крыло за пределами нашей модели.','As the hall burned, staff carried papers out of the offices on rue Drouot. That wing lies beyond our model.'],
 streetRoof:['Лалуа пишет об обвале крыши на улицу Россини. Место излома и движение ферм в игре условны. К этому же часу относят огонь в фойе.','Laloy reports a roof falling into rue Rossini. The trusses and how they break are a reconstruction. The foyer fire is reported around the same time.'],
 foyer:['Ещё через час огонь охватил фойе. Оба события относятся примерно к одному времени. Что случилось раньше, мы не знаем.','The fire reached the foyer another hour later. The two reports place this and the roof collapse around the same time. Their order is unknown.'],
 lamp:['Около трёх Ласаль услышал грохот с улицы. Он связал его с падением люстры и потолка фойе. Точная минута и причина обрыва неизвестны.','Around three Lasalle heard crashes from the street. He attributed them to the chandelier and the foyer ceiling falling. The precise minute and the cause of failure are unknown.'],
 ceiling:['Ласаль упоминает потолок фойе вместе с люстрой. Мы показываем два ракурса одной отметки. Их последовательность в игре условна.','Lasalle mentions the foyer ceiling alongside the chandelier. These are two views of the same reported hour. Their order in the game is staged.'],
 walls:['К четырём часам толстые стены старого особняка остановили огонь со стороны улицы Друо. Отсюда виден только главный фасад театра.','By four the walls of the old mansion had halted the fire on the rue Drouot side. This view shows the theatre’s main façade.'],
 contained:['Музыкальная газета сообщает, что примерно к половине пятого распространение огня удалось остановить. Внутри развалин ещё горело.','The musical gazette reports that by about half past four the spread was under control. Fire still burned in the ruins.'],
 dawn:['На гравюре Меоля из окна на улице Ле Пелетье видно, как на следующий день обрушилась часть сцены. Час неизвестен. Мы предположили, что сорвался рабочий мостик.','Méaulle’s print shows a collapse on the stage the next day, seen from rue Le Peletier. The time is unknown. A falling fly gallery is our interpretation.']
};
/** Seek into the named shot. Distinct views can share one attested time. */
const images:Partial<Record<Name,number>>={rehearsal:106.16,exit:107.35,neighbours:109.4,brigade:110.55,alarm:111.4,orchestra:113.67,
 warning:117.16,house:119.12,rescue:119.48,streetRoof:120.59,foyer:122.55,lamp:124.91,ceiling:128.04,walls:133.16,contained:136.48,dawn:140.86};
export const landing=(e:Landmark)=>images[e.event]??e.shot;
export function stampIndex(g:Game){
 return nightReading(g.mode==='pair'?chronicleTime(g.pair.tick/LAST_TICK):g.story.t<NIGHT_START?123.25:g.story.t).index
}
export function reachable(g:Game,e:Landmark){
 if(g.mode==='pair')return e.shot>=108;
 return g.mode==='story'&&g.story.t>=NIGHT_START&&landing(e)<=(g.story.next()?.at??Infinity)
}
export function hours(g:Game){
 const page=g.hourPage,entry=nightCues[page],now=nightReading(entry.shot);
 const early=g.mode==='story'&&g.story.t<NIGHT_START;
 const list=(day:number)=>'<section><h3>'+day+l(' октября',' October')+'</h3>'+nightCues.map((e,i)=>{
  const r=nightReading(e.shot);if(r.day!==day)return '';
  const label=r.hhmm||l('Утро','Dawn');
  return btn('stamp:'+i,'<time>'+label+'</time><span>'+eventName(e.event)+'</span>','entry','aria-pressed="'+(i===page)+'"')
 }).join('')+'</section>';
 const hint=early?l('Течение ночи откроется после перемотки в прошлое.','The night unfolds after the rewind.'):
  g.mode==='pair'?l('Первые две отметки можно увидеть в прологе.','The first two events are in the prologue.'):
  l('Сначала пройди до оркестра и отпусти время.','Reach the orchestra pit and release time first.');
 const note=g.mode==='pair'?l('Часы показывают хронику Парижа. Секунды у ползунка относятся только к опыту. При переходе слева откроется хроника.','The watch follows the Paris accounts. Seconds on the slider belong to the trial. A jump shows the chronicle on the left.'):
  l('Часы переходят от одного свидетельства к другому. Все отметки приблизительны.','The watch moves between reported events. All times are approximate.');
 return '<div class="cap">'+l('Париж · 28–29 октября 1873','Paris · 28–29 October 1873')+'</div>'+
 '<div class="hour-card"><div><h2>'+stamp(now.hhmm)+' · '+eventName(entry.event)+'</h2><p>'+l(...record[entry.event])+'</p>'+
 '<cite>'+sources[entry.source]+'</cite></div>'+
 (reachable(g,entry)?'<div class="hour-views">'+btn('observe',l('К этому мгновению','View this moment')+icon('arr'),'action ink')+
  (entry.event==='dawn'&&g.mode==='story'&&!g.options.quick?
   btn('observe:library',l('Библиотека','Library')+icon('arr'),'under')+
   btn('observe:remnant',l('Обвал на сцене','Stage collapse')+icon('arr'),'under'):'')+'</div>':'<span class="fine">'+hint+'</span>')+
 '</div><div class="hour-list">'+list(28)+list(29)+'</div><p class="fine">'+note+'</p>'
}

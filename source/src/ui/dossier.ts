import {encorePage} from './encore';
import {walkPage} from './walk';
import {comparisonPage} from './oneChange';
import {places} from './places';
import {hours} from './hours';
import {firstPlate,readFirst} from './first';
import {archiveCode} from './revisit';
import {drawGauge,gaugeReadout,gaugeSample} from '../engineering/gauge';
import {drawPath,pathSample,pathReadout} from '../engineering/path';
import {inquiry} from '../inquiry';
import {contest,identity,master,btn,cap,mini,tab,icon,l,row} from './print';
import {familyBook} from '../folio';
import {printDialog} from './souvenir';
import {facts,finish,labelZone,condition,whoFirst} from './pair';
import {phonautograph} from '../phonautograph';
import {instrument} from '../engineering/instrument';
import {drawStrip,stripReadout} from '../engineering/strip';
import {drawSection,sectionReadout} from '../engineering/section';
import {summarizeSensitivity} from '../engineering';
import {LAST_TICK,ZONES,type Run} from '../contracts';
import {DOSE_REPAIRABLE,DOSE_LOST} from '../sim';
import {seconds} from '../app/experiment';
import type {Game} from '../app/session';

export function canvas2d(c:HTMLCanvasElement){
 const r=Math.min(devicePixelRatio||1,2),w=c.clientWidth,h=c.clientHeight;
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 const ctx=c.getContext('2d')!;ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,w,h);return {ctx,w,h}
}
function section(){
 const time='<div class="section-time"><input id="sectionTime" type="range" aria-label="'+l('Такт опыта','Model tick')+'" max="'+LAST_TICK+'" min="0" step="1"><output id="sectionOut"></output></div>';
 return cap(l('Расчёт · продольный разрез','Model · longitudinal section'))+'<h2>'+l('Что прошло за черту?','What crossed the line?')+'</h2><div class="instrument-header">'+time+
 '<div class="plate-nav">'+btn('plate:section',l('Разрез','Section'),'under')+btn('plate:reading',l('Отличие','Change'),'under')+btn('plate:measure',l('Лупа','Loupe'),'under')+btn('plate:path',l('Перенос','Flow'),'under')+btn('plate:strip',l('Лента','Chart'),'under')+'</div></div><div class="sec-pair" id="mainSection">'+
 [l('Базовый проект','Base design'),l('Ваш проект','Your design')].map((a,j)=>
 '<figure><div class="plot-title">'+cap(a)+btn('zoomSection:'+j,icon('expand')+l('Крупнее','Enlarge'),'under','aria-expanded="false" aria-controls="curve'+j+'"')+'</div>'+
 '<div class="pan-sheet"><canvas class="section" id="curve'+j+'" role="img"></canvas></div>'+
 '<figcaption id="brief'+j+'"></figcaption></figure>').join('')+'</div>'
}
function tracerPlate(g:Game){
 return '<figure id="transportPath"><div class="plot-title">'+cap(l('Куда уходит дым?','Where does the smoke go?'))+
  btn('zoomSection:Path',icon('expand')+l('Крупнее','Enlarge'),'under','aria-expanded="false" aria-controls="curvePath"')+'</div>'+
  '<div class="choices">'+tab('tracer:base','A · '+l('Исходный','Base'),g.pathBase)+tab('tracer:mine','B · '+l('Мой','Mine'),!g.pathBase)+'</div>'+
  '<div class="pan-sheet"><canvas role="img" id="curvePath"></canvas></div><figcaption id="pathCaption"></figcaption>'+
  '<p class="fine">'+l('Зелёные стрелки вверх показывают выход наружу. Между залом и кровлей стрелки показывают перенос примеси за секунду модели. Обратное смешение внутри здания и оседание на поверхностях считаются отдельно.','Green arrows point up and out. Between the house and roof, arrows show tracer transfer per model second. Return mixing inside the building and surface deposits are counted separately.')+'</p></figure>'
}
function paintTracer(g:Game){
 const canvas=document.getElementById('curvePath') as HTMLCanvasElement;
 const p=g.pair,r=g.pathBase?p.base:p.choice,n=p.tick,lang=g.prefs.lang;
 const {ctx,w,h}=canvas2d(canvas);
 drawPath(ctx,w,h,r,n,lang);canvas.setAttribute('aria-label',pathReadout(r,n,lang));
 for(const option of ['base','mine']){
  const target=document.querySelector('[data-act="tracer:'+option+'"]')!,on=(option==='base')===g.pathBase;
  target.setAttribute('aria-pressed',String(on));target.classList.toggle('selected',on)
 }
 const current=pathSample(r,n);
 const per=(v:number)=>v>0&&v<.0005?'<0.001':v.toFixed(3);
 document.getElementById('pathCaption')!.textContent=l('Сцена → зал  ','Stage → house  ')+per(current.ratePerSec.stageToHall)+
   l(' ед./с   ·   В ложе  ',' units/s   ·   Box  ')+per(current.observer.boxConc)+
   l(' при пороге ',' at threshold ')+current.observer.threshold
}
function diagnostics(g:Game){
 const p=g.pair,fit=p.choice.estimate.finalFit;
 const summary=summarizeSensitivity(p.choice.input);
 const raw=(r:Run)=>'<b>'+r.at(p.tick).gapM.toFixed(2)+' '+l('м','m')+'</b>';
 return section()+
 '<p class="fine">'+l('Штриховка показывает среднюю примесь в отсеке, красная метка — её обнаружение в ложе. H — условный нагрев, D — накопленная доза. Сплошные стрелки показывают движение дыма, пунктирные — перенос тепла. Зелёная стрелка над кровлей показывает дополнительный отток дыма.','Hatching shows the compartment average. The red marker shows box detection. H is relative heat and D is accumulated dose. Solid arrows show smoke flow, dashed ones show heat transfer. A green arrow above the roof marks extra smoke outflow.')+'</p>'+
 firstPlate(g)+
 '<figure id="measuring"><div class="plot-title">'+cap(l('Лупа · край занавеса','Loupe · lower edge'))+btn('zoomSection:Gauge',icon('expand')+l('Крупнее','Enlarge'),'under','aria-expanded="false" aria-controls="curveGauge"')+'</div>'+
 '<div class="pan-sheet"><canvas role="img" id="curveGauge"></canvas></div><figcaption id="micron"></figcaption>'+
 '<div class="couple">'+btn('prevTick',l('− Такт','− Tick'),'tab')+btn('firstTick',l('Первое отличие','First change'),'tab')+btn('nextTick',l('+ Такт','+ Tick'),'tab')+'</div></figure>'+
 btn('receipt',icon('pen')+l('Записать этот опыт','Record this trial'),'under')+
 tracerPlate(g)+'<canvas role="img" id="dualStrip"></canvas><div class="readouts"><div id="diag-live"></div></div>'+
 '<p class="fine">'+l('Пока занавес цел, воздух проходит снизу. Прогар добавляет отверстие в самом полотне. Лента показывает также будущие показания прогона. Время и дозы условны.','The opening below the screen and any hole burnt through it both count. The chart includes the projected remainder of the run. Time and doses are illustrative.')+'</p>'+
 '<details><summary>'+l('Смета и допущения','Costs and assumptions')+'</summary>'+facts(g)+
 '<p>'+l('Три деления работы. Время или второй мастер добавляют до одной трети. Дальше влияет уход. У обоих проектов одинаковые очаг, проём, случайная последовательность и часы. Вывоз декораций уменьшает запас топлива. Помпа расходует воду из бака. Кладка над аркой замедляет прогрев кровли. Эти работы предложены по аналогии с практикой театров XIX века. Точная оснастка этого зала неизвестна. Цены и коэффициенты вымышлены. Эвакуация не моделируется.','Three measures of labour. Time or a second worker adds up to one third. Upkeep then changes the fit. Both projects share the same ignition, portal, random sequence and clock. Moving scenery out reduces fuel. The hand pump draws on a finite tank. Masonry above the arch slows heat reaching the roof. These proposals draw on period practice. We do not know the exact equipment here. Costs and weights are fictional. The model does not simulate evacuation.')+'</p>'+
 '<p>'+l('Край пересекает черту на высоте 0,55 м. Условный порог наблюдения в ложе — 0,25. Модель переноса усредняет три объёма и вводит задержку для ложи. Тепло рассчитывается отдельно.','The edge crosses chalk at 0.55 m. The illustrative box threshold is 0.25. Tracer is averaged in three volumes, with a delayed box observation. Heat is separate.')+'</p>'+
 cap(l('Дозы · ремонт / утрата','Dose · repair / loss'))+ZONES.map(z=>row(labelZone(z),DOSE_REPAIRABLE[z]+' / '+DOSE_LOST[z])).join('')+
 '<p>'+l('Победа требует локализации и сохранности всех трёх зон после 60 секунд модели. Повреждения, падение люстры и движение обломков поставлены по событиям. Это художественная гипотеза, непригодная для оценки безопасности.','Containment and three serviceable zones after 60 model seconds constitute a win. The lamp and breakaway pieces follow choreographed motions triggered by events. This is an artistic hypothesis, unsuitable for safety decisions.')+'</p></details>'+
 '<details><summary>'+l('Ширина портала и неопределённость','Width and uncertainty')+'</summary><p>'+l('Источники указывают разные размеры. Повторяем решение, меняя только ширину. Иные неизвестные параметры могут изменить вывод.','Sources give different measurements. We vary width alone and repeat your revision. Other unknowns could change the result.')+'</p>'+
 summary.rows.map(x=>row(x.portalWidth.toFixed(2)+l(' м',' m'),whoFirst(x.predictionOutcome)+' · '+(x.saved?l('спасён','saved'):l('потери','loss')))).join('')+
 '<p class="fine"><a target="_blank" rel="noopener" href="https://archive.org/details/lestreizesalles00lasagoog/page/238/mode/1up">Lasalle, p. 238</a> · <a target="_blank" rel="noopener" href="https://archive.org/details/trucsetdcorsexpl00moyn/page/195/mode/1up">Moynet, p. 195</a> · <a target="_blank" rel="noopener" href="https://www.artlyrique.fr/dicos/Gounod%20-%20Landormy.html">Landormy</a></p></details>'+
 '<details><summary>'+l('Сверить с хроникой','Check against history')+'</summary><p>'+l('По воспоминаниям Лане, около 23:15 пожарные заметили опасность. В 00:30 он дошёл сквозь дым до оркестра. Примерно через час горел зал, ещё через час — фойе. К четырём огонь остановился у стен бывшего особняка. Утром ещё обрушались перекрытия. Часы показывают только отметки из свидетельств. По запискам Альбера де Ласаля, около трёх упала люстра и обвалился потолок фойе. Механизм обрыва восстановлен условно. Модель стартует от условного очага. Её секунды не сопоставимы со временем свидетелей. В обеих расчётных версиях добавлен условный противопожарный занавес.','Lanet recalls the firemen being alerted around 23:15. At 00:30 he reached the orchestra through smoke. An hour later the hall was burning and an hour after that, the foyer. By four the fire had stopped at the former mansion’s walls. Collapses continued into the morning. The watch steps through reported times. Albert de Lasalle places the fall of the chandelier and the collapse of the foyer ceiling at about three. We imagined how the suspension failed. Model seconds from a hypothetical ignition do not map to eyewitness times. Both simulations include a hypothetical fire curtain.')+'</p>'+
 '<p class="fine"><a target="_blank" rel="noopener" href="https://archive.org/details/lestreizesalles00lasagoog/page/274/mode/1up">Albert de Lasalle · 1875 · p. 274</a></p>'+
 row(l('Зал · расчёт слева','Hall · base'),condition(p.base.at(LAST_TICK).zones.hall.damage))+
 row(l('Зал · мой расчёт','Hall · mine'),condition(p.choice.at(LAST_TICK).zones.hall.damage))+btn('leaf:4',l('К свидетельству','Read testimony'),'under')+'</details>'
}
export function showSection(g:Game){
 paintTracer(g);readFirst(g);
 const p=g.pair;
 [p.base,p.choice].forEach((run,i)=>{
  const el=document.getElementById('curve'+i) as HTMLCanvasElement;if(!el)return;
  const {ctx,w,h}=canvas2d(el);drawSection(ctx,w,h,run,p.tick,g.prefs.lang);
  el.setAttribute('aria-label',sectionReadout(run,p.tick,g.prefs.lang));
  const reading=instrument(run,p.tick),f=run.at(p.tick);
  const summary=l('Зазор ','Gap ')+f.gapM.toFixed(2)+l(' м',' m')+' · '+l('Открыто ','Open ')+reading.effectiveM2.toFixed(1)+l(' м²',' m²');
  const where=document.getElementById('brief'+i);if(where)where.textContent=summary;
 });
 const clock=document.querySelector<HTMLInputElement>('#sectionTime')!;
 clock.value=String(p.tick);document.getElementById('sectionOut')!.textContent=seconds(p.tick,2)+l(' с',' s')+' · '+p.tick;
 const a=p.base.at(p.tick),b=p.choice.at(p.tick);
 const ruler=document.getElementById('curveGauge') as HTMLCanvasElement;
 const glass=canvas2d(ruler);
 drawGauge(glass.ctx,glass.w,glass.h,p.base,p.choice,p.tick,g.prefs.lang);
 const reading=gaugeSample(p.base,p.choice,p.tick),d=reading.deltaGapM;
 ruler.setAttribute('aria-label',gaugeReadout(p.base,p.choice,p.tick,g.prefs.lang));
 const delta=Math.abs(d)<.1?Math.abs(d*1000).toFixed(2)+l(' мм',' mm'):Math.abs(d).toFixed(3)+l(' м',' m');
 const difference=d===0?l('Один уровень','Same height'):l('Мой край ','My edge is ')+(d<0?l('ниже на ','lower by '):l('выше на ','higher by '))+delta;
 document.getElementById('micron')!.textContent=difference+' · '+l('шаг 1/30 с','step 1/30 s');
 const gap=(n:number)=>n.toFixed(2)+l(' м',' m');
 const chart=document.getElementById('dualStrip') as HTMLCanvasElement;
 const chartArea=canvas2d(chart);
 drawStrip(chartArea.ctx,chartArea.w,chartArea.h,p.base,p.choice,p.tick,g.prefs.lang);
 chart.setAttribute('aria-label',stripReadout(p.base,p.choice,p.tick,g.prefs.lang));
 const x=instrument(p.base,p.tick),y=instrument(p.choice,p.tick);
 const twins=(a:number,b:number,d:number,unit='')=>a.toFixed(d)+' → '+b.toFixed(d)+unit;
 document.getElementById('diag-live')!.innerHTML=row(l('Просвет · слева → справа','Gap · base → revision'),gap(a.gapM)+' → '+gap(b.gapM))+
 row(l('Открытая площадь с прогаром','Total opening incl. breach'),twins(x.effectiveM2,y.effectiveM2,2,l(' м²',' m²')))+
 row(l('Прогар полотна','Screen breach'),twins(x.breach*100,y.breach*100,1,' %'))+
 row(l('Проба в ложе · порог ','Box sample · threshold ')+x.detect,twins(x.box,y.box,3))+
 row(l('Очаг · условная мощность','Source · relative intensity'),twins(x.fire,y.fire,3))+
 ZONES.map(z=>row(labelZone(z)+' · D',a.zones[z].dose.toFixed(2)+' → '+b.zones[z].dose.toFixed(2))).join('')+
 row(l('Примесь · внутри + выведено','Tracer · inside + removed'),b.balance.inside.toFixed(2)+' + '+b.balance.removed.toFixed(2)+' ≈ '+b.balance.emitted.toFixed(2))
}
function options(g:Game){
 return '<div class="titlemark">'+identity()+cap('Paris &nbsp;·&nbsp; 1821 — 1873')+'</div><h2>'+master()+'</h2>'+
 '<p class="lead">'+l('Что, если бы мы построили иначе?','What if we had built it differently?')+'</p>'+
 (contest?'':'<div class="choices">'+tab('language:ru','Русский',g.prefs.lang==='ru')+tab('language:en','English',g.prefs.lang==='en')+'</div>')+
 '<div class="choices">'+tab('quality:low',l('Лёгкая графика','Light graphics'),g.prefs.quality==='low')+tab('quality:high',l('Точная графика','Fine graphics'),g.prefs.quality==='high')+'</div>'+
 '<div class="choices">'+tab('steady',l('Стабильный горизонт','Stable horizon'),g.prefs.stable)+tab('sound',l('Звук','Sound')+' '+(g.prefs.audio?'✓':'×'),g.prefs.audio)+'</div>'+
 '<p class="fine">'+l('Тяните кадр, чтобы осмотреться. Пробел ставит рассказ на паузу. Стрелки перематывают. При выборе переведите фокус клавишей Tab, подтвердите через Enter. Двойное нажатие вернёт взгляд.','Drag to look around. Space pauses the story. Arrows rewind or advance. Use Tab to choose a button and Enter to confirm. Double tap to reset the view.')+'</p>'+
 '<div class="dialog-actions">'+btn('close',l('Вернуться','Return')+icon('arr'),'action ink')+
 (g.unlocked?btn('version',l('К смете','Open estimate'),'action outline')+btn('receipt',l('Код сохранения','Save code'),'under'):'')+
 btn('vision',l('Пройти в ложу · 1821','Walk to the box · 1821'),'under')+
 btn('restart',l('Смотреть с начала','Watch from the start'),'under')+btn('hands',l('Действовать самому · с начала','Play each scene from the start'),'under')+btn('quick',l('К выбору за 25 секунд','Reach the choice in 25 seconds'),'under')+
 btn('demo',l('Автоповтор','Watch replay'),'under')+'</div>'+
 '<p class="fine">'+l('Семья, жезл и предчувствие на премьере вымышлены. Ласаль описал падение люстры. Мы восстановили его по-своему.','The family, the baton and the opening-night vision are fictional. Lasalle reported the fall of the chandelier. We reconstructed its motion.')+'</p>'
}
import {atlasPage} from '../atlas';
export function dossier(g:Game){
 if(g.overlay==='encore'&&g.encore)return encorePage();
 if(g.overlay==='walk'&&g.walk)return walkPage(g.walk)
 if(g.overlay==='proof'&&g.proof)return comparisonPage(g.proof)
 if(g.overlay==='city')return atlasPage(g.prefs.lang);
 let html='';
 if(g.overlay==='places')html=places(g);
 if(g.overlay==='hours')html=hours(g);
 if(g.overlay==='analysis')html=diagnostics(g);
 if(g.overlay==='options')html=options(g);
 if(g.overlay==='receipt')html=archiveCode(g);
 if(g.overlay==='acoustic')html=phonautograph(g);
 if(g.overlay==='book')html=familyBook(g);
 if(g.overlay==='finish')html=finish(g);
 if(g.overlay==='lab')html=inquiry(g);
 if(g.overlay==='print')html=printDialog(g);
 return '<section class="paper spread '+g.overlay+'">'+mini('close','close',l('Закрыть','Close'),'dismiss')+'<div class="pages">'+html+'</div></section>'
}

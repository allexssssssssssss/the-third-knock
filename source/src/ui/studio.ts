import {EMPTY_VIEW,measureCost,protections,selected,BASELINE,type View,type XYZ,type Protection} from '../contracts';
import {CARE_COST,FABRIC_COST,JAM_FREE_FIT} from '../sim/constants';
import {computeEstimate} from '../sim';
import {brigade} from '../sim/brigade';
import {COINS,dateOf} from '../app/experiment';
import type {Game,Station} from '../app/session';
import {balcony,serviceCameras,type Shot} from '../director/camera';
import type {Stage} from '../director/stage';
import {bench,fitFor,workshopCamera} from './workshop';
import {l,btn,tab,icon,cap} from './print';
import {header} from './story';
import {upkeep,job,cloth} from './pair';
import {heatTest,sampleChoice} from './samples';
import {measureName} from './roomLabels';
import {controls,dropHandle,testCamera,testPin} from './drop';
import {drawing} from './drawing';
import {dispatchLens,loftLens} from '../app/dispatch';
import {orderSlip} from './dispatch';
import {openingPrompt} from './premiere';
import {cut,tender} from './cuts';

const heading=()=>({
 overview:l('Что вы измените?','What would you change?'),
 joint:l('Защитный занавес','Fire curtain'),
 seam:l('Стык направляющей','Guide joint'),
 service:l('Уход за занавесом','Fire curtain care'),
 attic:l('Чердак','Loft'),
 store:l('Декорации','Scenery'),
 water:l('Вода','Water supply'),
 plan:l('Чертёж и смета','Plan & costs'),
 forecast:l('Что случится раньше?','What happens first?')
});
type Pin='joint'|Protection;
const anchors:Record<Pin,XYZ>={
 attic:[-3.5,13.55,-.14],joint:[6.3,4.6,.12],store:[-5.32,2.28,-2.16],water:[5.56,1.28,1.67]
};
const pinOrder:Pin[]=['joint','attic','store','water'];
const pct=(n:number)=>Math.round(100*n)+'%';
const price=(n:number)=>n+(l(' мон.',' coins'));
const label=(name:string,value:string)=>'<span>'+name+'</span><strong>'+value+'</strong>';
const line=(a:string,b:string)=>'<div class="studio-row">'+label(a,b)+'</div>';
const explain=(t:string)=>'<p class="design-note">'+t+'</p>';
const block=(html:string)=>'<div class="choices studio-picks">'+html+'</div>';
const pick=(key:string,des:string,tag:string,on:boolean)=>tab(key,'<strong>'+des+'</strong><small>'+tag+'</small>',on);
const go=(s:Station,t:string)=>btn('station:'+s,t+icon('arr'),'under go-part');
function balance(g:Game){
 const left=COINS-g.pair.estimate.cost;
 return '<span class="remaining'+(left<0?' over':'')+'">'+(left<0?l('Не хватает ','Short by ')+price(-left):l('Осталось ','Left ')+price(left))+'</span>'
}
function overview(g:Game){
 const p=g.pair,i=p.input,e=p.estimate,h=heading();
 const active={joint:i.work!==BASELINE.work||i.care!==BASELINE.care||i.fabric!==BASELINE.fabric,attic:!!i.attic,store:!!i.store,water:!!i.water};
 const pin=testPin(g),same=iMatch(g),first=same&&!g.experimentCount;
 const beginHere=first&&!g.test.readingFor(i).current;
 const chosen={joint:pin||(beginHere?l('Бесплатная проба','Test for free'):l('Проверить зазор','Test the gap')),attic:l('Стена','Fire wall'),store:l('Отдельный склад','Separate store'),water:measureName('water',true,l)};
 const spots=pinOrder.map(k=>btn('station:'+k,cut(k)+
  '<span class="pin-lines"><strong>'+h[k]+'</strong><small>'+chosen[k]+'</small></span>'+
  (k==='joint'?icon('arr'):tender(measureCost[k],price(measureCost[k]),active[k])),
  'house-pin pin-'+k+(active[k]?' changed':'')+(k==='joint'&&beginHere?' start-test':''),'id="pin-'+k+'" aria-label="'+h[k]+'. '+chosen[k]+
  (k==='joint'?'':'. '+(active[k]?l('В смете ','In plan, '):l('Стоимость ','Cost '))+price(measureCost[k]))+'"'+(k==='joint'?' data-enter':''))+
  '<span class="pin-target" role="presentation" aria-hidden="true" id="hit-'+k+'" data-act="station:'+k+'"></span>').join('');
 const guideCost=e.cost-computeEstimate({...i,work:'accept'}).cost;
 const note=g.experimentCount||i.store||i.attic||i.water||i.care!=='inspect'||i.fabric!=='ordinary'||i.work==='delay'?
  l('Выберите часть зала. Попробуйте сохранить театр.','Pick a part of the house. See if the theatre can reopen.'):
  i.work==='hire'?l('В смете осмотр за '+CARE_COST.inspect+' и второй мастер за '+guideCost+'. Можно изменить оба решения.',
    'The draft includes '+CARE_COST.inspect+' coins for inspection and '+guideCost+' for a second carpenter. You can change both.'):
  l('Осмотр занавеса уже в смете. Его можно отменить в разделе «Уход и ткань».',
    'The plans include curtain inspections. You can remove them under Upkeep & cloth.');
 const opening=g.premiere?openingPrompt(g):null;
 const count=pinOrder.filter(k=>active[k]).length;
 const prompt=first&&!opening?.action?
  (beginHere?l('Сдержите пожар 1873 года за '+COINS+' монет. Для начала испытайте защитный занавес.',
    'Spend up to '+COINS+' coins to contain the 1873 fire. Start by testing the fire curtain.'):
   l('Проба не меняет смету. Выберите работу для сравнения.',
    'The test left the plan unchanged. Choose a job to compare two different designs.')):null;
 const main=same?l('Без изменений','Run unchanged'):l('К сравнению','Compare designs');
 const inspection=l('Осмотр','Inspection')+' · '+price(CARE_COST.inspect);
 const changeCare=btn('station:service',inspection,'edit-inspection','aria-label="'+
  l('В исходной смете осмотр занавеса за '+CARE_COST.inspect+' монет. Изменить уход',
    'The original plan includes '+CARE_COST.inspect+' coins for curtain inspections. Change upkeep')+'"');
 const changes=count?label(l('Изменено','Areas changed'),count+' / 4')+
  (i.care==='inspect'?'<small class="cost-origin">'+changeCare+'</small>':''):
  label(l('В исходной смете','In original plan'),changeCare);
 return '<div class="premise"><h1>'+(prompt?(beginHere?l('1821 · Снова у чертежа','1821 · Back at the plans'):l('Что измените?','What will you change?')):opening?.title??h.overview)+'</h1><p>'+(prompt??opening?.body??note)+'</p>'+(opening?.action??'')+
 (g.lastCode&&g.returned?btn('lastTrial',icon('replay')+l('Последний опыт','Last trial'),'tool recent'):'')+'</div>'+
 '<div class="map-pins">'+spots+'</div>'+
 '<footer class="studio-foot"><div class="quick-facts" aria-live="polite">'+
 '<div class="price-summary">'+label(l('В смете','Plan total'),e.cost+' / '+COINS+l(' мон.',' coins'))+balance(g)+'</div>'+
 '<div class="scope-summary">'+changes+'</div>'+
 '<div class="opening">'+label(l('Открытие','Opening'),dateOf(e.delayDays,g.prefs.lang))+'</div></div>'+
 '<div class="design-actions">'+(i.period?btn('walk',icon('step')+l('Прогулка','Explore'),'tool explore'):'')+btn('station:plan',icon('rule')+h.plan,'tool sketch')+
 btn(p.canPay?'station:forecast':'station:plan',(p.canPay?main:l('Сократить расходы','Adjust costs'))+icon('arr'),p.canPay&&same?'tool unchanged':'action to-night')+
 '</div></footer>'
}

/** Only report a result from the current plan's completed mechanical
 * test. The loft wall cannot seal a gap and the trial cannot certify a
 * smoke-tight curtain under fire. */
export function loftNote(g:Game){
 const current=g.test.readingFor(g.pair.input).current;
 const wall=l('Стена замедляет нагрев купола. ','The wall slows the heating of the dome. ');
 if(!current)return wall+l('А дойдёт ли занавес до пола? Проверьте его отдельно.',
   'Test the curtain separately to see if it reaches the floor.');
 if(current.gapM<=.001)return wall+l('На пробе занавес опустился до пола и закрыл щель.',
   'In your test the curtain reached the floor and closed the gap.');
 const gap=current.gapM.toFixed(2).replace('.',l(',','.'));
 return wall+l('При пробе внизу осталась щель '+gap+' м. Через неё может пройти дым.',
   'Your test left a '+gap+' m gap at the floor. Smoke can pass through it.')
}
function changeRoom(g:Game,k:Protection){
 const on=!!g.pair.input[k],h=heading();
 const options=block(pick(k+':keep',measureName(k,false,l),price(0),!on)+pick(k+':'+selected[k],measureName(k,true,l),price(measureCost[k]),on));
 const source=(s:string)=>'<p class="studio-fine">'+s+'</p>';
 if(k==='store')return explain(on?l('Пять щитов и три рулона на складе.','Five flats and three rolls of canvas are in storage.'):
   l('Пять щитов и три рулона. Потяните бирку вниз для вывоза.','Five flats and three rolls of canvas. Pull the tag down to send them to storage.'))+
  options+
  line(l('Горючее у сцены в модели','Stage fuel in the model'),(on?pct(brigade({}).available)+' → ':'')+pct(brigade(g.pair.input).available))+
  explain(on?l('Сценический занавес и декорации спектакля остались на месте.','The stage curtain and tonight’s scenery stay in place.'):
    l('На смену декораций уйдёт меньше времени. При пожаре огонь сможет перейти на запасные полотна.','Scene changes are quick, but a stage fire can reach the spare canvases.'))+
  source(l('Раздельное хранение упомянуто в постановлении, которое цитирует Gazette des tribunaux 3 апреля 1840 года. Размещение в игре условно.','A regulation quoted in the Gazette des tribunaux on 3 April 1840 called for a separate store. Its location here is imagined.'))+
  go('water',h.water);
 if(k==='attic')return explain(on?l('Над занавесом теперь каменная стена.','A masonry wall now stands above the fire curtain.'):l('Нажмите на кольцо или тяните его вверх до упора. Стена отделит чердак сцены от купола зала.','Click the ring or drag it all the way up to build a wall between the stage loft and the dome.'))+
  options+
  explain(on?loftNote(g):
    l('Даже если занавес закроется, жар может обойти его сверху.','Even with the fire curtain down, heat can pass above it through the loft.'))+
  source(l('Такую стену над аркой описал архитектор Альберт Кавос в 1847 году. Здесь мы проверяем возможную перестройку.','Albert Cavos described this wall above the proscenium arch in 1847. Here it is a proposed retrofit.'))+
  go('store',h.store);
 return explain(l('Пожарные уже дежурят в театре. Дать им собственный запас воды у сцены?','Firemen are already on duty. Should they have their own water supply beside the stage?'))+
  options+
  explain(on?l('Пока есть вода, ручной насос охлаждает очаг. Если огонь уцелеет, он разгорится вновь.','A hand pump cools the source while the tank lasts. Surviving flames may flare up again.'):
    l('Остаётся помощь дежурной команды. В обоих опытах позднее подоспеют дополнительные силы.','The fire watch has to manage with its usual equipment. Reinforcements arrive later in both trials.'))+
  source(l('В парижском Одеоне были насос и резервуары. Размер бака и подача воды в игре условны.','The Odéon in Paris had a pump and reservoirs. The tank size and flow here are illustrative.'))+
  go('plan',l('Сверить смету','Check the estimate'))
}
function barrier(g:Game){
 const p=g.pair,i=p.input,e=p.estimate;
 // A displayed 95% must not imply that a 94.9999% track can close.
 const alignment=(n:number)=>n<JAM_FREE_FIT&&pct(n)===pct(JAM_FREE_FIT)?'&lt;'+pct(JAM_FREE_FIT):pct(n);
 const fit=(first:number,last:number)=>'<div class="fit"><label>'+
  (g.station==='service'?l('Стык за 52 года','Track fit over 52 years'):l('Подгонка стыка','Track fit'))+
  '</label><div><b style="width:'+pct(last)+'"></b><i style="left:'+pct(first)+'"></i></div><span>'+alignment(first)+' → '+alignment(last)+'</span></div>';
 if(g.station==='joint'){
  const zero=computeEstimate({...i,work:'accept'}).cost;
  const workNote=i.initialFit>=1?l('Стык уже подогнан. Доплата и отсрочка его не улучшат.','The joint already fits. Extra time or money won’t improve it.'):
   i.work==='accept'?l('На неровном стыке занавес может застрять.','A rough joint can jam the curtain.'):
   i.work==='hire'?l('Второй мастер точнее подгонит стык к открытию.','A second carpenter improves the fit by opening night.'):
   l('Отсрочка даст время точнее подогнать стык.','Delaying the opening gives the crew time to improve the fit.');
  return controls(g)+cap(l('Стык направляющей · 1821','Curtain track joint · 1821'))+
  block((['accept','hire','delay'] as const).map(k=>{
   const amount=computeEstimate({...i,work:k});
   return pick('work:'+k,job(k),k==='delay'?'+'+amount.delayDays+l(' дн.',' days'):price(amount.cost-zero),k===i.work)
  }).join(''))+
  '<p class="drop-work">'+workNote+'</p>'+
  '<div class="test-next">'+go('seam',l('Рассмотреть стык','Inspect the joint'))+go('service',l('Уход и ткань','Upkeep & cloth'))+'</div>'
 }
 if(g.station==='seam'){
  const initial=computeEstimate({...i,work:'accept'}).cost;
  return explain(i.initialFit>=1?l('Метки уже совпадают. Проверьте, как опустится занавес после 52 лет службы.','The marks already line up. Test how far the curtain drops after 52 years of use.'):
   l('По этой направляющей скользит занавес. Выступ на стыке может его заклинить. Сдвиньте стык или выберите работу ниже.','The curtain slides down this track. A step at the joint can jam it. Drag the joint sideways or choose a job below.'))+
  block((['accept','hire','delay'] as const).map(k=>{
   const cost=computeEstimate({...i,work:k});
   return pick('work:'+k,job(k),k==='delay'?'+'+cost.delayDays+l(' дн.',' days'):price(cost.cost-initial),k===i.work)
  }).join(''))+
  fit(i.initialFit,e.builtFit)+line(l('Открытие','Opening'),dateOf(e.delayDays,g.prefs.lang))+
  go('joint',l('Испытать занавес','Test the fire curtain'))+
  (g.premiere?'<p class="studio-fine">'+l('Чертёж для испытания фиксирован.','The challenge starts from a fixed drawing.')+'</p>':btn('more',g.showMore?l('Скрыть начальные условия','Hide starting conditions'):l('Задать начальную подгонку','Set the initial fit'),'under initial','aria-expanded="'+g.showMore+'"')+
  (g.showMore?cap(l('До работ · в обоих проектах','Before work · both designs'))+block([.5,2/3,1].map((t,k)=>tab('fit:'+k,pct(t),i.initialFit===t)).join('')):''))
 }
 return explain(l('В исходной смете '+CARE_COST.inspect+' монет на осмотр. Он замедляет износ направляющей, по которой скользит занавес. Пропитка замедляет прогар ткани, но щель у пола не закроет.',
    'The original plan sets aside '+CARE_COST.inspect+' coins for inspections. They slow wear on the rails that guide the curtain. Treating the cloth slows burn-through but won’t close a gap at the floor.'))+
 cap(l('Уход за механизмом','Mechanism upkeep'))+
 block((['neglect','inspect','repair'] as const).map(v=>pick('care:'+v,upkeep(v),price(CARE_COST[v]),i.care===v)).join(''))+
 fit(e.builtFit,e.finalFit)+cap(l('Полотно защитного занавеса','Fire curtain cloth'))+
 block((['ordinary','treated'] as const).map(v=>sampleChoice(v,price(FABRIC_COST[v]),v===i.fabric)).join(''))+
 go('joint',l('Проверить спуск занавеса','Test the curtain drop'))
}
function costing(g:Game){
 const p=g.pair,i=p.input,e=p.estimate;
 const part=(s:Station,name:string,v:string,cost:number)=>btn('station:'+s,'<span>'+name+'<b>'+v+'</b></span><strong>'+price(cost)+'</strong>'+icon('arr'),'item-cost');
 const h=heading();
 return '<div class="bill">'+
 part('joint',l('Направляющие','Curtain rails'),job(i.work),e.cost-computeEstimate({...i,work:'accept'}).cost)+
 part('service',l('Уход за 52 года','Upkeep for 52 years'),upkeep(i.care),CARE_COST[i.care])+
 part('service',l('Ткань занавеса','Fire curtain'),cloth(i.fabric),FABRIC_COST[i.fabric])+
 protections.map(k=>part(k,h[k],measureName(k,!!i[k],l),i[k]?measureCost[k]:0)).join('')+'</div>'+
 line(l('Открытие','Opening'),dateOf(e.delayDays,g.prefs.lang))+
 '<p class="studio-fine">'+l('Дуги скамей и выходы показаны по плану Дебре 1821 года. Цена каждой работы указана отдельно.','Bench rows and exits follow Debret’s 1821 plan. Each item adds its own cost to the total.')+'</p>'+
 btn('salvage',l('Разобрать театр до пожара','Dismantle the theatre before the fire'),'under')
}
function predict(g:Game){
 const p=g.pair,same=iMatch(g),opening=g.premiere?openingPrompt(g,true):null;
 const choice=l('Ваш прогноз для правой стороны','Your prediction for the right side');
 return (same?'<p class="match-note baseline-warning">'+l('Вы ещё ничего не меняли. Оба пожара будут одинаковыми.','You haven’t changed the plans. Both fires will be identical.')+'</p>'+go('overview',l('Выбрать работу','Choose a change')):'')+
  (opening&&!same?'<p class="match-note">'+opening.body+'</p>'+opening.action:'')+
  explain(l('Один очаг. Слева исходный проект, справа ваш.','The same fire starts on both sides. Original plan on the left, yours on the right.'))+
  '<p class="forecast-ask">'+choice+'</p>'+
  '<div class="votes">'+tab('guess:mark-first',l('Занавес дойдёт до меловой черты','The fire curtain reaches the chalk line'),p.guess==='mark-first')+
  tab('guess:smoke-first',l('Дым войдёт в первую ложу','Smoke reaches the first box'),p.guess==='smoke-first')+'</div>'+
  '<p class="studio-fine">'+l('Выберите один ответ. Он не влияет на пожар. На часах события хроники, на шкале секунды модели.','Pick one answer. It won’t change the fire. The clock follows the historical account. The slider shows seconds in the model.')+'</p>'+
  go('plan',l('Проверить смету','Review costs'))
}
function iMatch(g:Game){
 const i=g.pair.input;
 return !i.seating&&!i.drape&&!i.aisles&&i.work===BASELINE.work&&i.care===BASELINE.care&&i.fabric===BASELINE.fabric&&!i.store&&!i.water&&!i.attic
}
export function ledger(g:Game){
 const s=g.station,p=g.pair,h=heading(),t=h[s];
 const start='<div class="shade atelier"></div>'+header(g,l('Мастерская','Workshop'),l('1821—1873 · Альтернатива','1821–1873 · What if?'));
 if(s==='overview')return start+overview(g);
 const body=s==='plan'?costing(g):s==='forecast'?predict(g):s==='joint'||s==='seam'||s==='service'?barrier(g):changeRoom(g,s);
 const pin=g.traceMark,title=pin?.link.station===s?
  '<p class="trace-pencil">'+icon('pen')+'<span><b>'+l(pin.find.ru,pin.find.en)+'</b> '+l(pin.link.ru,pin.link.en)+'</span></p>':'';
 const action=!p.canPay&&s!=='plan'?btn('station:plan',l('Исправить смету','Adjust costs')+icon('arr'),'action ink'):
 s==='forecast'?btn('run',(!p.guess?l('Выберите прогноз','Pick a prediction'):iMatch(g)?l('Запустить без правок','Run unchanged'):l('Сравнить пожары','Compare fires'))+icon('arr'),'action ink',!p.guess||!p.canPay?'disabled':''):
 s==='plan'?btn('station:forecast',l('К сравнению','Compare designs')+icon('arr'),'action ink',!p.canPay?'disabled':''):
 btn('station:overview',l('Готово','Done')+icon('arr'),'action ink');
 return start+(s==='joint'?dropHandle():s==='seam'?bench(g):s==='service'?heatTest(p.input.fabric):s==='plan'?drawing(p.input):s==='store'||s==='attic'?orderSlip(!!p.input[s],s):'')+
 '<aside class="ledger paper studio-panel" aria-label="'+t+'"><div class="scrollpage">'+
 btn('station:overview',icon('back')+l('Весь зал','Whole house'),'under home','data-enter')+
 '<h1>'+t+'</h1>'+title+body+'</div><div class="stamp-row"><div aria-live="polite"><strong>'+p.estimate.cost+' / '+COINS+l(' мон.',' coins')+'</strong>'+balance(g)+'</div>'+action+'</div></aside>'
}
const close:Partial<Record<Station,Shot>>={
 ...serviceCameras,
 service:{pos:[4.89,4.1,4.36],look:[4.9,5.15,.15],roll:0,mask:0,fov:57}
};
export function studioView(g:Game){
 const s=g.station,e=g.pair.estimate;
 const closure=s==='seam'?.65:s==='service'?.75:s==='forecast'?.55:.034;
 const state:View={...EMPTY_VIEW,age:s==='service'?1:0,time:7,
   device:{fit:s==='service'||s==='forecast'?e.finalFit:fitFor(g),closure,jammed:false}};
 if(s==='seam')return {camera:workshopCamera(),state};
 if(s==='joint'){
  const m=g.test.value;
  state.age=1;state.device={fit:e.finalFit,closure:m.closure,jammed:m.jammed};
  return {camera:testCamera(),state}
 }
 if(s==='overview'||s==='plan')return {camera:{...balcony,viewCentre:[.5,innerWidth>innerHeight?.452:.5] as [number,number]},state};
 const ledger=document.querySelector('.ledger')?.getBoundingClientRect();
 const stack=innerWidth<=690&&innerHeight>575||
  (s==='service'&&innerWidth<=520&&innerHeight>=480&&innerWidth<=innerHeight)||
  ((s==='store'||s==='attic')&&innerWidth<=520&&innerHeight>=420&&innerWidth<=innerHeight);
 if(s==='store'||s==='attic')return {camera:(s==='store'?dispatchLens:loftLens)(innerWidth,innerHeight,ledger?.left??innerWidth*.55,ledger?.top??innerHeight*.41,stack),state};
 const width=ledger?.left??innerWidth*.55;
 const x=stack?.5:width/innerWidth/2;
 const y=stack?((ledger?.top??innerHeight*.41)+55)/(innerHeight*2):.493;
 const camera:Shot={...(close[s]??balcony),viewCentre:[x,y]};
 if(stack&&s!=='water'&&s!=='service')camera.fov=90;
 return {camera,state}
}
/** Keep the lettering outside the proscenium. Leader ends are located by
 * projection of the guide, upper partition, spare flats and pump position. */
export function drawPins(stage:Stage,g:Game,ctx:CanvasRenderingContext2D,w:number,h:number){
 if(g.station!=='overview')return;
 const slim=w<760||w/h<1.09;
 ctx.save();ctx.lineWidth=1;ctx.strokeStyle='#ffe0a5';ctx.shadowColor='#160805';ctx.shadowBlur=4;
 for(const k of pinOrder){
  const el=document.getElementById('pin-'+k);
  if(!el)continue;
  const target=stage.lens.project(anchors[k]),x=target.x*w,y=target.y*h;
  const left=k==='attic'||k==='store',top=k==='joint'||k==='attic';
  const width=el.offsetWidth,height=el.offsetHeight;
  const edge=Math.max(12,Math.min(65,w*.052));
  const x0=left?Math.max(edge,Math.min(w*.24-width*.5,x-width-42)):Math.min(w-edge-width,Math.max(w*.76-width*.5,x+42));
  const row=top?(slim?(left||h<380?.402:.345):.39):(slim?.587:.665);
  const y0=h*row-height*.5;
  el.style.left=x0+'px';el.style.top=y0+'px';
  const hit=document.getElementById('hit-'+k)!;
  hit.hidden=!target.on;
  if(!target.on)continue;
  hit.style.left=x+'px';hit.style.top=y+'px';
  ctx.beginPath();const narrow=w<580,px=narrow?Math.max(x0+14,Math.min(x0+width-14,x)):(left?x0+width-2:x0+2),py=narrow?(y<y0?y0:y0+height):y0+height*.5;
  ctx.moveTo(px,py);if(!narrow)ctx.lineTo(px+(x-px)*.43,py);ctx.lineTo(x,y);ctx.stroke();
  ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle='#251305';ctx.fill();ctx.stroke();
  ctx.fillStyle='#ffe3a4';ctx.fillRect(x-1.7,y-1.7,3.4,3.4)
 }
 ctx.restore()
}

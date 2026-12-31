import {wayKey,wayPanel} from './ways';
import {FPS,LAST_TICK} from '../contracts';
import {postLive} from '../firePost';
import {liveRack} from '../rackTrace/reading';
import {chalkHandle} from './waterMark';
import {beamHandle} from './beamMark';
import {drawPlumb,plumbPage} from './plumb';
import {Vector3,type Camera} from 'three';
import type {Walk} from '../app/walk';
import {clothBack,clothPage,dabDot,showCloth} from './wallCloth';
import {finds,type Find} from '../app/inspection';
import {questionFor} from '../app/markedTrace';
import {l,btn,icon,mini} from './print';

function original(f:Find,hasPump:boolean,depot:boolean){
 switch(f.id){
  case 'lamp':return l('Запомните высоту латунного обода. После пожара найдите его на той же оси зала.','Look at the height of the brass ring. After the fire, find it on the same axis of the hall.');
  case 'rail':return l('За барьером начинается оркестровая яма. Присмотритесь к обивке со стороны зала.','The orchestra pit begins beyond this rail. Look at the covering on the audience side.');
  case 'notch':return l('Проведите взглядом по дереву. Здесь плотник оставил свой знак.','Follow the grain of the wood. This is where the carpenter left his mark.');
  case 'soot':return l('Отсюда видна стена над бра и верх двери ложи. Сравните их после пожара.','Look above the sconce and across the top of the box door. Compare them after the fire.');
  case 'bench':return l('Здесь плотник строгал брус. Проверьте столешницу его уровнем.','The carpenter planed the beam here. Try his level on the worktop.');
  case 'rack':return depot?
   l('Пять пазов пусты. На складе пять щитов и три рулона.','Five empty slots. The five flats and three rolls are in storage.'):
   l('За картиной с аркой ещё четыре щита. Внизу и у стойки три рулона.','Four flats stand behind the painted arch. Two rolls lie below, one stands upright.');
  case 'post':return hasPump?
   l('Бак полон. Посмотрите, когда остановится рычаг насоса.','The tank is full. Watch for the moment the pump handle stops.'):
   l('У кулис стоят вёдра и багор. Здесь можно поставить насос с баком.','Buckets and a hook stand in the wings. You can fit a pump and tank here.');
  case 'beam':return l('Поперечина поднята над сценой. Сможет ли она дойти до пола?','The bottom beam hangs above the stage. Will it reach the floor?');
  case 'foyer-slab':return l('Проследите по карнизу до края потолочной панели. Запомните стык.','Follow the cornice to the edge of the ceiling panel. Look at the joint.');
  case 'dance-mirror':return l('Посмотрите на раму и верхний край зеркала в танцевальном фойе.','Look at the frame and the top edge of the mirror in the rehearsal room.');
  case 'staircase-sconce':return l('С верхнего марша видны плафон и светлая стена над ним.','From the upper flight, look at the shade and the pale wall above it.');
  default:return l('Сравните низ и верх проёма, когда вернётесь сюда после пожара.','Compare the foot of the doorway and its lintel when you return after the fire.')
 }
}
const label=(f:Find)=>l(f.ru,f.en);
const active=(e:HTMLElement,yes:boolean)=>{
 const value=String(yes);if(e.getAttribute('aria-pressed')!==value)e.setAttribute('aria-pressed',value)
};
const write=(e:HTMLElement,value:string)=>{if(e.textContent!==value)e.textContent=value};
export function inspectionPage(w:Walk,menu:string,pad:string,hints:string){
 const trip=w.tour!;
 const map=l('Открыть план и выбрать путь','Open the floor plan and choose a route');
 const planButton='<button class="open-plate" title="'+map+' · M" aria-keyshortcuts="M" aria-label="'+map+'">';
 const back=trip.origin==='finish'?l('К результату','Back to result'):trip.origin==='entry'?l('К началу истории','Back to the opening'):l('Вернуться','Go back');
 return '<section class="walk survey" aria-label="'+l('Осмотр театра','Inspect the theatre')+'">'+
 '<div id="walk-pan" tabindex="0" aria-label="'+hints+'"></div>'+
 '<header><div class="walk-door"><label for="walk-point"></label><select id="walk-point" aria-label="'+l('Место на плане','Place on the plan')+'">'+menu+'</select></div>'+
 wayKey()+
 '<div class="survey-phases" role="group" aria-label="'+l('Сравнить с этого места','Compare from here')+'">'+
 btn('surveyView:before',l('До пожара','Before'),'','aria-keyshortcuts="R"')+
 btn('surveyView:after',trip.comparison?l('Ваш итог','Your result'):l('После','After'),'','aria-keyshortcuts="R"')+
 (trip.comparison?btn('surveyView:base',l('База','Base result'),'','aria-keyshortcuts="B"'):'')+'</div>'+
 btn('tracePlan',icon('pen')+l('К чертежу','Edit plans'),'trace-plan','title="'+l('Отметить место и перейти в мастерскую','Mark this spot and open the workshop')+'" hidden')+
 planButton+icon('compass')+'</button>'+mini('close','close',back,'walk-exit')+'</header>'+
 wayPanel()+'<div class="trace-place">'+finds.map(f=>btn('notice:'+f.id,'<span></span>','trace-dot','aria-label="'+label(f)+'" hidden')).join('')+dabDot()+'</div>'+
 '<footer><figure>'+planButton+'<canvas aria-hidden="true" width="396" height="224"></canvas><strong>'+l('План','Map')+' <kbd>M</kbd></strong></button><figcaption></figcaption></figure>'+
 '<div class="trace-work"><div class="trace-slip" role="status" hidden>'+btn('traceDetail','','trace-macro','hidden')+clothPage()+'<small></small>'+btn('tracePath','','trace-route','aria-keyshortcuts="F" hidden')+'<p></p><details class="trace-before" hidden><summary></summary><span></span></details></div>'+
 '<div class="trace-actions">'+btn('notice','','trace-check','aria-keyshortcuts="Space"')+
 btn('traceReplay',icon('replay')+l('Вернуться к пожару','Rewind the fire'),'trace-replay','hidden')+
 clothBack()+btn('surveyPass','','trace-link','hidden aria-keyshortcuts="F"')+
 btn('surveyCycle',l('Другой след','Next trace'),'trace-cycle','hidden')+
 btn('close','<small>'+finds.length+' / '+finds.length+'</small>'+(trip.comparison?l('К итогам','Results'):back),'trace-done','hidden')+'</div>'+
 '<p class="trace-keys"><span></span>'+
 '<em>'+l('Стрелки для движения · тяните для обзора','Hold arrows to walk · drag to look')+'</em></p></div>'+
 pad+'</footer>'+chalkHandle()+plumbPage()+beamHandle()+
 '<div class="trace-clock" hidden>'+
 '<div class="trace-stamp"><b></b><small class="tank-hint" hidden>'+l('↕ Тяните метку для перемотки','↕ Drag the mark to replay')+'</small>'+
 '<small class="tank-hint edge-hint" hidden>'+l('↕ Тяните брус для перемотки','↕ Drag the beam to replay')+'</small><output for="trace-time"></output></div>'+
 '<div class="trace-ruler"><div class="trace-ribbon"><i></i></div>'+
 '<input id="trace-time" aria-label="'+l('Время пожара в модели','Fire time in the model')+'" title="'+l('Тяните по шкале. ← → по одному такту, Shift по секунде','Drag in time. ← → one frame, Shift one second')+'" type="range" min="0" max="'+LAST_TICK+'" step="1" value="0"></div>'+
 '<div class="trace-transport">'+btn('notice','','trace-play','aria-keyshortcuts="Space"')+
 btn('traceCue','','trace-centre','')+btn('traceLine','','trace-line','aria-keyshortcuts="F" hidden')+btn('traceAgain',icon('replay')+l('8 с','8 s'),'trace-again','title="'+l('Повторить восемь секунд','Replay eight seconds')+'"')+
 '</div></div></section>'
}

export function drawFinds(c:CanvasRenderingContext2D,w:Walk,project:(x:number,z:number)=>[number,number]){
 const tour=w.tour;if(!tour&&!w.walking)return;
 c.save();c.lineWidth=3;c.strokeStyle='#251712';
 for(const p of tour?.links(w)??[]){
  const [x,y]=project(p.x,p.z);c.fillStyle=tour!.permits(w.room,p.x,p.z)?'#A8D9DD':'#cf5a3b';c.strokeRect(x-5,y-5,10,10);c.fillRect(x-5,y-5,10,10)
 }
 if(w.walking){
  c.save();c.beginPath();c.moveTo(...project(w.x,w.z));c.setLineDash([6,5]);
  for(const p of w.route)c.lineTo(...project(p.x,p.z));
  c.strokeStyle='#ffdc99';c.lineWidth=3.5;c.stroke();c.restore()
 }
 if(tour)for(const f of finds){
  if(f.room!==w.room)continue;
  const p=tour.point(f);
  const [x,y]=project(p.x,p.z);
  c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fillStyle=tour.found.has(f.id)?'#BBCCA1':'#FFBD55';c.fill();c.stroke()
 }
 c.restore()
}

const v=new Vector3();
export function updateInspection(page:HTMLElement,w:Walk,camera:Camera|undefined,id:string,room:string,places:Record<string,string>){
 const trip=w.tour!,run=trip.run,lang=l('ru','en')==='ru'?'ru':'en';
 const q=<T extends HTMLElement=HTMLElement>(sel:string)=>page.querySelector<T>(sel)!;
 const library=w.room==='library';
 const name=library?l('Библиотека · реконструкция','Library · reconstruction'):room+(trip.comparison?l(' · опыт',' · trial'):l(' · модель',' · model'));
 write(q('.walk-door label'),name);
 const select=q<HTMLSelectElement>('#walk-point');if(select.value!==id)select.value=id;
 const base=q('[data-act="surveyView:base"]');
 const before=q('[data-act="surveyView:before"]'),after=q('[data-act="surveyView:after"]');
 const clip=trip.replay,measuring=!!trip.plumb;
 const focused=trip.reading,plan=q<HTMLButtonElement>('.trace-plan');
 plan.hidden=trip.origin==='entry'||!!clip||measuring||!focused||trip.before||trip.needsInspection||!questionFor(focused.id)||!trip.close(w,focused);
 drawPlumb(page,w,camera);
 const exit=q('.walk-exit'),clock=q('.trace-clock');
 const back=clip||measuring?l('К находке','Back to trace'):trip.origin==='finish'?l('К результату','Back to result'):trip.origin==='entry'?l('К началу истории','Back to the opening'):l('Вернуться','Go back');
 if(exit.title!==back){exit.title=back;exit.setAttribute('aria-label',back)}
 clock.hidden=!clip;
 page.classList.toggle('viewing-fire',!!clip);
 write(before,clip||measuring?back:library?l('Ночь','Night'):l('До пожара','Before'));
 after.hidden=(!!clip||measuring)&&!trip.comparison;
 write(after,clip?l('Ваш пожар','Your fire'):library?l('Утро','Morning'):trip.comparison?l('Ваш итог','Your result'):l('После','After'));
 active(before,!clip&&trip.before);active(after,clip?!clip.base:!trip.before&&(library||trip.layer==='after'));
 if(base){
  base.hidden=library;active(base,clip?clip.base:trip.layer==='base'&&!library);
  write(base,clip?l('База','Base fire'):l('База','Base result'))
 }
 if(measuring)return;
 if(clip){
  const local=clip.jumpCue;
  const seconds=(n:number)=>(n/FPS).toFixed(2).replace('.',l(',','.'))+l(' с',' s');
  const pct=(n:number)=>(100*n/LAST_TICK).toFixed(4)+'%';
  let heading=clip.isOther?l('Тот же момент','Same instant'):clip.cue.title;
  if(clip.trace==='beam'){
   const f=clip.run.at(clip.tick),gap=f.gapM.toFixed(2).replace('.',l(',','.'));
   heading=f.gapM===0?l('Брус на полу · 0,00 м','Beam down · 0.00 m'):(f.jammed?l('Заело · зазор ','Jammed · gap '):l('Зазор под занавесом · ','Curtain gap · '))+gap+l(' м',' m')
  }
  if(clip.trace==='post')heading=postLive(clip.run,clip.tick,lang);
  if(clip.trace==='rack')heading=liveRack(clip.run,clip.tick,lang);
  write(q('.trace-stamp b'),heading);
  const stamp=l('Время модели · ','Model time · ')+seconds(clip.tick);
  write(q('.trace-stamp output'),stamp);
  const range=q<HTMLInputElement>('#trace-time');
  if(range.valueAsNumber!==clip.tick)range.value=String(clip.tick);
  range.setAttribute('aria-valuetext',clip.trace==='post'||clip.trace==='beam'||clip.trace==='rack'?heading+' · '+stamp:stamp);
  clock.style.setProperty('--at',pct(clip.tick));
  clock.style.setProperty('--start',pct(clip.cue.start));
  clock.style.setProperty('--end',pct(clip.cue.end));
  clock.style.setProperty('--event',pct(clip.cue.tick));
  const play=q('.trace-play'),status=clip.playing?'pause':'play';
  if(play.dataset.status!==status){
   play.dataset.status=status;
   play.innerHTML=icon(status)+(clip.playing?l('Пауза','Pause'):l('Пуск','Play'))
  }
  const line=q('.trace-line');
  line.hidden=!clip.canFollow;
  if(clip.canFollow){
   write(line,clip.alongLine?clip.base?l('К посту','To post'):l('К баку','To tank'):l('К очагу','View fire'));
   line.title=clip.alongLine?l('Вернуться к пожарному посту · F','Look back at the fire watch · F'):
    l('Посмотреть от насоса в сторону очага · F','Look from the pump towards the fire · F')
  }
  const cue=q('.trace-centre');
  cue.hidden=!local;q('.trace-again').hidden=!local;
  if(local){
   const dest=clip.pumpDestination;
   const action=dest==='empty'?l('К концу подачи','To last stroke'):dest==='start'?l('К пуску','To first stroke'):
    clip.isOther||clip.trace==='beam'||clip.trace==='post'||clip.trace==='rack'?local.title:l('К событию','Go to event');
   write(cue,action+' · '+seconds(local.tick));
   cue.title=local.title
  }
  return
 }
 write(q('figcaption'),(trip.found.size===finds.length?l('Готово','Complete'):l('Следы','Traces'))+'  '+trip.found.size+' / '+finds.length);
 const progress=String(trip.found.size);
 if(select.dataset.progress!==progress){
  for(const group of select.querySelectorAll('optgroup')){
   const local=finds.filter(f=>f.room===group.dataset.room);
   group.dataset.roomName??=group.label;
   if(!local.length)continue;
   group.label=group.dataset.roomName+' · '+local.filter(f=>trip.found.has(f.id)).length+'/'+local.length
  }
  select.dataset.progress=progress
 }
 const sample=trip.sample,cloth=showCloth(page,w,camera,lang);
 const passage=trip.link(w),next=q('.trace-link');
 next.hidden=!!sample||!passage||!!trip.reading||w.walking;
 if(passage){
  write(next,l('Пройти → ','Enter → ')+places[passage.to]+' · F');
  next.title=l('Войти в переход к соседнему помещению','Enter the passage to the next room')
 }

 const motion=l('WASD · тяните для обзора','WASD to walk · drag to look');
 const layers=library?l('R ночь / утро','R night / morning'):l('R до / после','R before / after')+(trip.comparison?l(' · B сравнить',' · B compare'):'');
 write(q('.trace-keys span'),motion+' · '+layers);
 const current=trip.reading??trip.target??trip.nearest(w);
 const action=q('.trace-check'),cycle=q('.trace-cycle');
 const replay=q('.trace-replay'),event=trip.moment(lang);
 replay.hidden=!event;
 if(event)replay.title=event.title;
 action.hidden=!current||w.guided;
 const dest=trip.nextTrace(w),done=q('.trace-done');
 cycle.hidden=!dest||w.guided;
 done.hidden=!focused||trip.before||trip.found.size!==finds.length;
 if(dest){
  const how=dest.room!==w.room?l('На плане','On the plan'):
   focused?l('Подойти','Walk to'):l('Выбрать','Select');
  const title=how+' · '+label(dest);
  if(cycle.title!==title){
   cycle.title=title;
   cycle.setAttribute('aria-label',cycle.textContent+' · '+title)
  }
 }
 if(current){
  const close=trip.close(w,current);
  const text=cloth?.action??(w.walking?l('Остановиться','Stop walking'):
   trip.returnDoor?l('План → ','Plan → ')+places[trip.returnDoor]:
   trip.reading&&!trip.needsInspection?l('Закрыть','Close note'):close?l('Изучить · ','Inspect · ')+label(current):
   l('Подойти · ','Walk to · ')+label(current)+' · '+trip.range(w,current).toFixed(1).replace('.',l(',','.'))+l(' м',' m'));
  action.dataset.near=String(sample?!sample.taken&&!trip.before:close&&!w.walking);
  write(action,text);
  action.title=sample||w.walking||trip.returnDoor||trip.reading?text:close?l('Осмотреть · пробел','Inspect · Space'):
   l('Идти к предмету по свободному проходу','Follow the clear path to this object')
 }
 const slip=q('.trace-slip');
 const route=q<HTMLButtonElement>('.trace-route'),to=trip.partner;
 route.hidden=!to||!focused||!trip.close(w,focused);
 if(!route.hidden){
  write(route,to==='rack'?l('К декорациям →','To scenery →'):l('В ложу →','To the box →'));
  route.title=l('Перейти по плану к другой находке · F','Go to the other trace on the plan · F')
 }
 const macro=q<HTMLButtonElement>('.trace-macro');
 const bench=focused?.id==='bench';
 const measure=trip.canMeasure;
 macro.hidden=!focused||!bench&&!measure&&focused.id!=='notch'||!trip.close(w,focused);
 if(!macro.hidden){
  if(measure||bench&&!trip.atTools(w))macro.removeAttribute('aria-pressed');
  else active(macro,trip.magnified);
  const title=measure?l('Замерить сбоку','Measure at the side'):bench?!trip.atTools(w)?l('Обойти верстак','Walk around the bench'):
   trip.magnified?l('Снять уровень','Lift level'):l('Поставить уровень','Set level'):
   trip.magnified?l('Общий вид','Wide view'):l('Рассмотреть','Look closer');
  write(macro,title)
 }
 const prior=trip.previous,previous=q<HTMLDetailsElement>('.trace-before');
 previous.hidden=!prior||!focused||focused!==prior.find||trip.layer!=='after';
 if(previous.hidden)previous.open=false;
 else if(prior){
  const first=prior.baseline?l('База','Base design'):l('Прошлый проект','Previous design');
  write(q('.trace-before summary'),first+' · '+prior.cost+l(' мон.',' coins'));
  write(q('.trace-before span'),prior[lang])
 }
 const help=trip.blocked?l('Отсюда прохода нет. На плане можно выбрать другой вход.','No way through from here. Pick another entrance on the plan.'):
  trip.shifted?l('Проход завален. Вы у ближайшего свободного места.','Debris in the way. Moved to the nearest clear spot.'):
  w.walking?'':w.room==='forecourt'?w.z>=3?
  l('С тротуара видно весь вход. Сравните фасад до и после пожара.','From the pavement, compare the façade before and after the fire.'):
  trip.fallenShelter?
  l('Навес рухнул. Пройдите под арками к свободному краю тротуара.','The canopy fell. Follow the step under the arches to the clear pavement.'):
  l('Отойдите к краю тротуара, чтобы увидеть весь вход в театр.','Step back to the kerb for a view of the theatre entrance.'):
  library?l('Здесь показана судьба собрания. Пожар крыла не рассчитан.','The collection has a recorded history. This wing is outside the trial.'):
  trip.before?l('Осмотрите предмет. Вернитесь к нему после пожара.','Look closely. Return to this spot after the fire.'):'';
 slip.hidden=!sample&&!focused&&!help;
 if(cloth){
  write(q('.trace-slip small'),cloth.label);
  write(q('.trace-slip p'),cloth.note)
 }else if(!slip.hidden){
  write(q('.trace-slip small'),focused?label(focused):'');
  const note=bench&&trip.magnified?
   l('На ровной доске остриё совпадает с риской. Сравните до и после пожара.','On a level board the tip lines up with the mark. Compare before and after the fire.'):
   focused?trip.before&&!library?original(focused,!!run.input.water,!!run.input.store):trip.note(focused,lang):help;
  write(q('.trace-slip p'),note)
 }

 // Project into the actual lens, including the slope of each stair. Targets
 // outside this slice of space stay on the plan, never stuck to screen edges.
 for(const f of finds){
  const el=q<HTMLButtonElement>('[data-act="notice:'+f.id+'"]');
  if(!camera||sample||focused||w.walking||!trip.visible(w,f)){el.hidden=true;continue}
  const p=trip.point(f);
  v.set(p.x,p.y,p.z).project(camera);
  const x=(v.x+1)*innerWidth*.5,y=(1-v.y)*innerHeight*.5;
  const show=v.z>-1&&v.z<1&&x>30&&x<innerWidth-30&&y>(innerWidth<760?124:91)&&y<innerHeight-(innerWidth<760?153:125);
  el.hidden=!show;
  if(show){
   el.style.left=x.toFixed(2)+'px';el.style.top=y.toFixed(2)+'px';
   el.dataset.near=String(trip.close(w,f));el.dataset.found=String(trip.found.has(f.id));
   el.title=label(f);
   const dot=el.firstElementChild as HTMLElement;write(dot,trip.found.has(f.id)?'✓':'')
  }
 }
}

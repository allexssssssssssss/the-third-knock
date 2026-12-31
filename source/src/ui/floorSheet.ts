import {walkRooms,walkBounds,type Walk,type WalkRoom} from '../app/walk';
import {roomStops,previewRoute,followPlan,type Aim,type Stop,type Projection,type Spot,type Preview} from '../app/floorSheet';
import {focusPlate,ground,markings,clearPlate,locateMark} from './floorDrawing';
import {l,icon} from './print';

type Names={room:(k:WalkRoom)=>string;places:Record<string,string>};
const stopName=(s:Stop,n:Names)=>s.type==='trace'?l(s.find.ru,s.find.en):n.places[s.to];
const metres=(n:number)=>n.toFixed(1).replace('.',l(',','.'))+l('\u00a0м','\u00a0m');
const tap=(id:string,title:string,body:string)=>'<button data-plate="'+id+'" aria-label="'+title+'" title="'+title+'">'+body+'</button>';

const stopMenu=(w:Walk)=>w.tour?l('Следы и переходы','Traces and passages'):l('Предметы и виды','Objects and views');
function controls(w:Walk,n:Names){
 const library=w.room==='library',t=w.tour;
 const phase=(key:string,name:string)=>'<button data-phase="'+key+'" aria-pressed="false">'+name+'</button>';
 return '<div class="plate-paper">'+
  '<div class="plate-mast"><div><small>'+l('План обхода','Floor plan')+'  ·  '+('0'+(walkRooms.indexOf(w.room)+1)).slice(-2)+' / '+String(walkRooms.length).padStart(2,'0')+'</small><h2 id="plate-title">'+n.room(w.room)+'</h2></div>'+
  (t?'<div class="plate-layers" role="group" aria-label="'+l('Сравнить','Compare')+'">'+
  phase('before',library?l('Ночь','Night'):l('До пожара','Before'))+
  phase('after',library?l('Утро','Morning'):t.comparison?l('Ваш итог','Your result'):l('После','After'))+
  (t.comparison&&!library?phase('base',l('База','Base result')):'')+'</div>':
  '<div class="plate-date">'+(library?w.libraryMorning?l('Утро','Morning'):l('Ночь','Night'):w.openingYear?'1821':l('До пожара','Before the fire'))+'</div>')+
  tap('close',l('Свернуть план','Fold the plan'),icon('close'))+'</div>'+
  '<div class="plate-board"><div class="plate-window"><canvas aria-hidden="true"></canvas>'+
  '<canvas tabindex="0" role="application" aria-label="'+l('Место на плане. Стрелки перемещают отметку, Enter подтверждает.','Map position. Move the marker with arrows and press Enter to confirm.')+'" aria-describedby="plate-info"></canvas></div>'+
  '<div class="plate-rule"><span class="plate-ruler"></span>'+
  '<div class="plate-key"><i></i>'+l('Вы','You')+'<i></i>'+(t?l('След','Trace'):l('Предмет','Object'))+'<i></i>'+(t?l('Переход','Passage'):l('Вид','View'))+'<span><i></i>'+l('Завал','Debris')+'</span></div>'+
  '<div class="plate-zoom">'+tap('out',l('Уменьшить','Zoom out'),'−')+tap('in',l('Увеличить','Zoom in'),'+')+'</div></div></div>'+
  '<div class="plate-notes"><div class="plate-brief"><h3>'+l('Куда пойдём?','Where to?')+'</h3>'+
  '<p>'+l('Укажите место на светлом полу или выберите метку.','Pick a spot on the light floor or choose a mark.')+'</p></div>'+
  '<div class="plate-marks"></div>'+
  '<select aria-label="'+stopMenu(w)+'"></select>'+
  '<div class="plate-answer"><p role="status" id="plate-info"></p>'+
  '<button data-plate="go" disabled></button></div>'+
  '<div class="plate-fine">'+l('Стрелки для выбора · Enter для подтверждения · M свернуть','Arrows to choose · Enter to confirm · M to fold')+'</div></div>'+
  '</div>'
}

function unfold(page:HTMLElement,w:Walk,n:Names,draw:()=>void,steady:()=>boolean){
 const sheet=document.createElement('section'),t=w.tour;
 sheet.className='room-plate';sheet.setAttribute('aria-labelledby','plate-title');
 page.append(sheet);page.classList.add('with-plate');sheet.innerHTML=controls(w,n);
 const q=<T extends HTMLElement=HTMLElement>(s:string)=>sheet.querySelector<T>(s)!;
 const [base,canvas]=sheet.querySelectorAll('canvas');
 const list=q<HTMLSelectElement>('select'),info=q('#plate-info'),go=q<HTMLButtonElement>('[data-plate="go"]');
 let aims=roomStops(w),aim:Aim|undefined,plate:Projection;
 const scales=[1,1.8,3.2];
 let level=0,center:Spot={x:w.x,z:w.z};
 let result:Preview|undefined,was:Aim|undefined,showDebris=false;
 let pan:{id:number;x:number;y:number;at:Spot;drag:boolean;touch:boolean}|undefined;
 const focus=()=>canvas.focus({preventScroll:true});
 const title=(s:Stop)=>stopName(s,n);
 const key=(s:Stop)=>s.type==='gate'?'g'+s.index:s.find.id;
 const marks=q('.plate-marks');
 function fill(){
  const previous=aim;was=undefined;result=undefined;
  aims=roomStops(w);
  if(previous&&previous.type!=='floor')aim=aims.find(s=>key(s)===key(previous));
  list.replaceChildren(new Option(stopMenu(w),''));
  marks.replaceChildren();
  for(const kind of ['trace','gate']){
   const group=document.createElement('optgroup');
   group.label=t?(kind==='trace'?l('Следы','Traces'):l('Переходы','Passages')):
    kind==='trace'?l('Предметы','Objects'):l('Виды','Views');
   for(const s of aims){
    if(s.type!==kind)continue;
    const prefix=s.type==='trace'&&t?.found.has(s.find.id)?'✓ ':s.type==='gate'?(s.index+1)+'. ':'';
    group.append(new Option(prefix+title(s),key(s)));
    if(s.type==='trace'){
     const b=document.createElement('button');b.dataset.pick=key(s);
     b.textContent=prefix+title(s);marks.append(b)
    }
   }
   list.add(group)
  }
  for(const b of sheet.querySelectorAll<HTMLElement>('[data-phase]')){
   b.setAttribute('aria-pressed',String(b.dataset.phase===(w.room==='library'&&!t?.before?'after':t?.layer)))
  }
 }
 function paint(){
  const {width,height}=canvas.getBoundingClientRect();if(width<2||height<2)return;
  plate=focusPlate(w,width,height,scales[level],center);
  showDebris=ground(clearPlate(base,plate),w,plate);
  const step=[.25,.5,1,2,5,10].filter(x=>x*plate.unit<Math.min(96,width*.25)).pop()??.25;
  const scale=q('.plate-ruler');
  scale.style.setProperty('--extent',step*plate.unit+'px');
  scale.textContent=String(step).replace('.',l(',','.'))+l('\u00a0м','\u00a0m');
  q('.plate-key span').hidden=!showDebris;
  q<HTMLButtonElement>('[data-plate="out"]').disabled=level===0;
  q<HTMLButtonElement>('[data-plate="in"]').disabled=level===scales.length-1;
  canvas.classList.toggle('draggable',level>0);
  plot()
 }
 function plot(){
  if(aim!==was){was=aim;result=aim&&previewRoute(w,aim)}
  const r=result;
  markings(clearPlate(canvas,plate),w,plate,aims,aim,r);
  const value=aim&&aim.type!=='floor'?key(aim):'';
  if(list.value!==value)list.value=value;
  for(const b of marks.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.pick===value));
  let action=l('Идти сюда','Walk here'),note='';
  go.disabled=true;
  const gate=aim?.type==='gate'&&!!t,trace=aim?.type==='trace';
  if(r?.kind==='clear'){
   go.disabled=false;
   action=(gate?l('К переходу','Walk to passage'):trace?l('Подойти','Walk over'):action)+' · '+metres(r.length);
   note=gate?l('У перехода нажмите F или его название.','At the passage, press F or tap its name.'):
    trace&&t?l('Вблизи нажмите «Изучить».','Choose Inspect when you get close.'):
    !t&&trace?l('В конце пути вы повернётесь к предмету.','You will turn to face the object when you arrive.'):
    !t&&aim?.type==='gate'?l('Отсюда откроется выбранный вид.','You will turn to the selected view on arrival.'):
    l('Поворот или шаг остановит движение.','Turn or take a step to stop.')
  }else if(r?.kind==='disconnected'){
   note=r.other?l('Отсюда не пройти. Начните с другой точки.','No route from here. Try a different start.'):
    l('С этой стороны прохода нет. Выберите другое место.','No path through here. Pick another spot.');
   if(r.other){go.disabled=false;action=l('Начать · ','New start · ')+n.places[r.other]}
  }else if(r?.kind==='here'){
   go.disabled=false;
   action=trace||!t&&aim?.type==='gate'?l('Взглянуть','Take a look'):l('Свернуть план','Fold the plan');
   note=gate?l('Вы у перехода. На месте нажмите F или его название.','Already here. Press F or tap the passage name in the room.'):l('Вы уже рядом.','You are already here.')
  }else if(r?.kind==='fixture')note=l('Здесь не встать. Выберите светлый участок.','No footing here. Choose a light patch.');
  else if(r?.kind==='outside')note=l('За пределами плана. Нажмите на светлый пол.','Outside the room. Pick a spot on the light floor.');
  else if(r?.kind==='debris')note=l('Проход завален. Сравните с планом до пожара.','Blocked by debris. Compare with the plan before the fire.');
  else if(t?.shifted)note=l('Под ногами завал. Вы у ближайшего свободного места.','Debris underfoot. You are on the nearest clear patch.');
  else if(q('.plate-brief').offsetHeight===0)note=l('Нажмите на светлый пол или выберите метку.','Tap the light floor or choose a mark.');
  else if(showDebris)note=l('Штриховка показывает, какие проходы перекрыты обломками.','Hatching shows where debris blocks the way.');
  else if(w.room==='library')note=l('Реконструкция библиотеки. Здесь пожар не моделируется.','The library is a reconstruction outside the fire model.');
  else note=l('Увеличьте план, чтобы выбрать точку в узком проходе.','Zoom in to choose a spot in a narrow aisle.');
  const state=r?.kind??'empty';
  if(info.textContent!==note)info.textContent=note;
  if(go.textContent!==action)go.textContent=action;
  sheet.dataset.route=state
 }
 function place(s?:Aim){
  aim=s;
  if(s&&level>0){
   const [x,y]=plate.project(s.x,s.z);
   if(x<12||y<12||x>plate.width-12||y>plate.height-12){
    center=s;paint();return
   }
  }
  plot()
 }
 function change(layer:string){
  if(!t)return;
  pan=undefined;t.switch(w,layer,steady());draw();
  fill();paint()
 }
 function zoom(by:number){
  const next=level+by;if(next<0||next>=scales.length)return;
  pan=undefined;
  if(next>0)center=aim??(level>0?plate.unproject(plate.width/2,plate.height/2):w);
  level=next;paint()
 }
 function choose(){
  if(!aim||go.disabled)return;
  const action=followPlan(w,aim,steady(),result?.other);
  if(action==='entry'){
   center=w;level=0;fill();paint();focus();draw()
  }else if(action==='walk')close()
 }
 list.addEventListener('change',()=>place(aims.find(s=>key(s)===list.value)));
 sheet.addEventListener('click',ev=>{
  const b=(ev.target as Element).closest('button');if(!b)return;
  const {plate:act,phase,pick}=b.dataset;
  if(act==='close')close();
  else if(act==='go')choose();
  else if(act==='in'||act==='out'){zoom(act==='in'?1:-1);focus()}
  else if(phase)change(phase);
  else if(pick)place(aims.find(s=>key(s)===pick))
 });
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||pan)return;
  e.preventDefault();focus();canvas.setPointerCapture(e.pointerId);
  pan={id:e.pointerId,x:e.clientX,y:e.clientY,at:plate.unproject(plate.width/2,plate.height/2),drag:false,touch:e.pointerType==='touch'}
 });
 canvas.addEventListener('pointermove',e=>{
  if(!level||pan?.id!==e.pointerId)return;
  const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
  if(!pan.drag&&Math.hypot(dx,dy)<5)return;
  pan.drag=true;
  center={x:pan.at.x-dx/plate.unit,z:pan.at.z-dy/plate.unit};
  paint()
 });
 canvas.addEventListener('pointerup',e=>{
  if(pan?.id!==e.pointerId)return;
  const held=pan;pan=undefined;
  if(held.drag)return;
  const box=canvas.getBoundingClientRect();
  const x=e.clientX-box.left,y=e.clientY-box.top;
  if(x<0||x>box.width||y<0||y>box.height)return;
  let hit:Stop|undefined,near=held.touch?17:11;
  for(const s of aims){
   const {tx,ty}=locateMark(w,plate,s),d=Math.hypot(tx-x,ty-y);
   if(d<near){hit=s;near=d}
  }
  place(hit??{type:'floor',...plate.unproject(x,y)})
 });
 canvas.addEventListener('lostpointercapture',e=>{if(pan?.id===e.pointerId)pan=undefined});
 function keys(e:KeyboardEvent){
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const k=e.code;
  // This is a leaf of the existing modal. Block the parent WASD,
  // Space and Escape actions, even with a button or the list focused.
  e.stopPropagation();
  if(e.target===list&&!['Escape','KeyM','KeyR','KeyB'].includes(k))return;
  if(k==='KeyM'||k==='Escape'){e.preventDefault();if(!e.repeat)close();return}
  if(k==='KeyB'||k==='KeyR'){
   e.preventDefault();if(e.repeat)return;
   if(!t)return;
   if(k==='KeyR')change(t.before?t.resultLayer:'before');
   else if(w.room!=='library'&&t.comparison)change(t.resultLayer==='base'?'after':'base');
   return
  }
  if(e.target!==canvas)return;
  if(k==='Space'||k==='Enter'){e.preventDefault();if(!e.repeat)choose();return}
  if(k==='Equal'||k==='Minus'){e.preventDefault();if(!e.repeat)zoom(k==='Equal'?1:-1);return}
  const dx=Number(k==='ArrowRight')-Number(k==='ArrowLeft'),dz=Number(k==='ArrowDown')-Number(k==='ArrowUp');
  if(!dx&&!dz)return;
  e.preventDefault();
  const step=e.shiftKey?.05:Math.max(.15,Math.min(.5,8/plate.unit));
  const [a,b,c,d]=walkBounds(w.room),p=aim??w;
  place({type:'floor',x:Math.min(c,Math.max(a,p.x+dx*step)),z:Math.min(d,Math.max(b,p.z+dz*step))})
 }
 sheet.addEventListener('keydown',keys);
 const observer=new ResizeObserver(()=>{if(sheet.isConnected)paint()});
 function close(){
  observer.disconnect();sheet.remove();page.classList.remove('with-plate');delete page.dataset.stamp;
  page.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});draw()
 }
 fill();paint();focus();observer.observe(canvas);
 sheet.addEventListener('fold-room-plan',close,{once:true})
}

export function bindPlate(root:HTMLElement,current:()=>Walk|null,draw:()=>void,stop:()=>void,steady:()=>boolean,names:()=>Names){
 function open(){
  const w=current(),page=root.querySelector<HTMLElement>('.walk');
  if(!page||!w||w.watch||w.crossing||w.tour?.replay||w.tour?.plumb||page.matches('.with-plate,.choosing-exit'))return;
  stop();unfold(page,w,names(),draw,steady)
 }
 root.addEventListener('click',e=>{if((e.target as Element).closest('.open-plate'))open()});
 root.addEventListener('keydown',e=>{
  if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&e.code==='KeyM'&&!(e.target instanceof HTMLSelectElement)&&current()&&!current()?.watch){
   e.preventDefault();if(!e.repeat)open()
  }
 });
 root.addEventListener('cancel',e=>{
  if(e.cancelable&&root.querySelector('.with-plate')){
   e.preventDefault();e.stopImmediatePropagation();root.querySelector('.room-plate')?.dispatchEvent(new Event('fold-room-plan'))
  }
 })
}

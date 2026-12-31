import {FPS,LAST_TICK,type Run} from '../contracts';
import {instrument} from '../engineering/instrument';
import {passageAt} from '../app/passageReading';
import {PASSAGE_COUNT,samplePassage} from '../passageair';
import {stackAt,stackLevels,STACK_ARRIVAL_THRESHOLD} from '../stackflow';
import type {Camera} from 'three';
import {inspectionPage,updateInspection,drawFinds} from './inspection';
import {bindPlate} from './floorSheet';
import {canStroll} from '../frontWalk';
import {bindWays,wayKey,wayPanel,updateWays} from './ways';
import {bindCloth} from './wallCloth';
import {updateChalk,type MarkStage} from './waterMark';
import {updateBeamMark} from './beamMark';
import {bindTimeMarks} from './timeMark';
import {bindPlumb} from './plumb';
import {drawBlockedInk} from '../planDebris';
import {Walk,walkRooms,walkBounds,walkable,entrances,type WalkRoom} from '../app/walk';
import {floorGuides,floorRowLines} from '../director/walkFloor';
import type {Experiment} from '../app/experiment';
import {l,btn,icon,mini} from './print';
import {placeLabel,localStatus} from './places';

const roomName=(k:WalkRoom)=>k==='forecourt'?l('Улица Ле Пелетье','Rue Le Peletier'):k==='library'?l('Библиотека','Library'):k==='box'?l('Первый ярус','First tier'):k==='house'?l('Зрительный зал','Auditorium'):k==='staircase'?l('Лестница','Stairs'):placeLabel(k);
const key=(w:Walk)=>w.room+'/'+entrances(w.room)[w.entry].id;
function names():Record<string,string>{
 return {
  'box/rail':l('У поручня ложи','At the box rail'),
  'box/passage':l('Коридор лож','Box corridor'),
  'box/lamp':l('У настенной лампы','By the wall light'),
  'box/threshold':l('Дверь в ложу','The box door'),
  'house/front':l('У оркестра','At the orchestra'),
  'house/east-pit':l('Правая дверь партера','Right stalls door'),
  'house/west-pit':l('Левая дверь партера','Left stalls door'),
  'house/east-stair':l('Правая лестница','Right stair'),
  'house/west-stair':l('Левая лестница','Left stair'),
  'house/vestibule':l('За последним рядом','Behind the last row'),
  'backstage/stage':l('Между кулисами','Between the flats'),
  'backstage/curtain':l('За противопожарным занавесом','Behind the fire curtain'),
  'staircase/lower':l('От вестибюля','From the lobby'),
  'staircase/upper':l('От фойе','From the foyer'),
  'staircase/turn':l('Оба марша','Both flights'),
  'foyer/foyer':l('Галерея фойе','Foyer gallery'),
  'foyer/bust':l('У бюста','The bust'),
  'foyer/fan':l('Забытый веер','A forgotten fan'),
  'foyer/east':l('Фойе · другой конец','Foyer · far end'),
  'vestibule/vestibule':l('Вестибюль','Entrance hall'),
  'vestibule/ticket':l('Контроль билетов','Ticket check'),
  'dance/dance':l('Репетиционный зал','Rehearsal room'),
  'dance/rest':l('У пюпитра','At the music stand'),
  'forecourt/porch':l('Под аркой','Under the arch'),
  'forecourt/pavement':l('У фасада','View from the pavement'),
  'library/door':l('У двери','At the door'),
  'library/desk':l('У стола','At the desk'),
  'library/shelves':l('У книжных полок','At the bookshelves')
 }
}
// Separate the documented survival of the collections from the imagined interior.
const credit=(w:Walk)=>w.room==='library'?l('Автор реконструкции','Reconstruction designer'):l('Машинист сцены','The stagehand');
function libraryNote(id:string){
 if(id==='library/door')return l('Библиотеку Оперы спасли. Вот как я представляю её книжные шкафы.','The Opera library was saved. This is how I imagine its bookcases.');
 if(id==='library/desk')return l('Здесь я оставил перо у незаконченной записи в каталоге.','I left a quill beside an unfinished catalogue entry.');
 return l('Архивы хранились отдельно. Значительную часть вывезли заранее.','The archives were kept separately. Much of the collection had already been moved out.')
}
/** A line in the stagehand's voice. Not testimony or an archival caption. */
function memory(w:Walk):string{
 const note:Record<string,string>={
  'forecourt/porch':l('В дождь отец ждал меня под этой аркой.','On rainy nights my father waited for me under this arch.'),
  'forecourt/pavement':l('С улицы было слышно, когда зал рукоплещет стоя.','From the street you could hear the house rise to its feet.'),
  'box/rail':l('Отец оставил вмятину в дереве. Я находил её большим пальцем.','Father left a nick in the wood. My thumb always found it.'),
  'box/passage':l('Вторая дверь от сцены. Я узнавал её даже без света.','Second door from the stage. I knew it even in the dark.'),
  'box/lamp':l('Над каждой лампой свой след. Белили каждое лето.','Each lamp left its own mark. Every summer we whitewashed the walls.'),
  'box/threshold':l('От двери сцены почти не видно. Подойди к поручню.','You can barely see the stage from the door. Come up to the rail.'),
  'house/front':l('У оркестровой ямы мой первый удар звучал громче.','By the orchestra pit, my first knock sounded louder.'),
  'house/vestibule':l('Отец слушал отсюда. Ему было важно, слышно ли сзади.','Father listened here. He wanted to know if the sound carried to the back.'),
  'backstage/curtain':l('Отсюда слышно, как затихает зал.','From here you could hear the house fall silent.'),
  'backstage/stage':l('Этот пол мы чинили с отцом.','Father and I mended this floor together.'),
  'staircase/turn':l('С этого места я видел сразу обе двери.','From here I could see both doors at once.'),
  'staircase/lower':l('Когда я был маленьким, отец ждал меня на повороте.','When I was little, Father waited for me on the landing.'),
  'staircase/upper':l('До первого удара я успевал сбежать вниз за забытым жезлом.','Before the first knock I still had time to run down for the staff.'),
  'foyer/foyer':l('После второго удара здесь стихали разговоры.','After the second knock the talk here died away.'),
  'foyer/east':l('От этих окон видно всё фойе.','From these windows you can see the length of the foyer.'),
  'foyer/fan':l('В антракте я нашёл здесь веер. За ним так и не пришли.','I found a fan here in the interval. Nobody came back for it.'),
  'foyer/bust':l('Мальчишкой я кланялся ему каждый вечер.','As a boy I bowed to him every evening.'),
  'vestibule/ticket':l('Отец хранил мой первый билет между страницами тетради.','Father kept my first ticket between the pages of his notebook.'),
  'dance/rest':l('Я знал, когда пора стучать. За стеной переставали считать.','I knew when to knock. The counting stopped on the other side of the wall.')
 };
 return note[key(w)]??(w.room==='house'?l('В темноте я шёл на ощупь, по спинкам кресел.','In the dark I felt my way along the seat backs.'):
  w.room==='dance'?l('Ещё раз. Эти слова я слышал здесь чаще всего.','Once more. Those were the words I heard most often here.'):
  l('Без публики я узнавал шаги отца от самых дверей.','When the house was empty I knew Father’s step from the doorway.'))
}
const shortcut=(code:string,rot:number,label:string)=>
 '<button type="button" class="walk-step" data-step="'+code+'" title="'+label+'" aria-label="'+label+'" style="--angle:'+rot+'deg">'+icon('arr')+'</button>';
export function walkPage(w:Walk){
 const options=names();
 const menu=walkRooms.map(k=>'<optgroup data-room="'+k+'" label="'+roomName(k)+'">'+entrances(k).map(e=>{
  const value=k+'/'+e.id;
  return '<option value="'+value+'">'+options[value]+'</option>'
 }).join('')+'</optgroup>').join('');
 const hints=l('WASD или стрелки · тяните, чтобы осмотреться · колесо приближает','WASD or arrows · drag to look around · scroll to zoom');
 const place=l('Выбрать место','Choose a starting point');
 const pad='<div class="walk-pad">'+shortcut('KeyW',-90,l('Вперёд','Forward'))+shortcut('KeyA',180,l('Влево','Step left'))+shortcut('KeyS',90,l('Назад','Back'))+shortcut('KeyD',0,l('Вправо','Step right'))+'</div>';
 if(w.tour)return inspectionPage(w,menu,pad,hints);
 return '<section class="walk" aria-label="'+l('Прогулка по театру','Explore the theatre')+'">'+
 '<div id="walk-pan" tabindex="0" aria-label="'+hints+'"></div>'+
 '<header><div class="walk-door"><label for="walk-point"><span></span> <i>·</i> '+l('Реконструкция','Reconstruction')+'</label>'+
 '<select id="walk-point" aria-label="'+place+'">'+menu+'</select>'+
 '<small class="walk-wing" hidden>'+l('Служебное крыло на rue Drouot. Этаж и обстановка неизвестны.','Staff wing on rue Drouot. The floor and furnishings are unknown.')+'</small></div>'+
 '<div class="way-group">'+wayKey()+mini('walkHome','replay',l('Вернуться к точке входа','Return to this entrance'),'walk-home')+'</div>'+
 btn('walkNext','','walk-next','hidden')+(w.trial?btn('walkObserve','','walk-observe',w.room==='library'?'hidden':''):'')+mini('close','close',w.trial?l('К плану','Back to the plan'):l('К смете','Back to the design'),'walk-exit')+'</header>'+
 '<aside class="walk-column" hidden aria-label="'+l('Дым по высоте лестницы','Smoke along the stairs')+'">'+
 '<b>'+l('Дым','Smoke')+'</b><strong></strong><div class="walk-shaft">'+
 stackLevels.map(()=>'<i></i>').join('')+'<span></span></div><small></small></aside>'+
 wayPanel()+'<div class="walk-quote"><q></q><small>'+credit(w)+'</small></div>'+
 '<footer><figure><button class="open-plate" aria-keyshortcuts="M" aria-label="'+l('Открыть план и выбрать путь','Open the floor plan and choose a route')+'">'+
 '<canvas width="396" height="224" aria-hidden="true"></canvas><strong>'+l('План','Map')+' <kbd>M</kbd></strong></button></figure>'+
 '<div class="walk-tips"><b>'+l('Кнопка «Выходы» покажет путь от вашего места.','Use Exits to walk to another room.')+'</b>'+
 '<span>'+hints+'</span><em>'+l('Удерживайте стрелки · тяните для обзора','Hold arrows to move · drag to look')+'</em></div>'+
 pad+
 (w.trial?'<div class="walk-trial" hidden><div class="walk-report"><b></b><span></span></div><div class="walk-playhead">'+
 btn('walkPlay','','walk-play')+'<input id="walk-time" type="range" min="0" max="'+LAST_TICK+'" step="1" aria-label="'+l('Время модели','Model time')+'">'+
 '<output for="walk-time"></output></div>'+btn('walkSide','','walk-side')+'</div>':'')+
 '</footer></section>'
}
type MapSheet={floor:HTMLCanvasElement,unit:number,project:(x:number,z:number)=>[number,number]};
const sheets=new Map<string,MapSheet>();
/** Derive the drawing from the actual camera clearance. It is a local key
 * for a single floor, never an invented corridor across survey plates. */
function plan(k:WalkRoom,damaged=false):MapSheet{
 const id=k==='forecourt'&&damaged?'forecourt-ruins':k;
 const cached=sheets.get(id);if(cached)return cached;
 const floor=document.createElement('canvas');floor.width=396;floor.height=224;
 const c=floor.getContext('2d')!;
 const [x,z,right,end]=walkBounds(k),m=Math.min(356/(right-x),186/(end-z));
 const left=198-(x+right)*.5*m,top=112-(z+end)*.5*m;
 const project=(x:number,z:number):[number,number]=>[left+x*m,top+z*m];
 c.strokeStyle='#f3c27e32';c.lineWidth=1;
 for(let a=Math.ceil(x);a<=right;a+=2){c.beginPath();c.moveTo(...project(a,z));c.lineTo(...project(a,end));c.stroke()}
 for(let b=Math.ceil(z);b<=end;b+=2){c.beginPath();c.moveTo(...project(x,b));c.lineTo(...project(right,b));c.stroke()}
 c.fillStyle='#e2c18f8c';
 for(let i=18;i<378;i+=2)for(let j=18;j<206;j+=2){
  const x=(i+1-left)/m,z=(j+1-top)/m;
  if(k==='forecourt'?canStroll(x,z,damaged):walkable(k,x,z))c.fillRect(i,j,2,2)
 }
 if(k==='house'){
  c.lineJoin='round';c.lineCap='round';
  const draw=(points:readonly (readonly [number,number])[])=>{
   c.beginPath();points.forEach(([x,z],i)=>i?c.lineTo(...project(x,z)):c.moveTo(...project(x,z)));c.stroke()
  };
  c.strokeStyle='#ffdfaa78';c.lineWidth=1.4;
  floorRowLines(k).forEach(draw);
  c.strokeStyle='#efce91cf';c.lineWidth=2.7;
  floorGuides(k).forEach(draw)
 }
 c.strokeStyle='#fae7cccf';c.lineWidth=1.5;
 for(const e of entrances(k)){c.beginPath();c.arc(...project(e.x,e.z),4.4,0,Math.PI*2);c.stroke()}
 const sheet={floor,project,unit:m};sheets.set(id,sheet);return sheet
}
const masks=new WeakMap<Run,Map<WalkRoom,HTMLCanvasElement|null>>();
function compass(canvas:HTMLCanvasElement,w:Walk){
 const {floor,project,unit}=plan(w.room,w.room==='forecourt'&&w.tour?.fallenShelter),c=canvas.getContext('2d')!;
 c.clearRect(0,0,396,224);c.drawImage(floor,0,0);
 const t=w.tour;
 if(t&&!t.before&&(w.room==='house'||w.room==='backstage'||w.room==='foyer')){
  let rooms=masks.get(t.run);if(!rooms)masks.set(t.run,rooms=new Map());
  if(!rooms.has(w.room)){
   const layer=document.createElement('canvas');layer.width=396;layer.height=224;
   const hit=drawBlockedInk(layer.getContext('2d')!,w.room,t.run,project,unit);
   rooms.set(w.room,hit?layer:null)
  }
  const cover=rooms.get(w.room);if(cover)c.drawImage(cover,0,0)
 }
 drawFinds(c,w,project);
 c.save();c.translate(...project(w.x,w.z));c.rotate(w.yaw);
 const half=w.fov*Math.PI/360;
 const fade=c.createRadialGradient(0,0,2,0,0,58);fade.addColorStop(0,'#ffd08edf');fade.addColorStop(1,'#ffc05700');
 c.fillStyle=fade;c.beginPath();c.moveTo(0,0);c.arc(0,0,58,-Math.PI/2-half,-Math.PI/2+half);c.closePath();c.fill();
 c.beginPath();c.moveTo(0,-16);c.lineTo(10,10);c.lineTo(0,7);c.lineTo(-10,10);c.closePath();
 c.strokeStyle='#382112';c.lineWidth=5;c.lineJoin='round';c.stroke();c.fillStyle='#fff1c1';c.fill();c.restore()
}
function readColumn(page:HTMLElement,w:Walk,r:Run){
 const column=page.querySelector<HTMLElement>('.walk-column')!;
 const y=w.shot.pos[1],eye=stackAt(r,w.tick,y);
 const a=eye.arrival;
 const fmt=(n:number)=>n.toFixed(1).replace('.',l(',','.'));
 const label=l('Глаза · ','Eyes · ')+fmt(y)+l(' м',' m');
 const index=Math.round(eye.smoke*100)+'/100';
 const time=a===null?'':fmt(a/FPS)+l(' с',' s');
 const status=a===null?l('У глаз пока чисто','No smoke at eye level yet'):
  eye.smoke<STACK_ARRIVAL_THRESHOLD?l('Дым отступил','Smoke receded'):
  l('Первый дым у глаз · ','First smoke at eye level · ')+time;
 const cells=column.querySelectorAll<HTMLElement>('i');
 let max=0;
 for(let i=0;i<stackLevels.length;i++){
  const p=stackAt(r,w.tick,stackLevels[i]);
  max=Math.max(max,p.smoke);
  const intensity=1-Math.exp(-4.9*p.smoke);
  cells[i].style.setProperty('--density',String(intensity));
  cells[i].style.setProperty('--deposit',String(1-Math.exp(-2*p.soot)));
  cells[i].style.setProperty('--heat',String(Math.min(1,p.heat/.62)))
 }
 column.querySelector('small')!.textContent=label;
 column.querySelector('strong')!.textContent=index;
 column.querySelector<HTMLElement>('span')!.style.bottom=(100*y/12)+'%';
 column.setAttribute('aria-label',label+' · '+l('Дым ','Smoke ')+index+' · '+status);
 if(a===null&&max<STACK_ARRIVAL_THRESHOLD)return l('Дым ещё не дошёл','Smoke has yet to reach the stairs');
 return status
}
const passageReadout=new Float32Array(PASSAGE_COUNT*4);
function readPassage(w:Walk,r:Run){
 const unit=(n:number)=>Math.round(n*100)+'/100';
 if(w.x<9.35){
  const smoke=instrument(r,w.tick).box;
  return l('Дым у поручня · ','Smoke at the rail · ')+unit(smoke/(smoke+.75))
 }
 samplePassage(r,w.tick,passageReadout);
 return l('Дым · под потолком ','Smoke · overhead ')+unit(passageAt(passageReadout,w.z,0))+
  l(' · у глаз ',' · eye level ')+unit(passageAt(passageReadout,w.z,1))
}
export function updateWalk(root:HTMLElement,w:Walk,p:Experiment,camera?:Camera,stage?:MarkStage,audio=false){
 const stamp=(w.tour?w.id+'/'+innerWidth+'/'+innerHeight+'/'+stage?.quality:w.id)+'/'+audio;
 const page=root.querySelector<HTMLElement>('.walk');if(!page||page.dataset.stamp===stamp)return;
 const q=<T extends HTMLElement=HTMLElement>(sel:string)=>page.querySelector<T>(sel)!;
 const library=w.room==='library',id=key(w),k=id+'/'+w.watch+'/'+(library?w.libraryMorning:w.openingYear),changed=page.dataset.place!==k;
 page.dataset.stamp=stamp;
 updateWays(page,w,roomName,audio);
 if(w.crossing)return;
 if(w.tour){
  updateInspection(page,w,camera,id,roomName(w.room),names());
  updateChalk(page,w.tour.replay,camera,stage);
  updateBeamMark(page,w.tour.replay,w.tour.comparison,camera);
  if(w.tour.replay)return;
  compass(q<HTMLCanvasElement>('figure canvas'),w);return
 }
 const e=entrances(w.room)[w.entry];
 const close=!w.watch&&Math.hypot(w.x-e.x,w.z-e.z)<.58&&Math.cos(w.yaw-e.yaw)>.89;
 if(changed){
  page.dataset.place=k;page.classList.toggle('observing',w.watch);
  q<HTMLSelectElement>('#walk-point').value=id;
  const light=w.libraryMorning?l('Утро','Morning'):l('Ночь','Night');
  q('.walk-door label span').textContent=roomName(w.room)+(library?' · '+light:w.room==='box'?(w.openingYear?' · 1821':' · 1873'):'');
  q('.walk-wing').hidden=!library;
  q('.walk-quote q').textContent=library?libraryNote(id):memory(w);
  q('.walk-quote small').textContent=credit(w);
  const stair=w.room==='staircase';
  q('.walk-tips b').textContent=stair?l('На площадке развернитесь к соседнему маршу.','Turn at the landing to follow the other flight.'):l('Кнопка «Выходы» покажет путь от вашего места.','Use Exits to walk to another room.');
  q('.walk-column').hidden=!w.watch||!stair;
  if(w.trial){
   q('.walk-observe').hidden=library;
   if(!library)q('.walk-observe').innerHTML=w.watch?icon('step')+l('Идти · до пожара','Walk · before fire'):icon('camera')+l('Пожар отсюда','Watch fire here');
   q('.walk-trial').hidden=!w.watch
  }
 }
 const dest=library?(w.libraryMorning?'night':'morning'):w.room==='box'&&!w.watch?(w.openingYear?'1873':'1821'):w.passage??'',next=q('.walk-next');
 if(next.dataset.route!==dest){
  next.dataset.route=dest;next.hidden=!dest;
  if(library)next.textContent=w.libraryMorning?l('Показать ночь','Show night'):l('Показать утро','Show morning');
  else if(dest)next.innerHTML=(w.room==='box'?l('В ','See ')+dest:dest==='foyer'?l('В фойе','To the foyer'):
   dest==='vestibule'?l('В вестибюль','To the lobby'):
   dest.endsWith('upper')?l('К спуску','Downstairs'):l('К подъёму','Upstairs'))+icon('arr')
 }
 if(w.room==='box'&&!w.watch){
   const tip=q('.walk-tips b');
   const action=w.x<8.18?'look':w.x<=9.35?'rail':w.door.open?'cross':w.door.moving?'wait':'find';
   if(changed||tip.dataset.action!==action){
    tip.dataset.action=action;
    tip.textContent=action==='look'?l('Повернитесь к двери, чтобы вернуться в коридор.','Turn back to the door to return to the corridor.'):
     action==='rail'?l('Ещё шаг до поручня. Сцена справа.','Step up to the rail. The stage is on your right.'):
     action==='cross'?l('Пройдите в ложу.','Step into the box.'):
     action==='wait'?l('Дайте двери открыться.','Let the door swing open.'):
     l('Подойдите к двери с тремя метками.','Approach the door with three marks.')
   }
  }
  q('.walk-quote').hidden=!close;
 if(!w.watch||w.room==='library'){
  if(w.walking){
   q('.walk-quote').hidden=true;
   q('.walk-tips b').textContent=w.guided&&globalThis.matchMedia?.('(pointer:coarse)').matches?
    l('Повернитесь или коснитесь «Стоп».','To stop, turn or tap Stop.'):
    l('Повернитесь или нажмите пробел, чтобы остановиться.','Turn or press Space to stop walking.');
   page.dataset.route='moving'
  }else if(page.dataset.route==='moving'){
   delete page.dataset.route;
   q('.walk-tips b').textContent=w.room==='staircase'?l('На площадке развернитесь к соседнему маршу.','Turn at the landing to follow the other flight.'):l('Кнопка «Выходы» покажет путь от вашего места.','Use Exits to walk to another room.')
  }
  compass(q<HTMLCanvasElement>('figure canvas'),w);return
 }
 const r=w.control?p.base:p.choice;
 const range=q<HTMLInputElement>('#walk-time');
 range.value=String(w.tick);range.style.setProperty('--p',100*w.tick/LAST_TICK+'%');
 const seconds=(w.tick/FPS).toFixed(1).replace('.',l(',','.'));
 range.setAttribute('aria-valuetext',seconds+l(' с модели',' model seconds'));
 q('output').textContent=seconds+l(' с',' s');
 q('.walk-report b').textContent=(w.control?l('Базовый проект','Base design'):l('Ваш проект','Your design'))+l(' · Модель',' · Model');
 const status=w.room==='box'?readPassage(w,r):w.room==='staircase'?readColumn(page,w,r):localStatus(r,w.tick,w.room==='house'?'doors':w.room==='forecourt'?'street':w.room).replaceAll('<br>',' · ');
 q('.walk-report span').textContent=status;
 const play=q('.walk-play'),side=q('.walk-side'),playTitle=w.playing?l('Пауза','Pause'):l('Продолжить просмотр','Play from here');
 if(play.title!==playTitle){play.title=playTitle;play.setAttribute('aria-label',playTitle);play.innerHTML=icon(w.playing?'pause':'play')}
 const target=w.control?l('Показать мой','Show mine'):l('Показать базовый','Show base');
 if(side.title!==target){side.title=target;side.innerHTML=icon('slip')+target}
}
/** One binding for the life of the dialog. The game remains paused while
 * looking around. A pointer held through Escape cannot steer a later visit. */
export function bindWalk(root:HTMLElement,current:()=>Walk|null,draw:()=>void,steady:()=>boolean=()=>false){
 type Contact={w:Walk,el:HTMLElement,code:string,x:number,y:number};
 const contacts=new Map<number,Contact>();
 const pan=()=>root.querySelector<HTMLElement>('#walk-pan');
 const cancelCloth=bindCloth(root,current,draw,steady);
 const cancelMark=bindTimeMarks(root,current,draw);
 const cancelPlumb=bindPlumb(root,current,draw,steady);
 const stop=()=>{
  cancelPlumb();cancelMark();cancelCloth();current()?.stop();
  for(const c of contacts.values()){c.w.stop();c.el.classList.remove('held')}
  contacts.clear()
 };
 bindWays(root,current,draw,stop,steady,roomName);
 bindPlate(root,current,draw,stop,steady,()=>({room:roomName,places:names()}));
 window.addEventListener('blur',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 root.addEventListener('input',ev=>{
  const w=current();if(!w)return;
  const n=ev.target as HTMLInputElement;
  if(n.id==='walk-point'){w.visit(n.value);pan()?.focus({preventScroll:true})}
  else if(n.id==='walk-time')w.seek(Number(n.value));
  else if(n.id==='trace-time')w.tour?.replay?.seek(Number(n.value));
  else return;
  draw()
 });
 root.addEventListener('pointerdown',ev=>{
  const w=current();if(!w||ev.button!==0)return;
  const el=(ev.target as Element).closest<HTMLElement>('#walk-pan,[data-step]');if(!el)return;
  const code=el.dataset.step??'';
  ev.preventDefault();pan()?.focus({preventScroll:true});el.setPointerCapture(ev.pointerId);
  contacts.set(ev.pointerId,{w,code,x:ev.clientX,y:ev.clientY,el});
  if(code){w.key(code,true);el.classList.add('held')}
 });
 root.addEventListener('pointermove',ev=>{
  const c=contacts.get(ev.pointerId);if(!c||c.code||c.w!==current())return;
  const f=c.w.fov/69;
  c.w.look((ev.clientX-c.x)*f*3/Math.max(440,innerWidth),(c.y-ev.clientY)*f*2/Math.max(360,innerHeight));
  c.x=ev.clientX;c.y=ev.clientY;draw()
 });
 const release=(ev:PointerEvent)=>{
  const c=contacts.get(ev.pointerId);if(!c)return;
  contacts.delete(ev.pointerId);
  if(c.code){c.w.key(c.code,false);c.el.classList.remove('held')}
 };
 root.addEventListener('pointerup',release);root.addEventListener('pointercancel',release);root.addEventListener('lostpointercapture',release);
 root.addEventListener('wheel',ev=>{
  const w=current();if(!w||(ev.target as HTMLElement).id!=='walk-pan'||ev.ctrlKey)return;
  ev.preventDefault();w.zoom(Math.sign(ev.deltaY)*3);draw()
 },{passive:false});
 root.addEventListener('click',ev=>{
  const w=current();if(!w||ev.detail!==0)return;
  const code=(ev.target as Element).closest<HTMLElement>('[data-step]')?.dataset.step;
  if(code){w.key(code,true);w.advance(.155);w.stop();draw()}
 });
 document.addEventListener('keydown',ev=>{
  const w=current();if(!w||ev.ctrlKey||ev.altKey||ev.metaKey)return;
  const n=ev.target as HTMLElement;
  if(w.tour?.replay&&(n.id==='walk-pan'||n.id==='trace-time')){
   const clip=w.tour.replay;
   if(ev.code==='ArrowLeft'||ev.code==='ArrowRight'){
    ev.preventDefault();
    clip.seek(clip.tick+(ev.shiftKey?FPS:1)*(ev.code==='ArrowLeft'?-1:1));draw();return
   }
   if(n.id==='trace-time'&&ev.code==='Space'){ev.preventDefault();if(!ev.repeat){clip.toggle();draw()}return}
  }
  if((n.tagName==='INPUT'||n.tagName==='SELECT')&&!/^Key[WASDQE]$/.test(ev.code))return;
  if(!w.tour&&w.walking&&ev.code==='Space'&&n.id==='walk-pan'){
   ev.preventDefault();w.stop();draw();return
  }
  if(w.key(ev.code,true)){if(!ev.code.startsWith('Shift'))ev.preventDefault();return}
  if(n.id==='walk-pan'&&ev.code==='Space'&&w.watch&&!ev.repeat){ev.preventDefault();w.toggle();draw()}
 });
 document.addEventListener('keyup',ev=>{current()?.key(ev.code,false)});
 return stop
}

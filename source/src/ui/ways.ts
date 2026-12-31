import {LAST_TICK} from '../contracts';
import type {Walk,WalkRoom} from '../app/walk';
import {HALL_LENGTH,destination,nearDoor,routes,type HallKind,type Link} from '../app/ways';
import {walkTarget} from '../walkTarget';
import {campusInk,campusTargets} from '../campusInk';
import {campusRoute,type TheatreRoute} from '../app/buildingRoute';
import {icon} from './print';

type RoomTitle=(k:WalkRoom)=>string;
const arch='<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M4 20V8a6 6 0 0 1 12 0v1M8 20V8a2 2 0 0 1 4 0v1M1.5 20h9M11 14h11l-4-4m0 8 4-4"/></svg>';
export const wayKey=()=>'<button type="button" class="way-key" aria-haspopup="dialog" data-way="open" aria-keyshortcuts="G">'+arch+'<span>'+'Exits'+'</span><kbd>G</kbd></button>';
export const wayPanel=()=>'<div class="cross-panel" hidden><button data-way="back">'+icon('back')+'<span></span></button><div><small></small><strong></strong></div><button data-way="end"><span></span>'+icon('arr')+'</button></div>'+
 '<button class="way-move" data-way="step" hidden><span></span><kbd>F</kbd></button>';

const metres=(d:number)=>d.toFixed(1)+'\u00a0m';
const hallName=(k?:HallKind)=>k==='service'?'Staff corridor':
 k==='artists'?'Artists’ passage':k==='landing'?'Upper landing':
 k==='pit'?'Stalls passage':'Landing';
function place(w:Walk,g:Link,title:RoomTitle){
 const target=destination(g);
 if(target==='forecourt')return 'Go outside';
 if(target==='house'){
  if(g.to.endsWith('/front'))return 'Orchestra pit';
  if(g.to.endsWith('/vestibule'))return 'Behind the last row';
  if(g.to.endsWith('-pit'))return g.to.includes('west')?'Left stalls':'Right stalls';
  return g.to.includes('west')?'Left of auditorium':'Right of auditorium'
 }
 if(target==='staircase')return g.to.endsWith('upper')?'Top of stairs':'Foot of stairs';
 if(target==='box')return 'Box corridor';
 if(target==='dance')return 'Dance rehearsal room';
 if(target==='vestibule'&&w.room==='house'&&g.x===0)return 'Lobby · centre';
 return title(target)
}
function location(w:Walk,g:Link){
 if(w.room==='forecourt'||destination(g)==='forecourt')return 'Main arch';
 if(w.room==='house'){
  if(g.x===0)return 'Rear door';
  if(g.to.startsWith('backstage'))return g.x<0?'Left of the orchestra':'Right of the orchestra';
  return g.x<0?'Left door':'Right door'
 }
 if(w.room==='vestibule'&&destination(g)==='staircase')return g.x<0?'Left side':'Right side';
 if(w.room==='foyer')return g.x<0?'West doorway':'East doorway';
 if(w.room==='dance')return 'Shared doorway';
 if(destination(g)==='library')return 'Rue Drouot wing';
 return hallName(g.hall)
}

function setSound(page:HTMLElement,on:boolean){
 page.dataset.audio=String(on);
 const el=page.querySelector<HTMLButtonElement>('.way-sound');
 if(!el)return;
 el.setAttribute('aria-pressed',String(on));
 el.setAttribute('aria-label','Game audio');
 el.title=on?'Turn sound off':'Turn sound on';
 el.innerHTML=icon(on?'sound':'mute')+'<span>'+'Sound'+'</span>'
}
export function updateWays(page:HTMLElement,w:Walk,title:RoomTitle,audio=false){
 if(page.dataset.audio!==String(audio))setSound(page,audio);
 const c=w.crossing,tip=page.querySelector<HTMLButtonElement>('.way-move')!;
 const panel=page.querySelector<HTMLElement>('.cross-panel')!;
 const button=page.querySelector<HTMLButtonElement>('.way-key')!;
 const held=w.watch||!!w.tour?.replay||!!w.tour?.plumb;
 button.hidden=held;panel.hidden=!c;page.classList.toggle('in-passage',!!c);
 if(c){
  const p=HALL_LENGTH+c.z;
  panel.querySelector('small')!.textContent=hallName(c.gate.hall)+' · reconstruction';
  panel.querySelector('strong')!.textContent=place(w,c.gate,title)+' · '+metres(p);
  panel.querySelector('[data-way=back] span')!.textContent='Back';
  panel.querySelector('[data-way=end] span')!.textContent='Cross · F'
 }
 const gate=nearDoor(w);
 const lead=w.lead,journey=w.guided;
 const offer=w.needsExit&&!gate&&!w.walking&&!c&&!w.tour?.reading&&!w.tour?.sample;
 const pavement=w.room==='forecourt'&&!c&&!w.walking&&!w.tour?.reading&&!w.tour?.sample;
 const show=pavement||journey||!!c||offer||(!w.tour&&!!gate&&!w.walking&&w.room!=='foyer'&&w.room!=='staircase'&&w.room!=='vestibule');
 tip.hidden=held||!show;
 if(!tip.hidden){
  const where=w.headingFor?title(w.headingFor):lead?place(w,lead,title):'';
  tip.dataset.way=pavement?'pavement':offer?'open':'step';
  const msg=pavement?(w.z<3?'Walk to the pavement':'Return to the lobby'):offer?'Find a way through':c?c.guided?'Stop':'Walk through':
   journey?'Stop · '+where:place(w,gate!,title);
  const s=page.querySelector('.way-move span')!,k=page.querySelector('.way-move kbd')!;
  if(msg!==s.textContent)s.textContent=msg;
  k.textContent=pavement?'V':offer?'G':c||journey?'Space':'F'
 }
}

const backTitle=(w:Walk)=>w.tour?.origin==='entry'?'Back to the opening':w.tour?.origin==='finish'?'Back to results':'End walk';
function unfold(page:HTMLElement,w:Walk,title:RoomTitle,draw:()=>void,steady:()=>boolean,leave:()=>void){
 const links=routes[w.room],options=links.map((gate,index)=>{
  const path=walkTarget(w,gate.x,gate.z);
  const ok=path.kind==='clear'||path.kind==='here';
  const length=path.kind==='clear'?path.length:ok?0:Infinity;
  return {gate,index,ok,length,debris:path.kind==='debris'}
 }).sort((a,b)=>a.length-b.length||a.index-b.index);
 const usable=options.filter(x=>x.ok);
 const panel=document.createElement('div');
 panel.className='way-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
 panel.setAttribute('aria-label','Exits from this room');
 const phase=w.tour&&!w.tour.before?w.tour.layer==='base'?'After · base design':
  w.tour.comparison?'After · your design':'After the fire':
  'Before the fire';
 const legible=options.filter(x=>x.ok||x.debris);
 const blocked=options.some(x=>!x.ok);
 const note=!usable.length?'No exit from this spot. Retrace your steps or choose another entrance on the plan.':
  w.room==='house'&&usable.length===1&&usable[0].gate.to==='vestibule/vestibule'&&usable[0].gate.x===0?
  'There is no aisle behind this row. Choose Stalls on the plan to reach the chandelier via the lobby.':
  w.room==='forecourt'&&w.z>=3?'You are on the pavement. The main arch leads back to the lobby.':
  w.room==='forecourt'?'The main arch leads to the lobby. Choose Street on the plan to step back from the building.':
  w.room==='library'?'The library floor is unknown. Its route through the staff wing is imagined.':
  w.room==='house'&&blocked&&w.tour&&!w.tour.before&&w.tour.run.at(LAST_TICK).zones.hall.damage==='lost'?
  'Debris divides the hall. These paths start where you stand.':
  'Choose an exit to walk there. To stop, turn or tap Stop.';
 const lang='en';
 const pick='Choose a room on the plan';
 panel.innerHTML='<div class="way-card"><div class="way-top"><div><small>'+phase+'</small><h2>'+title(w.room)+'</h2></div><button type="button" class="way-sound" data-act="sound"></button><button data-way="fold" title="'+'Close'+'" aria-label="'+'Close'+'">'+icon('close')+'</button></div>'+
  '<div class="way-body"><div class="way-map"><h3>'+pick+'</h3><div class="way-paper"><div class="way-ink"></div><div class="way-targets" role="group" aria-label="'+pick+'">'+campusTargets(lang)+'</div></div><p>'+'Based on 1821 plans. Passage lengths are approximate.'+'</p></div>'+
  '<div class="way-options"><h3>'+'Nearby exits'+'</h3><p class="way-note" role="status">'+note+'</p>'+
  legible.map(({gate,index,length,ok})=>'<button type="button" data-through="'+index+'" '+(ok?'':'disabled')+'><span><strong>'+place(w,gate,title)+'</strong><small>'+location(w,gate)+'</small></span><em>'+
   (ok?length<.11?'Here':metres(length):'Blocked')+'</em>'+(ok?icon('arr'):'')+'</button>').join('')+'</div><div class="way-trip" hidden><small>'+'Walking route'+'</small><h3></h3><p role="status"></p><button data-way="start"></button><button data-way="cancel">'+icon('back')+'Nearby exits'+'</button></div></div>'+
  '<div class="way-tools"><button data-way="home">'+icon('replay')+'Back to entrance'+'</button><button data-way="plan">'+icon('compass')+'Room plan'+'</button><button data-way="leave">'+backTitle(w)+'</button></div></div>';
 page.append(panel);page.classList.add('choosing-exit');setSound(page,page.dataset.audio==='true');
 const map=panel.querySelector<HTMLElement>('.way-ink')!;
 const trip=panel.querySelector<HTMLElement>('.way-trip')!,doors=panel.querySelector<HTMLElement>('.way-options')!;
 const start=trip.querySelector<HTMLButtonElement>('[data-way=start]')!;
 const cancel=trip.querySelector<HTMLButtonElement>('[data-way=cancel]')!;
 const local=new Map(options.map(x=>[x.gate,x.length]));
 let plan:TheatreRoute|null=null;
 function choose(room:WalkRoom){
  plan=campusRoute(w,room,local);
  doors.hidden=true;trip.hidden=false;
  map.dataset.index='to-'+room;
  map.innerHTML=campusInk(w.room,plan?room:null,lang,undefined,plan?.steps);
  const route=plan?.steps??[];
  const hops=route.map(g=>title(destination(g)));
  const here=plan&&plan.length<.11;
  trip.querySelector('h3')!.textContent=title(room);
  trip.querySelector('p')!.textContent=!plan?'No clear path. Choose another room or return to the entrance.':
   here?'You are here. Choose another room on the plan.':
   hops.length?[title(w.room),...hops].join(' → '):'Walk to the main viewpoint in this room.';
  start.hidden=!plan;start.disabled=!plan;
  if(plan)start.innerHTML=here?'Look around':icon('step')+'Walk · '+metres(plan.length);
  const primary=plan?start:cancel;
  primary.focus({preventScroll:true});
  const box=primary.getBoundingClientRect();
  if(box.bottom>innerHeight-10||box.top<10)primary.scrollIntoView({block:'nearest'})
 }
 function preview(n?:number){
  const key=String(n??-1);
  if(map.dataset.index===key)return;
  map.dataset.index=key;
  map.innerHTML=campusInk(w.room,n===undefined?null:destination(links[n]),lang,n===undefined?undefined:links[n])
 }
 function close(){
  panel.remove();page.classList.remove('choosing-exit');delete page.dataset.stamp;
  page.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});draw()
 }
 const sel='[data-through]:not(:disabled)';
 const items=Array.from(panel.querySelectorAll<HTMLButtonElement>(sel));
 function target(e:Event){return (e.target as Element)?.closest<HTMLButtonElement>(sel)}
 function show(e:Event){
  const b=target(e);if(!b)return;
  for(const button of items)button.classList.toggle('lit',b===button);
  preview(Number(b.dataset.through))
 }
 panel.addEventListener('pointerover',show);panel.addEventListener('focusin',show);
 panel.addEventListener('click',e=>{
  const b=(e.target as Element)?.closest('button');
  if(e.target===panel){close();return}
  if(!b||b.dataset.act==='sound')return;
  const k=b.dataset.way;
  if(b.dataset.room){choose(b.dataset.room as WalkRoom);return}
  if(k==='cancel'){
   plan=null;trip.hidden=true;doors.hidden=false;
   preview(usable[0]?.index);
   (items[0]??panel.querySelector<HTMLButtonElement>('[data-way=home]')!).focus();
   return
  }
  if(k==='start'){
   if(!plan||!w.takeRoute(plan,steady())){
    trip.querySelector('p')!.textContent='Route blocked. Choose a different room.';return
   }
   close();return
  }
  if(b.dataset.through!==undefined){
   if(!w.headTo(links[Number(b.dataset.through)],steady())){
    panel.querySelector('.way-note')!.textContent='Passage blocked. Choose another exit.';return
   }
   close();return
  }
  if(k==='home')w.home();
  close();
  if(k==='leave')leave();
  if(k==='plan')page.querySelector<HTMLButtonElement>('.open-plate')?.click()
 });
 panel.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const k=e.code;
  if(k==='KeyG'||k==='Escape'){e.preventDefault();if(!e.repeat)close();return}
  if(k==='Tab'){
   const all=Array.from(panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(b=>b.getClientRects().length);
   const i=all.indexOf(document.activeElement as HTMLButtonElement);
   e.preventDefault();all[(i+all.length+(e.shiftKey?-1:1))%all.length]?.focus();return
  }
  if(!doors.hidden&&items.length&&(k==='ArrowDown'||k==='ArrowUp')){
   e.preventDefault();const j=items.indexOf(document.activeElement as HTMLButtonElement);
   items[(j+items.length+(k==='ArrowDown'?1:-1))%items.length]?.focus()
  }
 });
 preview(usable[0]?.index);
 panel.addEventListener('fold-exits',close,{once:true});
 (items[0]??panel.querySelector<HTMLButtonElement>('[data-way=home]')!)?.focus({preventScroll:true})
}

// Kept in the same dialog as the local map, not a second browser modal.
export function bindWays(root:HTMLElement,current:()=>Walk|null,draw:()=>void,stop:()=>void,steady:()=>boolean,title:RoomTitle){
 const focus=()=>root.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});
 function act(k:string):boolean{
  const page=root.querySelector<HTMLElement>('.walk'),w=current();
  if(!page||!w||w.tour?.replay||w.tour?.plumb||w.watch||page.matches('.with-plate,.choosing-exit'))return false;
  if(w.crossing){
   if(k==='back'||k==='end')w.finishCrossing(k==='back');
   else if(k==='step')w.guideCrossing(!w.crossing.guided);
   else return false;
  }else if(k==='pavement'&&w.room==='forecourt'&&!w.walking){
   const p=campusRoute(w,w.z<3?'forecourt':'vestibule');
   if(!p||!w.takeRoute(p,steady()))return act('open')
  }else if(k==='step'&&w.guided)w.stop();
  else if(k==='step'&&nearDoor(w)&&!w.walking)w.pass(nearDoor(w)!);
  else if(k==='step'||k==='open'){
   stop();unfold(page,w,title,draw,steady,()=>page.querySelector<HTMLButtonElement>('.walk-exit')?.click());
   return true
  }else return false;
  focus();draw();return true
 }
 root.addEventListener('click',e=>{
  const b=(e.target as Element)?.closest<HTMLButtonElement>('[data-way]');
  if(b&&!b.closest('.way-panel'))act(b.dataset.way!)
 });
 root.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const w=current();if(!w)return;
  if(root.querySelector('.with-plate,.choosing-exit'))return;
  const k=e.code,n=e.target as HTMLElement;
  if(n.matches('select,input,summary')||w.tour?.replay||w.tour?.plumb||w.watch)return;
  const crossing=w.crossing;
  const action=crossing?(k==='Escape'?'back':k==='KeyF'?'end':k==='Space'&&n.id==='walk-pan'?'step':''):
   k==='KeyV'&&w.room==='forecourt'&&!w.walking?'pavement':k==='KeyG'?'open':k==='KeyF'&&!w.tour?.partner?'step':'';
  if(!action)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat)act(action)
 });
 root.addEventListener('cancel',e=>{
  if(!e.cancelable)return;
  const panel=root.querySelector('.way-panel');
  if(panel){e.stopImmediatePropagation();e.preventDefault();panel.dispatchEvent(new Event('fold-exits'))}
 })
}

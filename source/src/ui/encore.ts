import type {Game} from '../app/session';
import {knockTimes} from '../app/encore';
import {btn,icon,mini,l} from './print';

export function encorePage(){
 const headline=l('Один из возможных вечеров','One possible evening');
 return '<section class="encore" aria-label="'+headline+'">'+
  '<div class="encore-caption"><span>'+l('Париж','Paris')+' · 2026</span><strong>'+headline+'</strong></div>'+
  '<div class="encore-tools">'+mini('pauseVisit','pause',l('Пауза','Pause'))+
  btn('close',icon('back')+l('К результатам','Back to results'),'tool','aria-keyshortcuts="Escape"')+
  btn('repeatVisit',icon('replay')+l('Ещё раз','Replay'),'encore-alt','hidden aria-label="'+l('Ещё раз посмотреть вечер 2026 года','Replay the evening of 2026')+'"')+'</div>'+
  '<div class="encore-invite">'+
  btn('makeRoom',l('Подвинуть руку','Move your hand')+icon('arr'),'encore-move',
   'hidden aria-keyshortcuts="ArrowRight" title="'+l('Сдвиньте руку вправо или нажмите стрелку вправо','Drag the hand to the right or press Right Arrow')+'"')+
  btn('skipGesture',l('Пропустить жест','Skip gesture'),'encore-alt','hidden')+'</div>'+
  '<div class="encore-knocks" role="status" aria-live="polite" aria-atomic="true"><i></i><i></i><i></i></div></section>'
}
/** Slide the near hand right to free the worn part of the rail and
 * let the regular button and keyboard do exactly the same thing. */
export function bindEncore(dialog:HTMLElement,g:Game,move:()=>void){
 const box=dialog.querySelector<HTMLElement>('.encore')!;
 let drag:{id:number,x:number,y:number}|undefined;
 box.onkeydown=e=>{
  // An Enter press held across the change of focus cannot take the next action.
  if(e.repeat&&(e.key==='Enter'||e.code==='Space'))e.preventDefault();
  drag=undefined
 };
 box.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!g.encore?.canMove||
   (e.target as Element).closest('button'))return;
  const r=box.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  if(x<.41||x>.97||y<.28||y>.86)return;
  // A reversed swipe should not also take keyboard focus away from the choice.
  e.preventDefault();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};box.setPointerCapture(e.pointerId)
 };
 box.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=Math.abs(drag.y-e.clientY);
  if(dy>Math.max(28,dx)||dx< -12||!g.encore?.canMove){drag=undefined;return}
  if(dx>=Math.max(22,Math.min(52,box.clientWidth*.055))&&dx>dy*1.25){
   drag=undefined;move()
  }
 };
 box.onlostpointercapture=box.onpointercancel=box.onpointerup=e=>{if(e.pointerId===drag?.id)drag=undefined}
}
export function updateEncore(dialog:HTMLElement,g:Game){
 const e=g.encore;if(!e)return;
 const page=dialog.querySelector<HTMLElement>('.encore')!;
 const hold=page.querySelector<HTMLButtonElement>('[data-act=pauseVisit]')!;
 const phase=e.finished?'end':e.paused?'paused':e.waiting?'wait':e.canMove?'reach':'play';
 if(page.dataset.phase!==phase){
  const old=page.dataset.phase,active=page.ownerDocument.activeElement;
  const move=page.querySelector<HTMLButtonElement>('[data-act=makeRoom]')!;
  const skip=page.querySelector<HTMLButtonElement>('[data-act=skipGesture]')!;
  const back=page.querySelector<HTMLButtonElement>('[data-act=close]')!;
  const replay=page.querySelector<HTMLButtonElement>('[data-act=repeatVisit]')!;
  page.dataset.phase=phase;
  move.hidden=skip.hidden=!e.canMove;
  hold.hidden=e.finished;replay.hidden=!e.finished;
  // Move focus only when a choice is due or a focused control disappears.
  // Leave a deliberate Tab to Skip or Back alone when the camera settles.
  if(e.finished)back.focus({preventScroll:true});
  else if(phase==='wait'&&(active===hold||active===dialog||active===page.ownerDocument.body))move.focus({preventScroll:true});
  else if(old==='end'||!e.canMove&&(active===move||active===skip))hold.focus({preventScroll:true})
 }
 if(hold.dataset.paused!==String(e.paused)){
  hold.dataset.paused=String(e.paused);hold.innerHTML=icon(e.paused?'play':'pause');
  hold.title=e.paused?l('Продолжить','Resume'):l('Пауза','Pause');
  hold.setAttribute('aria-label',hold.title)
 }
 const silent=g.prefs.stable;
 const label=page.querySelector<HTMLElement>('.encore-caption')!;
 label.style.opacity=String(silent?Number(e.time<4.6):Math.min(1,Math.max(0,(5-e.time)/1.2)));
 const meter=page.querySelector<HTMLElement>('.encore-knocks')!;
 const n=knockTimes.filter(t=>e.time>=t).length;
 if(meter.dataset.value!==String(n)){
  meter.dataset.value=String(n);
  meter.setAttribute('aria-label',l('Ударов ','Knocks ')+n+l(' из 3',' of 3'));
  Array.from(meter.children).forEach((el,i)=>el.classList.toggle('said',i<n))
 }
 const age=n?e.time-knockTimes[n-1]:Infinity;
 meter.style.setProperty('--pulse',String(silent?0:Math.max(0,1-age/.46)));
 meter.style.opacity=String(Math.min(1,Math.max(0,21.5-e.time)));
}

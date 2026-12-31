import {Vector3} from 'three';
import {LINE_FOOT,LINE_RISE} from '../courseLine';
import {measureCost} from '../contracts';
import {TearOff} from '../app/dispatch';
import type {Game} from '../app/session';
import type {Stage} from '../director/stage';
import {l} from './print';

export function orderSlip(sent:boolean,site:'store'|'attic'='store'){
 const loft=site==='attic';
 const label=loft?sent?l('Отменить кладку стены','Undo the masonry wall'):l('Поднимите шнур или нажмите, чтобы возвести стену','Raise the line or press to build the wall'):sent?l('Вернуть запас на сцену','Bring the spares back'):
  l('Потяните бирку вниз или нажмите, чтобы вывезти запас на склад','Pull the tag down or press to move the spares into storage');
 const price=measureCost[site];
 const action=sent?l('Вернуть · +'+price,'Undo · +'+price):loft?l('Стена · '+price+' монет','Wall · '+price+' coins'):l('На склад · '+price+' монет','Send · '+price+' coins');
 return '<button id="dispatch" data-order="'+site+'" type="button" class="'+(sent?'sent':'intact')+'" title="'+label+'" aria-label="'+label+' · '+price+l(' монет',' coins')+'">'+
  '<svg viewBox="0 0 34 32" width="34" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
   (sent?'<path d="M11 8l-5 5 5 5m-4-5h12a6 6 0 0 1 0 12h-2"/>':
    '<path d="M17 5v19m-7-7 7 7 7-7"/>')+'</svg>'+
   (loft&&!sent?'<i class="course-mark" aria-hidden="true"></i>':'')+
  '<span aria-hidden="true"><b>'+action+'</b><strong><u class="pin-coin"></u>'+price+'</strong><i>'+(loft?l('Тяните вверх','Pull up'):l('Тяните вниз','Pull down'))+'</i><em>'+l('Отпустите','Release')+'</em></span>'+
  '</button>'
}

const p=new Vector3(),tip=new Vector3();
const listening=new WeakSet<HTMLButtonElement>();
export function showOrder(stage:Stage,g:Game,w:number,h:number){
 const loft=g.station==='attic',sent=!!g.pair.input[loft?'attic':'store'];
 const button=document.querySelector<HTMLButtonElement>('#dispatch'),mark=loft?stage.courseGrip:stage.orderGrip;
 if(!button||!mark)return;
 mark.getWorldPosition(p);tip.copy(p);tip.y+=.255;
 p.project(stage.lens.camera);tip.project(stage.lens.camera);
 const x=(1+p.x)*w/2,y=(1-p.y)*h/2;
 const card=document.querySelector<HTMLElement>('.studio-panel')!.getBoundingClientRect();
 const stack=card.left<=10,limit=stack?w:card.left,bottom=stack?card.top:h;
 button.hidden=!Number.isFinite(x+y)||Math.abs(p.z)>1||x<22||x>limit-22||y<28||y>bottom-26;
 if(button.hidden)return;
 button.style.transform='translate3d('+(x-26).toFixed(2)+'px,'+(y-25).toFixed(2)+'px,0)';
 const tag=button.querySelector('span')!;
 button.style.setProperty('--paper',Math.max(31,(tip.y-p.y)*h*.5).toFixed(2)+'px');
 button.classList.toggle('slim',!loft&&x<142&&!sent);
 button.classList.toggle('held',g.dispatchPull!==null);
 button.classList.toggle('release',g.dispatchPull===1);
 const width=tag.offsetWidth;
 const offset=Math.min(limit-width-8,Math.max(8,x-width*((loft||sent) ? .5 : .66)));
 tag.style.left=(offset+26-x).toFixed(1)+'px';
 tag.style.top=Math.min(53,bottom-y-19).toFixed(1)+'px';
 if(loft){
  // Read both projected ends in CSS pixels. A fresh grab may start
  // on the floating label, the cloth loop, or the keyboard target.
  const camera=stage.lens.camera;
  mark.getWorldPosition(p);p.y=LINE_FOOT;
  tip.copy(p);tip.y+=LINE_RISE;
  p.applyMatrix4(camera.matrixWorldInverse);tip.applyMatrix4(camera.matrixWorldInverse);
  button.dataset.ratio=String(tip.z/p.z);
  p.applyMatrix4(camera.projectionMatrix);tip.applyMatrix4(camera.projectionMatrix);
  const span=(tip.y-p.y)*h*.5;
  // Keep a stationary target at the ridge even as the ring rises.
  button.dataset.space=String(span);
  const target=button.querySelector<HTMLElement>('.course-mark');
  if(target){
   const remaining=Math.max(0,y-(1-tip.y)*h*.5);
   target.style.height=remaining.toFixed(2)+'px';
   target.style.transform='rotate('+Math.atan2((1+tip.x)*w*.5-x,Math.max(1,remaining))+'rad)';
   target.hidden=remaining<27;
   if(g.dispatchPull!==null){
    const label=button.querySelector<HTMLElement>('span i')!;
    const progress=l('Вверх · ','Pull up · ')+Math.min(99,Math.floor(100*(1-remaining/span)))+'%';
    if(label.textContent!==progress)label.textContent=progress
   }
  }
 }else button.dataset.space=String(Math.max(32,bottom-y-20))
}

// The span and the actual piece of card share the same control and focus.
// A detached tag, a second pointer, a changed plan, a resize and a cancelled
// drag must never spend coins. Ignore synthesized clicks after touchend.
export function bindOrder(root:HTMLElement,g:Game,draw:()=>void,command:(key:string)=>void,message:(text:string)=>void){
 type Order={button:HTMLButtonElement;id:number;sent:boolean;drag:TearOff;input:object};
 let order:Order|undefined;
 const site=()=>g.station==='attic'?'attic':'store';
 const available=(b:HTMLButtonElement)=>g.mode==='ledger'&&g.station===b.dataset.order&&g.unlocked&&!g.overlay;
 function finish(){
  const o=order;if(!o)return false;
  order=undefined;g.dispatchPull=null;
  if(o.button.hasPointerCapture(o.id))o.button.releasePointerCapture(o.id);
  return true
 }
 const cancel=()=>{if(finish())draw()};
 const commit=(button:HTMLButtonElement,sent:boolean)=>{
  if(!available(button)||!button.isConnected||button.hidden||!!g.pair.input[site()]!==sent)return;
  g.options.replay=false;
  command(site()==='attic'?(sent?'attic:keep':'attic:partition'):(sent?'store:keep':'store:depot'));
  root.querySelector<HTMLButtonElement>('#dispatch')?.focus({preventScroll:true})
 };
 const target=(e:Event)=>(e.target as Element).closest<HTMLButtonElement>('#dispatch');
 root.addEventListener('pointerdown',e=>{
  const button=target(e);
  if(!button||!available(button)||order||e.button!==0||!e.isPrimary)return;
  e.preventDefault();
  if(!listening.has(button)){
   button.addEventListener('touchstart',ev=>{if(ev.cancelable)ev.preventDefault()},{passive:false});
   listening.add(button)
  }
  button.setPointerCapture(e.pointerId);
  button.focus({preventScroll:true});
  const sent=!!g.pair.input[site()];
  if(site()==='attic')message('');
  order={button,id:e.pointerId,input:g.pair.input,sent,
   drag:new TearOff(e.clientX,e.clientY,Number(button.dataset.space),e.pointerType==='touch',Number(button.dataset.ratio??0))};
 });
 root.addEventListener('pointermove',e=>{
  const o=order;if(!o||o.id!==e.pointerId)return;
  const t=o.drag;t.move(e.clientX,e.clientY);
  if(o.sent||t.tap)return;
  // A diagonal excursion may stretch the paper, but cannot tear it.
  const value=t.ready?1:Math.min(t.pull,.999);
  if(g.dispatchPull!==value){g.dispatchPull=value;draw()}
 });
 root.addEventListener('pointerup',e=>{
  const o=order;if(!o||o.id!==e.pointerId)return;
  o.drag.move(e.clientX,e.clientY);
  finish();
  if(o.input===g.pair.input&&(o.drag.tap||!o.sent&&o.drag.ready))commit(o.button,o.sent);
  else{
   draw();
   if(!o.sent&&o.input===g.pair.input&&available(o.button)&&site()==='attic'&&!o.drag.tap)
    message(l('Стена не построена. Монеты на месте. Тяните прямо вверх или нажмите на кольцо.',
     'Wall not built. No coins spent. Pull straight up or tap the ring.'))
  }
 });
 for(const type of ['pointercancel','lostpointercapture'] as const)root.addEventListener(type,e=>{
  if(order?.id===e.pointerId)cancel()
 });
 root.addEventListener('click',e=>{
  const button=target(e);if(!button)return;
  e.preventDefault();
  if(e.detail===0&&!order)commit(button,!!g.pair.input[site()])
 });
 root.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&order){e.preventDefault();e.stopPropagation();cancel()}
  if(target(e)&&e.repeat&&(e.key===' '||e.key==='Enter'))e.preventDefault()
 });
 window.addEventListener('blur',cancel);
 return finish
}

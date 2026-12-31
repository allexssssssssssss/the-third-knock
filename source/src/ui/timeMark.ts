// One perspective-correct time control for both the pump and the curtain.
// A mark holds a reference to a recorded run and its replay cursor only.
import {FPS,type Run} from '../contracts';
import type {TraceReplay} from '../app/traceReplay';
import type {Walk} from '../app/walk';
import {fractionAt,type StaveLine} from '../firePost/chalk';

type MapToTime={fraction:number;tick:(v:number)=>number|null};
type Grip=MapToTime&{clip:TraceReplay;run:Run;line:StaveLine;x:number;y:number;visit:object};
const grips=new WeakMap<HTMLElement,Grip>();
const watched=new WeakSet<HTMLElement>();
export function forgetMark(mark:HTMLElement){grips.delete(mark)}
export function registerMark(mark:HTMLElement,clip:TraceReplay,line:StaveLine,at:{x:number;y:number},map:MapToTime){
 if(!watched.has(mark)){
  // Do not turn the end of a drag into a fling. The very next tap
  // might already be a request to compare the second design.
  mark.addEventListener('touchstart',e=>{
   if(e.cancelable&&mark.classList.contains('held'))e.preventDefault()
  },{passive:false});
  watched.add(mark)
 }
 const prev=grips.get(mark);
 const visit=prev&&prev.clip===clip&&prev.run===clip.run?prev.visit:{};
 grips.set(mark,{clip,run:clip.run,line,...at,visit,...map})
}

export function bindTimeMarks(root:HTMLElement,current:()=>Walk|null,draw:()=>void){
 type Drag=Grip&{mark:HTMLElement;id:number;px:number;py:number;w:number;h:number;moved?:boolean};
 let drag:Drag|undefined;
 function stop(){
  if(!drag)return;
  const {mark,id}=drag;drag=undefined;
  mark.classList.remove('held');
  if(mark.hasPointerCapture(id))mark.releasePointerCapture(id)
 }
 function valid(mark:HTMLElement,g:Grip){
  return !mark.parentElement?.hidden&&mark.isConnected&&g.clip===current()?.tour?.replay&&g.run===g.clip.run&&grips.get(mark)?.visit===g.visit
 }
 function move(mark:HTMLElement,g:Grip,fraction:number){
  const t=g.tick(fraction);if(t===null)return;
  mark.parentElement!.dataset.used='1';
  g.clip.seek(t);draw()
 }
 root.addEventListener('pointerdown',e=>{
  if(drag&&!valid(drag.mark,drag))stop();
  if(drag||e.button!==0||!e.isPrimary)return;
  const mark=(e.target as Element).closest<HTMLElement>('.tank-grip,.edge-grip');
  if(!mark)return;
  const g=grips.get(mark);if(!g||!valid(mark,g))return;
  e.preventDefault();mark.setPointerCapture(e.pointerId);
  mark.focus({preventScroll:true});mark.classList.add('held','by-hand');
  drag={...g,mark,id:e.pointerId,px:e.clientX,py:e.clientY,w:innerWidth,h:innerHeight};
  if(g.clip.playing){g.clip.toggle();draw()}
 });
 root.addEventListener('pointermove',e=>{
  const g=drag;if(!g||g.id!==e.pointerId)return;
  if(!valid(g.mark,g)||innerWidth!==g.w||innerHeight!==g.h)return stop();
  const dx=e.clientX-g.px,dy=e.clientY-g.py;
  if(!g.moved&&Math.abs(dy)<(e.pointerType==='touch'?5:2))return;
  const fraction=fractionAt(g.line,g.x+dx,g.y+dy);
  // A tap on an endpoint, including a long stationary tail, cannot
  // select a different instant with the same level.
  if(!g.moved&&Math.abs(fraction-g.fraction)<1e-8)return;
  g.moved=true;
  move(g.mark,g,fraction)
 });
 const release=(e:PointerEvent)=>{if(drag?.id===e.pointerId)stop()};
 for(const action of ['pointerup','pointercancel','lostpointercapture'] as const)root.addEventListener(action,release);
 root.addEventListener('focusout',e=>{
  const mark=e.target as HTMLElement;
  if(grips.has(mark))mark.classList.remove('by-hand')
 });
 root.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const mark=e.target as HTMLElement,g=grips.get(mark);
  if(!g||!valid(mark,g))return;
  mark.classList.remove('by-hand');
  const step=e.shiftKey?.1:.01,r=g.fraction;
  const value=({ArrowUp:r+step,ArrowDown:r-step,PageUp:r+.1,PageDown:r-.1,Home:0,End:1} as Record<string,number>)[e.key];
  if(value!==undefined){
   e.preventDefault();e.stopPropagation();
   if((r===0&&value<0)||(r===1&&value>1))return;
   move(mark,g,value)
  }else if(e.code==='Space'||e.code==='ArrowLeft'||e.code==='ArrowRight'){
   e.preventDefault();e.stopPropagation();
   if(e.code==='Space'){if(!e.repeat)g.clip.toggle()}
   else g.clip.seek(g.clip.tick+(e.shiftKey?FPS:1)*(e.code==='ArrowLeft'?-1:1));
   draw()
  }
 });
 window.addEventListener('resize',stop);
 return stop
}

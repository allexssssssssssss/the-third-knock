import type {Camera,Object3D} from 'three';
import type {Quality} from '../contracts';
import type {TraceReplay} from '../app/traceReplay';
import {drawSegment,projectStave,markAt,strokeFor} from '../firePost/chalk';
import {reserveMark} from '../firePost';
import {l} from './print';
import {registerMark,forgetMark} from './timeMark';

export type MarkStage={scene:Object3D;quality:Quality};
const mounts=new WeakMap<HTMLElement,Object3D>();

export function chalkHandle(){
 const label=l('Перемотка пожара по уровню воды','Replay the fire by water level');
 return '<div class="tank-chalk" hidden><i></i><i></i><i></i><i></i><i></i>'+
  '<div class="tank-grip" role="slider" aria-orientation="vertical" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="100" tabindex="0" title="'+
  l('Потяните метку вверх, чтобы вернуть время. Вниз, чтобы посмотреть дальше.','Drag the chalk up to rewind or down to go forward.')+'">'+
  '<svg viewBox="0 0 52 44" fill="none" stroke="currentColor" aria-hidden="true">'+
   '<path class="chalk-tick" d="M5 26.4L16 25.3 14 24.9 34 21.3 25 22.4 47 17.4 43 19 47 18.6 32 22.8 33 23.2 12 26.5 9 26.3 4 27Z"/>'+
   '<path d="M12 27.5l16-3.1m3-.6 7-1.6" opacity=".8"/>'+
   '<path class="chalk-ends" d="M21 13l5-5 5 5 M21 32l5 5 5-5"/>'+
  '</svg></div></div>'
}

function mounted(mark:HTMLElement,stage:MarkStage){
 let pump=mounts.get(mark);
 const attached=(o:Object3D)=>{
  let p:Object3D|null=o;
  while(p&&p.visible){if(p===stage.scene)return true;p=p.parent}
  return false
 };
 if(!pump||!attached(pump)){
  pump=stage.scene.getObjectByName('water_pump_group');
  if(!pump||!attached(pump))return;
  mounts.set(mark,pump)
 }
 return pump
}

// This transient stroke is part of the replay, never a historic gauge or
// a control for the pump. The lateral offset clears the pike and the flange.
export function updateChalk(page:HTMLElement,clip:TraceReplay|null,camera?:Camera,stage?:MarkStage){
 const layer=page.querySelector<HTMLElement>('.tank-chalk');
 if(!layer)return;
 const active=clip?.trace==='post'&&!clip.alongLine&&clip.run.input.water==='pump';
 if(!active&&layer.hidden)return;
 const mark=layer.querySelector<HTMLElement>('.tank-grip')!;
 const hint=page.querySelector<HTMLElement>('.tank-hint')!;
 const hide=()=>{
  if(document.activeElement===mark)page.querySelector<HTMLElement>('#trace-time')?.focus({preventScroll:true});
  layer.hidden=hint.hidden=true;forgetMark(mark)
 };
 if(!active||!camera||!stage||!clip)return hide();
 const pump=mounted(mark,stage),s=drawSegment(clip.run);
 if(!pump||!s)return hide();
 const line=projectStave(stage.quality,pump.matrixWorld,camera,innerWidth,innerHeight);
 if(!line)return hide();
 const fraction=s.reserve[clip.tick]!,at=markAt(line,fraction);
 // Keep the entire stroke in reach even on the last tick of a small screen.
 // The hint can add a row in portrait. Reserve it before locating the hit area.
 hint.hidden=!!layer.dataset.used;
 const panel=page.querySelector<HTMLElement>('.trace-clock')!.getBoundingClientRect();
 const head=page.querySelector<HTMLElement>('header')!.getBoundingClientRect();
 if(at.x<26||at.x>innerWidth-26||at.y<head.bottom+9||at.y>panel.top-9)return hide();
 layer.hidden=false;
 const top=Math.max(head.bottom+22,Math.min(panel.top-23,at.y));
 mark.style.transform='translate3d('+(at.x-26)+'px,'+(top-22)+'px,0)';
 mark.style.setProperty('--shift',(at.y-top)+'px');
 mark.setAttribute('aria-valuenow',String(Math.round(fraction*10000)/100));
 mark.setAttribute('aria-valuetext',reserveMark(fraction)+' · '+page.querySelector('.trace-stamp output')!.textContent);
 layer.querySelectorAll('i').forEach((tick,i)=>{
  const p=markAt(line,i/4);
  tick.hidden=p.y>panel.top-5||p.y<head.bottom+5||Math.abs(p.y-at.y)<12;
  if(!tick.hidden)tick.style.transform='translate3d('+p.x+'px,'+p.y+'px,0) rotate(-12deg)'
 });
 registerMark(mark,clip,line,at,{fraction,tick:r=>strokeFor(s,r)})
}

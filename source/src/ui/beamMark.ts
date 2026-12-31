import {Vector4,type Camera} from 'three';
import type {TraceReplay} from '../app/traceReplay';
import {beamTravel,beamTick,beamX} from '../beamTravel';
import {markAt,type StaveLine} from '../firePost/chalk';
import {registerMark,forgetMark} from './timeMark';
import {l} from './print';

export function beamHandle(){
 const label=l('Перемотка пожара по брусу занавеса','Replay the fire by moving the curtain beam');
 return '<div class="edge-time" hidden>'+
 '<svg class="edge-ink" aria-hidden="true"><path class="edge-halo"/><path class="edge-cut"/><path class="edge-echo"/></svg>'+
 '<button class="edge-other" type="button" data-act="traceSwap" aria-keyshortcuts="B" hidden></button>'+
 '<div class="edge-grip" role="slider" aria-orientation="vertical" aria-label="'+label+'" tabindex="0" aria-valuemin="0" aria-valuemax="100" title="'+label+'">'+
 '<svg viewBox="0 0 46 46" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+
 '<circle cx="23" cy="23" r="18" stroke-width="1" fill="#211109ca"/>'+
 '<path d="M18 16l5-5 5 5m-10 14 5 5 5-5M10 24l21-2-9 2 14-1"/>'+
 '</svg></div></div>'
}

// The mark rides on the face of the steel 14 cm above the toe. The wooden
// apron at the far jamb masks the toe in the last 12 cm of a complete drop.
// Both the reference and the active mark use the same eye and perspective.
export const inkLift=.14,inkZ=-.01;
const p=new Vector4();
function project(camera:Camera,x:number,y:number,width:number,height:number){
 p.set(x,y+inkLift,inkZ,1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
 if(!(p.w>0&&Math.abs(p.z)<p.w))return null;
 return {x:(1+p.x/p.w)*width*.5,y:(1-p.y/p.w)*height*.5,w:p.w}
}
export function beamLine(camera:Camera,top:number,stop:number,width:number,height:number):StaveLine|null{
 const full=project(camera,beamX,top,width,height),empty=project(camera,beamX,stop,width,height);
 return full&&empty&&empty.y-full.y>=Math.min(38,.065*height)?{full,empty}:null
}
const fixed=(x:number)=>x.toFixed(2);
type XY={x:number;y:number};
function stroke(from:XY,to:XY|null,max:number){
 if(!to)return '';
 const distance=Math.hypot(to.x-from.x,to.y-from.y);
 if(distance<1)return '';
 const k=Math.min(1,max/distance);
 return 'M'+fixed(from.x)+' '+fixed(from.y)+'L'+fixed(from.x+(to.x-from.x)*k)+' '+fixed(from.y+(to.y-from.y)*k)
}

export function updateBeamMark(page:HTMLElement,clip:TraceReplay|null,compare:boolean,camera?:Camera){
 const layer=page.querySelector<HTMLElement>('.edge-time')!;
 if(clip?.trace!=='beam'&&layer.hidden)return;
 const grip=layer.querySelector<HTMLElement>('.edge-grip')!;
 const hint=page.querySelector<HTMLElement>('.edge-hint')!;
 const hide=()=>{
  if(document.activeElement===grip)page.querySelector<HTMLElement>('#trace-time')?.focus({preventScroll:true});
  layer.hidden=hint.hidden=true;forgetMark(grip)
 };
 if(clip?.trace!=='beam'||!camera)return hide();
 const s=beamTravel(clip.run),t=clip.tick;
 // No invisible handle above the proscenium, or through the late debris.
 if(!s||t<s.top||t>clip.cue.end&&t>s.stop)return hide();
 const width=innerWidth,height=innerHeight;
 const top=s.heights[s.top]!,stop=s.heights[s.stop]!,y=s.heights[t]!;
 const line=beamLine(camera,top,stop,width,height);
 if(!line)return hide();
 const fraction=(y-stop)/(top-stop),at=markAt(line,fraction);
 // The hint can add a row in portrait. Reserve it before locating the hit area.
 hint.hidden=!!layer.dataset.used;
 const bar=page.querySelector<HTMLElement>('.trace-clock')!;
 const b=bar.getBoundingClientRect();
 const min=Math.max(page.querySelector<HTMLElement>('header')!.getBoundingClientRect().bottom,
  page.querySelector<HTMLElement>('.survey-phases')!.getBoundingClientRect().bottom);
 if(at.x<26||at.x>width-26||at.y<min+4||at.y>b.top-4)return hide();
 const y0=Math.max(min+24,Math.min(b.top-25,at.y));
 layer.hidden=false;
 layer.querySelector<SVGElement>('.edge-ink')!.style.clipPath='inset('+fixed(min+2)+'px 0 '+fixed(height-b.top+2)+'px 0)';
 grip.style.transform='translate3d('+fixed(at.x-23)+'px,'+fixed(y0-23)+'px,0)';
 grip.style.setProperty('--shift',fixed(at.y-y0)+'px');
 grip.setAttribute('aria-valuenow',String(Math.round(fraction*10000)/100));
 grip.setAttribute('aria-valuetext',page.querySelector('.trace-stamp b')!.textContent+' · '+page.querySelector('.trace-stamp output')!.textContent);
 const ink=(beam:typeof clip.run,origin:XY,h:number)=>{
  const angle=beam.at(t).jammed?.012*(2-beam.estimate.finalFit):0;
  const x=-2.56;
  return stroke(origin,project(camera,x,h+(x-beamX)*Math.tan(angle),width,height),Math.min(240,width*.27))
 };
 const path=ink(clip.run,at,y);
 layer.querySelector('.edge-halo')!.setAttribute('d',path);
 layer.querySelector('.edge-cut')!.setAttribute('d',path);
 const reference=layer.querySelector<HTMLElement>('.edge-other')!;
 const echo=layer.querySelector('.edge-echo')!;
 const other=compare?beamTravel(clip.counterpart):null;
 const h=other?.heights[t]??0,op=other&&t>=other.top?project(camera,beamX,h,width,height):null;
 if(op&&Math.abs(op.y-at.y)>40&&op.y>min+22&&op.y<b.top-22&&op.x<width-95&&op.x>20){
  echo.setAttribute('d',ink(clip.counterpart,op,h));
  reference.style.left=fixed(op.x)+'px';reference.style.top=fixed(op.y)+'px';
  const label=clip.base?l('У вас','Yours'):l('База','Base');
  if(reference.textContent!==label){
   reference.textContent=label;
   reference.title=clip.base?l('Ваш пожар в тот же момент · B','Your fire at this instant · B'):
    l('Базовый пожар в тот же момент · B','Base fire at this instant · B');
   reference.setAttribute('aria-label',reference.title)
  }
  reference.hidden=false
 }else{echo.setAttribute('d','');reference.hidden=true}
 registerMark(grip,clip,line,at,{fraction,tick:r=>beamTick(s,stop+r*(top-stop))})
}

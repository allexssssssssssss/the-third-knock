import type {Game} from '../app/session';
import type {ForecastFocus,ForecastInput} from '../forecastCue';

/** A short demonstration before a trial. Game time stops in a dossier.
 * The gesture never reads a Run, owns an answer or starts a simulation. */
export class ForecastStudy{
 private entry:number|null=null;
 private change=0;
 private focus:ForecastFocus=null;
 read(g:Game,ui:HTMLElement,width:number,height:number):ForecastInput|undefined{
  if(g.mode!=='ledger'||g.station!=='forecast'){
   this.entry=null;this.focus=null;return
  }
  const panel=ui.querySelector('.studio-panel')?.getBoundingClientRect();
  const header=ui.querySelector('header')?.getBoundingClientRect();
  if(!panel||!header)return;
  const stack=panel.left<width*.1;
  const y=Math.ceil(header.bottom)+6;
  const clear={x:10,y,width:Math.floor(stack?width:panel.left)-20,height:Math.floor(stack?panel.top:height)-y-10};
  if(clear.width<=0||clear.height<=0)return;
  const now=g.tickTime,stable=g.prefs.stable;
  const keyboard=ui.querySelector<HTMLElement>('.votes button:focus-visible');
  const hover=ui.querySelector<HTMLElement>('.votes button:hover');
  const act=(keyboard??hover)?.dataset.act;
  const focus=g.overlay?this.focus:act==='guess:smoke-first'?'smoke-first':act==='guess:mark-first'?'mark-first':g.pair.guess;
  if(this.entry===null||now<this.entry){this.entry=now;this.change=now}
  if(focus!==this.focus){this.change=now;this.focus=focus}
  // Do not wind the curtain backwards when motion is enabled mid-study.
  if(stable){this.entry=now-2;this.change=now-1}
  return {width,height,clear,stable,lang:g.prefs.lang,focus,
   elapsed:Math.min(1.4,Math.max(0,now-this.entry)),
   focusAge:focus?Math.min(.78,Math.max(0,now-this.change)):0}
 }
}
export function forecastViewKey(a?:ForecastInput){
 return a?[a.clear.y,a.clear.width,a.clear.height,a.elapsed].join(':'):''
}
export function forecastInkKey(a?:ForecastInput){
 return a&&a.focus?'/'+a.focus+'/'+a.focusAge:''
}

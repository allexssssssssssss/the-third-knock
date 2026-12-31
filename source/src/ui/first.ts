import {plotFirst,differentMoment,tolerance} from '../app/first';
import {language} from '../inquiry/text';
import type {Game} from '../app/session';
import {FPS,type Zone} from '../contracts';
import {SPREAD_HEAT_THRESHOLD} from '../sim/constants';
import {btn,cap,icon} from './print';
import {labelZone} from './pair';

type Trace=NonNullable<ReturnType<typeof plotFirst>>;
const amount=(n:number,precision=2)=>n.toFixed(precision);
const moment=(t:number|null)=>t===null?'None':amount(t/FPS)+' s';
function name(metric:string){
 const [group,z,key]=metric.split('.');
 const labels:Record<string,string>={
  heat:'Heat',smoke:'Smoke',dose:'Heat dose',damage:'Damage',
  closure:'Fire curtain travel',gapM:'Gap',openM2:'Opening',
  jammed:'Jam',contained:'Containment',emitted:'Tracer emitted',
  removed:'Tracer removed',inside:'Tracer inside'
 };
 return group==='zones'?labelZone(z as Zone)+' · '+labels[key]:labels[group==='balance'?z:group]
}
function eventLabel(kind:string,z:Zone){
 const labels:Record<string,string>={
  jam:'Fire curtain jams',smoke:'Smoke reaches the box',
  mark:'Curtain reaches the line',contain:'Fire contained',
  lost:labelZone(z)+' · loss',repairable:labelZone(z)+' · repairs needed'
 };
 if(kind==='spread'&&z!=='stage')return labelZone(z)+' · heat reaches '+amount(SPREAD_HEAT_THRESHOLD[z]);
 return labels[kind]??labelZone(z)
}
/** A reading at the tolerance boundary never implies that the outcome is known. */
function explain(f:Trace){
 const {difference}=f.at(f.tick),neg=difference<0;
 if(!f.keys.length)return 'No single change explains this reading at this precision.';
 if(f.metric==='closure')return neg?
  'The curtain is falling behind. Inspect the worn guide under the loupe.':
  'The fire curtain has dropped a little farther. The loupe shows the shift at its edge.';
 if(f.keys.includes('attic'))return 'The masonry wall interrupts the heat path across the loft to the auditorium roof.';
 if(f.keys.includes('water'))return 'The pump is cooling the source. The fire may grow again once the tank runs dry.';
 if(f.keys.includes('store'))return 'The spare sets are in a separate store. The fire runs short of fuel sooner.';
 if(f.metric==='zones.hall.heat'&&neg){
  if(f.keys.includes('fabric'))return 'The treated cloth lets a little less heat through. Both fire curtains are still moving together.';
  if(f.keys.includes('aisles')&&f.keys.includes('seating'))return 'Both seat count and upholstery changed. The stalls are heating up more slowly.';
  if(f.keys.includes('aisles'))return 'Making room for the aisle removed seats. There is less material to feed the heat in the stalls.';
  if(f.keys.includes('seating'))return 'The new chairs supply less fuel. The auditorium is heating up more slowly.'
 }
 if(f.keys.includes('drape')&&neg&&f.metric==='zones.stage.smoke')return 'There is less cloth on stage. The model can now detect a small difference in smoke.';
 return neg?'Your reading is slightly lower.':'Your reading is slightly higher.'
}
function changePlot(f:Trace){
 const w=512,h=118;
 const x=(t:number)=>24+(t-f.from)/(f.until-f.from)*(w-48);
 const y0=49,limit=Math.max(tolerance*2,...f.points.map(p=>Math.abs(p.difference)));
 const y=(d:number)=>y0-37*d/limit;
 const path=f.points.map(p=>x(p.tick)+','+y(p.difference)).join(' ');
 const numbers=f.points.filter(p=>p.tick===f.from||p.tick===f.tick||p.tick===f.until);
 const rule=(v:number)=>'<path stroke="#9b7c58" d="M24 '+y(v)+'H488" stroke-dasharray="2 3"/>';
 return '<svg class="difference-plot" role="img" aria-label="'+'Difference in readings over successive ticks'+
  '" viewBox="0 0 '+w+' '+h+'"><path stroke="#9b7c58" d="M24 49H488"/>'+rule(-tolerance)+rule(tolerance)+
  '<path d="M'+x(f.tick)+' 4V90" stroke="#954131" stroke-dasharray="3 2"/>'+
  '<polyline fill="none" stroke="#235752" stroke-width="2" points="'+path+'"/>'+
  f.points.map(p=>'<circle cx="'+x(p.tick)+'" cy="'+y(p.difference)+'" r="'+(p.tick===f.tick?5:2.8)+'" fill="'+(p.tick===f.tick?'#922c16':'#26514d')+'"/>').join('')+
  numbers.map(p=>'<text x="'+x(p.tick)+'" y="112" text-anchor="middle" font-size="16" fill="'+(p.tick===f.tick?'#922c16':'#533722')+'">'+p.tick+'</text>').join('')+
  '<circle id="delta-here" r="7" fill="none" stroke="#452804" stroke-width="1.7"/></svg>'
}
export function firstPlate(g:Game){
 const p=g.pair,f=plotFirst(p),m=differentMoment(p),c=language(g.prefs.lang);
 const money=p.stats.estimateDelta.cost;
 const shell='<section id="detecting">'+cap('Comparing the simulations');
 if(!f)return shell+'<h3>'+'The fire followed the same course'+'</h3><p>'+
 (p.stats.costOnlyNullResult?'Only the estimate changed. Once the joint fits, more labour cannot improve it.':
  'Both designs gave matching readings across all 1,801 ticks.')+
  '</p><b>'+'Change in cost '+(money>0?'+':'')+money+' coins'+'</b></section>';
 const keys=f.keys.map(k=>c.choice(k,p.choice.input)).join(' · ');
 const matched='<p class="why-now">'+(keys?'<strong>'+keys+'</strong> ':'')+explain(f)+'</p>';
 return shell+'<h3>'+name(f.metric)+'</h3><div class="detect-grid"><div>'+
 '<b>'+'First difference'+' · '+moment(f.tick)+'</b>'+
 changePlot(f)+'<div class="plot-key">'+'Each tick shows your reading minus the base reading. Red marks the first value outside ±0.000001.'+'</div></div>'+
 '<div><div class="sample-live" id="readingPair"></div>'+matched+'</div></div>'+
 '<div class="couple">'+btn('prevTick','− Tick','tab')+btn('firstTick','First change','tab')+btn('nextTick','+ Tick','tab')+'</div>'+
 (m?'<div class="first-event">'+btn('consequence',icon('first')+eventLabel(m.kind,m.zone),'under')+'<b>'+
 moment(m.base)+' → '+moment(m.revision)+'</b></div>':'')+
 '<details class="detector-method"><summary>'+'How was this checked?'+'</summary><p>'+
 'We undo each change separately and rerun the trial. We list the choices whose removal shifts the reading at the red mark by more than a millionth. This is the first measurable difference. The fate of the building is decided later.'+
 '</p></details></section>'
}
export function readFirst(g:Game){
 const live=document.getElementById('readingPair');if(!live)return;
 const p=g.pair,f=plotFirst(p);if(!f)return;
 const n=f.at(p.tick),entry=(t:string,v:number)=>'<div><span>'+t+'</span><b>'+amount(v,8)+'</b></div>';
 live.innerHTML=entry('Base design',n.base)+entry('Your design',n.revision)+entry('Δ · '+'tick '+n.tick,n.difference);
 const point=document.getElementById('delta-here')!;
 point.style.display=n.tick<f.from||n.tick>f.until?'none':'';
 const limit=Math.max(tolerance*2,...f.points.map(x=>Math.abs(x.difference)));
 point.setAttribute('cx',String(24+(p.tick-f.from)/(f.until-f.from)*464));
 point.setAttribute('cy',String(49-37*n.difference/limit))
}

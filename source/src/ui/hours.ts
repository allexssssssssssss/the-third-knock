import {LAST_TICK} from '../contracts';
import type {Game} from '../app/session';
import {NIGHT_START,nightCues,nightReading,chronicleTime,type Landmark} from '../director/nightClock';
import {btn,icon} from './print';

type Name=Landmark['event'];
export const stamp=(hhmm:string|null)=>hhmm?'≈ '+hhmm:'Dawn';
const sources={
 laloy:'Louis Laloy · L’Opéra · 1874–1925',
 employee:'Albert de Lasalle · 1875 · p. 275',
 illustration:'L’Illustration · 8 XI 1873',
 lanet:'Lanet · L’Illustration · 8 XI 1873',
 relative:'L’Illustration · 8 XI 1873',
 lasalle:'Albert de Lasalle · 1875 · p. 274',
 gazette:'Revue et Gazette musicale de Paris · 2 XI 1873',
 morning:'Musée Carnavalet · F. L. Méaulle / L’Illustration · 8 XI 1873'
};
const labels:Record<Name,string>={
 rehearsal:'Jeanne d’Arc rehearsal',
 exit:'After rehearsal',
 neighbours:'Smoke on rue Rossini',
 brigade:'First signs of fire',
 alarm:'A shout from the stage',
 orchestra:'Lanet reaches the pit',
 warning:'A warning to the director',
 house:'Fire in the house',
 rescue:'Papers carried to safety',
 streetRoof:'Roof falls on rue Rossini',
 foyer:'Fire in the foyer',
 lamp:'The chandelier falls',
 ceiling:'The foyer ceiling falls',
 walls:'The mansion walls',
 contained:'The fire is contained',
 dawn:'The morning after'
};
export const eventName=(e:Name)=>labels[e];
const record:Record<Name,string>={
 rehearsal:'A later account places Rivet and Auguez here at half past eight to rehearse Mermet’s opera. The house was empty.',
 exit:'An employee told Lasalle they left the theatre at about ten. He had noticed nothing unusual.',
 neighbours:'Passers-by on rue Rossini noticed smoke around eleven. One account places it half an hour earlier. Our view is from inside the lobby. The cause is uncertain.',
 brigade:'In his letter, Lanet recalls the firemen spotting the first signs and trying to contain the blaze in the scenery store.',
 alarm:'Laloy describes the duty sergeant running down from the stage shouting “Fire!” The porters reopened the doors. The time the street pump went into action is unknown.',
 orchestra:'Lanet came in from rue Le Peletier. The smoke was thick, yet he reached the orchestra pit.',
 warning:'Laloy reports that the fire chief warned the director he could guarantee nothing beyond the next half hour.',
 house:'The magazine reports that the auditorium was burning an hour after Lanet entered. This time is estimated from his arrival at half past midnight.',
 rescue:'As the hall burned, staff carried papers out of the offices on rue Drouot. That wing lies beyond our model.',
 streetRoof:'Laloy reports a roof falling into rue Rossini. The trusses and how they break are a reconstruction. The foyer fire is reported around the same time.',
 foyer:'The fire reached the foyer another hour later. The two reports place this and the roof collapse around the same time. Their order is unknown.',
 lamp:'Around three Lasalle heard crashes from the street. He attributed them to the chandelier and the foyer ceiling falling. The precise minute and the cause of failure are unknown.',
 ceiling:'Lasalle mentions the foyer ceiling alongside the chandelier. These are two views of the same reported hour. Their order in the game is staged.',
 walls:'By four the walls of the old mansion had halted the fire on the rue Drouot side. This view shows the theatre’s main façade.',
 contained:'The musical gazette reports that by about half past four the spread was under control. Fire still burned in the ruins.',
 dawn:'Méaulle’s print shows a collapse on the stage the next day, seen from rue Le Peletier. The time is unknown. A falling fly gallery is our interpretation.'
};
/** Seek into the named shot. Distinct views can share one attested time. */
const images:Partial<Record<Name,number>>={rehearsal:106.16,exit:107.35,neighbours:109.4,brigade:110.55,alarm:111.4,orchestra:113.67,
 warning:117.16,house:119.12,rescue:119.48,streetRoof:120.59,foyer:122.55,lamp:124.91,ceiling:128.04,walls:133.16,contained:136.48,dawn:140.86};
export const landing=(e:Landmark)=>images[e.event]??e.shot;
export function stampIndex(g:Game){
 return nightReading(g.mode==='pair'?chronicleTime(g.pair.tick/LAST_TICK):g.story.t<NIGHT_START?123.25:g.story.t).index
}
export function reachable(g:Game,e:Landmark){
 if(g.mode==='pair')return e.shot>=108;
 return g.mode==='story'&&g.story.t>=NIGHT_START&&landing(e)<=(g.story.next()?.at??Infinity)
}
export function hours(g:Game){
 const page=g.hourPage,entry=nightCues[page],now=nightReading(entry.shot);
 const early=g.mode==='story'&&g.story.t<NIGHT_START;
 const list=(day:number)=>'<section><h3>'+day+' October'+'</h3>'+nightCues.map((e,i)=>{
  const r=nightReading(e.shot);if(r.day!==day)return '';
  const label=r.hhmm||'Dawn';
  return btn('stamp:'+i,'<time>'+label+'</time><span>'+eventName(e.event)+'</span>','entry','aria-pressed="'+(i===page)+'"')
 }).join('')+'</section>';
 const hint=early?'The night unfolds after the rewind.':
  g.mode==='pair'?'The first two events are in the prologue.':
  'Reach the orchestra pit and release time first.';
 const note=g.mode==='pair'?'The watch follows the Paris accounts. Seconds on the slider belong to the trial. A jump shows the chronicle on the left.':
  'The watch moves between reported events. All times are approximate.';
 return '<div class="cap">'+'Paris · 28–29 October 1873'+'</div>'+
 '<div class="hour-card"><div><h2>'+stamp(now.hhmm)+' · '+eventName(entry.event)+'</h2><p>'+record[entry.event]+'</p>'+
 '<cite>'+sources[entry.source]+'</cite></div>'+
 (reachable(g,entry)?'<div class="hour-views">'+btn('observe','View this moment'+icon('arr'),'action ink')+
  (entry.event==='dawn'&&g.mode==='story'&&!g.options.quick?
   btn('observe:library','Library'+icon('arr'),'under')+
   btn('observe:remnant','Stage collapse'+icon('arr'),'under'):'')+'</div>':'<span class="fine">'+hint+'</span>')+
 '</div><div class="hour-list">'+list(28)+list(29)+'</div><p class="fine">'+note+'</p>'
}

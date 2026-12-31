import {findingSlot,reportJump,updateFinding,updateMarks} from './finding';
import {availableInspection,ticketStop} from '../app/inspection';
import {stopLabel} from '../app/ticketWalk';
import {canVisit} from '../app/encore';
import {costLinks} from './billEffects';
import {roomRecord} from './roomRecord';
import {hintLine} from './retryHint';
import {containmentDetail,missedOpening,reasonForReturn} from './companyOutcome';
import {echoReady} from '../phonautograph/source';
import {changes} from '../app/oneChange';
import {btn,mini,icon,tab,cap,row} from './print';
import {showTimepiece} from './watch';
import {openingTicket} from './premiere';
import {chronicleTime} from '../director/nightClock';
import {header,playButton,rail} from './story';
import {placeLabel,localStatus,closer} from './places';
import {COINS,dateOf,seen,seconds} from '../app/experiment';
import {BASELINE,isCrewView,FPS,SITE,LAST_TICK,ZONES,type Damage,type Zone,type Run,type Work,type Care,type Fabric} from '../contracts';
import {roomLines} from './roomLabels';
import {instrument} from '../engineering/instrument';
import type {Game} from '../app/session';

export const labelZone=(z:Zone)=>({stage:'Stage',hall:'Hall',roof:'Roof'})[z];
export const condition=(x:Damage)=>({lost:'Lost',intact:'Intact',repairable:'Repairable'})[x];
export const job=(w:Work)=>({hire:'Second carpenter',accept:'Open as is',delay:'Delay opening'})[w];
export const upkeep=(c:Care)=>({neglect:'No service',inspect:'Inspect',repair:'Repair'})[c];
export const cloth=(f:Fabric)=>f==='ordinary'?'Untreated':'Treated';
export const spot=placeLabel;
const pct=(v:number)=>Math.round(v*100)+'%';
export function resultLabel(g:Game){
 if(g.mode==='salvage')return 'A temporary theatre';
 const verdict=g.pair.verdict;
 if(verdict==='smoulder')return reasonForReturn(g.pair.choice);
 if(verdict==='nothing'&&g.pair.choice.estimate.delayDays)return 'Same fire, later opening';
 return ({
  saved:'A house that can reopen',nothing:'Nothing changed',
  time:'You bought time',boxes:'The boxes survived',
  lost:'The house was lost',roof:'The dome still stands',
  change:'A different fate'
 })[verdict]
}
export const whoFirst=(k:string)=>({['smoke-first']:'Smoke came first',['mark-first']:'Curtain reached the chalk first',tie:'The same tick',neither:'Neither within this run'})[k]||'';
export function facts(g:Game){
 const p=g.pair,e=p.estimate,i=p.input;
 return row('Construction',job(i.work))+row('Upkeep',upkeep(i.care))+
 row('Fire curtain',cloth(i.fabric))+roomLines(i).map(([a,b])=>row(a,b)).join('')+row('Cost',e.cost+' / '+COINS)+
 row('Opening',dateOf(e.delayDays,g.prefs.lang))+row('Fit at opening → at fire',pct(e.builtFit)+' → '+pct(e.finalFit))
}
function prediction(g:Game){
 const p=g.pair;
 if(!p.history&&p.angle.startsWith('street')&&p.choice.input.period){
  if(p.followingCrew){
   const pin='Hold this view';
   return '<div class="prediction roof-jumps city-jump">'+btn('pinCrew',icon('camera')+pin,'tool')+'</div>'
  }
  const t=p.cityCue();
  if(t!==null){
   const when=seconds(t)+' s';
   const title='Watch the fire crew';
   return '<div class="prediction roof-jumps city-jump">'+
    btn('cuePump',icon('play')+title+'<small>'+when+'</small>','tool','aria-label="'+title+' · '+'Trial time '+when+'"')+'</div>'
  }
 }
 if(!p.history&&p.angle.startsWith('court')&&p.choice.input.period){
  const jumps=(['stage','roof'] as const).map(zone=>{
   const t=p.roofCue(zone);if(t===null)return '';
   const place=zone==='stage'?'Stage roof':'Hall roof';
   const when=seconds(t)+' s';
   const label=place+' · '+when+' · '+'Watch the collapse at half speed';
   return btn('collapse:'+zone,icon('play')+place+'<small>'+when+'</small>','tool','aria-label="'+label+'"')
  }).join('');
  if(jumps)return '<div class="prediction roof-jumps"><span>'+'Collapse'+' · ½×</span>'+jumps+'</div>'
 }
 return findingSlot()
}
export function pair(g:Game){
 const p=g.pair,first=p.history?'Chronicle':'Base design';
 const recall=(side:'a'|'b')=>btn('recall:'+side,'','earlier-flame','id="recall-'+side+'" hidden');
 return '<div class="shade compare"></div>'+header(g,'','',true,p.history?'chronicle':'trial')+
 '<div class="segments"><div class="branch left"><b>'+first+'</b><span id="readA"></span>'+recall('a')+'</div><div class="branch right"><b>'+'Your design'+'</b><span id="readB"></span>'+recall('b')+'</div></div>'+
 '<div class="cut" id="divider" tabindex="0" role="slider" aria-label="'+'Comparison split'+'" aria-valuemin="0" aria-valuemax="100"><i>'+icon('slip')+'</i></div>'+
 '<div class="pair-foot"><div class="pair-side">'+btn('ledger',icon('pen')+'Revise','tool')+
 btn('history',icon('book')+(p.history?'Models':'Chronicle'),'tool')+btn('analysis',icon('rule')+'Section','tool')+
 btn('acoustic',icon('wave')+'Echo','tool')+'</div>'+
 '<div class="viewbar">'+btn('angle',icon('camera')+'<span>'+spot(p.angle)+' ▾</span>','tool','aria-haspopup="dialog" aria-label="'+'Viewpoints'+' · '+spot(p.angle)+'"')+
 closer(p.angle)+btn('first',icon('first')+'First difference','tool')+
 btn('consequence','First effect','tool auxiliary')+'</div>'+
 prediction(g)+
 '<div class="transport">'+playButton(p.playing,p.finished)+'<output id="clock"></output>'+rail(LAST_TICK,p.tick,[])+
 btn('speed',p.rate+'×','mini rate')+mini('end','next','See outcome')+'</div></div>'
}
export function boxStatus(current:number,threshold:number,arrived:boolean){
 if(current>=threshold)return 'Smoke in box';
 return arrived?'Smoke receded':'Smoke below threshold'
}
function status(r:Run,t:number,reading?:'box'|'guide'){
 const f=r.at(t),sensor=instrument(r,t);
 if(reading==='box'){
  // Keep the percentage below 100 until the very first measured crossing.
  const pct=Math.floor(100*sensor.box/sensor.detect);
  return boxStatus(sensor.box,sensor.detect,seen(r.smokeTick,t))+'<br>'+
   (pct+'% of threshold')
 }
 if(reading==='guide'){
  const metres=(y:number)=>y.toFixed(2)+' m';
  return 'Gap '+metres(f.gapM)+'<br>'+'Chalk line '+metres(SITE.chalk[1])
 }
 const gap=f.gapM.toFixed(2)+' m';
 const readingNow=seen(r.smokeTick,t);
 const stamp=readingNow&&sensor.box>=sensor.detect?' · first at '+seconds(r.smokeTick,2)+' s':'';
 return (f.jammed?'Stuck · gap ':seen(r.markTick,t)?'Past chalk · ':'Gap ')+
 gap+'<br>'+boxStatus(sensor.box,sensor.detect,readingNow)+stamp+(sensor.breach>.0001?'<br>'+'Cloth breach '+(100*sensor.breach).toFixed(0)+'%<br>'+'Open '+sensor.effectiveM2.toFixed(1)+' m²':'')
}
export function updatePair(g:Game){
 const p=g.pair,t=p.tick;
 showTimepiece(chronicleTime(t/LAST_TICK),isCrewView(p.angle)?'city':false,!p.history);
 const bar=document.getElementById('divider');if(!bar)return;
 bar.style.left=p.split*100+'%';bar.setAttribute('aria-valuenow',String(Math.round(p.split*100)));
 const a=document.getElementById('readA')!,b=document.getElementById('readB')!;
 const updateRecall=(side:'a'|'b')=>{
  const action=document.getElementById('recall-'+side),at=p.earlierFlame(side);
  if(!action)return false;
  action.hidden=!at;
  if(!at)return false;
  const when=seconds(at.tick)+' s';
  const label=at.back?'Back to '+when:'See earlier flames';
  if(action.textContent!==label){
   action.textContent=label;
   action.classList.toggle('return',at.back);
   const name=side==='a'?'Base design':'Your design';
   action.setAttribute('aria-label',name+' · '+(at.back?label:'Show earlier flames at '+when))
  }
  return !at.back
 };
 const recallA=updateRecall('a'),recallB=updateRecall('b');
 const reading=p.sighting?.room||p.sighting?.work?undefined:p.sighting?.target;
 const note=p.history?(isCrewView(p.angle)?'Paris, 1873<br>Reconstruction':'Paris, 1873<br>From the accounts'):localStatus(p.base,t,p.angle,recallA)||status(p.base,t,reading);
 if(a.innerHTML!==note)a.innerHTML=note;
 const other=localStatus(p.choice,t,p.angle,recallB)||status(p.choice,t,reading);if(b.innerHTML!==other)b.innerHTML=other;
 document.getElementById('clock')!.textContent='Trial '+seconds(t)+' s';
 updateMarks(p);
 const slot=document.getElementById('bet');
 if(slot)updateFinding(p,slot)
}
export function salvageYard(g:Game){
 const spots={
  marks:['Timbers','Every beam is numbered. We can build something else.'],
  plan:['Footprint','The audience sat here. The company has lost its stage.'],
  rail:['Notch','I asked them to keep this rail.']
 };
 const change=Object.entries(spots).map(([id,[name]])=>btn('yard:'+id,name,'tool','aria-pressed="'+(id===g.yard)+'"')).join('');
 return '<div class="shade"></div>'+header(g,'Dismantled before the fire','Imagined outcome')+
  '<footer class="yard-controls"><p role="status">'+spots[g.yard][1]+'</p><div>'+change+'</div><div>'+
  btn('ledger',icon('back')+'Estimate','tool')+btn('end',icon('camera')+'Outcome','tool')+'</div></footer>'
}
function summary(g:Game){
 const p=g.pair,r=p.choice;
 const time=(t:number)=>seconds(t,2)+' s';
 const cost=(trial:Run)=>trial.estimate.cost+' coins';
 const damage=(trial:Run,z:Zone)=>{
  const tag=trial.at(LAST_TICK).zones[z].damage;
  const loss=tag==='lost'?trial.events.find(e=>e.zone===z&&e.kind==='lost')?.tick:null;
  return '<td data-state="'+tag+'">'+condition(tag)+(loss!=null?'<span> · '+time(loss)+'</span>':'')+'</td>'
 };
 const outcome=p.result!.outcome;
 const forecast=outcome==='tie'||outcome==='neither'?'Prediction':
  outcome===p.guess?'You were right':'Prediction missed';
 const budget='<tr class="amount"><th scope="row">'+'Spent'+'</th><td>'+cost(p.base)+'</td><td>'+cost(r)+'</td></tr>';
 const table='<table class="outcomes"><thead><tr><th scope="col">'+'At the end'+'</th><th scope="col">'+'Base design'+'</th><th scope="col">'+'Your design'+'</th></tr></thead>'+
  '<tbody>'+ZONES.map(z=>'<tr><th scope="row">'+labelZone(z)+'</th>'+damage(p.base,z)+damage(r,z)+'</tr>').join('')+budget+'</tbody></table>';
 return table+costLinks(g)+'<div class="finish-reading"><div class="datum"><span>'+forecast+'</span>'+reportJump(p,whoFirst(outcome))+'</div>'+
  (p.divergence===null?row('Fire progression','Identical'):
   btn('first','First difference'+'<b>'+time(p.divergence)+icon('arr')+'</b>','to-difference'))+'</div>'+roomRecord(p)
}
function fate(g:Game){
 const p=g.pair,r=p.choice;
 if(g.mode==='salvage')return 'Numbered beams lie where the audience sat. The timbers survive. The company loses its stage.';
 if(r.saved&&r.smokeTick!==null)return 'Smoke reached the box, but the fire was contained. The company can return after repairs. Your mark survives.';
 if(r.saved)return 'The fire is contained. The company can return after repairs. A hand on the rail will still find your mark.';
 if(p.verdict==='smoulder')return containmentDetail(r);
 const blocked=reasonForReturn(r)+'. The company can’t return yet.';
 if(p.verdict==='nothing')return 'The fire followed the same course in both designs. '+blocked;
 if(p.verdict==='boxes')return r.input.store?
  'Your mark is still on the rail. You moved the spare scenery out in time, but the stage must be rebuilt.':
  'Your mark is still on the rail. Across the opening, the stage is gone. The company has nowhere to perform.';
 if(p.verdict==='roof')return 'The chandelier support held. '+blocked;
 if(p.verdict==='time')return (r.smokeTick===null?'Smoke stayed below the threshold in the box. ':
  'Smoke reached the box later. ')+blocked;
 return blocked
}
export function finish(g:Game){
 const salvage=g.mode==='salvage',visit=canVisit(g);
 const future=visit?btn('encore',icon('play')+'Your theatre · 2026','action ink',
  'aria-label="'+'Your theatre · 2026, one possible evening'+'"'):'';
 const late=salvage?'':missedOpening(g.pair.choice);
 const walk=availableInspection(g),mark=g.traceMark;
 const stop=ticketStop(g),place=stop&&stopLabel(stop);
 const explore=mark?'Revisit'+' · '+mark.find.en:
  place?place.en:'Explore on foot';
 const headline=g.premiere&&g.pair.choice.saved&&late?
  'Opening night postponed':resultLabel(g);
 return (g.premiere&&!salvage?openingTicket(g):cap('Alternative history'))+
 (walk||visit?'<div class="survey-head"><h2>'+headline+'</h2>'+
 (walk?btn('survey',icon('step')+explore,(visit?'action outline':'action ink')+' survey-start'):'')+future+'</div>':'<h2>'+headline+'</h2>')+
 '<p class="lead">'+fate(g)+(late?'<br><strong>'+late+'</strong>':'')+'</p>'+
 (salvage?'':summary(g))+
 '<p class="fine">'+(salvage?'This is an imagined decision before the fire.':
 'Both designs are simulated. Loss times are seconds into the trial.')+'</p>'+
 hintLine(g)+
 '<div class="finding with-map">'+(salvage?'':btn(g.premiere&&changes(g.pair.choice).length?'proof':'lab',icon('rule')+(g.premiere&&changes(g.pair.choice).length?'Test each change':'What made a difference?')+icon('arr'),'study'))+
 (!echoReady(g)?'':btn('echo',icon('wave')+'Third knock'+icon('arr'),'study'))+
 btn('city',icon('compass')+'Paris map'+icon('arr'),'study')+'</div>'+
 '<div class="dialog-actions">'+
 btn('print',icon('camera')+'My print',visit?'under':'action ink')+
 btn('ledger','Revise decisions','action outline')+(salvage?'':btn('return','Back to comparison','under')+btn('receipt','Save code','under'))+'</div>'
}

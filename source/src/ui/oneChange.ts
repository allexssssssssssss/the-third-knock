import {reserveMark} from '../firePost';
import {FPS,LAST_TICK,type Run,type Zone} from '../contracts';
import type {OneChange,Change} from '../app/oneChange';
import {COINS} from '../app/experiment';
import {btn,icon} from './print';
import {measureName} from './roomLabels';
import {job,cloth,upkeep,labelZone} from './pair';
import {markLabel,updateSheet} from './trussPlate';
import {instrument} from '../engineering/instrument';
import {companyOutcome,planDates,reasonForReturn} from './companyOutcome';

const time=(t:number)=>(t/FPS).toFixed(2)+' s';
const goals=(key:Change)=>({
 store:'Spare scenery',water:'Firefighting',attic:'Loft',
 work:'Curtain guides',fabric:'Curtain fabric',care:'Upkeep'
})[key];
const label=(k:Change,r:Run)=>k==='work'?job(r.input.work):k==='fabric'?cloth(r.input.fabric):k==='care'?upkeep(r.input.care):measureName(k,!!r.input[k]);
const money=(r:Run)=>'bill '+r.estimate.cost+' coins'+(r.estimate.cost>COINS?' · over budget':'');
export function comparisonPage(d:OneChange){
 const views=([['detail','Detail'],['wings','Backstage'],['house','Hall'],['roofs','Roofs']] as const).map(([k,s])=>btn('proofView:'+k,s,'','data-look="'+k+'"')).join('');
 const title='Only one choice changes';
 const pair=(name:string,tag:string)=>'<div class="oc-side"><small>'+name+'</small><strong id="oc-choice-'+tag+'"></strong><span id="oc-read-'+tag+'"></span><b class="oc-why" id="oc-why-'+tag+'" hidden></b></div>';
 return '<section class="one-change" aria-label="'+title+'">'+
  '<div class="oc-top">'+btn('close',icon('back')+'Result','oc-return')+
  '<label><span>'+title+'</span><select id="oc-item" aria-label="'+title+'">'+
  d.options.map(k=>'<option value="'+k+'"'+(k===d.selected.key?' selected':'')+'>'+goals(k)+'</option>').join('')+'</select></label>'+
  btn('lab',icon('rule')+'All figures','oc-figures')+'</div>'+
  '<div class="oc-labels">'+pair('One change','a')+pair('Your design','b')+'</div>'+
  '<div class="oc-slide"><div class="oc-blade"><div>'+icon('slip')+'</div></div>'+
  '<input id="oc-split" type="range" min="0" max="1000" step="1" value="500" aria-label="'+'Move comparison divider'+'"></div>'+
  '<div class="oc-plate" hidden></div>'+
  '<div class="oc-foot"><p class="oc-tell"></p><div class="oc-controls">'+
  '<div class="oc-switch">'+btn('proofTo:start','Decision')+btn('proofTo:cue','', 'oc-jump')+btn('proofTo:end','Outcome')+'</div>'+
  '<div class="oc-switch oc-views">'+views+btn('proofSheet','Cutaway','oc-study','aria-pressed="false"')+'</div></div>'+
  '<div class="oc-track">'+btn('proofPlay',icon('play'),'mini oc-play')+
  '<small>'+'Model'+'</small><output id="oc-time"></output><input type="range" id="oc-tick" min="0" max="'+LAST_TICK+'" step="1" value="'+d.tick+'" aria-label="'+'Trial time'+'"></div></div></section>'
}
function status(r:Run,t:number,z:Zone){
 const f=r.at(t).zones[z].damage;
 if(f==='repairable')return 'Repairable';
 if(z==='hall')return f==='lost'?'Lost':'Intact';
 return f==='lost'?'Lost':'Intact'
}
function describe(d:OneChange){
 const {cue,control:a,key:k}=d.selected,b=d.trial;
 if(d.tick===LAST_TICK)return companyOutcome(a,b);
 if(d.view==='detail'){
  if(cue.kind==='same')return 'The bill changed. The fire follows the same course in both trials.';
  if(d.tick===d.selected.observation.tick&&d.selected.observation.kind==='difference'){
   if(k==='fabric')return 'This is where the two fire curtains differ most. Compare how much of each has burned through.';
   if(k==='attic')return 'The difference in roof heat peaks here. A masonry wall divides the loft on the right.';
   if(k==='care'||k==='work')return 'Compare the gaps below the fire curtain. The difference is greatest here.'
  }
  return k==='store'?'Moving the spare sets leaves less fuel on stage.':
   k==='water'?'On the right, the same crew has a pump. Watch the water level in the tank.':
   k==='attic'?'A masonry wall divides the loft on the right. Compare the heat at the roof.':
   k==='work'?'On the left the carpenter left the joint unfinished. Compare the gap under the falling curtain.':
   k==='care'?'52 years have passed. The guide on the left was only inspected. Compare the gap.':
   'The cloth on the left is untreated. Watch for burn-through in the fire curtain.'
 }
 if(d.view==='wings'&&d.selected.fire?.tick===d.tick){
  const right=instrument(b,d.tick).fire<instrument(a,d.tick).fire;
  return right?'The difference in fire intensity peaks here. The fire is weaker on the right. Compare the hall.':
   'The difference in fire intensity peaks here. The fire is weaker on the left. Compare the hall.'
 }
 const z=d.zone;
 const {a:x,b:y}=d.selected.losses[z];
 if(x!==y){
  const before=x===null?false:y===null||x<y;
  const early=before?x!:y!,late=before?y:x;
  const subject=labelZone(z).toLowerCase();
  if(late!==null){
   const side=before?'right':'left';
   return 'Both designs lose the '+subject+'. It lasts '+time(late-early)+' longer on the '+side+'.'
  }
  const side=before?'On the left':'On the right';
  const other=before?'On the right':'On the left';
  const intact=(before?b:a).at(LAST_TICK).zones[z].damage==='intact';
  return side+', the '+subject+' is lost at '+time(early)+'. '+other+(intact?', it survives intact.':', the '+subject+' can be repaired.')
 }
 if(d.view==='wings'&&x!==null&&x===y)return 'Both designs lose the stage at '+time(x)+'. Compare the hall and roof.';
 if(cue.kind==='contain')return 'Only one design contains the fire by the end of the trial.';
 if(cue.kind==='same')return 'The measured fire behaviour is the same.';
 if(d.view==='roofs'&&x===null&&a.at(LAST_TICK).zones.roof.damage===b.at(LAST_TICK).zones.roof.damage)return 'The roof holds in both designs. Compare the damage inside the theatre.';
 return 'Same ignition, same moment. Drag the divider to compare the two designs.'
}
function reading(d:OneChange,b:boolean){
 const {control,key,traces,cue}=d.selected,t=d.tick,r=b?d.trial:control,frame=r.at(t);
 const pct=(v:number)=>Math.round(v*100)+'%';
 if(d.view==='detail'){
  if(traces){
   const v=traces.at(t)[b?'withWork':'withoutWork'];
   if(key==='attic')return 'Roof heat '+pct(v.roofHeat);
   if(key==='water')return (b?'Water '+reserveMark(v.reserve):'No pump')+' · Fire '+pct(v.fire);
   return 'Fuel '+pct(v.fuel)+' · Fire '+pct(v.fire)
  }
  if(key==='fabric')return 'Burn-through '+pct(instrument(r,t).breach);
  return (frame.jammed?'Stuck · ':'Gap ')+frame.gapM.toFixed(2)+' m'
 }
 if(d.view==='wings'){
  const damage=frame.zones.stage.damage;
  const stage=damage==='repairable'?'Stage needs repair':damage==='lost'?'Stage lost':'Stage intact';
  return 'Fire '+pct(instrument(r,t).fire)+' · '+stage
 }
 if(cue.kind==='contain'&&d.view==='house')return frame.contained?'Fire contained':'Fire not contained';
 const z=d.zone;
 return labelZone(z)+' · '+status(r,t,z)
}
export function updateComparison(root:HTMLElement,d:OneChange){
 const current=root.querySelector<HTMLElement>('.one-change');if(!current)return;
 const {key,control}=d.selected,cue=d.jump;
 const q=<T extends HTMLElement=HTMLElement>(id:string)=>current.querySelector<T>(id)!;
 const put=(sel:string,v:string)=>{const e=q(sel);if(e.textContent!==v)e.textContent=v};
 current.style.setProperty('--split',d.fraction*100+'%');
 const bar=q<HTMLInputElement>('#oc-split'),tick=q<HTMLInputElement>('#oc-tick');
 bar.value=String(Math.round(d.fraction*1000));
 bar.setAttribute('aria-valuetext',Math.round(d.fraction*100)+'% left');
 tick.value=String(d.tick);tick.style.setProperty('--p',100*d.tick/LAST_TICK+'%');tick.setAttribute('aria-valuetext',time(d.tick));
 put('#oc-time',time(d.tick));
 const compareDates=control.estimate.delayDays!==d.trial.estimate.delayDays;
 const signed=(r:Run)=>label(key,r)+' · '+money(r)+planDates(r,compareDates);
 put('#oc-choice-a',signed(control));put('#oc-choice-b',signed(d.trial));
 const final=!d.sheet&&d.tick===LAST_TICK;
 for(const side of ['a','b'] as const){
  const el=q('#oc-why-'+side),r=side==='a'?control:d.trial;
  el.hidden=!final;
  if(final){el.dataset.ready=String(r.saved);put('#oc-why-'+side,reasonForReturn(r))}
 }
 const sheet=q('.oc-plate'),handle=q('.oc-slide'),toggle=q('.oc-study');
 toggle.setAttribute('aria-pressed',String(d.sheet));
 sheet.hidden=!d.sheet;handle.hidden=d.sheet;
 current.classList.toggle('with-plate',d.sheet);
 let explanation:string;
 if(d.sheet){
  explanation=updateSheet(sheet,d);
  const line=(r:Run)=>labelZone(d.part)+' · '+status(r,d.tick,d.part);
  put('#oc-read-a',line(control));put('#oc-read-b',line(d.trial));
 }else{
  if(sheet.childElementCount)sheet.replaceChildren();
  explanation=describe(d);
  put('#oc-read-a',reading(d,false));put('#oc-read-b',reading(d,true))
 }
 put('.oc-tell',explanation);
 const meter=key==='attic'?'Roof heat':key==='fabric'?'Burn-through':
  key==='work'||key==='care'?'Gap':'Detail';
 put('.oc-jump',d.sheet?markLabel(d.studyMoment):cue.kind==='same'?'Same':cue.kind==='fire'?'Fire · '+time(cue.tick):cue.kind==='difference'?meter+' · '+time(cue.tick):'See '+(cue.view==='wings'?'stage':cue.view==='roofs'?'roof':cue.view==='house'?'hall':'detail')+' · '+time(cue.tick));q<HTMLButtonElement>('.oc-jump').disabled=!d.sheet&&cue.kind==='same';
 for(const b of current.querySelectorAll<HTMLElement>('[data-look]'))b.setAttribute('aria-pressed',String(!d.sheet&&b.dataset.look===d.view));
 const play=q('.oc-play'),tag=d.running?'pause':d.tick===LAST_TICK?'replay':'play';
 if(play.dataset.tag!==tag){play.dataset.tag=tag;play.innerHTML=icon(tag);play.setAttribute('aria-label',d.running?'Pause':d.tick===LAST_TICK?'Replay':'Play')}
}

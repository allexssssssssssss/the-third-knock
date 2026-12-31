import {explainDecisions,robustness,type DecisionKey} from '../engineering/lab';
import {drawMatrix,matrixReadout} from '../engineering/matrix';
import {instrument} from '../engineering/instrument';
import {LAST_TICK} from '../contracts';
import {seconds} from '../app/experiment';
import type {Game} from '../app/session';
import {btn,cap,icon,row} from './print';
import {job,cloth,upkeep,labelZone} from './pair';

const signed=(x:number,n=0)=>(x>0?'+':'')+x.toFixed(n);
export function lab(g:Game){
 const r=g.pair.choice,a=explainDecisions(r),grid=robustness(r),meters=instrument(r,LAST_TICK);
 const choice=(key:DecisionKey)=>key==='work'?job(r.input.work):key==='care'?upkeep(r.input.care):'Cloth · '+cloth(r.input.fabric).toLowerCase();
 const prologue=a.changes.length?'We undo one decision at a time, keeping the others. Each difference is measured against a run without that decision.':
 'You repeated the original setup. Nothing changed.';
 const list=a.changes.map(c=>{
  const effect=c.physicallyNull?'No physical change':c.necessary?'Required to reopen':c.savedWithout?'The house survives without it':'Did not secure a full save';
  return '<article class="change">'+cap(choice(c.key))+'<h3>'+effect+'</h3>'+
  row('Price · delay',signed(c.costDelta)+' coins'+' / '+signed(c.daysDelta)+' days')+
  (c.physicallyNull?'':row('Stage dose',signed(c.deltaStageDose,2))+
    (c.deltaBoxTicks===null?'':row('Time to box smoke',signed(c.deltaBoxTicks/30,2)+' s'))+
    (c.firstTick===null?'':row('First change',seconds(c.firstTick,2)+' s')))+
  '</article>'
 }).join('');
 return cap('Hypothetical test · 60 model seconds')+
 '<h2>'+'What made a difference?'+'</h2>'+
 '<p class="lead">'+prologue+'</p><div class="changes">'+list+'</div>'+
 (r.saved?'<p class="pencil">'+'A sufficient combination'+' — '+
   a.minimal.map(group=>group.map(choice).join(' + ')||'base setup').join(' or ')+'.</p>':'')+
 row('Containment',a.containsTick===null?'Unconfirmed':seconds(a.containsTick,2)+' s')+
 row('Final source intensity',meters.fire.toFixed(3))+
 row('Nearest to loss',labelZone(a.weakest)+' · '+(a.reserve<0?'threshold exceeded':'margin '+Math.round(a.reserve*100)+'%'))+
 '<p class="fine">'+'The model requires source intensity at or below 0.05 for at least two seconds alongside its other conditions. This is an invented threshold.'+'</p>'+
 '<h3>'+'What if the dimensions are off?'+'</h3>'+
 '<canvas id="matrix" role="img"></canvas><p class="fine">'+'The theatre survives in '+grid.saved+' of '+grid.total+
 ' trials. We vary portal width and starting fit by up to 8 percentage points. Each trial uses a different assumption. The count does not measure probability.'+'</p>'+
 '<div class="dialog-actions">'+btn('ledger',icon('pen')+'Revise decisions','action ink')+
 btn('analysis','Model section','action outline')+btn('finish','Return to outcome','under')+'</div>'
}
export function paintMatrix(g:Game){
 const el=document.querySelector<HTMLCanvasElement>('#matrix');if(!el)return;
 const run=g.pair.choice,lang=g.prefs.lang,scale=Math.min(2,devicePixelRatio||1),w=el.clientWidth,h=el.clientHeight;
 el.width=Math.max(1,Math.round(w*scale));el.height=Math.max(1,Math.round(h*scale));
 const ctx=el.getContext('2d')!;ctx.setTransform(scale,0,0,scale,0,0);
 drawMatrix(ctx,w,h,run,lang);el.setAttribute('aria-label',matrixReadout(run,lang))
}

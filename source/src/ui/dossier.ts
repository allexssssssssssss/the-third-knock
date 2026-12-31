import {encorePage} from './encore';
import {walkPage} from './walk';
import {comparisonPage} from './oneChange';
import {places} from './places';
import {hours} from './hours';
import {firstPlate,readFirst} from './first';
import {archiveCode} from './revisit';
import {drawGauge,gaugeReadout,gaugeSample} from '../engineering/gauge';
import {drawPath,pathSample,pathReadout} from '../engineering/path';
import {inquiry} from '../inquiry';
import {identity,master,btn,cap,mini,tab,icon,row} from './print';
import {familyBook} from '../folio';
import {printDialog} from './souvenir';
import {facts,finish,labelZone,condition,whoFirst} from './pair';
import {phonautograph} from '../phonautograph';
import {instrument} from '../engineering/instrument';
import {drawStrip,stripReadout} from '../engineering/strip';
import {drawSection,sectionReadout} from '../engineering/section';
import {summarizeSensitivity} from '../engineering';
import {LAST_TICK,ZONES,type Run} from '../contracts';
import {DOSE_REPAIRABLE,DOSE_LOST} from '../sim';
import {seconds} from '../app/experiment';
import type {Game} from '../app/session';

export function canvas2d(c:HTMLCanvasElement){
 const r=Math.min(devicePixelRatio||1,2),w=c.clientWidth,h=c.clientHeight;
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 const ctx=c.getContext('2d')!;ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,w,h);return {ctx,w,h}
}
function section(){
 const time='<div class="section-time"><input id="sectionTime" type="range" aria-label="'+'Model tick'+'" max="'+LAST_TICK+'" min="0" step="1"><output id="sectionOut"></output></div>';
 return cap('Model · longitudinal section')+'<h2>'+'What crossed the line?'+'</h2><div class="instrument-header">'+time+
 '<div class="plate-nav">'+btn('plate:section','Section','under')+btn('plate:reading','Change','under')+btn('plate:measure','Loupe','under')+btn('plate:path','Flow','under')+btn('plate:strip','Chart','under')+'</div></div><div class="sec-pair" id="mainSection">'+
 ['Base design','Your design'].map((a,j)=>
 '<figure><div class="plot-title">'+cap(a)+btn('zoomSection:'+j,icon('expand')+'Enlarge','under','aria-expanded="false" aria-controls="curve'+j+'"')+'</div>'+
 '<div class="pan-sheet"><canvas class="section" id="curve'+j+'" role="img"></canvas></div>'+
 '<figcaption id="brief'+j+'"></figcaption></figure>').join('')+'</div>'
}
function tracerPlate(g:Game){
 return '<figure id="transportPath"><div class="plot-title">'+cap('Where does the smoke go?')+
  btn('zoomSection:Path',icon('expand')+'Enlarge','under','aria-expanded="false" aria-controls="curvePath"')+'</div>'+
  '<div class="choices">'+tab('tracer:base','A · '+'Base',g.pathBase)+tab('tracer:mine','B · '+'Mine',!g.pathBase)+'</div>'+
  '<div class="pan-sheet"><canvas role="img" id="curvePath"></canvas></div><figcaption id="pathCaption"></figcaption>'+
  '<p class="fine">'+'Green arrows point up and out. Between the house and roof, arrows show tracer transfer per model second. Return mixing inside the building and surface deposits are counted separately.'+'</p></figure>'
}
function paintTracer(g:Game){
 const canvas=document.getElementById('curvePath') as HTMLCanvasElement;
 const p=g.pair,r=g.pathBase?p.base:p.choice,n=p.tick,lang=g.prefs.lang;
 const {ctx,w,h}=canvas2d(canvas);
 drawPath(ctx,w,h,r,n,lang);canvas.setAttribute('aria-label',pathReadout(r,n,lang));
 for(const option of ['base','mine']){
  const target=document.querySelector('[data-act="tracer:'+option+'"]')!,on=(option==='base')===g.pathBase;
  target.setAttribute('aria-pressed',String(on));target.classList.toggle('selected',on)
 }
 const current=pathSample(r,n);
 const per=(v:number)=>v>0&&v<.0005?'<0.001':v.toFixed(3);
 document.getElementById('pathCaption')!.textContent='Stage → house  '+per(current.ratePerSec.stageToHall)+
   ' units/s   ·   Box  '+per(current.observer.boxConc)+
   ' at threshold '+current.observer.threshold
}
function diagnostics(g:Game){
 const p=g.pair,fit=p.choice.estimate.finalFit;
 const summary=summarizeSensitivity(p.choice.input);
 const raw=(r:Run)=>'<b>'+r.at(p.tick).gapM.toFixed(2)+' '+'m'+'</b>';
 return section()+
 '<p class="fine">'+'Hatching shows the compartment average. The red marker shows box detection. H is relative heat and D is accumulated dose. Solid arrows show smoke flow, dashed ones show heat transfer. A green arrow above the roof marks extra smoke outflow.'+'</p>'+
 firstPlate(g)+
 '<figure id="measuring"><div class="plot-title">'+cap('Loupe · lower edge')+btn('zoomSection:Gauge',icon('expand')+'Enlarge','under','aria-expanded="false" aria-controls="curveGauge"')+'</div>'+
 '<div class="pan-sheet"><canvas role="img" id="curveGauge"></canvas></div><figcaption id="micron"></figcaption>'+
 '<div class="couple">'+btn('prevTick','− Tick','tab')+btn('firstTick','First change','tab')+btn('nextTick','+ Tick','tab')+'</div></figure>'+
 btn('receipt',icon('pen')+'Record this trial','under')+
 tracerPlate(g)+'<canvas role="img" id="dualStrip"></canvas><div class="readouts"><div id="diag-live"></div></div>'+
 '<p class="fine">'+'The opening below the screen and any hole burnt through it both count. The chart includes the projected remainder of the run. Time and doses are illustrative.'+'</p>'+
 '<details><summary>'+'Costs and assumptions'+'</summary>'+facts(g)+
 '<p>'+'Three measures of labour. Time or a second worker adds up to one third. Upkeep then changes the fit. Both projects share the same ignition, portal, random sequence and clock. Moving scenery out reduces fuel. The hand pump draws on a finite tank. Masonry above the arch slows heat reaching the roof. These proposals draw on period practice. We do not know the exact equipment here. Costs and weights are fictional. The model does not simulate evacuation.'+'</p>'+
 '<p>'+'The edge crosses chalk at 0.55 m. The illustrative box threshold is 0.25. Tracer is averaged in three volumes, with a delayed box observation. Heat is separate.'+'</p>'+
 cap('Dose · repair / loss')+ZONES.map(z=>row(labelZone(z),DOSE_REPAIRABLE[z]+' / '+DOSE_LOST[z])).join('')+
 '<p>'+'Containment and three serviceable zones after 60 model seconds constitute a win. The lamp and breakaway pieces follow choreographed motions triggered by events. This is an artistic hypothesis, unsuitable for safety decisions.'+'</p></details>'+
 '<details><summary>'+'Width and uncertainty'+'</summary><p>'+'Sources give different measurements. We vary width alone and repeat your revision. Other unknowns could change the result.'+'</p>'+
 summary.rows.map(x=>row(x.portalWidth.toFixed(2)+' m',whoFirst(x.predictionOutcome)+' · '+(x.saved?'saved':'loss'))).join('')+
 '<p class="fine"><a target="_blank" rel="noopener" href="https://archive.org/details/lestreizesalles00lasagoog/page/238/mode/1up">Lasalle, p. 238</a> · <a target="_blank" rel="noopener" href="https://archive.org/details/trucsetdcorsexpl00moyn/page/195/mode/1up">Moynet, p. 195</a> · <a target="_blank" rel="noopener" href="https://www.artlyrique.fr/dicos/Gounod%20-%20Landormy.html">Landormy</a></p></details>'+
 '<details><summary>'+'Check against history'+'</summary><p>'+'Lanet recalls the firemen being alerted around 23:15. At 00:30 he reached the orchestra through smoke. An hour later the hall was burning and an hour after that, the foyer. By four the fire had stopped at the former mansion’s walls. Collapses continued into the morning. The watch steps through reported times. Albert de Lasalle places the fall of the chandelier and the collapse of the foyer ceiling at about three. We imagined how the suspension failed. Model seconds from a hypothetical ignition do not map to eyewitness times. Both simulations include a hypothetical fire curtain.'+'</p>'+
 '<p class="fine"><a target="_blank" rel="noopener" href="https://archive.org/details/lestreizesalles00lasagoog/page/274/mode/1up">Albert de Lasalle · 1875 · p. 274</a></p>'+
 row('Hall · base',condition(p.base.at(LAST_TICK).zones.hall.damage))+
 row('Hall · mine',condition(p.choice.at(LAST_TICK).zones.hall.damage))+btn('leaf:4','Read testimony','under')+'</details>'
}
export function showSection(g:Game){
 paintTracer(g);readFirst(g);
 const p=g.pair;
 [p.base,p.choice].forEach((run,i)=>{
  const el=document.getElementById('curve'+i) as HTMLCanvasElement;if(!el)return;
  const {ctx,w,h}=canvas2d(el);drawSection(ctx,w,h,run,p.tick,g.prefs.lang);
  el.setAttribute('aria-label',sectionReadout(run,p.tick,g.prefs.lang));
  const reading=instrument(run,p.tick),f=run.at(p.tick);
  const summary='Gap '+f.gapM.toFixed(2)+' m'+' · '+'Open '+reading.effectiveM2.toFixed(1)+' m²';
  const where=document.getElementById('brief'+i);if(where)where.textContent=summary;
 });
 const clock=document.querySelector<HTMLInputElement>('#sectionTime')!;
 clock.value=String(p.tick);document.getElementById('sectionOut')!.textContent=seconds(p.tick,2)+' s'+' · '+p.tick;
 const a=p.base.at(p.tick),b=p.choice.at(p.tick);
 const ruler=document.getElementById('curveGauge') as HTMLCanvasElement;
 const glass=canvas2d(ruler);
 drawGauge(glass.ctx,glass.w,glass.h,p.base,p.choice,p.tick,g.prefs.lang);
 const reading=gaugeSample(p.base,p.choice,p.tick),d=reading.deltaGapM;
 ruler.setAttribute('aria-label',gaugeReadout(p.base,p.choice,p.tick,g.prefs.lang));
 const delta=Math.abs(d)<.1?Math.abs(d*1000).toFixed(2)+' mm':Math.abs(d).toFixed(3)+' m';
 const difference=d===0?'Same height':'My edge is '+(d<0?'lower by ':'higher by ')+delta;
 document.getElementById('micron')!.textContent=difference+' · '+'step 1/30 s';
 const gap=(n:number)=>n.toFixed(2)+' m';
 const chart=document.getElementById('dualStrip') as HTMLCanvasElement;
 const chartArea=canvas2d(chart);
 drawStrip(chartArea.ctx,chartArea.w,chartArea.h,p.base,p.choice,p.tick,g.prefs.lang);
 chart.setAttribute('aria-label',stripReadout(p.base,p.choice,p.tick,g.prefs.lang));
 const x=instrument(p.base,p.tick),y=instrument(p.choice,p.tick);
 const twins=(a:number,b:number,d:number,unit='')=>a.toFixed(d)+' → '+b.toFixed(d)+unit;
 document.getElementById('diag-live')!.innerHTML=row('Gap · base → revision',gap(a.gapM)+' → '+gap(b.gapM))+
 row('Total opening incl. breach',twins(x.effectiveM2,y.effectiveM2,2,' m²'))+
 row('Screen breach',twins(x.breach*100,y.breach*100,1,' %'))+
 row('Box sample · threshold '+x.detect,twins(x.box,y.box,3))+
 row('Source · relative intensity',twins(x.fire,y.fire,3))+
 ZONES.map(z=>row(labelZone(z)+' · D',a.zones[z].dose.toFixed(2)+' → '+b.zones[z].dose.toFixed(2))).join('')+
 row('Tracer · inside + removed',b.balance.inside.toFixed(2)+' + '+b.balance.removed.toFixed(2)+' ≈ '+b.balance.emitted.toFixed(2))
}
function options(g:Game){
 return '<div class="titlemark">'+identity()+cap('Paris &nbsp;·&nbsp; 1821 — 1873')+'</div><h2>'+master()+'</h2>'+
 '<p class="lead">'+'What if we had built it differently?'+'</p>'+
 '<div class="choices">'+tab('quality:low','Light graphics',g.prefs.quality==='low')+tab('quality:high','Fine graphics',g.prefs.quality==='high')+'</div>'+
 '<div class="choices">'+tab('steady','Stable horizon',g.prefs.stable)+tab('sound','Sound'+' '+(g.prefs.audio?'✓':'×'),g.prefs.audio)+'</div>'+
 '<p class="fine">'+'Drag to look around. Space pauses the story. Arrows rewind or advance. Use Tab to choose a button and Enter to confirm. Double tap to reset the view.'+'</p>'+
 '<div class="dialog-actions">'+btn('close','Return'+icon('arr'),'action ink')+
 (g.unlocked?btn('version','Open estimate','action outline')+btn('receipt','Save code','under'):'')+
 btn('vision','Walk to the box · 1821','under')+
 btn('restart','Watch from the start','under')+btn('hands','Play each scene from the start','under')+btn('quick','Reach the choice in 25 seconds','under')+
 btn('demo','Watch replay','under')+'</div>'+
 '<p class="fine">'+'The family, the baton and the opening-night vision are fictional. Lasalle reported the fall of the chandelier. We reconstructed its motion.'+'</p>'
}
import {atlasPage} from '../atlas';
export function dossier(g:Game){
 if(g.overlay==='encore'&&g.encore)return encorePage();
 if(g.overlay==='walk'&&g.walk)return walkPage(g.walk)
 if(g.overlay==='proof'&&g.proof)return comparisonPage(g.proof)
 if(g.overlay==='city')return atlasPage(g.prefs.lang);
 let html='';
 if(g.overlay==='places')html=places(g);
 if(g.overlay==='hours')html=hours(g);
 if(g.overlay==='analysis')html=diagnostics(g);
 if(g.overlay==='options')html=options(g);
 if(g.overlay==='receipt')html=archiveCode(g);
 if(g.overlay==='acoustic')html=phonautograph(g);
 if(g.overlay==='book')html=familyBook(g);
 if(g.overlay==='finish')html=finish(g);
 if(g.overlay==='lab')html=inquiry(g);
 if(g.overlay==='print')html=printDialog(g);
 return '<section class="paper spread '+g.overlay+'">'+mini('close','close','Close','dismiss')+'<div class="pages">'+html+'</div></section>'
}

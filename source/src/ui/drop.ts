import type {Game} from '../app/session';
import {SITE,type Inputs} from '../contracts';
import {controlFor} from '../app/experiment';
import {dryRun} from '../app/gateMotion';
import type {Stage} from '../director/stage';
import type {Shot} from '../director/camera';
import {btn} from './print';
import {paintWitness} from '../dropWitness';
import type {DropTest} from '../app/dropTest';

const metres=(n:number)=>n.toFixed(2)+' m';
/** Only observed stops carry a measurement back into the room. */
export function testPin(g:Game){
 const {current,previous}=g.test.readingFor(g.pair.input);
 return current ? current.jammed ? 'Test gap '+metres(current.gapM) : 'Test · closed' :
  previous ? 'Test again' : '';
}
// A player can change the job before the first descent stops. In that
// case compare with the actual left design, never a made-up witness.
// DropTest renews comparison on configure, including changes to the seed,
// portal and starting fit. Keep just one number for each live comparison.
const references=new WeakMap<NonNullable<DropTest['comparison']>,number>();
function controlGap(test:DropTest,input:Inputs){
 const age=test.comparison;
 if(!age)return null;
 let gap=references.get(age);
 if(gap===undefined){
  gap=dryRun(controlFor(input)).at(-1)!.gapM;
  references.set(age,gap)
 }
 return gap
}
const floorDistance=(gap:number)=>'Distance to floor '+metres(gap);
export function stopReport(test:DropTest,input?:Inputs){
 const {current,previous}=test.reading;
 const {gapM,tick,jammed}=test.value;
 if(!test.done){
  const last=current??previous;
  const note=test.playing||tick ?
   'The chalk line is '+metres(SITE.chalk[1])+' above the floor.' :
   !last ? 'A gap under the curtain can let smoke pass from the stage into the hall.' :
   last.jammed ? 'The last test left a gap of '+metres(last.gapM)+'.' :
    'The curtain reached the floor last time.';
  return [floorDistance(gapM),note]
 }
 const before=previous?.gapM??(input?controlGap(test,input):null);
 const risk=jammed?'Jammed. Smoke could still enter the hall.':
  'No gap at the floor. In a fire the cloth could still burn through.';
 if(before!==null&&Math.abs(before-gapM)>=.005){
  const cost=test.carpenterCost;
  const charge=cost===null?'':('Extra cost '+cost+' coins. ');
  const pair=previous?charge+'Was '+metres(before)+', now '+metres(gapM):
   'Base estimate '+metres(before)+' → your test '+metres(gapM);
  const change=(before>gapM?'Floor gap reduced by ':'Floor gap widened by ')+metres(Math.abs(before-gapM));
  return [change,pair+'\n'+risk]
 }
 return [jammed?'Floor gap · '+metres(gapM):'Closed · '+metres(0),risk]
}
const lowerLabel=(test:DropTest)=>test.done?'Raise':test.playing?'Stop':test.value.tick?'Continue':'Lower';
export function dropHandle(){
 return btn('lower','<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M13 3v19M7 16l6 6 6-6"/></svg>','drop-grip','id="dropGrip" aria-label="'+'Drag the fire curtain down or press'+'" aria-describedby="openingSize test-caption"')
}
export function dropLead(test:DropTest){
 if(test.done){
  const pair=test.comparison;
  if(!pair)return 'Raise the curtain to try again.';
  const {opening,afterService}=pair;
  if(!afterService.jammed)return 'The curtain reaches the floor on a new track and after 52 years of use.';
  if(!opening.jammed)return 'On a new track it would reach the floor. After 52 years, wear stops it short.';
  const extra=afterService.gapM-opening.gapM;
  if(extra>=.005)return 'A new joint leaves a '+metres(opening.gapM)+' gap. Wear adds '+metres(extra)+' in 52 years. Raise to retry.';
  return 'The curtain would stick here even on a new track. Raise to retry.'
 }
 if(test.playing)return 'Wait for the curtain to stop. Will it reach the floor?';
 if(test.value.tick)return 'Keep pulling the ring or press “Continue”.';
 return 'Pull the ring down or press “Lower”. Wait for the curtain to stop.'
}
function testPrompt(test:DropTest){
 if(!test.done)return 'A test without fire, after 52 years of use.';
 return test.comparison?.opening.jammed?
  'Choose a different job and lower the curtain again to compare gaps.':
  'Compare jobs. To repeat the test, press “Raise”, then “Lower”.'
}
export function controls(g:Game){
 const test=g.test,[headline,note]=stopReport(test,g.pair.input);
 return '<div class="rehearsal'+(test.done?' held':'')+(note.includes('\n')?' paired':'')+'" id="dropTest">'+
  '<p class="demo-lead" id="dropPrompt">'+testPrompt(test)+'</p>'+
  '<p class="demo-lead" id="dropLead">'+dropLead(test)+'</p>'+
  '<div class="rehearsal-rail">'+btn('lower','<span id="lowerLabel">'+lowerLabel(test)+'</span>','action ink','id="lower" aria-describedby="openingSize test-caption"')+
   '<input type="range" min="0" max="'+test.last+'" step="1" id="test-time" value="'+test.value.tick+'" aria-label="'+'Test the drop'+'"></div>'+
  '<div class="test-result"><b id="openingSize">'+headline+'</b><span id="test-caption" aria-live="polite" aria-atomic="true">'+note+'</span></div></div>'
}
export function testCamera():Shot{
 const w=innerWidth,h=innerHeight,pane=document.querySelector('.ledger')?.getBoundingClientRect();
 const below=w<=690&&h>575||w<=520&&h>=w;
 const header=document.querySelector('header')?.getBoundingClientRect().bottom??60;
 const top=header+6,end=below?(pane?.top??h*.44)-8:h-20;
 const width=below?w:(pane?.left??w*.6);
 return {pos:[0,5.72,14.05],look:[0,6.68,.22],fov:65,roll:0,mask:0,
  frameHeight:Math.max(.16,Math.min((end-top)/h,width/h)*.99),viewCentre:[width/w/2,(top+end)/(2*h)]}
}
const position=(stage:Stage,p:number)=>stage.lens.project([0,(1-p)*SITE.portalHeight,.43]);
export function dragCurtain(stage:Stage,g:Game,initial:number,dy:number){
 const y=position(stage,initial).y+dy/innerHeight;
 const f=g.test;
 const low=position(stage,0).y,top=position(stage,1).y;
 if(y<=low){f.seek(0);return}
 if(y>=top){f.seek(f.last);return}
 let a=0,b=1;
 for(let k=0;k<14;k++){
  const n=(a+b)/2;if(position(stage,n).y<y)a=n;else b=n
 }
 f.pull((a+b)/2)
}
function changeText(id:string,str:string){
 const el=document.getElementById(id);if(el&&el.textContent!==str)el.textContent=str
}
export function paintDrop(stage:Stage,g:Game,ctx:CanvasRenderingContext2D,w:number,h:number){
 const test=g.test,{gapM,jammed,closure,tick}=test.value;
 const range=document.getElementById('test-time') as HTMLInputElement|null;
 if(!range)return;
 range.value=String(tick);range.style.setProperty('--p',100*tick/Math.max(1,test.last)+'%');
 range.setAttribute('aria-valuetext',floorDistance(gapM));
 const [headline,note]=stopReport(test,g.pair.input);
 const card=document.getElementById('dropTest');
 card?.classList.toggle('held',test.done);
 card?.classList.toggle('paired',note.includes('\n'));
 changeText('dropLead',dropLead(test));
 changeText('dropPrompt',testPrompt(test));
 changeText('openingSize',headline);
 changeText('lowerLabel',lowerLabel(test));
 changeText('test-caption',note);
 const a=stage.lens.project([-6.25,SITE.chalk[1],.59]),b=stage.lens.project([6.25,SITE.chalk[1],.59]),tag=position(stage,closure);
 const grip=document.getElementById('dropGrip')!;
 grip.style.left=(tag.x*w)+'px';grip.style.top=(tag.y*h)+'px';
 grip.classList.toggle('up',test.done);grip.classList.toggle('caught',jammed);
 grip.setAttribute('aria-label',test.done?'Raise the curtain':
  test.playing?'Stop lowering the curtain':'Pull the ring down or press');
 ctx.save();ctx.strokeStyle='#fff4cc';ctx.shadowBlur=4;ctx.shadowColor='#0b0705';
 ctx.lineWidth=1.7;ctx.setLineDash([9,5]);ctx.beginPath();
 ctx.moveTo(a.x*w,a.y*h);ctx.lineTo(b.x*w,b.y*h);ctx.stroke();
 ctx.setLineDash([]);ctx.font='700 '+(w<520||h<440?11:13)+'px Manrope';ctx.textAlign='left';ctx.fillStyle='#fff2cd';
 ctx.fillText('Chalk',a.x*w,a.y*h-6);
 if(test.done&&test.reading.current){
  // The actual floor and the chalk mark are 55 cm apart. Use each world point's projection.
  const yAt=(metres:number)=>stage.lens.project([0,metres,.43]).y*h;
  paintWitness(ctx,{width:w,height:h,left:Math.max(4,a.x*w),right:Math.min(w-4,b.x*w),
   top:Math.max(4,yAt(SITE.portalHeight)),bottom:Math.min(h-4,yAt(0)+3),
   yAt,reading:test.reading,lang:g.prefs.lang});
 }else if(gapM>SITE.chalk[1]+.4){
  const x=b.x*w-14,y1=tag.y*h,y2=position(stage,1).y*h;
  ctx.lineWidth=1.6;ctx.strokeStyle=jammed?'#ffa579':'#f6cc8c';ctx.beginPath();
  ctx.moveTo(x-6,y1);ctx.lineTo(x+6,y1);ctx.moveTo(x,y1);ctx.lineTo(x,y2);ctx.moveTo(x-6,y2);ctx.lineTo(x+6,y2);ctx.stroke()
 }
 ctx.restore()
}

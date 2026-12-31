import {BASELINE,NIGHT, EMPTY_VIEW, FPS, LAST_TICK, crewViews,isCrewView, ZONES, type Inputs,type Run,type View,type Zone,type Viewpoint} from '../contracts';
import type {Sighting} from './sighting';
import {compareRuns, evaluatePrediction, type PredictionOutcome} from '../engineering';
import {instrument} from '../engineering/instrument';
import {simulate,computeEstimate,getRunTelemetry} from '../sim';
import {fractureAt} from '../kinetics';
import {clamp} from '../director/math';
import {clampTick} from '../sim/bounds';
import {historicalAt} from '../director/score';
import {isGallery,locationOf} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {roomFireVisible} from '../sim/gallerySignal';

export const COINS=65;
export type Guess = Extract<PredictionOutcome,'smoke-first'|'mark-first'>;
export type Angle=Viewpoint;
export type Verdict='nothing'|'saved'|'boxes'|'time'|'lost'|'roof'|'change'|'smoulder';
export type Branch='history'|'control'|'choice';
export function dateOf(days:number,lang:'ru'|'en'){
 return new Date(Date.UTC(1821,7,16+days)).toLocaleDateString(lang==='ru'?'ru-RU':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
}
export function controlFor(input:Inputs):Inputs{
 return {...(input.period?NIGHT:BASELINE),...(input.legacyRoof?{legacyRoof:true as const}:{}),
  seed:input.seed,initialFit:input.initialFit,portalWidth:input.portalWidth}
}
export function seconds(t:number|null,digits=1){return t===null?'—':(t/FPS).toFixed(digits)}
export function seen(t:number|null,tick:number){return t!==null&&t<=tick}
export function atZone(run:Run,z:Zone,tick:number,p=fractureAt(run,tick).fall[z]){
 const frame=run.at(tick).zones[z];
 return {fall:p,soot:clamp(.09*frame.dose+.32*frame.heat+p*.6),heat:frame.heat,smoke:frame.smoke}
}
export function viewFor(run:Run,tick:number):View{
 const state=run.at(tick),t=state.tick,m=instrument(run,t);
 const {fall}=fractureAt(run,t);
 const hall=atZone(run,'hall',t,fall.hall),stage=atZone(run,'stage',t,fall.stage),roof=atZone(run,'roof',t,fall.roof);
 const ruined=hall.fall>.92&&roof.fall>.9;
 return {era:ruined?'ruin':'night',build:1,age:1,fall,
  soot:{hall:hall.soot,stage:stage.soot,roof:roof.soot},
  device:{fit:run.estimate.finalFit,closure:state.closure,jammed:state.jammed,breach:m.breach,char:m.stageFabric},time:t/FPS};
}
export const daylight=(dismantled=false):View=>({...EMPTY_VIEW,era:dismantled?'dismantled':'repaired',age:0.62});
export class Experiment{
 input:Inputs={...NIGHT,work:'hire'};
 guess:Guess|null=null;
 result:ReturnType<typeof evaluatePrediction>|null=null;
 base:Run;
 choice:Run;
 stats:ReturnType<typeof compareRuns>;
 tick=0;
 playing=true;
 rate=1.5;
 split=.5;
 angle:Angle='house';
 history=false;
 finish:'velvet'|'timber'='velvet';
 alternativeFinish:'velvet'|'timber'='timber';
 private position=0;
 private response:{at:number;first:number}|null=null;
 get followingCrew(){return this.response!==null}
 private returnPoint:{side:'a'|'b';time:number;view:Angle}|null=null;
 sighting:Sighting|null=null;
 stayHere(keepSighting=false){
  this.response=null;this.returnPoint=null;
  if(!keepSighting)this.sighting=null
 }
 /** Only offer a past flame when it has left the view. A replay is a
  * reversible still taken from this run. Both sides keep their camera. */
 earlierFlame(side:'a'|'b'){
  const place=locationOf(this.angle);
  if(this.sighting?.room||!isGallery(place)||!this.choice.input.period||this.history&&side==='a')return null;
  if(this.returnPoint){
   const b=this.returnPoint;
   return b.side===side&&b.view===this.angle?{tick:b.time,back:true}:null
  }
  const sample=galleryAt(side==='a'?this.base:this.choice,place,this.tick);
  return sample.brightest===null||roomFireVisible(sample)?null:{tick:sample.brightest,back:false}
 }
 recallFlame(side:'a'|'b'){
  const at=this.earlierFlame(side);
  if(!at)return false;
  const time=this.tick;
  this.seek(at.tick);
  if(!at.back)this.returnPoint={side,time,view:this.angle};
  return true
 }
 /** Opt-in sequence, timed from the actual service signal. Each view
  * can be held or visited independently, including in reduced motion. */
 watchCrew(cuts:boolean){
  const at=this.cityCue();
  if(at===null||this.history||!this.choice.input.period||!this.angle.startsWith('street'))return false;
  const entry=isCrewView(this.angle)?this.angle:crewViews[0];
  this.seek(at);this.angle=entry;this.rate=1;this.playing=true;
  if(cuts)this.response={at,first:crewViews.indexOf(entry)};
  return true
 }
 constructor(){
  this.base=simulate(controlFor(this.input)); this.choice=simulate(this.input);
  this.stats=compareRuns(this.base,this.choice)
 }
 get estimate(){return computeEstimate(this.input)}
 get canPay(){return this.estimate.cost<=COINS}
 get finished(){return this.tick===LAST_TICK}
 get divergence(){return this.stats.firstPhysicalDivergence?.tick??null}
 get consequence(){return this.stats.firstMaterialConsequence?.tick??null}
 /** The first actual support loss across both simulations. The auditorium
  * itself can be lost with its roof still in place. */
 roofCue(zone:'stage'|'roof'){
  const first=(r:Run)=>r.events.find(e=>e.zone===zone&&e.kind==='lost')?.tick??Infinity;
  const at=Math.min(first(this.base),first(this.choice));
  return Number.isFinite(at)?at:null
 }
 /** The engines outside are part of the night, even on a design without
  * an indoor cistern. Seek the first full connection of the rising hose
  * in recorded service data. A camera change alone never seeks. */
 cityCue(){
  const outside=getRunTelemetry(this.choice)?.service?.response;
  const n=outside?.findIndex(v=>v>=.5)??-1;
  return n<0?null:n
 }
 get verdict():Verdict {
  const f=this.choice.at(LAST_TICK);
  if(this.choice.saved)return 'saved';
  if(this.stats.isPhysicallyIdentical)return 'nothing';
  if(!f.contained&&ZONES.every(z=>f.zones[z].damage!=='lost'))return 'smoulder';
  if(f.zones.stage.damage==='lost'&&f.zones.hall.damage!=='lost')return 'boxes';
  if(f.zones.hall.damage==='lost'&&f.zones.roof.damage!=='lost')return 'roof';
  if(this.base.smokeTick!==null && (this.choice.smokeTick===null||this.choice.smokeTick>this.base.smokeTick))return 'time';
  if(ZONES.every(z=>f.zones[z].damage==='lost'))return 'lost';
  return 'change'
 }
 get answerReady(){
  return !!this.result&&(this.finished||seen(this.result.markTick,this.tick)||seen(this.result.smokeTick,this.tick))
 }
 run(guess:Guess){
  if(!this.canPay)return false;
  this.guess=guess;this.base=simulate(controlFor(this.input));this.choice=simulate(this.input);
  this.stats=compareRuns(this.base,this.choice);this.result=evaluatePrediction(this.choice);
  this.seek(0);this.playing=true;this.history=false;this.split=.5;this.angle='house';return true
 }
 seek(t:number,keepSighting=false){this.stayHere(keepSighting);this.tick=clampTick(t);this.position=this.tick;this.playing=false}
 play(){this.returnPoint=null;if(this.finished)this.seek(0);this.playing=!this.playing}
 advance(dt:number){
  if(!this.playing)return;
  this.position=clamp(this.position+dt*this.rate*FPS,0,LAST_TICK);
  this.tick=Math.floor(this.position+1e-8);
  if(this.response){
   const {at,first}=this.response;
   const beat=Math.min(3,Math.floor((this.tick-at)/66));
   this.angle=crewViews[(first+beat)%crewViews.length];
   // Leave a still shot for inspection. Reaching the final tick would
   // dismiss the view and open the outcome screen automatically.
   const stop=Math.min(at+264,LAST_TICK-1);
   if(this.tick>=stop)this.seek(stop)
  }
  if(this.finished){this.playing=false;this.sighting=null}
 }
 view(which:Branch){return which==='history'?historicalAt(this.tick/LAST_TICK):viewFor(which==='control'?this.base:this.choice,this.tick)}
}

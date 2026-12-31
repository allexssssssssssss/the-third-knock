import {BASELINE,FPS,LAST_TICK,type Inputs,type Run,type Zone} from '../contracts';
import {landmark} from './roofReading';
import {simulate,getRunTelemetry} from '../sim';
import {compareRuns} from '../engineering';
import {marginal,type Margin} from '../margins';

const keys=['store','water','attic','work','fabric','care'] as const;
export type Change=typeof keys[number];
export function changes(r:Run){
 return r.input.period==='1873'?keys.filter(k=>r.input[k]!==BASELINE[k]):[]
}
export type Focus='detail'|'house'|'roofs'|'wings';
type Cue={tick:number,view:Focus,kind:'loss'|'contain'|'difference'|'same'|'fire',zone:Zone};
const loss=(r:Run,z:Zone)=>r.events.find(e=>e.kind==='lost'&&e.zone===z)?.tick??null;
function comparisonCue(a:Run,b:Run,m:Margin|null):Cue{
 // Prefer a lasting difference to a mere delay. This is an illustrative
 // moment, never presented as the first difference between the models.
 const candidates:Cue[]=[];
 for(const z of ['hall','roof','stage'] as const){
  const k=z==='hall'?'hallLoss':z==='roof'?'roofLoss':'stageLoss';
  const ta=m?m.withoutWork[k]:loss(a,z),tb=m?m.withWork[k]:loss(b,z);
  if(ta===tb)continue;
  const cue:Cue={kind:'loss',tick:Math.min(ta??Infinity,tb??Infinity),zone:z,view:z==='roof'?'roofs':z==='stage'?'wings':'house'};
  if(ta===null||tb===null)return cue;
  candidates.push(cue)
 }
 if(a.at(LAST_TICK).contained!==b.at(LAST_TICK).contained){
  let tick=LAST_TICK;
  while(tick>0&&a.at(tick-1).contained!==b.at(tick-1).contained)tick--;
  return {tick,view:'house',kind:'contain',zone:'stage'}
 }
 if(candidates.length)return candidates.sort((x,y)=>x.tick-y.tick)[0];
 const tick=m?m.firstTick:compareRuns(a,b).firstPhysicalDivergence?.tick??null;
 return {kind:tick===null?'same':'difference',tick:tick??LAST_TICK,zone:'stage',view:'detail'}
}
/** The strongest visible difference in the fire is often much later than
 * the first measurable one. Keep the two separate. No threshold affects a run. */
function fireCue(a:Run,b:Run):Cue|null{
 const x=getRunTelemetry(a)?.fire,y=getRunTelemetry(b)?.fire;
 if(!x||!y)return null;
 let dist=0,tick=0;
 for(let t=0;t<=LAST_TICK;t++){
  const delta=Math.abs(x[t]-y[t]);
  if(delta>dist){dist=delta;tick=t}
 }
 return dist>=.01?{tick,view:'wings',kind:'fire',zone:'stage'}:null
}
/** A replay needs a legible reading. The very first numerical change belongs
 * to the instruments and can be far below the precision of both captions.
 * Pick the strongest displayed contrast once per inspected pair. Never feed
 * a rounded measurement or a camera decision back into the simulation. */
const shownCentimetres=(m:number)=>Math.round(Number(m.toFixed(2))*100);
function meterCue(a:Run,b:Run,key:Change,cue:Cue,fire:Cue|null):Cue{
 if(cue.kind!=='difference')return cue;
 if(key==='water'||key==='store')return fire??cue;
 const ta=getRunTelemetry(a),tb=getRunTelemetry(b);
 if(key==='fabric'&&(!ta||!tb))return cue;
 let best=0,when=cue.tick;
 for(let t=cue.tick;t<=LAST_TICK;t++){
  let difference:number;
  if(key==='fabric')difference=Math.abs(Math.round(100*ta!.breach[t])-Math.round(100*tb!.breach[t]));
  else{
   const x=a.at(t),y=b.at(t);
   difference=key==='attic'?Math.abs(Math.round(100*x.zones.roof.heat)-Math.round(100*y.zones.roof.heat)):
    Math.abs(shownCentimetres(x.gapM)-shownCentimetres(y.gapM))
  }
  if(difference>best){best=difference;when=t}
 }
 return best>0?{...cue,tick:when}:fire??cue
}
/** A separate pair for inspection. The completed runs, their camera, the
 * stored receipt, the estimate and the prediction are never edited here. */
/** Restore a single term. Keep the custom joint, seed and all other terms. */
export function revertDecision(input:Readonly<Inputs>,key:Change):Inputs{
 const i:Inputs={...input};
 switch(key){
  case 'store':case 'water':case 'attic':
   delete i[key];break;
  case 'work':i.work=BASELINE.work;break;
  case 'care':i.care=BASELINE.care;break;
  case 'fabric':i.fabric=BASELINE.fabric;break
 }
 return i
}
export function alternate(r:Run,key:Change){
 if(!changes(r).includes(key))throw new RangeError('The decision must differ from the base plan');
 const traces=key==='store'||key==='water'||key==='attic'?marginal(r,key):null;
 const control=simulate(revertDecision(r.input,key));
 const times=(z:Zone)=>({a:loss(control,z),b:loss(r,z)});
 const losses={stage:times('stage'),hall:times('hall'),roof:times('roof')};
 const fire=fireCue(control,r),cue=comparisonCue(control,r,traces);
 return {key,control,traces,losses,fire,cue,observation:meterCue(control,r,key,cue,fire)}
}
export class OneChange{
 readonly options:Change[];
 private cache=new Map<Change,ReturnType<typeof alternate>>();
 selected:ReturnType<typeof alternate>;
 cursor=0;
 fraction=.5;
 running=false;
 private clipEnd:number|null=null;
 view:Focus='detail';
 sheet=false;
 part:Zone='roof';
 toggleSheet(){
  this.cancelClip();
  this.sheet=!this.sheet;
  if(this.sheet){
   this.part=this.view==='wings'?'stage':this.view==='house'?'hall':'roof'
  }
 }
 get studyMoment(){
  const a=landmark(this.selected.control,this.part),b=landmark(this.trial,this.part);
  return a.kind===b.kind?(a.tick<=b.tick?a:b):a.kind==='loss'?a:b
 }
 /** The logged time is the instant support is lost. Give the detached
  * pieces time to land, then hold the same view. A manual scrub wins. */
 private followLoss(){
  if(this.tick>=LAST_TICK)return;
  this.clipEnd=Math.min(LAST_TICK,this.tick+3.5*FPS);this.running=true
 }
 cancelClip(){
  if(this.clipEnd!==null){this.clipEnd=null;this.running=false}
 }
 locate(side:'a'|'b',follow=true){
  if(!this.sheet)return;
  const m=landmark(side==='a'?this.selected.control:this.trial,this.part);
  this.sheet=false;this.view=this.part==='stage'?'wings':this.part==='roof'?'roofs':'house';
  this.fraction=.5;this.seek(m.tick);
  if(follow&&m.kind==='loss')this.followLoss()
 }
 constructor(readonly trial:Run,initial?:string){
  this.options=changes(trial);
  if(!this.options.length)throw new RangeError('No change to inspect');
  this.selected=this.forKey(this.options.find(k=>k===initial)??this.options[0])
 }
 private forKey(key:Change){
  const hit=this.cache.get(key);if(hit)return hit;
  const pair=alternate(this.trial,key);this.cache.set(key,pair);return pair
 }
 choose(value:string){
  const key=this.options.find(k=>k===value);if(!key)return false;
  this.selected=this.forKey(key);this.fraction=.5;this.move('start');return true
 }
 get zone():Zone{
  if(this.sheet)return this.part;
  return this.view==='roofs'?'roof':this.view==='wings'?'stage':'hall'
 }
 get jump():Cue{
  const {observation:cue,losses}=this.selected;
  if(this.view==='detail')return cue;
  if(this.view==='wings'&&this.selected.fire)return this.selected.fire;
  const z=this.zone;
  const {a,b}=losses[z];
  if(a===b)return cue;
  return {kind:'loss',view:this.view,zone:z,tick:Math.min(a??Infinity,b??Infinity)}
 }
 get tick(){return Math.floor(this.cursor+1e-7)}
 get pose(){return this.sheet?'section':[this.selected.key,this.view,this.tick].join(':')}
 get id(){return this.sheet?[this.selected.key,'section',this.part,this.tick].join(':'):this.pose+':'+this.fraction}
 move(id:'start'|'cue'|'end',follow=false){
  if(this.sheet){this.seek(id==='start'?0:id==='end'?LAST_TICK:this.studyMoment.tick);return}
  const cue=this.jump;
  this.view=id==='start'?'detail':id==='end'?'house':cue.view;
  this.seek(id==='start'?0:id==='end'?LAST_TICK:cue.tick);
  if(follow&&id==='cue'&&cue.kind==='loss')this.followLoss()
 }
 seek(t:number){
  if(!Number.isFinite(t))return;
  this.clipEnd=null;this.cursor=Math.min(LAST_TICK,Math.max(0,Math.round(t)));this.running=false
 }
 split(value:number){
  if(Number.isFinite(value))this.fraction=Math.max(0,Math.min(1,value))
 }
 toggle(){
  if(this.tick===LAST_TICK)this.cursor=0;
  this.running=!this.running
 }
 advance(dt:number){
  if(!this.running||dt<=0||!Number.isFinite(dt))return;
  const stop=this.clipEnd??LAST_TICK;
  this.cursor=Math.min(stop,this.cursor+dt*FPS);
  if(this.tick===stop){this.running=false;this.clipEnd=null}
 }
}

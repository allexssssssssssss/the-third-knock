import {Encore,canVisit} from './encore';
import type {Walk} from './walk';
import {markTrace,type TraceMark} from './markedTrace';
import type {OneChange} from './oneChange';
import {DropTest} from './dropTest';
import {COINS,Experiment} from './experiment';
import {computeEstimate} from '../sim';
import {shelf} from '../ui/notes';
import {StoryClock,END,type StoryOptions,type SoundEvent} from '../director/score';
import {BASELINE,NIGHT,LAST_TICK,type Quality,type Work} from '../contracts';
import type {Lang} from '../ui/print';
import type {Listener,Lining} from '../audio/impulse';
export const stations=['overview','joint','seam','attic','store','water','service','forecast','plan'] as const;
export type Station=typeof stations[number];
export type Page='story'|'ledger'|'pair'|'present'|'salvage'|'memory';
export type Overlay='encore'|'walk'|'proof'|'city'|'hours'|'places'|'book'|'options'|'acoustic'|'analysis'|'print'|'finish'|'lab'|'receipt'|null;
export type Settings={lang:Lang,quality:Quality,stable:boolean,audio:boolean};
export const KEY='third-knock-1';
export class Game{
 mode:Page='story';
 station:Station='overview';
 test=new DropTest();
 dispatchPull:number|null=null;
 keepHistory=false;
 get premiere(){return !!this.options.premiere}
 overlay:Overlay=null;
 walk:Walk|null=null;
 traceMark:TraceMark|null=null;
 private followingTrace=false;
 encore:Encore|null=null;
 proof:OneChange|null=null;
 hourPage=0;
 story:StoryClock;
 pair=new Experiment();
 unlocked=false;
 returned=false;
 showMore=false;
 tickTime=0;
 idle=0;
 epilogue=0;
 watched=false;
 experimentCount=0;
 lastCode:string|null=null;
 page=0;
 read=new Set<number>();
 previewFit:number|null=null;
 pathBase=false;
 yard:'marks'|'plan'|'rail'='marks';
 listener:Listener='box';
 acousticRoom:'opera'|'relic'='opera';
 // The post-fire comparison is temporary. Keep the workshop and the saved trial intact.
 afterEcho:{listener:Listener;lining:Lining}|null=null;
 tracing=-1;
 replayAge=0;
 lastInteraction=0;
 replayStep=0;
 archiveMode=false;
 constructor(public options:StoryOptions, public prefs:Settings,public cue:(v:SoundEvent)=>void,private persist=(..._args:unknown[])=>{},existing=false){
  this.story=new StoryClock(options,cue);
  this.returned=this.unlocked=existing;
  if((!options.quick||this.premiere)&&!options.replay)this.pair.input.work='accept';
  if(existing&&!options.quick&&!options.replay)this.mode='ledger';
 }
 get isPaused(){return !!this.overlay||(this.mode==='story'?(this.story.pause||!!this.story.hold):this.mode==='pair'?!this.pair.playing:true)}
 get archive(){return this.overlay==='book'||this.overlay==='analysis'}
 stop(){if(this.mode==='story')this.story.pause=true;else if(this.mode==='pair')this.pair.playing=false}
 letter(n:number){
  const leaf=Number.isInteger(n)?shelf()[n]:undefined;
  if(!leaf||(!this.unlocked&&leaf.at>this.story.max))return false;
  this.page=n;this.read.add(n);this.overlay='book';this.persist();return true
 }
 /** A sketch belongs to the open 1855 leaf. Recompute its price here because
  * a button's disabled state is not an accounting rule. */
 canAdopt(work:string):work is Work{
  if(!this.unlocked||this.overlay!=='book'||this.page!==1)return false;
  if(work!=='hire'&&work!=='delay'&&work!=='accept')return false;
  return computeEstimate({...this.pair.input,work}).cost<=COINS
 }
 /** The signed-off run is the source of truth. A preview of a different
  * width or fit on the page must never become part of a new estimate. */
 revision(key:string){
  const exp=this.pair;
  if(!this.unlocked||this.mode!=='pair'||this.overlay!=='lab'||!exp.finished||!exp.result)return null;
  if(key!=='work'&&key!=='care'&&key!=='fabric'&&key!=='seating'&&key!=='drape'&&key!=='aisles'&&key!=='attic'&&key!=='water'&&key!=='store')return null;
  const original=exp.choice.input;
  if(original[key]===BASELINE[key])return null;
  const next={...original,[key]:BASELINE[key]};
  if(key==='seating'||key==='aisles'||key==='drape'||key==='attic'||key==='water'||key==='store')delete next[key];
  return computeEstimate(next).cost<=COINS?next:null
 }
 /** Only the explicit pencil action can carry an observation into the
  * workshop. The final question still plays out and unlocks normally. */
 followTrace(){
  const m=markTrace(this);if(!m)return false;
  this.traceMark=m;this.followingTrace=true;this.overlay=null;
  if(this.mode==='story'){
   this.keepHistory=false;this.story.act()
  }else this.begin();
  return true
 }
 begin(){
  if(!this.pair.input.period){
   const {work,care,fabric,initialFit,portalWidth,seed}=this.pair.input;
   this.pair.input={...NIGHT,work,care,fabric,initialFit,portalWidth,seed};this.pair.guess=null
  }
  this.test.configure(this.pair.input,true);this.keepHistory=false;this.station='overview';this.mode='ledger';this.previewFit=null;this.overlay=null;this.idle=0;this.showMore=this.experimentCount>0;
  if(this.followingTrace&&this.traceMark){
   this.station=this.traceMark.link.station;
   this.pair.guess=null;this.followingTrace=false
  }
 }
 start(quick:boolean,replay=false,cinema=false){
  this.traceMark=null;this.followingTrace=false;
  this.options={quick,replay,cinema,premiere:quick&&!replay};this.story=new StoryClock(this.options,this.cue);
  this.mode='story';this.keepHistory=false;this.overlay=null;this.encore=null;this.epilogue=0;this.idle=0;this.replayAge=0;this.replayStep=0;
 }
 run(){
  if(!this.unlocked||!this.pair.guess||!this.pair.run(this.pair.guess))return false;
  this.mode='pair';this.overlay=null;this.idle=0;this.epilogue=0;this.watched=false;this.experimentCount++;this.persist();return true
 }
 visitBox(){
  if(this.overlay!=='finish'||!canVisit(this))return false;
  this.encore=new Encore();this.overlay='encore';return true
 }
 leaveBox(){
  if(this.overlay!=='encore')return;
  this.encore=null;this.overlay='finish'
 }
 end(){
  if(this.pair.finished&&this.pair.choice.saved&&!this.watched){
    this.watched=true;this.epilogue=0;this.mode='present';this.overlay=null;
  }else this.overlay='finish'
 }
 step(dt:number){
  if(this.overlay==='encore'){
   if(!this.encore)this.leaveBox();else this.encore.advance(dt,this.cue);
   return
  }
  if(this.overlay==='walk'){this.walk?.advance(dt);return}
  if(this.overlay==='proof'){this.proof?.advance(dt);return}
  if(this.overlay||dt<0)return;
  this.tickTime+=dt;this.idle+=dt;
  if(this.mode==='story'){
   this.story.advance(dt);
   if(!this.unlocked&&this.story.canReturn){this.unlocked=true;this.persist()}
   // Cut to the working drawing on the echo of the player's own knock.
   // The original ending still plays out if the player keeps history.
   if(this.story.cinema&&this.story.completed&&!this.keepHistory&&this.story.playing&&this.story.t>=156.35){
    this.story.seek(END);this.story.pause=false
   }
   if(this.story.finished&&this.unlocked){
    if(this.keepHistory){this.mode='memory';this.idle=0;return}
    this.begin();
    if(this.options.replay){this.pair.input={...NIGHT,work:'hire'};this.pair.guess=null}
   }
  }else if(this.mode==='ledger'&&this.station==='joint'){
   const done=this.test.done;
   this.test.advance(dt);
   if(!done&&this.test.done)this.cue(this.test.value.jammed?'tear':'chalk')
  }else if(this.mode==='pair'){
   const done=this.pair.finished;
   this.pair.advance(dt);
   if(!done&&this.pair.finished)this.end()
  }else if(this.mode==='present'){
   this.epilogue+=dt;if(this.epilogue>=4.45){this.mode='pair';this.overlay='finish'}
  }
  if(this.options.replay)this.replay(dt);
 }
 /** Author-recorded intent sequence, also exercised by QA through identical commands. */
 replay(dt:number){
  if(this.mode==='story')return;
  this.replayAge+=dt;
  const t=this.replayAge;
  if(this.mode==='ledger'){
   if(t>1.1)this.pair.guess='mark-first';
   if(t>2.75){this.run();this.pair.rate=4}
  }else if(this.mode==='pair'){
   if(t>=8.6)this.pair.rate=1.5;
   // Keep the two bottom edges visible throughout the first two jams.
   this.pair.split=t<8?.5:t<18?.5+.178*Math.sin((t-8)*Math.PI/2.5):.5;
   if(t>=10.5&&t<12.9)this.pair.angle='guide';
   else this.pair.angle='house';
  }
 }
 seek(t:number){if(this.mode==='story')this.story.seek(t);else if(this.mode==='pair')this.pair.seek(Math.min(LAST_TICK,t))}
}

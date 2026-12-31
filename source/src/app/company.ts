import {approach} from '../vision';
import {storyCamera} from '../director/camera';
import {BLOWS,daybreakCue,libraryCue,historyView} from '../director/score';
import {Walk} from './walk';
import {lookAtStudy} from './walkStudies';
import {portals,threshold} from '../finish/survey';
import {availableInspection,Inspection,ticketStop} from './inspection';
import {revisitTrace} from './markedTrace';
import {inspectPrediction,inspectRoom,inspectWork,leavePrediction} from './sighting';
import {bindWalk,updateWalk} from '../ui/walk';
import {OneChange,changes} from './oneChange';
import {updateComparison} from '../ui/oneChange';
import {createApertureStudy} from '../apertureStudy';
import {hangSamples} from '../ui/samples';
import {restoreOpeningPlan,sameOpeningPlan} from './premiere';
import {BASELINE,FPS,LAST_TICK,roomCode,nightCode} from '../contracts';
import {applyDecision,isStation} from './studio';
import {bookmark,replayBookmark,parseBookmark,cleanSave} from './revisit';
import {copyBookmark,reportCode} from '../ui/revisit';
import {Stage} from '../director/stage';
import {createRailRepair} from '../railRepair';
import {StoryClock,END,DRAGS} from '../director/score';
import {clamp} from '../director/math';
import {fractureAt} from '../kinetics';
import {Desk} from '../audio/desk';
import {Stride} from '../audio/stride';
import {localNarration,Narration} from '../audio/narration';
import {englishReading} from '../audio/english';
import {stationFor} from './nextAttempt';
import {bindEncore,updateEncore} from '../ui/encore';
import {mountCostLinks} from '../ui/billEffects';
import {mountHint,type HintControl} from '../ui/retryHint';
import {Game,KEY,type Settings,type Overlay} from './session';
import {locationOf,validView} from '../contracts';
import {nightCues,recordTick} from '../director/nightClock';
import {stampIndex,reachable,landing} from '../ui/hours';
import {contest,l,setLang,btn,type Lang} from '../ui/print';
import {renderStory,previewStory,updateStory,storyKey,memoryEnding} from '../ui/story';
import {pair,updatePair,salvageYard} from '../ui/pair';
import {ledger} from '../ui/studio';
import {dragCurtain} from '../ui/drop';
import {bindOrder} from '../ui/dispatch';
import {stageTake,paint} from '../ui/show';
import {ForecastStudy,forecastViewKey,forecastInkKey} from '../ui/forecast';
import {dossier,showSection} from '../ui/dossier';
import {bindPlan} from '../ui/places';
import {mountPhonautograph,drawPhonautograph} from '../phonautograph';
import {strips,echoReady} from '../phonautograph/source';
import {SPAN} from '../audio/impulse';
import {movedFit,maxFit} from '../ui/workshop';
import {mountInquiry} from '../inquiry';
import {mountAtlas} from '../atlas';
import {makeCard,downloadPair} from '../printshop';
import {viewCard} from '../ui/souvenir';
import {mountBook} from '../folio';
import {shelf} from '../ui/notes';

type Hold={id:number,x:number,y:number,ox:number,oy:number,travel:number,kind:'split'|'look'|'act'|'joint'|'pull';start?:number};
const $=<T extends HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const modeFlag=(p:URLSearchParams,key:string)=>p.get(key)==='1';
function remembered(key:string){
 try{return cleanSave(JSON.parse(localStorage.getItem(key)||'{}'))}catch{return cleanSave(null)}
}
export function openingSettings(params:URLSearchParams){
  const replay=modeFlag(params,'demo');
  const premiere=!replay&&(params.has('premiere')?modeFlag(params,'premiere'):!!document.querySelector('meta[name="ttk-premiere"][content="1"]'));
  const saveKey=premiere?KEY+'-premiere':KEY;
  const v=remembered(saveKey),pref=v.pref;
  const requested=params.get('lang'),lang:Lang=contest?'en':requested==='en'||requested==='ru'?requested:pref.lang==='ru'||pref.lang==='en'?pref.lang:'en';
  const quality=params.get('q')==='high'?'high':params.get('q')==='low'?'low':pref.quality||(matchMedia('(pointer:coarse)').matches?'low':'high');
  const prefs:Settings={lang,quality,audio:false,stable:pref.stable??matchMedia('(prefers-reduced-motion: reduce)').matches};
  setLang(lang);
  return {prefs,v,saveKey,replay,premiere}
}
export class Company{
 stage:Stage;
 g:Game;
 desk=new Desk();
 private stride=new Stride();
 readonly reader?:ReturnType<typeof localNarration>;
 ui=$('#ui');dialog=$<HTMLDialogElement>('#folio');
 canvas=$<HTMLCanvasElement>('#stage'); overlay=$<HTMLCanvasElement>('#overlay');
 private lastScene='';
 private forecast=new ForecastStudy();
 lastKey='';lastOverlay='';lastPose='';lastPaint='';lastMode='';
 finger:Hold|null=null; muteClick=0;
 latest=0;lastMouse=0;
 private scrubID:number|null=null;
 private hint?:HintControl;
 private releaseEffects?:()=>void;
 private proofReturn={action:'proof',scroll:0};
 private voiceRequest=0;
 busy=false;
 private inPassage=false;
 cards:HTMLCanvasElement[]=[];back=false;
 samples:number[]=[];lastFrame=0;updated=0;
 preferScale=1; overlayTime=SPAN;
 private recording:0|1|null=null;
 private recordingStart:number|null=null;
 private messageId=0;
 private stopWalk?:()=>void;
 private stopOrder?:()=>boolean;
 private surveyScroll:number|null=null;
 private walkLens:[number,number,number]|null=null;
 private encoreReturn:{lens:[number,number,number],scroll:number}|null=null;
 private proofLens:[number,number,number]|null=null;
 private lastProof='';
 private aperture?:ReturnType<typeof createApertureStudy>;
 private previousFocus:HTMLElement|null=null;
 private echoReturnScroll=0;
 private triggerAudio(on:boolean,voice=false){
  const g=this.g;const generation=++this.voiceRequest;
  g.prefs.audio=on;
  void this.desk.enable(on).then(()=>{
   if(generation!==this.voiceRequest||!on)return;
   if(!this.desk.enabled){g.prefs.audio=false;this.flash(l('Звук недоступен','Audio unavailable'));this.present();return}
   if(voice&&g.overlay==='book'&&g.page===3){this.desk.stop();this.desk.pause(false);this.desk.cue('voice')}
   else if(g.overlay==='options')this.desk.pause(true);
   else if(!g.overlay&&g.mode==='salvage')this.desk.cue('yard')
  })
 }
 private pending:string|null=null;
 private perf:boolean;
 private manual:boolean;
 private readonly saveKey:string;
 readonly linked:Promise<void>;
 constructor(private params:URLSearchParams,profile=openingSettings(params)){
  const {prefs,v,saveKey,replay,premiere}=profile,{quality}=prefs;
  this.saveKey=saveKey;
  performance.mark('ttk-start');
  this.perf=modeFlag(params,'perf');this.manual=modeFlag(params,'capture');
  const quick=premiere||replay||modeFlag(params,'judge');
  const fresh=modeFlag(params,'fresh')||quick||replay||this.manual;
  // Load audio only on a narrated gesture, including a visit from the menu.
  this.reader=contest?new Narration(this.desk,englishReading):localNarration(this.desk,englishReading);
  this.g=new Game({quick,replay,premiere,cinema:!modeFlag(params,'hands')},prefs,id=>this.desk.cue(id),()=>this.save(),!fresh&&v.unlocked===true);
  if(premiere&&!this.manual&&!modeFlag(params,'fresh'))this.g.lastCode=v.last;
  if(!fresh&&Array.isArray(v.read))this.g.read=new Set(v.read.filter((k:number)=>k>=0&&k<=6));
  if(!fresh){this.g.experimentCount=v.runs;this.g.lastCode=v.last}
  if(!replay&&parseBookmark(location.hash))this.pending=location.hash;
  this.g.showMore=this.g.experimentCount>0;
  performance.mark('ttk-model');
  // The key appears only in the repaired house. Keep the fine glue seam
  // on both settings (2108 triangles, below the 2400 low allowance).
  this.stage=new Stage(this.canvas,quality,root=>createRailRepair(root,'high'));
  this.stage.prepareWings();
  performance.mark('ttk-scene');
  this.stage.resize(innerWidth,innerHeight);
  const t=this.g.story.t;
  this.linked=this.g.mode==='story'&&t===0?
   this.stage.linkOpening(storyCamera(t,prefs.stable),{view:historyView(t),story:true,dust:0}):Promise.resolve();
  performance.mark('ttk-submitted');
 }
 /** An optional, unsaved visit from the opening ticket. It never grants a
  * workshop, awards a result, or jumps forward on the story clock. */
 explore(layer:'before'|'after',landmark?:string|null){
  const g=this.g;
  if(g.mode!=='story'||g.overlay||g.options.replay||g.story.t!==0)return false;
  const lens=this.stage.lens;
  this.walkLens=[lens.yaw,lens.pitch,lens.zoom];lens.reset();
  const trip=new Inspection(g,'entry');
  const w=g.walk=new Walk(layer==='before'?'vestibule':'house',false,0,trip);
  if(layer==='before')trip.switch(w,layer,g.prefs.stable);
  // A shareable view on a real entrance. Use the ordinary landing,
  // clearance and controls, including the normal return to the story.
  if(landmark==='steps'&&w.visit('house/east-pit')){
   w.yaw=Math.PI/2;w.pitch=-.055
  }else if(landmark==='hall'&&w.visit('house/east-pit')){
   const east=portals.find(door=>door.id==='east-pit')!;
   const {x,z}=threshold(east,-.175,2.31);
   if(trip.permits('house',x,z)){
    w.relocate(x,z);w.yaw=-east.yaw;w.pitch=-.25
   }
  }else if(landmark==='street')w.visit('forecourt/pavement');
  else if(!contest&&landmark)lookAtStudy(w,landmark);
  g.overlay='walk';this.desk.stop();this.stride.reset();this.desk.pause(false);
  this.stage.planPremiere();
  return true
 }
 private backToPremiere(){
  this.desk.pause(false);this.present(true);
  void this.visitPremiere().then(()=>this.present(true),error=>{
   console.error(error);this.present(true);
   this.flash(l('Не удалось показать коридор','The passage could not be shown'))
  })
 }
 async visitPremiere(){
  if(this.inPassage)return;
  this.inPassage=true;this.voiceRequest++;this.reader?.stop();
  this.finger=null;this.scrubID=null;
  this.desk.stop();this.stage.lens.reset();this.invalidate();
  try{await approach(this,this.manual)}
  finally{
   this.inPassage=false;this.invalidate();
   this.latest=performance.now();this.lastKey=''
  }
 }
 start(){
  this.events();this.pendingTrial();this.present(true);
  void document.fonts.ready.then(()=>{if(this.g.mode==='ledger'){this.lastPaint='';this.present()}});
  this.latest=performance.now();
  document.documentElement.dataset.ready='true';
  if(this.perf||this.manual||import.meta.env.DEV){
   Object.assign(window,{theatre:this})
  }
  if(!this.manual)requestAnimationFrame(this.frame)
 }
 private pendingTrial(){
  if(this.pending&&this.g.unlocked&&this.g.mode==='ledger'&&!this.g.options.replay){
   const code=this.pending;this.pending=null;
   if(replayBookmark(this.g,code)){
    this.rememberTrial();this.loseFocus();
    this.flash(l('Опыт восстановлен · пауза','Trial restored · paused'))
   }
  }
 }
 private rememberTrial(){
  if(this.g.options.replay)return;
  const code=bookmark(this.g);
  if(code&&code!==this.g.lastCode){this.g.lastCode=code;this.save()}
 }
 save(){
  if(this.manual||this.g.options.replay)return;
  try{
   const v=remembered(this.saveKey),g=this.g;
   localStorage.setItem(this.saveKey,JSON.stringify({last:g.lastCode||v.last,unlocked:g.unlocked||v.unlocked===true,read:Array.from(new Set([...(v.read||[]),...g.read])),runs:Math.max(g.experimentCount,v.runs||0),pref:{lang:g.prefs.lang,stable:g.prefs.stable,quality:g.prefs.quality}}))
  }catch{}
 }
 flash(m:string){
  const toast=$('#live');toast.textContent=m;toast.classList.toggle('active',!!m);
  clearTimeout(this.messageId);if(!m)return;
  this.messageId=window.setTimeout(()=>toast.classList.remove('active'),2400)
 }
 private invalidate(){this.lastPose='';this.lastPaint=''}
 private frame=(now:number)=>{
  const g=this.g;const delta=Math.max(0,Math.min(.15,(now-this.latest)/1000));
  this.latest=now;
  if(!document.hidden&&!this.busy&&!this.inPassage){
   this.step(delta);
   if(this.perf){
    const elapsed=now-this.lastFrame;this.samples.push(elapsed);this.lastFrame=now;
    if(this.samples.length>180)this.samples.shift()
   }
  }
  requestAnimationFrame(this.frame)
 }
 step(dt:number){
  if(this.inPassage)return;
  const g=this.g,last=g.story.t;
  if(g.overlay==='acoustic'&&this.recording!==null){
   const ctx=this.desk.ctx;
   this.overlayTime=Math.min(SPAN,this.recordingStart!==null&&ctx&&this.desk.enabled?
    Math.max(0,ctx.currentTime-this.recordingStart):this.overlayTime+dt);
   if(this.overlayTime>=SPAN)this.recording=null;
   drawPhonautograph(this.dialog,g,this.overlayTime,this.recording)
  }
  const previous=g.mode,previousOverlay=g.overlay,priorTick=g.pair.tick;
  const follow=g.mode==='pair'&&g.pair.followingCrew&&g.pair.playing;
  const onFoot=g.overlay==='walk'&&this.desk.enabled?g.walk:null;
  if(onFoot)this.stride.begin(onFoot);
  g.step(dt);
  if(onFoot&&onFoot===g.walk&&g.overlay==='walk'){
   const step=this.stride.end(onFoot,dt);
   if(step)this.desk.step(step.surface,step.variation)
  }
  if(follow&&!g.pair.playing&&!g.pair.followingCrew)this.desk.pause(true);
  if(previous==='pair'&&g.mode==='pair'&&g.pair.playing&&g.pair.tick>priorTick){
   const p=g.pair,passed=(at:number|null)=>at!==null&&priorTick<at&&p.tick>=at;
   if(passed(30))this.desk.cue('rush');
   const side=p.split>.5?'left':'right';
   if(side==='left'&&p.history){
    if(passed((123.25-108)*1800/38))this.desk.cue('fall');
    if(passed((125.7-108)*1800/38))this.desk.cue('crash')
   }else{
    const r=side==='left'?p.base:p.choice,phase=fractureAt(r,p.tick);
    if(passed(phase.lampRelease))this.desk.cue('fall');
    if(passed(phase.lampImpact))this.desk.cue('crash');
    const roofView=p.angle.startsWith('court')||p.angle==='attic';
    const fails=(run:typeof r)=>run.events.some(e=>e.kind==='lost'&&(e.zone==='stage'||e.zone==='roof')&&passed(e.tick));
    const breaking=roofView&&!p.history?((p.split>.03&&fails(p.base))||(p.split<.97&&fails(p.choice))):fails(r);
    if(breaking)this.desk.cue('tear')
   }
  }
  if(previous==='story'&&g.mode==='ledger')this.pendingTrial();
  if(previousOverlay!==g.overlay&&g.overlay==='finish')this.rememberTrial();
  if(g.mode==='story'&&last<89.7&&g.story.t>=89.7&&!g.options.quick)this.desk.cue('voice');
  this.present()
 }
 private viewKey(){
  const g=this.g,p=g.pair;
  return g.mode==='story'?storyKey(g):g.mode==='ledger'?['ledger',g.station,...Object.values(p.input),p.guess,g.showMore,g.lastCode].join('/'):
  g.mode==='pair'?['pair',p.history,p.angle,p.playing,p.finished,p.rate,p.followingCrew].join('/'):g.mode==='salvage'?g.mode+g.yard:g.mode
 }
 present(force=false){
  if(this.inPassage)return;
  if(force)this.stopOrder?.();
  const g=this.g,t=g.story.t,p=g.pair;
  // Leave the chandelier shot alone. Use the first dramatic hold or the
  // workbench for the driver's background compilation of the exterior.
  // A slider seek sets pause too. Do not compile while scrubbing the drop.
  if(g.mode!=='story'||g.story.hold||(!g.options.quick&&t>=5.6))this.stage.planStreet();
  // By the freeze there are still over six seconds to the first knock
  // even in the short cut. Keep it off the opening frame.
  if(g.mode==='story'&&t>=2.8&&t<BLOWS[2])this.stage.planStrikes();
  if(g.mode==='story'&&t>=23.5&&t<55.36)this.stage.planHands();
  // In the long shot the seats are still there when the lamp falls.
  // In the experiment the hall may already be lost at first contact.
  if(g.mode==='story'&&t>=96&&t<126&&!g.options.quick)this.stage.planGlass(0);
  if(g.mode==='ledger'||g.mode==='pair'||g.mode==='story'&&!g.options.quick&&t>=108&&t<135)this.stage.planGlass(1);
  // Only a long screening or opening the walk makes the library likely.
  // Leave the short premiere and the first frame free of this allocation.
  if(g.overlay==='walk'||g.mode==='story'&&!g.options.quick&&t>=84.5&&t<141.07)this.stage.planLibrary();
  if(g.overlay!=='walk'&&this.walkLens){
   const lens=this.stage.lens;
   [lens.yaw,lens.pitch,lens.zoom]=this.walkLens;
   this.stopWalk?.();this.walkLens=null;g.walk?.stop();g.walk=null;
   this.stride.reset();this.desk.stop()
  }
  if(g.overlay!=='encore'&&this.encoreReturn){
   const l=this.stage.lens;
   [l.yaw,l.pitch,l.zoom]=this.encoreReturn.lens;
   g.encore=null;this.desk.stop();this.desk.pause(true);
   if(g.overlay!=='finish')this.encoreReturn=null
  }
  if(g.overlay!=='proof'&&this.proofLens){
   const lens=this.stage.lens;
   [lens.yaw,lens.pitch,lens.zoom]=this.proofLens;
   this.proofLens=null;this.lastProof='';g.proof=null
  }
  if(g.mode!==this.lastMode){
   if(this.lastMode==='present')this.desk.stop();
   if(g.mode==='salvage'||g.mode==='present'){
    this.desk.stop();this.desk.pause(false);this.desk.cue(g.mode==='salvage'?'yard':'seats')
   }else if(!g.overlay)this.desk.pause(false);
   this.lastMode=g.mode;this.stage.lens.reset();this.invalidate();this.lastKey='';
   document.body.dataset.mode=g.mode
  }
  const key=[this.viewKey(),g.prefs.lang,g.prefs.audio,g.options.replay,g.premiere].join('/');
  if(g.mode==='story'&&this.scrubID!==null){
    const preview='scrub/'+key;
    if(this.lastKey!==preview){
     previewStory(this.ui,g);this.lastKey=preview;this.lastPaint=''
    }
   }else if(force||this.lastKey!==key&&this.scrubID===null){
   const scroll=this.ui.dataset.station===g.station?this.ui.querySelector('.scrollpage')?.scrollTop||0:0;
   this.ui.dataset.station=g.mode==='ledger'?g.station:'';
   const target=document.activeElement as HTMLElement|null;
   const focus=target&&this.ui.contains(target)?target.dataset.act:null;
   this.ui.innerHTML=g.mode==='story'?renderStory(g):g.mode==='ledger'?ledger(g):g.mode==='pair'?pair(g):
    g.mode==='salvage'?salvageYard(g):g.mode==='memory'?memoryEnding(g):'';
   if(g.mode==='ledger'&&g.station==='service')hangSamples(this.ui);
   const sc=this.ui.querySelector('.scrollpage');if(sc)sc.scrollTop=scroll;
   if(focus&&g.mode==='ledger'){
    const again=Array.from(this.ui.querySelectorAll<HTMLElement>('[data-act]')).find(el=>el.dataset.act===focus);
    (again||this.ui.querySelector<HTMLElement>('[data-enter]'))?.focus({preventScroll:true})
   }
   this.lastKey=key;this.lastPaint=''
  }
  const pos=g.mode==='story'?t:p.tick;
  const time=$<HTMLInputElement>('#time');
  if(time){
   time.value=String(pos);time.style.setProperty('--p',100*pos/Number(time.max)+'%')
  }
  if(g.mode==='story')updateStory(g);if(g.mode==='pair')updatePair(g);
  this.reader?.update(g,this.scrubID!==null);
  const lens=this.stage.lens;
  const w=innerWidth,h=innerHeight;
  const proof=g.overlay==='proof'?g.proof:null;
  const study=this.forecast.read(g,this.ui,w,h);
  const sceneKey=[g.mode,g.encore?.pose??'',forecastViewKey(study),proof?.pose??'',g.walk?.pose??'',g.mode==='story'&&g.story.hold==='step'?Math.floor(g.tickTime*30):0,g.mode==='story'?t:g.mode==='pair'?p.tick:g.mode==='present'?g.epilogue:0,p.angle,p.sighting?.target,p.history,g.yard,g.station,g.dispatchPull,g.test.value.tick,Math.floor(g.test.mist*30),g.test.playing,roomCode(p.input),nightCode(p.input),p.input.fabric,p.input.care,g.prefs.lang,g.previewFit??p.estimate.builtFit,lens.yaw,lens.pitch,lens.zoom,g.prefs.stable,w,h,g.prefs.quality].join('/');
  const split=proof?.fraction??p.split;
  const poseKey=sceneKey+'/'+split;
  if(force||poseKey!==this.lastPose){
   this.stage.resize(w,h,this.preferScale);
   if(!force&&this.lastPose&&this.lastScene===sceneKey&&g.mode==='pair')
    this.stage.reveal(split,()=>stageTake(this.stage,g));
   else stageTake(this.stage,g,false,study);
   this.lastScene=sceneKey;this.lastPose=poseKey;this.lastPaint=''
  }
  const stamp=poseKey+forecastInkKey(study)+(g.mode==='story'&&g.story.hold?(Math.floor(g.tickTime*20)):'');
  if(force||stamp!==this.lastPaint){
   paint(this.stage,g,this.overlay,study);this.lastPaint=stamp
  }
  const dk=[g.overlay,g.page,g.hourPage,g.prefs.lang,g.prefs.stable,g.prefs.quality,g.overlay==='walk'?'':g.prefs.audio,g.listener,g.acousticRoom,p.alternativeFinish,g.afterEcho?.listener,g.afterEcho?.lining].join('/');
  if(g.overlay&&(this.lastOverlay!==dk||force&&g.overlay!=='finish'&&g.overlay!=='book'&&g.overlay!=='print'&&g.overlay!=='city'&&g.overlay!=='proof'&&g.overlay!=='walk'&&g.overlay!=='encore')){
   const preserve=(g.overlay==='acoustic'||g.overlay==='lab')&&this.lastOverlay.startsWith(g.overlay+'/');
   const wasFocused=preserve?(document.activeElement as HTMLElement)?.dataset.act:undefined;
   if(!preserve){
    this.hint?.stop();this.hint=undefined;this.releaseEffects?.();this.releaseEffects=undefined;
    this.dialog.innerHTML=dossier(g);
    if(g.overlay==='proof'&&g.proof){
     const root=this.dialog.querySelector<HTMLElement>('.one-change');
     if(root){
      this.aperture=createApertureStudy(root,g.prefs.lang);
      this.releaseEffects=()=>{this.aperture?.dispose();this.aperture=undefined};
     }
     this.lastProof=''
    }
    if(g.overlay==='encore')bindEncore(this.dialog,g,()=>this.command('makeRoom'));
    if(g.overlay==='finish'){
      this.releaseEffects=mountCostLinks(this.dialog,g);
      this.hint=mountHint(this.dialog,g)
     }
   }
   if(!this.dialog.open){this.previousFocus=document.activeElement as HTMLElement;this.dialog.showModal()}
   if(g.overlay==='book'){
    mountBook(this.dialog,g);
    if(this.lastOverlay.startsWith('book/')){
     const page=this.dialog.querySelector<HTMLElement>('.fb-sheet');
     if(page){page.tabIndex=-1;page.focus({preventScroll:true})}
    }
   }
   if(g.overlay==='hours'&&this.lastOverlay.startsWith('hours/')){
    const page=this.dialog.querySelector<HTMLElement>('.pages');
    if(page)page.scrollTop=0;
    this.dialog.querySelector<HTMLElement>('[data-act="observe"],[aria-pressed=true]')?.focus({preventScroll:true})
   }
   if(g.overlay==='analysis')showSection(g);
   if(g.overlay==='acoustic'){
    if(!preserve&&g.afterEcho)this.dialog.querySelector<HTMLElement>('[data-act="close"]')?.focus({preventScroll:true});
    mountPhonautograph(this.dialog,g);
    drawPhonautograph(this.dialog,g,this.overlayTime,this.recording);
    if(wasFocused&&/^[a-z0-9:]+$/.test(wasFocused))this.dialog.querySelector<HTMLElement>('[data-act="'+wasFocused+'"]')?.focus({preventScroll:true})
   }
   if(g.overlay==='print')this.card();
   if(g.overlay==='lab')mountInquiry(this.dialog,g);
   if(g.overlay==='encore')this.dialog.querySelector<HTMLElement>('[data-act="pauseVisit"]')?.focus({preventScroll:true});
   if(g.overlay==='finish'&&this.encoreReturn){
    const pages=this.dialog.querySelector<HTMLElement>('.pages');
    if(pages)pages.scrollTop=this.encoreReturn.scroll;
    this.dialog.querySelector<HTMLElement>('[data-act="encore"]')?.focus({preventScroll:true});
    this.encoreReturn=null
   }
   if(this.lastOverlay.startsWith('walk/')&&g.overlay==='finish'&&this.surveyScroll!==null){
    const pages=this.dialog.querySelector<HTMLElement>('.pages');
    if(pages)pages.scrollTop=this.surveyScroll;
    this.dialog.querySelector<HTMLElement>('[data-act=survey]')?.focus({preventScroll:true});
    this.surveyScroll=null
   }
   if(g.overlay==='walk')this.dialog.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});
   if(g.overlay==='places')bindPlan(this.dialog);
   if(g.overlay==='places'&&this.lastOverlay.startsWith('walk/'))this.dialog.querySelector<HTMLElement>('[data-act="walk"]')?.focus({preventScroll:true});
   if(g.overlay==='proof')this.dialog.querySelector<HTMLElement>('[data-act="close"]')?.focus({preventScroll:true});
   if(this.lastOverlay.startsWith('proof/')&&g.overlay==='finish'){
     const pages=this.dialog.querySelector<HTMLElement>('.pages');
     if(pages)pages.scrollTop=this.proofReturn.scroll;
     (this.dialog.querySelector<HTMLElement>('[data-act="'+this.proofReturn.action+'"]')??
      this.dialog.querySelector<HTMLElement>('[data-act="proof"]'))?.focus({preventScroll:true})
    }
   if(g.overlay==='city'){mountAtlas(this.dialog,g.prefs.lang);this.dialog.scrollTop=0;this.dialog.querySelector<HTMLElement>('[data-act="cityExit"]')?.focus({preventScroll:true})}
   if(this.lastOverlay.startsWith('acoustic/')&&g.overlay==='finish'){
    const pages=this.dialog.querySelector<HTMLElement>('.pages');
    if(pages)pages.scrollTop=this.echoReturnScroll;
    this.dialog.querySelector<HTMLElement>('[data-act="echo"]')?.focus({preventScroll:true})
   }
   if(this.lastOverlay.startsWith('city/')&&g.overlay==='finish'){
    this.dialog.querySelector<HTMLElement>('[data-act="city"]')?.focus({preventScroll:true})
   }
  }else if(!g.overlay&&this.dialog.open){
   this.hint?.stop();this.hint=undefined;this.releaseEffects?.();this.releaseEffects=undefined;
   this.dialog.close();this.previousFocus?.focus({preventScroll:true});this.previousFocus=null
  }
  if(g.overlay==='encore'&&g.encore)updateEncore(this.dialog,g);
  if(g.overlay==='walk'&&g.walk)updateWalk(this.dialog,g.walk,p,this.stage.lens.camera,this.stage,g.prefs.audio);
  if(g.overlay==='proof'&&g.proof){
   const stamp=g.proof.id+'/'+g.proof.running;
   if(stamp!==this.lastProof||this.lastOverlay!==dk){updateComparison(this.dialog,g.proof);this.aperture?.update(g.proof);this.lastProof=stamp}
  }
  this.lastOverlay=dk;
  if(this.perf){
   let elem=document.getElementById('perf');
   if(!elem){elem=document.createElement('output');elem.id='perf';document.body.appendChild(elem)}
   const st=this.stage.stats,ms=this.samples.reduce((a,b)=>a+b,0)/this.samples.length;
   elem.textContent=[st.w+'×'+st.h,st.calls+' dc',Math.round(st.triangles/1000)+'k',Math.round(1000/ms||0)+' fps'].join(' · ')
  }
 }
 private card(){
  const c=$<HTMLCanvasElement>('#card'),pic=this.cards[this.back?1:0];if(!pic)return;
  viewCard(c,pic,this.back)
 }
 private makePrint(){
  const lens=this.stage.lens,memo=[lens.yaw,lens.pitch,lens.zoom];lens.reset();
  try{
   stageTake(this.stage,this.g,true);
   this.cards=makeCard(this.g,this.canvas);this.back=false
  }finally{[lens.yaw,lens.pitch,lens.zoom]=memo}
  this.invalidate();this.g.overlay='print'
 }
 private loseFocus(){
  this.desk.stop();this.stage.lens.reset();this.invalidate();this.g.overlay=null
 }
 private doSeek(t:number,follow=false){
  this.reader?.stop();this.desk.stop();
  if(follow&&this.g.mode==='pair'&&this.g.pair.sighting)this.g.pair.seek(t,true);
  else this.g.seek(t);
  this.stage.lens.reset();this.invalidate()
 }
 private doAct(choice?:'roof'|'portal'){
  if(this.g.story.hold==='air'&&!choice)return;
  this.stage.lens.reset();this.g.story.act(choice);this.desk.pause(false)
 }
 command(action:string){
  if(this.inPassage)return;
  this.stopOrder?.();
  const [a,b]=action.split(':'),g=this.g,c=g.story,p=g.pair,was=g.overlay;
  if(was==='encore'&&!['close','return','pauseVisit','makeRoom','skipGesture','repeatVisit'].includes(a))return;
  let focusGroup='',roomReturn='',resultScroll:number|null=null;
  if(g.options.replay&&!['sound','options','close','language','steady','quality','book','leaf'].includes(a)&&a!=='demo')g.options.replay=false;
  switch(a){
   case 'decision':
    if(g.mode==='story'&&!was&&c.toChoice()){this.desk.stop();this.stage.lens.reset();this.loseFocus()}
    break;
   case 'returnStory':
    if(g.mode!=='story'||was||c.hold!=='knock3')break;
    this.loseFocus();this.desk.stop();this.stage.lens.reset();
    if(!c.backToStory())g.start(false,false,true);
    this.desk.pause(g.story.pause);break;
   case 'keep':if(g.mode==='story'&&c.hold==='knock3'&&!g.overlay){g.keepHistory=true;this.doAct()}break;
   case 'act':this.doAct();break;
   case 'air':this.doAct(b as 'roof'|'portal');break;
   case 'play':
    if(g.mode==='story'){
     if(c.hold==='knock3')break;
     if(c.hold)this.doAct();else c.pause=!c.pause;
     this.desk.pause(c.pause)
    }else if(g.mode==='pair'){p.play();this.desk.pause(!p.playing)}
    break;
   case 'next':
    if(g.mode!=='story'||was||c.hold==='knock3')break;
    if(c.hold)this.doAct();
    else{this.desk.stop();if(!g.premiere||!c.toChoice())c.jump();this.stage.lens.reset()}
    break;
   case 'book':g.letter(g.unlocked?1:Math.max(0,shelf().filter(n=>n.at<=c.t).length-1));break;
   case 'leaf':if(!/^[0-6]$/.test(b)||!g.letter(Number(b)))return;break;
   case 'adopt':{
    if(!g.canAdopt(b))return;
    this.rememberTrial();this.loseFocus();this.pending=null;
    g.begin();p.input.work=b;p.guess=null;break
   }
   case 'reconsider':{
    const next=g.revision(b);
    if(!next||action!=='reconsider:'+b)return;
    this.rememberTrial();this.loseFocus();this.pending=null;
    g.begin();p.input=next;p.guess=null;break
   }
   case 'analysis':g.overlay='analysis';break;
   case 'receipt':if(g.unlocked){this.rememberTrial();g.overlay='receipt'}break;
   case 'copy':if(g.overlay==='receipt')void copyBookmark(b==='link');break;
   case 'lastTrial':case 'import':{
    if(!g.unlocked)break;
    const code=a==='lastTrial'?g.lastCode:$<HTMLInputElement>('#fromCode')?.value;
    if(replayBookmark(g,code)){
     this.pending=null;this.loseFocus();this.rememberTrial();
     this.flash(l('Опыт восстановлен · пауза','Trial restored · paused'))
    }else reportCode(l('Код не прочитан. Проверьте версию, бюджет и все символы.','Check the version, budget and all characters in the code.'));
    break
   }
   case 'plate':{
    const target={path:'transportPath',reading:'detecting',section:'mainSection',measure:'measuring',strip:'dualStrip'}[b];
    if(target&&g.overlay==='analysis')$('#'+target).scrollIntoView({block:'start'});
    break
   }
   case 'tracer':g.pathBase=b==='base';if(g.overlay==='analysis')showSection(g);break;
   case 'zoomSection':{
    const el=$('#curve'+b),container=el.closest('figure')!,control=container.querySelector('button.under')!;
    const enlarged=container.classList.toggle('enlarged');
    control.setAttribute('aria-expanded',String(enlarged));
    if(control.lastChild)control.lastChild.textContent=enlarged?l('Уместить','Fit'):l('Крупнее','Enlarge');
    showSection(g);
    if(enlarged){
     const scroll=container.querySelector<HTMLElement>('.pan-sheet')!;
     scroll.scrollLeft=(scroll.scrollWidth-scroll.clientWidth)*.45
    }
    break
   }
   case 'lab':case 'finish':if(p.finished&&g.mode==='pair'){p.stayHere();g.overlay=a}break;
   case 'options':g.overlay='options';break;
   case 'language':if(contest||b!=='ru'&&b!=='en')break;g.prefs.lang=b;setLang(g.prefs.lang);this.save();this.invalidate();break;
   case 'sound':this.stride.reset();this.triggerAudio(!g.prefs.audio);break;
   case 'promptVoice':if(was==='book'&&g.page===3)this.triggerAudio(true,true);break;
   case 'quality':g.prefs.quality=b==='low'?'low':'high';this.stage.useQuality(g.prefs.quality);this.invalidate();this.save();break;
   case 'steady':p.stayHere();g.prefs.stable=!g.prefs.stable;this.stage.lens.reset();this.save();break;
   case 'survey':{
    const origin=availableInspection(g);if(!origin)break;
    this.surveyScroll=origin==='finish'?this.dialog.querySelector('.pages')?.scrollTop??0:null;
    const lens=this.stage.lens;this.walkLens=[lens.yaw,lens.pitch,lens.zoom];lens.reset();
    const trip=new Inspection(g,origin),stop=ticketStop(g);
    g.walk=new Walk('house',false,0,trip);
    if(origin==='finish'&&g.traceMark)revisitTrace(g.walk,g.traceMark);
    else if(stop)trip.fromTicket(g.walk,stop,g.prefs.stable);
    g.overlay='walk';break
   }
   case 'tracePlan':{
    if(was!=='walk'||action!=='tracePlan'||!g.followTrace())break;
    this.pending=null;this.surveyScroll=null;
    this.loseFocus();
    const lens=this.stage.lens;
    this.walkLens=[lens.yaw,lens.pitch,lens.zoom];
    this.desk.cue('chalk');break
   }
   case 'tracePath':case 'traceDab':case 'traceSample':case 'traceReturn':case 'traceDetail':case 'dropLine':case 'traceReplay':case 'traceAgain':case 'traceSwap':case 'traceLine':case 'traceCue':case 'traceBack':case 'surveyView':case 'notice':case 'surveyPass':case 'surveyCycle':{
    const w=g.walk,trip=w?.tour;if(was!=='walk'||!w||!trip)break;
    if(a==='dropLine'&&trip.plumb){
     const bob=trip.plumb;
     if(bob.moving||bob.held)break;
     if(bob.done&&bob.comparison&&!bob.otherDone)trip.switch(w,bob.other,g.prefs.stable);
     else trip.examine(w,undefined,g.prefs.stable)
    }else if(a==='traceReplay')trip.rewind(w,g.prefs.lang,g.prefs.stable);
    else if(a==='traceDab'){
      if(trip.sample&&!trip.sample.taken&&!trip.before)trip.examine(w,undefined,g.prefs.stable)
     }else if(a==='traceSample'||a==='traceReturn'){
      if((a==='traceReturn')===!!trip.sample)trip.compareWall(w,g.prefs.stable)
     }
     else if(a==='traceDetail')trip.toggleDetail(w,g.prefs.stable);
    else if(a==='tracePath')trip.followPartner(w,g.prefs.stable);
    else if(a==='traceBack')trip.returnToTrace();
    else if(a==='traceAgain')trip.replay?.centre(true);
    else if(a==='traceSwap'){
     if(trip.replay?.trace==='beam'&&trip.comparison)trip.switch(w,trip.replay.base?'after':'base')
    }
    else if(a==='traceLine')trip.replay?.turnToLine();
    else if(a==='traceCue')trip.replay?.jump();
    else if(a==='surveyView')trip.switch(w,b,g.prefs.stable);
    else if(a==='surveyCycle')trip.cycle(w,g.prefs.stable);
    else if(a==='notice')trip.examine(w,b||undefined,g.prefs.stable);
    else if(!trip.replay&&!trip.plumb){const link=trip.link(w);if(link)w.pass(link)}
    this.dialog.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});
    break
   }
   case 'walk':
    if(was==='places'&&g.mode==='pair'&&p.choice.input.period||!was&&g.mode==='ledger'&&g.unlocked&&p.input.period){
     const lens=this.stage.lens;this.walkLens=[lens.yaw,lens.pitch,lens.zoom];lens.reset();
     g.walk=new Walk(g.mode==='pair'?locationOf(p.angle):'house',g.mode==='pair',p.tick);
     g.overlay='walk'
    }break;
   case 'walkNext':
    if(was==='walk'&&g.walk&&!g.walk.watch&&(g.walk.room==='box'||g.walk.room==='library')){
     if(g.walk.room==='library')g.walk.changeLight();else g.walk.changeYear();
     this.dialog.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true})
    }else if(was==='walk'&&g.walk?.passage){
     g.walk.visit(g.walk.passage);
     this.dialog.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true})
    }break;
   case 'walkHome':if(was==='walk')g.walk?.home();break;
   case 'walkObserve':if(was==='walk')g.walk?.observe();break;
   case 'walkPlay':if(was==='walk')g.walk?.toggle();break;
   case 'walkSide':if(was==='walk')g.walk?.switchSide();break;
   case 'encore':
    if(g.visitBox()){
     const lens=this.stage.lens;
     this.encoreReturn={lens:[lens.yaw,lens.pitch,lens.zoom],scroll:this.dialog.querySelector('.pages')?.scrollTop??0};
     lens.reset();this.desk.stop();this.desk.pause(false);this.desk.cue('seats')
    }
    break;
   case 'pauseVisit':
    if(was==='encore'&&g.encore){g.encore.toggle();this.desk.pause(g.encore.paused)}
    break;
   case 'makeRoom':
    if(was==='encore'&&g.encore?.makeRoom()&&!g.encore.paused)this.desk.cue('rustle');
    break;
   case 'skipGesture':
    if(was==='encore')g.encore?.skipGesture();
    break;
   case 'repeatVisit':
    if(was==='encore'&&g.encore?.restart()){this.desk.stop();this.desk.pause(false);this.desk.cue('seats')}
    break;
   case 'proof':
    if(was==='finish'&&g.mode==='pair'&&p.finished&&p.result&&changes(p.choice).length){
     const lens=this.stage.lens;this.proofLens=[lens.yaw,lens.pitch,lens.zoom];lens.reset();
     this.proofReturn={action:changes(p.choice).some(k=>k===b)?'proof:'+b:'proof',scroll:this.dialog.querySelector('.pages')?.scrollTop??0};
     g.proof=new OneChange(p.choice,b);g.overlay='proof'
    }break;
   case 'proofTo':if(was==='proof'&&(b==='start'||b==='cue'||b==='end'))g.proof?.move(b,!g.prefs.stable);break;
   case 'proofView':
    if(was==='proof'&&g.proof&&(b==='detail'||b==='house'||b==='roofs'||b==='wings')){
     g.proof.cancelClip();g.proof.sheet=false;g.proof.view=b
    }break;
   case 'proofSheet':if(was==='proof')g.proof?.toggleSheet();break;
   case 'proofPart':if(was==='proof'&&g.proof?.sheet&&(b==='stage'||b==='hall'||b==='roof'))g.proof.part=b;break;
   case 'proofLocate':
    if(was==='proof'&&g.proof?.sheet&&(b==='a'||b==='b')){
     g.proof.locate(b,!g.prefs.stable);
     this.dialog.querySelector<HTMLElement>('.oc-play')?.focus({preventScroll:true})
    }break;
   case 'proofPlay':if(was==='proof')g.proof?.toggle();break;
   case 'city':if(g.unlocked&&(was==='finish'||g.mode==='memory'&&!was))g.overlay='city';break;
   case 'cityExit':case 'close':case 'return':
    if(was==='encore'){g.leaveBox();break}
    if(was==='walk'&&g.walk?.crossing){g.walk.finishCrossing(true);break}
    if(was==='walk'&&g.walk?.tour?.plumb){g.walk.tour.putAway(g.walk,g.prefs.stable);this.dialog.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});break}
    if(was==='walk'&&g.walk?.tour?.replay){g.walk.tour.returnToTrace();this.dialog.querySelector<HTMLElement>('#walk-pan')?.focus({preventScroll:true});break}
    if(was==='walk'&&g.walk?.tour?.origin==='entry'){
     g.overlay=null;this.backToPremiere();return
    }
    if(was==='walk'&&g.walk?.tour){g.overlay=g.walk.tour.origin==='finish'?'finish':null;break}
    if(was==='acoustic'&&g.afterEcho&&g.mode==='pair'&&p.finished){g.overlay='finish';break}
    g.overlay=was==='walk'&&g.mode==='pair'?'places':was==='proof'||was==='city'&&g.mode!=='memory'?'finish':null;break;
   case 'vision':
    if(was!=='options')return;
    this.rememberTrial();this.loseFocus();g.start(false,false,true);
    this.backToPremiere();return;
   case 'restart':case 'hands':case 'quick':case 'demo':
    this.loseFocus();g.start(a==='quick'||a==='demo',a==='demo',a==='restart');break;
   case 'hintStation':{
    const tip=this.hint?.read();
    if(was==='finish'&&tip&&g.unlocked){
     this.rememberTrial();this.loseFocus();g.begin();p.guess=null;
     g.station=stationFor[tip.group];focusGroup=tip.group
    }
    break
   }
   case 'version':case 'ledger':if(g.unlocked){this.rememberTrial();this.loseFocus();g.begin();p.guess=null;this.pendingTrial()}break;
   case 'lower':if(g.mode==='ledger'&&g.station==='joint'&&!was){
    g.test.go();if(g.test.playing)this.desk.cue('rustle');this.invalidate()
   }break;
   case 'station':if(g.unlocked&&g.mode==='ledger'&&!was&&isStation(b)){
    g.station=b;if(b==='joint')g.test.configure(p.input);else g.test.playing=false;g.previewFit=null;this.stage.lens.reset();this.invalidate()
   }break;
   case 'originalPlan':{
    if(!g.premiere||!g.unlocked||g.mode!=='ledger'||was||sameOpeningPlan(p.input))break;
    p.input=restoreOpeningPlan(p.input);p.guess=null;
    g.test.configure(p.input,true);g.previewFit=null;this.stage.lens.reset();this.invalidate();break
   }
   case 'more':if(g.mode==='ledger')g.showMore=!g.showMore;break;
   case 'joint':case 'work':case 'care':case 'fabric':case 'fit':case 'attic':case 'store':case 'water':{
    const key=a==='joint'?'work':a;
    const next=a==='joint'?p.input.work==='accept'?'hire':'accept':b;
    if(g.premiere&&key==='fit')break;
    if(applyDecision(g,key,next)){
     g.test.configure(p.input);this.stage.lens.reset();this.desk.cue(key==='work'||key==='fit'?'chalk':'leaf')
    }
    break
   }
   case 'guess':if(g.mode==='ledger'&&(b==='smoke-first'||b==='mark-first'))p.guess=b;break;
   case 'run':if(g.run()){this.loseFocus();this.rememberTrial()}break;
   case 'salvage':if(g.unlocked&&g.mode==='ledger'){g.mode='salvage';g.yard='marks';this.loseFocus()}break;
   case 'yard':if(g.mode==='salvage'&&(b==='rail'||b==='marks'||b==='plan')){g.yard=b;this.stage.lens.reset()}break;
   case 'history':p.stayHere();p.history=!p.history;this.stage.lens.reset();break;
   case 'hours':if(!was&&(g.mode==='story'||g.mode==='pair')){
    g.hourPage=stampIndex(g);g.overlay='hours'
   }break;
   case 'stamp':if(was==='hours'&&/^\d+$/.test(b)&&nightCues[Number(b)])g.hourPage=Number(b);break;
   case 'observe':if(was==='hours'){
    const event=nightCues[g.hourPage];
    if(event&&reachable(g,event)){
     g.overlay=null;
     if(g.mode==='pair'){
      this.doSeek(recordTick(landing(event)));p.history=true;
      p.angle=validView(event.view,!!p.choice.input.period)?event.view:'house';
      if(p.split<.5)p.split=.5
     }else if((b==='remnant'||b==='library')&&event.event==='dawn'&&!g.options.quick){
      this.doSeek(b==='library'?libraryCue.begin:daybreakCue.begin);
      if(!g.prefs.stable){c.pause=false;this.desk.pause(false)}
     }else this.doSeek(landing(event))
    }
   }break;
   case 'roomTime':{
    if(was!=='finish'||g.mode!=='pair'||!b)return;
    const top=this.dialog.querySelector<HTMLElement>('.pages')?.scrollTop??0;
    if(!inspectRoom(p,this.stage.lens,b,top))return;
    g.overlay=null;this.desk.stop();this.invalidate();break
   }
   case 'workView':{
    if(g.mode!=='pair'||was||!inspectWork(p,this.stage.lens))return;
    this.desk.stop();this.invalidate();break
   }
   case 'witness':{
    if(g.mode!=='pair'||was&&was!=='finish')return;
    if(p.sighting){
     roomReturn=p.sighting.room?.token??'';
     const back=leavePrediction(p,this.stage.lens);
     resultScroll=back?.resultScroll??null;
     if(resultScroll!==null)g.overlay='finish'
    }else{
     const at=was==='finish'?this.dialog.querySelector<HTMLElement>('.pages')?.scrollTop??0:null;
     if(!inspectPrediction(p,this.stage.lens,at))return;
     g.overlay=null
    }
    this.desk.stop();this.invalidate();break
   }
   case 'angle':if(g.mode==='pair'&&!was)g.overlay='places';break;
   case 'place':if(g.mode==='pair'&&(!was||was==='places')&&validView(b,!!p.choice.input.period)){
    p.stayHere();p.angle=b;g.overlay=null;this.stage.lens.reset();this.invalidate()
   }break;
   case 'cuePump':if(g.mode==='pair'&&!was&&p.watchCrew(!g.prefs.stable)){
    this.desk.stop();this.stage.lens.reset();this.invalidate();this.desk.pause(false)
   }break;
   case 'recall':if(g.mode==='pair'&&!was&&(b==='a'||b==='b')&&p.recallFlame(b)){
     this.desk.stop();this.invalidate()
    }break;
   case 'pinCrew':if(g.mode==='pair'&&!was)p.stayHere();break;
   case 'collapse':if(g.mode==='pair'&&!was&&!p.history&&p.choice.input.period&&(b==='stage'||b==='roof')){
    const at=p.roofCue(b);
    if(at!==null){
     this.doSeek(at-Math.round(.6*FPS));
     p.angle=b==='stage'?'court5':'court6';p.rate=.5;p.play();this.desk.pause(false)
    }
   }break;
   case 'first':case 'consequence':case 'firstTick':{
    const tick=a==='consequence'?p.consequence:p.divergence;
    if(tick===null){p.playing=false;p.history=false;this.flash(l('В этом опыте различий нет.','These runs match.'))}
    else{this.doSeek(tick);p.history=false}
    if(a==='first'||a==='consequence')g.overlay='analysis';
    if(was==='analysis')showSection(g);
    break
   }
   case 'prevTick':case 'nextTick':this.doSeek(p.tick+(a==='prevTick'?-1:1));showSection(g);break;
   case 'speed':{const speeds=[.5,1,1.5,2,4];p.rate=speeds[(speeds.indexOf(p.rate)+1)%speeds.length];break}
   case 'end':if(g.mode==='salvage')g.overlay='finish';else{this.doSeek(LAST_TICK);this.rememberTrial();g.end()}break;
   case 'echo':case 'acoustic':
    if(a==='echo'){
     if(was!=='finish'||!echoReady(g))return;
     this.echoReturnScroll=this.dialog.querySelector<HTMLElement>('.pages')?.scrollTop??0;
     g.afterEcho={listener:g.listener,lining:p.finish};
    }else g.afterEcho=null;
    g.overlay='acoustic';this.desk.stop();this.recording=null;this.overlayTime=SPAN;break;
   case 'hear':case 'lining':
    if(was!=='acoustic')return;
    if(g.afterEcho){
     if(a==='hear'&&(b==='rose'||b==='box'))g.afterEcho.listener=b;
     else if(a==='lining'&&(b==='velvet'||b==='timber'))g.afterEcho.lining=b;
     else return;
    }else if(a==='hear')g.listener=b==='rose'?'rose':'box';
    else{g.acousticRoom=b==='relic'?'relic':'opera';if(b!=='relic')p.alternativeFinish=b==='velvet'?'velvet':'timber'}
    this.recording=null;this.overlayTime=SPAN;this.desk.stop();break;
   case 'strike':
    if(was!=='acoustic')return;
    this.desk.stop();this.desk.pause(false);
    this.recording=b==='0'?0:1;this.overlayTime=0;
    this.recordingStart=!this.manual&&this.desk.enabled&&this.desk.ctx?this.desk.ctx.currentTime:null;
    if(g.afterEcho)this.desk.playTrace(strips(g)[this.recording]);
    else this.desk.strike(b==='0'?'opera':g.acousticRoom,g.listener,b==='0'?p.finish:p.alternativeFinish);
    drawPhonautograph(this.dialog,g,0,this.recording);break;
   case 'print':this.makePrint();break;
   case 'flip':this.back=!this.back;this.card();break;
   case 'download':downloadPair(this.cards);break
  }
  if((a==='book'||a==='leaf')&&g.overlay==='book'){
   this.desk.stop();this.desk.pause(false);this.desk.cue('leaf');this.voiceRequest++
  }
  if(was!==g.overlay){
   if(was==='acoustic'){g.afterEcho=null;this.recording=null;this.recordingStart=null;this.overlayTime=SPAN}
   if(was==='acoustic'||was==='book'){this.desk.stop();this.voiceRequest++}
   if(g.overlay==='walk'||was==='walk'){this.desk.stop();this.stride.reset()}
   this.desk.pause(!!g.overlay&&g.overlay!=='walk'&&g.overlay!=='acoustic'&&g.overlay!=='book'&&g.overlay!=='encore'||!g.overlay&&g.mode==='story'&&g.story.pause)
  }
  if(!g.overlay&&g.mode==='pair'&&!p.playing)this.desk.pause(true);
  if(a==='adopt'||a==='reconsider')this.desk.cue('chalk');
  g.idle=0;this.present();
  if(a==='recall'&&!g.overlay&&g.mode==='pair'&&(b==='a'||b==='b')){
   this.ui.querySelector<HTMLButtonElement>('#recall-'+b+':not([hidden])')?.focus({preventScroll:true})
  }
  if(a==='witness'||a==='roomTime'||a==='workView'){
   const scroll=this.dialog.querySelector<HTMLElement>('.pages');
   const details=scroll?.querySelector<HTMLDetailsElement>('.room-record');
   if(roomReturn&&details)details.open=true;
   if(resultScroll!==null&&scroll)scroll.scrollTop=resultScroll;
   const jump=roomReturn?'roomTime:'+roomReturn:
     !g.overlay&&this.ui.querySelector('[data-act="workView"]:not([hidden])')?'workView':'witness';
   (g.overlay?this.dialog:this.ui).querySelector<HTMLElement>('[data-act="'+jump+'"]:not([hidden])')?.focus({preventScroll:true})
  }
  if(focusGroup){
   const current=this.ui.querySelector<HTMLButtonElement>('.studio-picks button[data-act^="'+focusGroup+':"][aria-pressed=true]');
   current?.focus({preventScroll:true});current?.scrollIntoView({block:'nearest'})
  }
  if(a==='hear'||a==='lining')drawPhonautograph(this.dialog,g,SPAN,null);
  if((a==='first'||a==='firstTick'||a==='consequence')&&g.overlay==='analysis')$('#detecting').scrollIntoView({block:'start'})
 }
 private events(){
  const g=this.g;
  this.stopOrder=bindOrder(this.ui,g,()=>this.present(),key=>this.command(key),text=>this.flash(text));
  this.stopWalk=bindWalk(this.dialog,()=>g.overlay==='walk'?g.walk:null,()=>this.present(),()=>g.prefs.stable);
  document.addEventListener('click',ev=>{
   const node=(ev.target as Element)?.closest<HTMLElement>('[data-act]');
   if(node?.dataset.act&&performance.now()>this.muteClick){ev.preventDefault();this.command(node.dataset.act)}
  });
  document.addEventListener('input',ev=>{
   const n=ev.target as HTMLInputElement;
   if(g.overlay==='proof'&&g.proof){
    if(n.id==='oc-split')g.proof.split(Number(n.value)/1000);
    else if(n.id==='oc-tick')g.proof.seek(Number(n.value));
    else if(n.id==='oc-item')g.proof.choose(n.value);
    else return;
    this.present();return
   }
   if(n.id==='test-time'&&g.mode==='ledger'&&g.station==='joint'){
    g.test.seek(Number(n.value));this.present();return
   }
   if(n.id==='time'||n.id==='sectionTime'){
    this.doSeek(Number(n.value),n.id==='time');if(n.id==='sectionTime')showSection(g);
    this.present()
   }
  });
  // A run of native close requests can make the next cancel event non-cancelable.
  // Nested pages share one dialog. Handle the keyboard before the browser closes its parent.
  this.dialog.addEventListener('cancel',e=>{
   if(e.cancelable)e.preventDefault();
   this.command('close');
   if(!e.cancelable&&g.overlay){
    const focus=document.activeElement as HTMLElement|null;
    this.dialog.addEventListener('close',()=>{
     if(!g.overlay||this.dialog.open)return;
     this.dialog.showModal();
     if(focus&&this.dialog.contains(focus))focus.focus({preventScroll:true})
    },{once:true})
   }
  });
  this.dialog.addEventListener('click',e=>{if(e.target===this.dialog)this.command('close')});
  document.addEventListener('pointerdown',e=>{
   if(this.inPassage||g.overlay||this.finger||!e.isPrimary||e.button!==0)return;
   const el=e.target as HTMLElement;
   if(el.id==='time'){
    this.scrubID=e.pointerId;
    if(g.options.replay)g.options.replay=false;
    return
   }
   const divider=el.closest('#divider');
   const act=el.closest('[data-act="act"]');
   const joint=el.closest('[data-act="joint"]');
   const pull=el.closest('#dropGrip');
   if(!act&&!divider&&!joint&&!pull&&el!==this.canvas)return;
   const kind=pull?'pull':joint?'joint':divider?'split':act?'act':'look';
   if(g.options.replay)g.options.replay=false;
   this.finger={id:e.pointerId,x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,travel:0,kind,start:g.test.value.closure};
   if(!act)(pull||joint||divider||el).setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove',e=>{
   const f=this.finger;if(!f||f.id!==e.pointerId)return;
   const dx=e.clientX-f.x,dy=e.clientY-f.y;
   f.x=e.clientX;f.y=e.clientY;f.travel+=Math.hypot(dx,dy);
   if(f.kind==='pull'&&f.travel>3){
    dragCurtain(this.stage,g,f.start??0,f.y-f.oy)
   }else if(f.kind==='joint'&&f.travel>4){
    g.previewFit=movedFit(g,f.x-f.ox)
   }else if(f.kind==='split'){g.pair.split=clamp(e.clientX/innerWidth,.025,.975)}
   else if(g.mode==='story'&&g.story.hold&&g.story.hold in DRAGS){
    const p=this.reach(f);
    if(f.travel>6){f.kind='act';g.story.drag(Math.min(p,.999))}
   }else if(f.kind==='look'&&g.mode!=='ledger'&&!(g.mode==='story'&&g.story.t>=94.76&&g.story.t<108.1)&&f.travel>5){g.pair.stayHere(true);this.stage.lens.pan(dx/innerWidth,dy/innerHeight)}
   this.present()
  });
  const lift=(e:PointerEvent)=>{
   if(this.scrubID===e.pointerId){this.scrubID=null;this.present();return}
   const f=this.finger;if(!f||e.pointerId!==f.id)return;this.finger=null;
   if(e.type==='pointercancel'){
    g.previewFit=null;if(g.story.currentDrag)g.story.drag(0,true);this.invalidate();this.present(true);return
   }
   if(f.kind==='pull'&&f.travel>3){
    this.muteClick=performance.now()+185;
    if(g.test.done)this.desk.cue(g.test.value.jammed?'tear':'chalk');
    this.present();return
   }
   if(f.kind==='joint'&&g.previewFit!==null){
    const i=g.pair.input,close=g.previewFit>(i.initialFit+maxFit(g))*.5;
    g.previewFit=null;this.muteClick=performance.now()+210;
    this.command('work:'+(close?i.work==='delay'?'delay':'hire':'accept'));this.present(true);return
   }
   if(g.mode==='story'&&g.story.currentDrag){
    g.story.drag(this.reach(f),true);this.muteClick=performance.now()+220;this.stage.lens.reset()
   }else if(f.kind==='look'&&f.travel<7){
    const stamp=performance.now();
    if(g.mode==='story'&&g.story.hold&&g.story.hold!=='knock3')this.doAct();
    else if(stamp-this.lastMouse<360)this.stage.lens.reset();
    this.lastMouse=stamp
   }
   this.present()
  };
  document.addEventListener('pointerup',lift);document.addEventListener('pointercancel',lift);
  this.canvas.addEventListener('wheel',e=>{e.preventDefault();if(this.inPassage||g.mode==='ledger'||g.mode==='memory')return;g.pair.stayHere(true);this.stage.lens.zoom=clamp(this.stage.lens.zoom-e.deltaY*.001,.78,1.68);this.present()},{passive:false});
  document.addEventListener('keydown',e=>{
   if(this.inPassage)return;
   if(g.overlay==='receipt'&&(e.target as HTMLElement).id==='fromCode'&&e.key==='Enter'){e.preventDefault();this.command('import');return}
   if(e.key==='Escape'&&g.overlay&&this.dialog.open&&!e.defaultPrevented){
    e.preventDefault();if(!e.repeat)this.command('close');return
   }
   // A previous observation is a native disclosure. Keep Space for it
   // while letting R and B work after it receives focus.
   const source=e.target as HTMLElement;
   if(g.overlay==='walk'&&g.walk?.tour&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&
     (source.id==='walk-pan'||(e.code!=='Space'&&source.matches('.survey summary,.survey button,#trace-time,.tank-grip,.edge-grip')))){
    if(g.walk.crossing)return;
    const trip=g.walk.tour;
    const cmd=e.code==='Space'?(trip.plumb?'dropLine':'notice'):e.code==='KeyR'?trip.replay?'traceBack':'surveyView:'+(trip.before?trip.resultLayer:'before'):
     e.code==='KeyB'&&trip.comparison&&g.walk.room!=='library'?'surveyView:'+((trip.replay?.base??(trip.resultLayer==='base'))?'after':'base'):e.code==='KeyF'?(trip.replay?.canFollow?'traceLine':trip.partner?'tracePath':'surveyPass'):'';
    if(cmd){e.preventDefault();if(!e.repeat)this.command(cmd);return}
   }
   if(g.overlay==='encore'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&(e.key==='ArrowRight'||e.code==='Space'&&!(e.target as HTMLElement)?.matches('[data-act=makeRoom],[data-act=skipGesture],[data-act=repeatVisit],[data-act=close]'))){
    e.preventDefault();if(!e.repeat)this.command(e.key==='ArrowRight'?'makeRoom':'pauseVisit');return
   }
   if(g.overlay||e.metaKey||e.ctrlKey||e.altKey)return;
   const el=e.target as HTMLElement;
   if(e.key==='Escape'&&g.mode==='pair'&&g.pair.sighting){
    e.preventDefault();if(!e.repeat)this.command('witness');return
   }
   if(e.key==='Escape'){e.preventDefault();this.command(g.mode==='ledger'&&g.station!=='overview'?'station:overview':'options');return}
   if(el instanceof HTMLInputElement&&e.key.startsWith('Arrow'))return;
   if((e.key===' '||e.key==='Enter')&&g.mode==='story'&&g.story.hold==='knock3'){
    // A key still held from the previous screen must not spend the choice.
    if(e.repeat){e.preventDefault();return}
    if(!(el instanceof HTMLButtonElement)){
     e.preventDefault();
     this.ui.querySelector<HTMLButtonElement>('.last-question [data-act="act"]')?.focus({preventScroll:true});
     return
    }
   }
   if(el instanceof HTMLButtonElement&&['Enter',' '].includes(e.key))return;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();const n=e.key==='ArrowLeft'?-1:1;
    if(el.id==='divider')g.pair.split=clamp(g.pair.split+n*.025,.025,.975);
    else if(g.mode==='story'||g.mode==='pair')this.doSeek(g.mode==='story'?g.story.t+n*2:g.pair.tick+n*(e.shiftKey?FPS:1),true);this.present()
   }
   if(e.key===' '||e.key==='Enter'){
    e.preventDefault();if(e.repeat)return;
    if(g.mode==='memory')this.command('ledger');
    else if(g.mode==='ledger'){
     const first=g.station==='overview'?this.ui.querySelector<HTMLElement>('.house-pin.start-test'):null;
     if(first)first.click();
     else this.command(g.station==='joint'?'lower':g.station==='forecast'?'run':'station:forecast')
    }
    else if(g.mode==='story'&&g.story.hold)this.command('act');
    else this.command('play')
   }
   if(e.key.toLowerCase()==='m')this.command('sound');
   if(e.key.toLowerCase()==='r')this.stage.lens.reset();
   if(e.key.toLowerCase()==='n'&&(g.unlocked||g.story.max>=10))this.command('book')
  });
  document.addEventListener('visibilitychange',()=>{this.latest=performance.now();if(g.overlay==='walk'){this.desk.stop();this.stride.reset()}this.desk.pause(document.hidden||g.overlay!==null&&g.overlay!=='walk'&&g.overlay!=='book'&&g.overlay!=='acoustic'&&(g.overlay!=='encore'||g.encore?.paused===true)||!g.overlay&&(g.mode==='story'&&g.story.pause||g.mode==='pair'&&!g.pair.playing))});
  window.addEventListener('pagehide',()=>this.rememberTrial());
  window.addEventListener('hashchange',()=>{
   const code=location.hash;this.pending=parseBookmark(code)?code:null;
   if(this.pending&&g.unlocked&&!g.options.replay){
    if(replayBookmark(g,code)){this.pending=null;this.loseFocus();this.rememberTrial();this.present(true)}
   }
  });
  window.addEventListener('blur',()=>{this.scrubID=null;this.finger=null;g.previewFit=null;if(g.story.currentDrag)g.story.drag(0,true);this.invalidate()});
  window.addEventListener('resize',()=>{this.invalidate();this.present(true)});
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.busy=true;this.flash(l('Восстановление изображения…','Restoring image…'))});
  this.canvas.addEventListener('webglcontextrestored',()=>{this.busy=false;this.present(true)})
 }
 private reach(f:Hold){
  const vertical=this.g.story.hold==='balcony'||this.g.story.hold==='match';
  return Math.min(1,Math.max(Math.abs(f.x-f.ox)*(vertical?.38:1),Math.abs(f.y-f.oy)*(vertical?1:.48))/Math.min(175,(vertical?innerHeight:innerWidth)*.28))
 }
}

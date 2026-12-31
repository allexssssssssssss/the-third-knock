import {LAST_TICK,type Run} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {canStroll,nearestFront} from '../frontWalk';
import {fractureAt} from '../kinetics/fracture';
import {eyeY} from '../director/walkFloor';
import {ease} from '../director/math';
import {WING_DEPTHS,WING_W,wingInnerX} from '../backstage/flats';
import {stageFloorY} from '../backstage/geom';
import {DOOR_WALL_INNER_X,DOOR_WALL_OUTER_X,DOOR_Z_MIN,DOOR_Z_MAX,DOOR_TOP_Y,EYE_Y} from '../boxpassage/collision';
import {debrisAllows,nearestDebrisFree} from '../afterFloor';
import {foyerAllows,nearestFoyerFree} from '../foyerFloor';
import * as hall from '../afterTrace';
import * as wing from '../annexTrace';
import type {Walk,WalkRoom} from './walk';
import {routes,nearDoor} from './ways';
import type {Game} from './session';
import type {TraceMark} from './markedTrace';
import {TraceReplay} from './traceReplay';
import {traceMoment} from '../traceMoment';
import {postPoint,postSight,postStand} from '../firePost';
import {rackPoint,rackSight,rackStand} from '../rackTrace/pose';
import {walkTarget} from '../walkTarget';
import {ClothMotion} from './clothMotion';
import {firstStop,pairedNote,type Stop} from './ticketWalk';
import {Plumb,plumbStand,plumbAim,tapeOnSide} from './plumb';

export type Find=hall.Trace|wing.Trace;
export const finds:readonly Find[]=[...hall.traces,...wing.traces];
type Point={x:number;y:number;z:number};
export const sootTrace=hall.traces.find(f=>f.id==='soot')!;
export const secondSpot={x:sootTrace.x,z:sootTrace.z+hall.sampleDistance,y:sootTrace.y};
const samplePlace={x:10.64,z:secondSpot.z};
// Stand behind the bench, outside the vice and all final debris. The
// fixed line of sight makes a small change of angle easy to compare.
export const benchStand={x:-4.52,z:-18.48};
export const benchSight={x:-4.73,y:1.61,z:-17.6};
const values=new WeakMap<Run,Map<Find,{point:Point;en?:string;ru?:string}>>();
function record(f:Find,run:Run){
 let group=values.get(run);
 if(!group)values.set(run,group=new Map());
 let data=group.get(f);
 if(!data){
  const point=f.room==='house'||f.room==='box'||f.room==='backstage'?
   hall.positionTrace(f as hall.Trace,run):wing.positionTrace(f as wing.Trace,run);
  group.set(f,data={point})
 }
 return data
}
export const atFind=(find:Find,run:Run)=>record(find,run).point;
export function readFind(f:Find,run:Run,lang:'ru'|'en'){
 const data=record(f,run);
 return data[lang]??=(f.room==='house'||f.room==='box'||f.room==='backstage'?
  hall.readTrace(f.id,run,lang):wing.readTrace(f.id,run,lang))
}
const tilt=new WeakMap<Run,number>();
const brokenPorch=new WeakMap<Run,boolean>();
function collapse(run:Run){
 let f=tilt.get(run);if(f!==undefined)return f;
 const {fall}=fractureAt(run,LAST_TICK);
 f=fall.hall>.92&&fall.roof>.9?1:fall.stage;tilt.set(run,f);
 return f
}
const fallback:Record<string,string>={
 lamp:'house/front',rail:'house/front',bench:'backstage/stage',beam:'backstage/curtain',post:'backstage/curtain',rack:'backstage/curtain',
 notch:'box/rail',soot:'box/lamp','staircase-sconce':'staircase/upper','foyer-slab':'foyer/bust',
 'vestibule-lintel':'vestibule/vestibule','library-volume':'library/door','dance-mirror':'dance/dance'
};

// Follow the room links in order, including the return to the stalls
// from the boxes. An interrupted tour may resume anywhere on this loop.
const itinerary=['lamp','rail','beam','post','rack','bench','dance-mirror','library-volume',
 'vestibule-lintel','staircase-sconce','foyer-slab','soot','notch'].map(id=>finds.find(f=>f.id===id)!);

type Place={x:number;z:number};
const distance=(a:Place,b:Place)=>Math.hypot(b.x-a.x,b.z-a.z);
const books=new WeakMap<Run,Set<string>>();
const standalone=new WeakMap<Game,Set<string>>();
export type Layer='after'|'before'|'base';
export type ReturnPoint='question'|'finish'|'memory'|'entry';

export function availableInspection(g:Game):ReturnPoint|null {
 if(g.overlay==='finish'&&g.mode==='pair'&&g.pair.finished&&g.pair.result&&g.pair.choice.input.period)return 'finish';
 if(!g.overlay&&g.mode==='story'&&g.story.hold==='knock3'&&g.pair.base.input.period)return 'question';
 if(!g.overlay&&g.mode==='memory'&&g.pair.base.input.period)return 'memory';
 return null
}

export function ticketStop(g:Game){
 return !g.traceMark&&availableInspection(g)==='finish'?firstStop(g.pair.base,g.pair.choice):null
}

/** A walk before a trial uses the original object positions. Do not look
 * up the result of a trial that has not happened yet. */
export function sightLine(w:Walk,f:Find,x:number,z:number,door:boolean){
 if(f.room!==w.room)return false;
 const t=w.tour,p=t?.point(f)??f;
 // A return door, a lamp bracket or a fallen arch can mask the central
 // objects from the side passages. Keep them on the plan in that case.
 if(w.room==='house'&&(z>6.5||Math.abs(x)>=5.8))return false;
 if(w.room==='box'){
  for(const jamb of [DOOR_WALL_INNER_X,DOOR_WALL_OUTER_X]){
   if((p.x-jamb)*(x-jamb)>0)continue;
   if(!door)return false;
   const t=(jamb-x)/(p.x-x);
   const gate=z+(p.z-z)*t;
   if(gate<DOOR_Z_MIN+.035||gate>DOOR_Z_MAX-.035||EYE_Y+(p.y-EYE_Y)*t>DOOR_TOP_Y-.025)return false
  }
 }else if(w.room==='backstage'){
  if(f.id==='beam'&&z< -8)return false;
  const h=eyeY('backstage',x,z),fall=!t||t.before?0:collapse(t.run);
  for(let i=0;i<WING_DEPTHS.length;i++){
   const plane=WING_DEPTHS[i];
   if((z-plane)*(p.z-plane)>=0)continue;
   const t=(plane-z)/(p.z-z),u=x+(p.x-x)*t;
   const delay=.044*i+(u>0?.023:0);
   const lift=h+(p.y-h)*t-stageFloorY(plane);
   const edge=wingInnerX(i)-lift*Math.tan(.24*ease(delay,delay+.845,fall));
   if(lift<10.65&&Math.abs(u)>=edge-.048&&Math.abs(u)<=edge+WING_W+.08)return false
  }
 }else if(w.room==='staircase'&&x<0&&z> -1.8)return false;
 else if(w.room==='foyer'&&Math.abs(x-p.x)>(p.y>4.5?4.65:6.25))return false;
 else if(w.room==='vestibule'&&z>.68&&x>=1.08&&x<4.96)return false;
 return true
}

export class Inspection {
 layer:Layer='after';
 private lastResult:'base'|'after'='after';
 readonly found:Set<string>;
 readonly previous:TraceMark|null;
 private readonly original:Run;
 readonly own:Run;
 private arrival:Stop|null=null;
 // Track a moving object until the visitor chooses their own direction.
 private framing=false;
 freeLook(){this.framing=false}
 fromTicket(w:Walk,stop:Stop,steady=false){
  if(this.previous||!this.comparison||this.layer!=='after'||w.tour!==this)return false;
  const f=finds.find(a=>a.id===stop);
  if(!f||!w.visit(fallback[stop]))return false;
  if(this.close(w,f)){
   this.target=f;this.version++;
   w.face(this.gaze(f),true)
  }else this.approach(w,f,steady);
  // A walk starts a fresh visit. Set context after starting the route.
  this.arrival=stop;this.framing=!w.walking;
  return true
 }
 // A result in the box can have its origin in the wings. The plan links
 // the two sets, the visitor still has to walk up and inspect each object.
 get partner(){
  if(!this.comparison||this.before||!this.own.input.store||this.replay||this.plumb)return null;
  return this.reading?.id==='notch'?'rack':this.reading?.id==='rack'?'notch':null
 }
 followPartner(w:Walk,steady=false){
  const next=this.partner;
  if(!next||w.tour!==this||w.walking||!this.reading||!this.close(w,this.reading))return false;
  const f=finds.find(a=>a.id===next);
  if(!f||!w.visit(fallback[next]))return false;
  if(this.close(w,f)){
   this.target=f;this.version++;
   w.face(this.gaze(f),true)
  }else this.approach(w,f,steady);
  if(next==='notch')this.arrival='notch';
  return true
 }
 note(f:Find,lang:'ru'|'en'){
  if(this.arrival&&this.layer==='after'&&f.id===this.arrival){
   const paired=pairedNote(this.arrival,this.original,this.own,lang);
   if(paired)return paired
  }
  return readFind(f,this.run,lang)
 }
 reading:Find|null=null;
 // The cloths compare two wall coordinates, not two camera positions.
 // They are an optional reading of a single find, never a new collectible.
 readonly swab=new ClothMotion();
 sample:{origin:Place;taken:boolean}|null=null;
 slideCloth(value:number){
  if(this.replay||this.before||!this.sample||this.sample.taken||!this.swab.preview(value))return false;
  this.version++;return true
 }
 cancelCloth(){if(this.swab.cancel())this.version++}
 get cloths(){
  return this.before?[0,0] as const:hall.wallSamples(this.run)
 }
 private gaze(f:Find){
  if(f.id==='post')return postSight;
  if(f.id==='rack')return rackSight;
  const p=this.point(f);
  // Keep the bracket in frame below the deposit, above the reading slip.
  return f===sootTrace?{...p,y:4.96}:p
 }
 compareWall(w:Walk,steady=false){
  if(w.room!=='box'||w.walking||this.replay)return false;
  const back=this.sample?.origin;
  if(!back&&(this.before||this.reading!==sootTrace||!this.close(w,sootTrace)))return false;
  const origin={x:w.x,z:w.z},to=back??samplePlace;
  const route=walkTarget(w,to.x,to.z);
  if(route.kind!=='clear')return false;
  return w.walkTo(route.path,steady,undefined,walk=>{
   if(back){
    this.examine(walk,sootTrace.id,steady)
   }else{
    this.sample={origin,taken:this.swab.has(1)};this.version++;
    walk.face({...secondSpot,y:5.25},steady)
   }
  })
 }
 plumb:Plumb|null=null;
 get canMeasure(){
  return !this.before&&!this.replay&&this.reading?.id==='beam'&&tapeOnSide(this.original,this.own,this.comparison)
 }
 private setPlumb(w:Walk,f:Find,steady:boolean){
  if(distance(w,plumbStand)>.002||!this.close(w,f)||this.before)return;
  this.reading=this.target=f;
  this.plumb=new Plumb(this.own,this.original,this.layer==='base',this.comparison);
  w.face(plumbAim,steady);
  this.version++
 }
 putAway(w:Walk,steady:boolean){
  if(!this.plumb)return;
  this.plumb=null;
  if(this.reading)w.face(this.gaze(this.reading),steady);
  this.version++
 }
 replay:TraceReplay|null=null;
 magnified=false;
 focus=0;
 postFocus=0;
 atTools(w:Walk){return w.room==='backstage'&&distance(w,benchStand)<=.101}
 toggleDetail(w:Walk,steady:boolean){
  const f=this.reading;
  if(this.replay||!f||w.walking||!this.close(w,f))return;
  if(f.id==='beam'){
   if(this.plumb){this.putAway(w,steady);return}
   if(!this.canMeasure)return;
   if(distance(w,plumbStand)<=.002){this.setPlumb(w,f,steady);return}
   const route=walkTarget(w,plumbStand.x,plumbStand.z),entry=this.arrival;
   if(route.kind!=='clear'||!w.walkTo(route.path,steady,undefined,walk=>{
    this.arrival=entry;this.setPlumb(walk,f,steady)
   })){this.enter();this.blocked=f}
   return
  }
  if(f.id==='bench'){
   if(!this.atTools(w)){
    const route=walkTarget(w,benchStand.x,benchStand.z);
    if(route.kind!=='clear'||!w.walkTo(route.path,steady,undefined,walk=>{
     if(!this.atTools(walk)||!this.close(walk,f))return;
     this.reading=this.target=f;this.version++;
     walk.face(benchSight,steady)
    })){
     this.enter();this.blocked=f
    }
    return
   }
   if(!this.magnified)w.face(benchSight,steady)
  }else if(f.id!=='notch')return;
  this.magnified=!this.magnified;
  if(steady)this.focus=Number(this.magnified);
  this.version++
 }
 releaseDetail(){
  if(this.plumb){this.plumb=null;this.version++}
  if(!this.focus&&!this.magnified)return;
  this.magnified=false;this.focus=0;this.version++
 }
 tickDetail(dt:number){
  if(this.swab.advance(dt))this.version++;
  if(this.plumb?.advance(dt))this.version++;
  const post=this.reading?.id==='post'?1:0;
  if(this.postFocus!==post){
   this.postFocus=post?Math.min(1,this.postFocus+dt/.36):Math.max(0,this.postFocus-dt/.28);
   this.version++
  }
  if(this.replay||this.focus===Number(this.magnified))return;
  this.focus=this.magnified?Math.min(1,this.focus+dt/.84):Math.max(0,this.focus-dt/.54);
  this.version++
 }
 shifted=false;
 version=0;
 target:Find|null=null;
 blocked:Find|null=null;
 constructor(game:Game,readonly origin:ReturnPoint){
  this.previous=origin==='finish'?game.traceMark:null;
  this.original=game.pair.base;
  this.own=origin==='finish'?game.pair.choice:this.original;
  if(origin==='finish'){
   this.found=books.get(this.own)??new Set();
   books.set(this.own,this.found)
  }else{
   this.found=standalone.get(game)??new Set();
   standalone.set(game,this.found)
  }
 }
 get resultLayer(){return this.layer==='before'?this.lastResult:this.layer}
 get run(){return this.resultLayer==='base'?this.original:this.own}
 get before(){return this.layer==='before'}
 get comparison(){return this.origin==='finish'}
 get id(){return this.layer+'-'+this.version+'-'+(this.replay?.id??'')}
 moment(lang:'en'|'ru'){
  const f=this.reading;
  return f&&!this.before&&f.room!=='library'?traceMoment(f.id,this.run,lang):null
 }
 rewind(w:Walk,lang:'en'|'ru',steady=false){
  const cue=this.moment(lang);
  if(this.replay||this.plumb||!cue||!this.reading)return;
  w.stop();this.swab.finish();this.replay=new TraceReplay(this.reading.id,this.own,this.original,this.layer==='base',lang,steady,cue);
  this.version++
 }
 returnToTrace(){
  if(!this.replay)return;
  this.replay=null;this.version++
 }
 links(w:Walk){return routes[w.room]}
 link(w:Walk){return nearDoor(w)}
 get fallenShelter(){
  if(this.before)return false;
  const r=this.run;
  let v=brokenPorch.get(r);
  if(v===undefined){
   v=galleryAt(r,'foyer',LAST_TICK).collapse>=.41;
   brokenPorch.set(r,v)
  }
  return v
 }
 permits(room:WalkRoom,x:number,z:number){
  if(this.before)return true;
  if(room==='forecourt')return !this.fallenShelter||canStroll(x,z);
  if(room==='foyer')return foyerAllows(this.run,x,z);
  return (room!=='house'&&room!=='backstage')||debrisAllows(this.run,room,x,z)
 }
 landing(room:WalkRoom,x:number,z:number){
  // A clear patch of parquet may be surrounded by fallen slabs.
  // At a cut also test which side of the wreck that patch belongs to.
  if(room==='foyer'&&!this.before)return nearestFoyerFree(this.run,x,z);
  if(this.permits(room,x,z))return {x,z};
  if(room==='forecourt')return nearestFront(x,z);
  return nearestDebrisFree(this.run,room,x,z)
 }
 enter(){
  this.arrival=null;this.freeLook();
  this.releaseDetail();this.swab.finish();
  this.replay=null;this.sample=null;this.blocked=null;this.target=null;this.reading=null;this.shifted=false;this.version++
 }
 switch(w:Walk,next:string,steady=false){
  if(this.plumb){
   if(next==='before')this.putAway(w,steady);
   else if((next==='after'||next==='base'&&this.comparison)&&next!==this.layer){
    this.lastResult=this.layer=next;
    this.plumb.switch(next==='base');this.version++
   }
   return
  }
  if(this.replay){
   if(next==='before')this.returnToTrace();
   else if(next==='after'||next==='base'&&this.comparison)this.replay.compare(next==='base');
   return
  }
  if(next!=='before'&&next!=='after'&&next!=='base'||next==='base'&&!this.comparison||next===this.layer)return;
  const old=this.layer;
  const aimed=this.framing&&!this.reading&&this.arrival===this.target?.id?this.target:null;
  const previous=this.reading?this.point(this.reading):null;
  this.layer=next;
  const p=this.landing(w.room,w.x,w.z);
  if(!p){this.layer=old;return}
  if(next!=='before')this.lastResult=next;
  this.shifted=p.x!==w.x||p.z!==w.z;
  w.stop();this.swab.finish();
  if(this.shifted){this.sample=null;w.relocate(p.x,p.z)}
  this.blocked=null;
  if(this.reading&&!this.close(w,this.reading)){this.releaseDetail();this.reading=null}
  if(this.reading&&previous){
   const current=this.point(this.reading);
   const shift=Math.hypot(current.x-previous.x,current.y-previous.y,current.z-previous.z);
   if(this.reading===sootTrace&&!this.before)this.swab.take(0,true);
   if(shift>.15&&!(this.reading.id==='bench'&&this.atTools(w)))w.face(this.gaze(this.reading),steady)
  }
  this.target=aimed&&this.close(w,aimed)?aimed:null;
  if(this.target)w.face(this.gaze(this.target),steady);
  this.version++
 }
 point(f:Find):Point{
  if(!this.before)return atFind(f,this.run);
  if(f.id==='rack'&&this.run.input.store)return rackPoint(true,0);
  return f.id==='post'&&this.run.input.water?postPoint(true,0):f
 }
 range(w:Walk,f:Find){return distance(w,this.point(f))}
 // The near hand, the hall and the landings are independent sets. Check
 // the actual opening and the lean of the painted flats, not just range.
 visible(w:Walk,f:Find,x=w.x,z=w.z,door=w.door.open){
  return sightLine(w,f,x,z,door)
 }
 close(w:Walk,f:Find){return f.room===w.room&&this.range(w,f)<=f.radius&&this.visible(w,f)}
 nearest(w:Walk){
  let best:Find|undefined;let score=Infinity;
  for(const f of finds){
   if(f.room!==w.room)continue;
   const cost=this.range(w,f)-f.radius+(this.found.has(f.id)&&!this.before?.42:0);
   if(cost<score){score=cost;best=f}
  }
  return best
 }
 approach(w:Walk,f:Find,stable=false){
  if(f.room!==w.room)return;
  this.releaseDetail();
  this.sample=null;this.shifted=false;this.reading=null;this.blocked=null;this.target=f;this.version++;
  // This aisle has a clear view of both variants. Walk around the flats
  // on the same collision mesh used for manual input.
  if(f.id==='post'||f.id==='rack'){
   const stand=f.id==='post'?postStand:rackStand,sight=f.id==='post'?postSight:rackSight;
   const route=walkTarget(w,stand.x,stand.z);
   if(route.kind==='clear'&&w.walkTo(route.path,stable,undefined,walk=>walk.face(sight,stable))){
    this.target=f;this.version++;return
   }
  }
  const point=this.gaze(f);
  const ok=w.approach(point,f.radius,(x,z)=>this.visible(w,f,x,z,true),stable);
  if(!ok)this.blocked=f
 }
 get returnDoor(){return this.blocked?fallback[this.blocked.id]:undefined}
 // Looking at an object before the fire does not sign the after-fire
 // observation. Keep its note open, but ask for an explicit inspection.
 get needsInspection(){
  return !this.before&&!!this.reading&&!this.found.has(this.reading.id)
 }
 // Before opening a note the control chooses another local target, even
 // on a revisit. From the note, prefer unread traces here, then continue
 // to another surveyed set. Neither choosing nor walking counts as reading.
 nextTrace(w:Walk){
  if(w.tour!==this||this.sample||this.plumb||this.replay||w.walking)return null;
  const note=this.reading;
  if(!note){
   const local=finds.filter(f=>f.room===w.room);
   if(local.length<2)return null;
   const current=this.target??this.nearest(w);
   return local[(local.indexOf(current!)+1)%local.length]
  }
  const start=itinerary.indexOf(note);
  let away:Find|null=null;
  for(let i=1;i<itinerary.length;i++){
   const f=itinerary[(start+i)%itinerary.length];
   if(!this.before&&this.found.has(f.id))continue;
   if(f.room===w.room)return f;
   away??=f
  }
  return away
 }
 cycle(w:Walk,steady=false){
  const next=this.nextTrace(w);
  if(!next)return;
  if(!this.reading){
   this.freeLook();this.blocked=null;this.target=next;this.version++;
   return
  }
  if(next.room!==w.room){
   if(!w.visit(fallback[next.id]))return
  }else this.enter();
  if(this.close(w,next)){
   this.target=next;this.version++;
   w.face(this.gaze(next),steady)
  }else this.approach(w,next,steady)
 }
 examine(w:Walk,id:string|undefined,stable=false){
  if(this.plumb){
   if(id||this.plumb.held)return false;
   if(this.plumb.done)this.putAway(w,stable);
   else if(!this.plumb.moving){this.plumb.drop(stable);this.version++}
   return false
  }
  if(this.replay){if(!id)this.replay.toggle();return false}
  if(!id&&w.walking){w.stop();this.target=null;this.version++;return false}
  if(this.sample){
   if(id)return false;
   if(!this.sample.taken&&!this.before){
    this.sample.taken=true;this.swab.take(1,stable)
   }
   else this.sample=null;
   this.version++;return false
  }
  if(!id&&this.returnDoor){w.visit(this.returnDoor);return false}
  const f=id?finds.find(a=>a.id===id&&a.room===w.room):this.reading??this.target??this.nearest(w);
  if(!f)return false;
  this.shifted=false;this.releaseDetail();this.freeLook();
  // A repeated named marker toggles its note. Only the Inspect button
  // (or Space) can confirm a pending observation across a layer change.
  if(this.reading===f&&(id||!this.needsInspection)){
   this.reading=null;this.target=null;this.version++;return false
  }
  if(!this.close(w,f)){this.approach(w,f,stable);return false}
  w.face(f.id==='bench'&&this.atTools(w)?benchSight:this.gaze(f),stable);
  if(f===sootTrace&&!this.before)this.swab.take(0,stable);
  this.blocked=null;this.target=f;this.reading=f;this.version++;
  if(this.before||this.found.has(f.id))return false;
  this.found.add(f.id);return true
 }
 moved(w:Walk){
  this.freeLook();this.releaseDetail();
  this.swab.finish();
  if(this.sample&&distance(w,samplePlace)>.45){this.sample=null;this.version++}
  if(this.blocked||this.reading&&(this.range(w,this.reading)>this.reading.radius+.28||!this.visible(w,this.reading))){
   this.reading=null;this.target=null;this.blocked=null;this.version++
  }else if(this.target&&!this.reading&&!w.walking&&!this.close(w,this.target)){
   this.target=null;this.version++
  }
 }
}

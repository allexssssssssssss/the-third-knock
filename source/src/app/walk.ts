import {FPS,LAST_TICK,type GalleryPlace,type PlaceKey} from '../contracts';
import {footRoute} from '../footRoute';
import {canStroll,frontBounds,frontEntries,frontEye,nearestFront} from '../frontWalk';
import {walkTarget} from '../walkTarget';
import {nearDoor,routes,HALL_LENGTH,type Link} from './ways';
import type {Inspection} from './inspection';
import {floorEntries,canStand,eyeY,floorPlan,type Floor} from '../director/walkFloor';
import {boxEntries,boxBounds,inBoxWalk,BoxDoor} from './boxDoor';
import {EYE_Y} from '../boxpassage/collision';
import {stairBounds,stairEntries,stairEye,canClimb} from '../staircase';
import {libraryViews,canWalkLibrary,EYE_Y as libraryEye,ROOM_HALF_W,ROOM_HALF_D} from '../libraryroom/layout';
import {clamp} from '../director/math';
import type {Shot} from '../director/camera';

/** Camera space belongs to a set. The plans share thresholds, not a
 * numerical coordinate system. Connector lengths are a reconstruction. */
export type WalkRoom=GalleryPlace|Floor|'staircase'|'box'|'library'|'forecourt';
export const walkRooms:readonly WalkRoom[]=['house','box','backstage','vestibule','staircase','foyer','dance','library','forecourt'];
type Entrance={id:string;x:number;z:number;yaw:number;pitch?:number;fov?:number};
const annexDoors:Record<GalleryPlace,Entrance[]>={
 foyer:[{id:'foyer',x:-13.74,z:.44,yaw:Math.PI/2},{id:'bust',x:-8.51,z:-.812,yaw:.546,pitch:.195},{id:'fan',x:-13.68,z:-1.26,yaw:.513,pitch:-.79},
  {id:'east',x:13.74,z:.44,yaw:-Math.PI/2}],
 vestibule:[{id:'vestibule',x:0,z:1.72,yaw:0,pitch:.085},{id:'ticket',x:2.3,z:.9,yaw:.22,pitch:-.32}],
 dance:[{id:'dance',x:2.48,z:2.69,yaw:-.56},{id:'rest',x:-3.102,z:-.56,yaw:-.37,pitch:-.36}]
};
// The turn faces both landings. It is a vantage point, not a third door.
const stairPoints:readonly Entrance[]=[...stairEntries,{id:'turn',x:0,z:-4.55,yaw:Math.PI,pitch:.088}];
// A15 is a separate set on rue Drouot. Match its three views and the
// showcase's vertical FOVs. Walk yaw zero points towards local −Z.
const libraryPoints:readonly Entrance[]=libraryViews.map(({id,eye:[x,y,z],target:[tx,ty,tz]})=>{
 const dx=tx-x,dz=tz-z;
 return {id,x,z,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(ty-y,Math.hypot(dx,dz)),fov:id==='door'?54:52}
});
export function landingAt(room:WalkRoom,index:number,tour?:Inspection){
 const e=entrances(room)[index];
 const p=tour&&room==='house'&&index===0?{x:-1,z:5.88}:e;
 return tour?.landing(room,p.x,p.z)??p
}
export function doorstep(room:WalkRoom,index:number,gate:Link|undefined,tour?:Inspection){
 const p=gate?.arrival;
 return p&&walkable(room,p.x,p.z)&&(!tour||tour.permits(room,p.x,p.z))?p:landingAt(room,index,tour)
}
export type Journey={steps:readonly Link[];room:WalkRoom;index:number};
type Leg=Journey&{steady:boolean;wait:number};
const house=(k:WalkRoom):k is Floor=>k==='house'||k==='backstage';
export const entrances=(k:WalkRoom):readonly Entrance[]=>house(k)?floorEntries(k):k==='box'?boxEntries:k==='staircase'?stairPoints:k==='library'?libraryPoints:k==='forecourt'?frontEntries:annexDoors[k];
export function walkBounds(k:WalkRoom):readonly [number,number,number,number]{
 if(k==='forecourt')return frontBounds;
 if(k==='box')return boxBounds;
 if(k==='library')return [-ROOM_HALF_W,-ROOM_HALF_D,ROOM_HALF_W,ROOM_HALF_D];
 if(house(k))return floorPlan(k).bounds;
 if(k==='staircase')return stairBounds;
 if(k==='dance')return [-4.24,-3.04,4.24,3.04];
 return k==='foyer'?[-17.12,-2.30,17.12,1.78]:[-17.45,-2.31,17.45,2.31]
}
export function walkable(k:WalkRoom,x:number,z:number){
 if(!Number.isFinite(x)||!Number.isFinite(z))return false;
 if(k==='forecourt')return canStroll(x,z,false);
 if(k==='box')return inBoxWalk(x,z);
 if(k==='library')return canWalkLibrary(x,z);
 if(house(k))return canStand(k,x,z);
 if(k==='staircase')return canClimb(x,z);
 const [a,b,c,d]=walkBounds(k);
 if(x<a||x>c||z<b||z>d)return false;
 const u=Math.abs(x);
 if(k==='foyer'){
  if(u>=7.10&&u<=8.50&&z<=-1.28)return false;
  return !(u>=11.59&&u<=14.30&&z<=-1.38)
 }
 if(k==='dance')return !(x>=-4.13&&x<=-2.79&&z>=-2.14&&z<=-.91||x< -3.53&&z>=.69);
 if(u>=.95&&u<=5.24&&z>=-.12&&z<=.79)return false;
 if(x>=1.07&&x<=3.91&&z>=-1.01&&z<=.48||x>=1.91&&x<=3.08&&z>=-1.84&&z<=-.68)return false;
 return Math.abs(z)<1.66||[2.6,7.8,13].every(cx=>Math.abs(u-cx)>.67)
}
const eye=(k:WalkRoom,x:number,z:number)=>k==='forecourt'?frontEye(x,z):k==='box'?EYE_Y:k==='library'?libraryEye:house(k)?eyeY(k,x,z):k==='staircase'?stairEye(x,z):1.61+(k==='dance'?.022*z:0);
const keyboard=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyQ','KeyE'];
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const tangents=[.16,.32,.5,.69,.87,1.05,1.22,1.37].flatMap(a=>{
 const c=Math.cos(a),s=Math.sin(a);
 return [[c*c,s*c],[c*c,-s*c]]
});
export class Walk{
 room:WalkRoom;
 entry=0;
 readonly door=new BoxDoor();
 private early=false;
 get openingYear(){return this.room==='box'&&!this.watch&&this.early}
 changeYear(){
  if(this.room==='box'&&!this.watch){this.early=!this.early;this.revision++}
 }
 private morning=true;
 get libraryMorning(){return this.room==='library'&&this.morning}
 changeLight(){
  if(this.room==='library'){this.morning=!this.morning;this.revision++}
 }
 x=0;z=0;
 yaw=0;pitch=0;
 fov=69;
 tick:number;
 watch=false;
 playing=false;
 control=false;
 private cursor=0;
 private vx=0;
 private vz=0;
 private h=1.61;
 private keys=new Set<string>();
 private revision=0;
 private aiming:{yaw:number;pitch:number}|null=null;
 constructor(location:PlaceKey|'staircase'|'library'|'forecourt',readonly trial:boolean,initial=0,readonly tour?:Inspection){
  this.room=location==='street'?'forecourt':walkRooms.find(k=>k===location)??(['store','water','attic','stage'].includes(location)?'backstage':'house');
  this.tick=this.cursor=clamp(Math.round(initial),0,LAST_TICK);
  this.home()
 }
 get pose(){return [this.room,this.entry,this.revision,this.watch?this.tick:'still',this.control,this.tour?.id??''].join(':')}
 get id(){return this.pose+'/'+this.playing}
 private incline(yaw:number){
  const {x,z}=this;
  const grade = this.room==='staircase'?clamp(Math.abs(x)/.8)*(stairEye(x,z-3.1*Math.cos(yaw))-stairEye(x,z))/3.1:0;
  return .68*Math.atan(grade)
 }
 get shot():Shot{
  const {yaw}=this,transit=this.crossing;
  if(transit){
   const {x,z}=transit,d=Math.cos(this.pitch);
   return {pos:[x,1.62,z],look:[x+d*Math.sin(yaw),1.62+Math.sin(this.pitch),z-d*Math.cos(yaw)],fov:this.fov,roll:0,mask:0}
  }
  const {x,z,h,fov}=this;
  // Look a few treads ahead. The eye levels naturally at each landing.
  const pitch=clamp(this.pitch+this.incline(yaw),-1.24,1.37),d=Math.cos(pitch);
  return {pos:[x,h,z],look:[x+Math.sin(yaw)*d,h+Math.sin(pitch),z-Math.cos(yaw)*d],fov,roll:0,mask:0,...(this.room==='forecourt'?{exterior:true,atEntrance:true}:{})}
 }
 /** A door may lie a few metres from the named survey stop. */
 private arrival?:Link;
 private curbReturn?:{x:number;z:number};
 startAt(index:number){return landingAt(this.room,index,this.tour)}
 home(){
  const e=entrances(this.room)[this.entry];
  this.stop();this.crossing=undefined;this.playing=false;
  if(this.room==='box')this.door.reset(this.watch?'rail':e.id);
  this.tour?.enter();
  const front=this.tour&&this.room==='house'&&this.entry===0;
  const point=doorstep(this.room,this.entry,this.arrival,this.tour);
  this.x=point.x;this.z=point.z;this.h=eye(this.room,this.x,this.z);
  this.yaw=e.yaw;this.pitch=e.pitch??(this.room==='staircase'?-.013:this.room==='house'&&this.entry===0?.19:-.035);
  if(front&&this.tour){
   this.yaw=Math.PI-.18;
   this.pitch=this.tour.before||this.tour.run.at(LAST_TICK).zones.hall.damage!=='lost'?.82:.01
  }
  const arrival=this.arrival?.arrival;
  if(arrival&&point===arrival){this.yaw=arrival.yaw;this.pitch=arrival.pitch??-.015}
  this.fov=e.fov??69;this.revision++;
  this.curbReturn=undefined;
  if(this.watch)this.secureCurb()
 }
 visit(value:string,through?:Link){
  const [zone,key,...invalid]=value.split('/');
  const k=walkRooms.find(n=>zone===n);if(!k||invalid.length)return false;
  const i=key===undefined?0:entrances(k).findIndex(e=>key===e.id);
  if(i<0)return false;
  // No fire telemetry here. Leave both the run cursor and the chosen
  // comparison side intact for a later observation in a surveyed room.
  if(k==='library'){
   if(this.room!=='library')this.morning=true;
   this.watch=false
  }
  this.arrival=through?.to===value?through:undefined;
  this.room=k;this.entry=i;this.home();return true
 }
 /** A cut between two separately surveyed floor plans. Both flights
  * are continuous within the reconstructed stairwell. */
 get passage():string|null{
  if(this.watch)return null;
  if(this.room==='vestibule')return 'staircase/lower';
  if(this.room==='foyer')return 'staircase/upper';
  if(this.room!=='staircase')return null;
  const near=stairEntries.find(e=>Math.hypot(e.x-this.x,e.z-this.z)<1.58);
  return near?.id==='upper'?'foyer':near?.id==='lower'?'vestibule':null
 }
 /** Walk to a surveyed threshold; an explicit choice is required before
  * changing plans. Steering cancels both the path and its arrival action. */
 lead?:Link;
 crossing?:{gate:Link;guided:boolean;x:number;z:number;yaw:number;pitch:number;fov:number};
 private pressure=0;
 private resistance=0;
 private offer=0;
 get needsExit(){return this.offer>0}
 private clearOffer(){
  if(this.offer>0)this.revision++;
  this.offer=this.resistance=this.pressure=0
 }
 private onward?:Leg;
 get headingFor(){return this.onward?.room}
 get guided(){return !!this.lead||!!this.onward}
 /** Only the next leg is authorised. Recheck every door against the
  * current floor, then stop at the actual viewpoint in the last room. */
 takeRoute(plan:Journey,steady=false){
  if(this.crossing||this.watch||this.tour?.replay||this.tour?.plumb||
   !entrances(plan.room)?.[plan.index]||plan.steps.length>30)return false;
  let at=this.room;
  for(const gate of plan.steps){
   if(!routes[at].includes(gate))return false;
   at=gate.to.split('/')[0] as WalkRoom
  }
  if(at!==plan.room)return false;
  this.stop();
  return this.takeLeg({...plan,steady,wait:0})
 }
 private takeLeg(leg:Leg){
  const {steady,index}=leg;
  this.onward=undefined;this.revision++;
  if(leg.steps.length){
   const [gate,...rest]=leg.steps;
   return this.headTo(gate,steady,{...leg,steps:rest,wait:.52})
  }
  if(leg.room!==this.room)return false;
  const {x,z}=this.startAt(index),p=walkTarget(this,x,z);
  const arrive=()=>{
   this.entry=index;this.steady=steady;
   this.viewFrom(index)
  };
  if(p.kind==='here'){arrive();return true}
  if(p.kind!=='clear'||!this.walkTo(p.path,steady,undefined,arrive))return false;
  this.onward=leg;
  return true
 }
 headTo(gate:Link,steady=false,next?:Leg){
  if(this.crossing||this.watch||this.tour?.replay||this.tour?.plumb||!routes[this.room].includes(gate))return false;
  const p=walkTarget(this,gate.x,gate.z);
  const enter=()=>{
   if(!this.pass(gate,true))return false;
   this.onward=next;
   return true
  };
  if(p.kind==='here')return enter();
  if(p.kind!=='clear'||!this.walkTo(p.path,steady,undefined,enter))return false;
  this.onward=next;this.lead=gate;return true
 }
 pass(gate:Link,guided=false,heldCode=''){
  if(this.crossing||this.walking||nearDoor(this)!==gate)return false;
  if(!gate.hall)return this.visit(gate.to,gate);
  this.stop();this.tour?.enter();
  this.crossing={gate,guided,x:0,z:-.12,yaw:this.yaw,pitch:this.pitch,fov:this.fov};
  this.yaw=0;this.pitch=-.02;this.fov=69;
  if(heldCode)this.keys.add(heldCode);
  this.revision++;return true
 }
 finishCrossing(back=false){
  const c=this.crossing;if(!c)return false;
  const next=this.onward;
  this.stop();this.crossing=undefined;
  this.yaw=c.yaw;this.pitch=c.pitch;this.fov=c.fov;this.revision++;
  if(back)return true;
  if(!this.visit(c.gate.to,c.gate))return false;
  this.onward=next;
  return true
 }
 guideCrossing(guide:boolean){
  const c=this.crossing;if(!c)return;
  this.stop();c.guided=guide;
  if(guide){this.yaw=0;this.pitch=-.02}
  this.revision++
 }
 private interruptCrossing(){
  const c=this.crossing;
  if(c?.guided){c.guided=false;this.revision++}
 }
 private cross(dt:number,forward:number,right:number,fast:boolean){
  const c=this.crossing!;
  const dx=Math.sin(this.yaw)*forward+Math.cos(this.yaw)*right;
  const dz=-Math.cos(this.yaw)*forward+Math.sin(this.yaw)*right;
  if(!c.guided&&!dx&&!dz)return;
  const stride=Math.min(dt,.17)*(fast?2.76:1.76)/Math.max(1,Math.hypot(forward,right));
  c.x=clamp(c.x+stride*dx,-.86,.86);
  c.z+=stride*(c.guided?-1.18:dz);this.revision++;
  if(c.z<=-HALL_LENGTH)this.finishCrossing();
  else if(c.z>=0)this.finishCrossing(true)
 }
 private path:{x:number;z:number}[]=[];
 private goal?:{arrive?:(w:Walk)=>void}|{view:number}|{x:number;y:number;z:number};
 private steady=false;
 private waiting=0;
 get walking(){return this.goal!==undefined||!!this.onward&&!this.crossing}
 get route():readonly {x:number;z:number}[]{return this.path}
 private cancel(){
  if(!this.goal&&!this.onward)return;
  this.onward=undefined;this.lead=undefined;this.goal=undefined;this.path=[];this.waiting=0;this.revision++
 }
 stop(){this.clearOffer();this.interruptCrossing();this.keys.clear();this.vx=0;this.vz=0;this.aiming=null;this.cancel()}
 /** A confirmed point on the unfolded room plan. Route validation during
  * the walk is shared with the object approach, including the moving door.
  * Keep the last heading on arrival instead of staring down at the floor. */
 walkTo(path:readonly {x:number;z:number}[],steady=false,view?:number,arrive?:(w:Walk)=>void){
  if(this.crossing||this.tour?.replay||this.watch||
   !path.every(p=>walkable(this.room,p.x,p.z)&&(!this.tour||this.tour.permits(this.room,p.x,p.z))))return false;
  if(view!==undefined){
   const e=entrances(this.room)[view],end=path.at(-1)??this;
   if(this.tour||!e||Math.hypot(end.x-e.x,end.z-e.z)>.15)return false
  }else if(!path.length)return false;
  this.stop();this.tour?.enter();this.steady=steady;
  if(!path.length){this.viewFrom(view!);return true}
  this.path=path.map(({x,z})=>({x,z}));this.goal=view!==undefined?{view}:{arrive};this.revision++;
  return true
 }
 private viewFrom(view:number){
  const e=entrances(this.room)[view];
  const focus=this.tour&&this.room==='house'&&view===0;
  const yaw=focus?Math.PI-.18:e.yaw;
  const pitch=focus?this.tour!.before||this.tour!.run.at(LAST_TICK).zones.hall.damage!=='lost'?.82:.01:
   e.pitch??(this.room==='staircase'?-.013:this.room==='house'&&view===0?.19:-.035);
  this.stop();this.arrival=undefined;this.entry=view;this.revision++;
  if(this.steady){this.yaw=yaw;this.pitch=pitch}
  else this.aiming={yaw,pitch}
 }
 routeNear(p:{x:number;z:number},radius:number,visible:(x:number,z:number)=>boolean,start:{x:number;z:number}=this){
  if(this.crossing||this.watch||this.tour?.replay)return null;
  return footRoute(this.room,start,{...p,radius},
    (x,z)=>walkable(this.room,x,z)&&(!this.tour||this.tour.permits(this.room,x,z)),visible)
 }
 /** Only a request from the player starts a guided walk. Steering takes
  * over on the next input. The open-door plan never bypasses collisions. */
 approach(p:{x:number;y:number;z:number},radius:number,visible:(x:number,z:number)=>boolean,steady=false){
  if(this.crossing||this.watch||this.tour?.replay)return false;
  this.stop();
  const path=this.routeNear(p,radius,visible);
  if(!path)return false;
  if(!path.length){this.face(p,steady);return true}
  this.goal=p;this.path=path;this.steady=steady;this.waiting=0;this.revision++;
  return true
 }
 private follow(dt:number){
  const goal=this.goal;
  if(!goal)return;
  const step=Math.min(dt,.17);
  let budget=step*1.94;
  const h0=this.h;
  let bearing=this.yaw;
  while(this.path.length&&budget>1e-8){
   const next=this.path[0],x=next.x-this.x,z=next.z-this.z;
   const d=Math.hypot(x,z);
   if(d<1e-7){this.path.shift();continue}
   bearing=Math.atan2(x,-z);
   const slope=this.room==='staircase'?Math.abs((stairEye(this.x,this.z+.32)-stairEye(this.x,this.z-.32))*z/d)/.64:0;
   const factor=1+1.54*slope;
   const n=Math.min(d,.018,budget/factor);
   const tx=n===d?next.x:this.x+x*n/d,tz=n===d?next.z:this.z+z*n/d;
   if(!this.allowed(tx,tz)){
    this.waiting+=step;
    if(this.room!=='box'||this.waiting>1.8){
     this.cancel();
     if(this.tour?.target)this.tour.blocked=this.tour.target
    }
    break
   }
   this.waiting=0;this.x=tx;this.z=tz;budget-=n*factor;
   if(d-n<1e-7)this.path.shift()
  }
  this.h=eye(this.room,this.x,this.z);
  // The new through route leaves the sloped parterre twice. Let the
  // eye cross each 13 cm board lip over a stride instead of popping.
  if(this.room==='house'&&this.path.length)this.h=h0+clamp(this.h-h0,-1.35*step,1.35*step);
  if(!this.steady){
   // Look into a tight turn *before* the shoulder reaches the wall.
   // This moves the gaze only. The feet keep every checked waypoint.
   if((this.room==='house'||this.room==='forecourt')&&this.path.length){
    let left=this.room==='forecourt'?1.5:this.guided?2.28:1.26,x=this.x,z=this.z;
    for(const p of this.path){
     const u=p.x-x,v=p.z-z,d=Math.hypot(u,v);
     if(d>left){x+=u*left/d;z+=v*left/d;break}
     x=p.x;z=p.z;left-=d
    }
    if(Math.hypot(x-this.x,z-this.z)>.03)bearing=Math.atan2(x-this.x,this.z-z)
   }
   const turn=wrap(bearing-this.yaw);
   const k=1-Math.exp(-step*6);
   this.yaw=wrap(this.yaw+clamp(turn*k,-step*2.9,step*2.9));
   this.pitch+=(-.046-this.pitch)*k;
   if(this.room==='staircase'&&this.path.length)this.h=h0+(this.h-h0)*(1-Math.exp(-step*18))
  }
  this.revision++;
  if(!this.path.length&&this.goal){
   if('view' in goal)this.viewFrom(goal.view);
   else if('x' in goal)this.face(goal,this.steady);
   else {
    // Only a completed route may open a field comparison. A turn, stop or
    // change of time drops the goal (and its callback) together.
    this.cancel();goal.arrive?.(this)
   }
  }
 }
 relocate(x:number,z:number){
  this.x=x;this.z=z;this.h=eye(this.room,x,z);this.revision++
 }
 face(p:{x:number;y:number;z:number},steady=false){
  const x=p.x-this.x,z=p.z-this.z;
  const yaw=Math.atan2(x,-z),pitch=clamp(Math.atan2(p.y-this.h,Math.hypot(x,z))-this.incline(yaw),-1.24,1.37);
  this.stop();
  if(steady){this.yaw=yaw;this.pitch=pitch;this.revision++;return}
  this.aiming={yaw,pitch}
 }
 // Use a single safe camera for both outcomes, including when seeking
 // backwards. Restore the visitor's precise spot when the replay ends.
 private secureCurb(){
  if(this.room!=='forecourt'||canStroll(this.x,this.z))return;
  const p=nearestFront(this.x,this.z);
  if(!p)return;
  this.curbReturn={x:this.x,z:this.z};this.relocate(p.x,p.z)
 }
 observe(){
  if(this.crossing||!this.trial||this.room==='library')return;
  this.stop();this.watch=!this.watch;this.playing=false;
  if(this.watch)this.secureCurb();
  else if(this.curbReturn){
   this.relocate(this.curbReturn.x,this.curbReturn.z);this.curbReturn=undefined
  }
  // Observations always use one fixed, already open door. The visit is
  // never an intervention on the recorded fire.
  if(this.room==='box'&&this.watch)this.door.reset('rail')
 }
 switchSide(){if(this.watch)this.control=!this.control}
 seek(n:number){
  if(!this.watch||!Number.isFinite(n))return;
  this.cursor=this.tick=clamp(Math.round(n),0,LAST_TICK);this.playing=false
 }
 toggle(){
  if(!this.watch)return;
  if(this.tick===LAST_TICK)this.cursor=this.tick=0;
  this.playing=!this.playing
 }
 look(dx:number,dy:number){
  if(!Number.isFinite(dx+dy)||!(dx||dy))return;
  if(this.tour?.replay){this.tour.replay.pan(dx,dy);return}
  this.tour?.freeLook();this.tour?.releaseDetail();
  this.clearOffer();this.cancel();this.interruptCrossing();this.aiming=null;this.yaw=wrap(this.yaw+dx);this.pitch=clamp(this.pitch+dy,-1.24,1.37);this.revision++
 }
 zoom(step:number){
  if(!Number.isFinite(step))return;
  if(this.tour?.replay){this.tour.replay.scale(step);return}
  this.tour?.releaseDetail();
  this.fov=clamp(this.fov+step,36,83);this.revision++
 }
 key(code:string,active:boolean){
  if(!keyboard.includes(code))return false;
  if(active&&this.tour?.replay&&!code.startsWith('Shift'))this.tour.returnToTrace();
  if(active&&this.tour?.plumb&&!code.startsWith('Shift'))this.tour.releaseDetail();
  if(active){
   this.cancel();this.interruptCrossing();this.keys.add(code);this.aiming=null
  }else{
   this.keys.delete(code);
   if(code==='KeyW'||code==='ArrowUp')this.pressure=0;
   if(!code.startsWith('Shift'))this.resistance=0
  }
  return true
 }
 private allowed(x:number,z:number){
  return (this.room==='box'?this.door.allows(x,z):walkable(this.room,x,z))&&(!this.tour||this.tour.permits(this.room,x,z))
 }
 private travel(x:number,z:number){
  const n=Math.ceil(Math.hypot(x,z)/.042);
  for(let i=0;i<n;i++){
   // Do not tunnel across the rail on a long frame. Attempt the two
   // components separately at an obstacle so an oblique approach slides.
   const dx=x/n,dz=z/n,a=this.x+dx,b=this.z+dz;
   if(this.allowed(a,b)){this.x=a;this.z=b}
   else if(Math.abs(dx)>1e-9&&this.allowed(a,this.z))this.x=a;
   else if(Math.abs(dz)>1e-9&&this.allowed(this.x,b))this.z=b;
   else if(this.room==='house'){
    // A diagonal step against a curved row used to pin both axes at
    // once. Project toward the nearest permitted tangent, retaining
    // only the component parallel to it. Never snap around a wall.
    for(const [c,s] of tangents){
     const rx=dx*c-dz*s,rz=dz*c+dx*s;
     if(!this.allowed(this.x+rx,this.z+rz))continue;
     if(!this.allowed(this.x+rx*.5,this.z+rz*.5))continue;
     this.x+=rx;this.z+=rz;break
    }
   }
  }
 }
 advance(dt:number){
  if(dt<=0||!Number.isFinite(dt))return;
  if(this.tour?.replay){this.tour.replay.advance(dt);return}
  this.tour?.tickDetail(dt);
  if(this.aiming){
   const f=this.aiming,dx=wrap(f.yaw-this.yaw),dy=f.pitch-this.pitch;
   const d=Math.hypot(dx,dy),k=d<.003?1:Math.min(1,1-Math.exp(-dt*12),dt*4.25/d);
   this.yaw=wrap(this.yaw+dx*k);this.pitch+=dy*k;this.revision++;
   if(k===1)this.aiming=null
  }
  const down=(a:string,b?:string)=>+(this.keys.has(a)||!!b&&this.keys.has(b));
  const spin=down('ArrowRight','KeyE')-down('ArrowLeft','KeyQ');
  if(spin)this.look(spin*Math.min(dt,.18)*1.63,0);
  if(this.watch){
   if(this.playing){
    this.cursor=Math.min(LAST_TICK,this.cursor+dt*FPS);
    this.tick=Math.floor(this.cursor+1e-7);
    if(this.tick===LAST_TICK)this.playing=false
   }
   return
  }
  if(this.crossing){
   this.cross(dt,down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),down('KeyD')-down('KeyA'),!!down('ShiftLeft','ShiftRight'));
   return
  }
  if(this.room==='box'&&this.door.advance(Math.min(dt,.28),this.x,this.z))this.revision++;
  if(this.goal){this.follow(dt);return}
  if(this.onward){
   this.onward.wait-=Math.min(dt,.17);
   if(this.onward.wait<=0)this.takeLeg(this.onward);
   return
  }
  const forward=down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),right=down('KeyD')-down('KeyA');
  if(this.offer>0){
   this.offer=Math.max(0,this.offer-dt);
   if(!this.offer)this.revision++
  }
  if(!(forward||right||this.vx||this.vz))return;
  const a=Math.sin(this.yaw),b=Math.cos(this.yaw);
  const magnitude=Math.max(1,Math.hypot(forward,right));
  const depth=(-b*forward+a*right)/magnitude;
  const slope=this.room==='staircase'?
   Math.abs(depth*(stairEye(this.x,this.z+.32)-stairEye(this.x,this.z-.32)))/.64:0;
  const speed=(down('ShiftLeft','ShiftRight')?2.76:1.63)/(magnitude*(1+1.54*slope));
  const tx=(a*forward+b*right)*speed,tz=(-b*forward+a*right)*speed;
  const step=Math.min(dt,.17),r=1-Math.exp(-step*18);
  // Integrate the exponential analytically to keep a fixed stride at 20
  // and 120 Hz. No vertical head-bob is applied to a stationary camera.
  const oldX=this.x,oldZ=this.z;
  this.travel(tx*step+(this.vx-tx)*r/18,tz*step+(this.vz-tz)*r/18);
  this.vx+=(tx-this.vx)*r;this.vz+=(tz-this.vz)*r;
  // Keep walking into an actual exit to pass the landing. Sideways
  // movement, free look and merely spawning near the door cannot trigger it.
  const gate=forward>0&&!right&&!spin?nearDoor(this):undefined;
  if(gate?.bearing!==undefined&&Math.cos(this.yaw-gate.bearing)>.78&&
   Math.hypot(this.x-oldX,this.z-oldZ)<.28*step){
   this.pressure+=step;
   if(this.pressure>.26&&this.pass(gate,false,this.keys.has('KeyW')?'KeyW':'ArrowUp'))return
  }else this.pressure=0;
  // Pushing against a bench can still move the player a few centimetres
  // sideways. Count progress along the requested direction, not that slide.
  const progress=((this.x-oldX)*tx+(this.z-oldZ)*tz)/((tx*tx+tz*tz||1)*step);
  if((forward||right)&&!spin&&progress<.095){
   this.resistance+=step;
   if(this.resistance>.47&&!gate)this.offer=2.8
  }else{
   this.resistance=0;
   if(progress>.38)this.offer=0
  }
  this.tour?.moved(this);
  const target=eye(this.room,this.x,this.z);
  const dh=(target-this.h)*(1-Math.exp(-step*15));
  this.h+=this.room==='house'?clamp(dh,-1.35*step,1.35*step):dh;
  if(!forward&&!right&&Math.hypot(this.vx,this.vz)<.002&&Math.abs(target-this.h)<.0006){
   this.h=target;this.vx=0;this.vz=0
  }
  this.revision++
 }
}

import {LAST_TICK,SITE,type Run} from '../contracts';
import {stageFloorY} from '../backstage/geom';
import type {Shot} from '../director/camera';
import {clamp} from '../director/math';

// A measured vertical on the audience-left part of the exposed lip. The
// true low end extends inside the guide. Never move the carpenter's mark
// on the opposite jamb or silently use the nominal gap for this reading.
export const plumbStand={x:-1.35,z:-3.48};
export const plumbToe={x:-5.2,y:stageFloorY(-.04),z:-.04};
export const plumbAim={...plumbToe,y:2.65};
export function headroom(r:Run){
 const f=r.at(LAST_TICK),angle=f.jammed?.012*(2-r.estimate.finalFit):0;
 const rise=(SITE.portalWidth+.28)*.5*Math.sin(angle)+plumbToe.x*Math.tan(angle);
 return Math.max(0,f.gapM+rise-plumbToe.y)
}
export function tapeAvailable(r:Run){
 const h=headroom(r);
 return Number.isFinite(h)&&h>=0&&h<8
}
export function tapeOnSide(base:Run,own:Run,compare:boolean){
 return tapeAvailable(own)&&(!compare||tapeAvailable(base))&&Math.max(headroom(own),compare?headroom(base):0)>.2
}

// Place both upper stops and the foot in the free band of the image.
// No eye shift when switching results. Placing the rules in screen space
// is reserved for the graphic, endpoints always use the surveyed points.
export function plumbLens(shot:Shot,height:number,width:number,high:number):void{
 const eye=shot.pos,flat=Math.hypot(plumbToe.x-eye[0],plumbToe.z-eye[2]);
 const pitch=Math.atan2(plumbAim.y-eye[1],flat);
 const rise=(y:number)=>Math.tan(Math.atan2(y-eye[1],flat)-pitch);
 const top=rise(high+plumbToe.y),bottom=rise(plumbToe.y),small=width<=755;
 // Leave exposed metal above the weight, clear of the layer buttons.
 const a=(small&&width<500?Math.max(153,height*.208):height<491?85:Math.max(119,height*.205))/height;
 const b=1-(height<491?86:small?111:128)/height;
 const h=clamp(b-a,.22,.71);
 const f=clamp((top-bottom)/(2*h),.65,1.76);
 shot.fov=2*Math.atan(f)*180/Math.PI;shot.frameHeight=1;
 shot.viewCentre=[.48,(a+b)*.5+(top+bottom)/(4*f)];
 shot.look=[plumbAim.x,plumbAim.y,plumbAim.z]
}

type Side='after'|'base';
type Reading={length:number;held:boolean;from:number;clock:number;fired:boolean};
const reading=():Reading=>({length:0,held:false,from:0,clock:0,fired:false});

// The length of cord is an instrument state, never an input to the fire.
// At rest its brass point is on the stage. Time is local to this drop.
export class Plumb{
 private after=reading();
 private base=reading();
 private side:Side='after';
 private seen={after:false,base:false};
 readonly heights:{after:number;base:number};
 private readonly clearance:{after:number;base:number};
 constructor(own:Run,original:Run,base:boolean,readonly comparison:boolean){
  this.heights={after:headroom(own),base:headroom(original)};
  this.clearance={after:own.at(LAST_TICK).gapM,base:original.at(LAST_TICK).gapM};
  this.side=base&&comparison?'base':'after';this.seen[this.side]=true
 }
 get other(){return this.side==='base'?'after':'base'}
 get maxHeight(){return Math.max(this.heights.after,this.comparison?this.heights.base:0)}
 get height(){return this.heights[this.side]}
 get minimum(){return this.clearance[this.side]}
 get length(){return this[this.side].length}
 get done(){return this.length===this.height}
 get otherDone(){return this.comparison&&this.seen[this.other]&&this[this.other].length===this.heights[this.other]}
 get moving(){return this[this.side].fired}
 get held(){return this[this.side].held}
 get stamp(){return this.side}
 switch(base:boolean){
  this.cancel();this.side=base&&this.comparison?'base':'after';this.seen[this.side]=true
 }
 pull(length:number){
  if(!Number.isFinite(length))return;
  const r=this[this.side];
  if(!r.held){r.held=true;r.from=r.length}
  r.fired=false;r.length=clamp(length,0,this.height)
 }
 cancel(){
  const r=this[this.side];
  if(r.held){r.length=r.from;r.held=false}
 }
 drop(still=false){
  const r=this[this.side];
  r.held=false;r.from=r.length;r.clock=0;
  if(still)r.length=this.height;
  r.fired=!this.done
 }
 advance(dt:number){
  const r=this[this.side];if(!r.fired||!Number.isFinite(dt)||dt<=0)return false;
  r.clock+=dt;
  r.length=Math.min(this.height,r.from+4.905*r.clock*r.clock);
  if(this.done)r.fired=false;
  return true
 }
}

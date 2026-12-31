import {type Shot,serviceCameras} from '../director/camera';
import {clamp} from '../director/math';

// The stock tag pulls down. The mason’s cord rises on a receding plane.
// Neither drag changes the estimate until the operator lets go.
export class TearOff{
 private far=0;
 private dy=0;
 private dx=0;
 private distance:number;
 constructor(readonly x:number,readonly y:number,room:number,private touch:boolean,private depthRatio=0){
  this.distance=this.depthRatio?Math.max(1,room):clamp(room*.53,30,74)
 }
 get tap(){return this.far<=(this.touch?7:4)}
 get pull(){
  if(this.tap)return 0;
  if(!this.depthRatio)return clamp(this.dy/this.distance);
  // Undo the projective divide. Half way up the *screen* isn't half
  // the height of the wall when seen from a scaffold below the ridge.
  const f=clamp(-this.dy/this.distance);
  return f/(f+(1-f)*this.depthRatio)
 }
 get ready(){
  const drift=this.depthRatio?clamp(this.distance*.38,34,100):Math.max(this.distance,Math.abs(this.dy)*.96);
  // Judge the last few CSS pixels in the same space as the player's
  // progress readout. The perspective-corrected wall height stays exact.
  const atRidge=this.depthRatio!==0&&!this.tap&&-this.dy>=this.distance*.955;
  return (atRidge||this.pull===1)&&Math.abs(this.dx)<drift
 }
 move(x:number,y:number){
  if(!Number.isFinite(x+y))return;
  this.dx=x-this.x;this.dy=y-this.y;
  this.far=Math.max(this.far,Math.hypot(this.dx,this.dy))
 }
}

// The rack has a real width as well as a height. The left upright is
// the handle. Frame the gap between the header, paper and bottom edge
// even when only a strip of canvas is available above the paper.
export function dispatchLens(w:number,h:number,left:number,top:number,stack:boolean):Shot{
 const view=serviceCameras.store;
 const width=stack?w:left,bottom=stack?top:h;
 const head=stack?59:h<=575?48:Math.min(89,h*.097);
 const height=Math.max(102,bottom-head);
 const scale=Math.min(width/1.26,height/1.36);
 return {...view,frameHeight:2*scale*Math.tan(view.fov*Math.PI/360)/h,
  viewCentre:[width*.518/w,(head+height*.48)/h]}
}

export function loftLens(w:number,h:number,left:number,top:number,stack:boolean):Shot{
 const width=stack?w:left,bottom=stack?top:h;
 const head=stack?54:h<=490?46:Math.min(89,h*.104);
 // Project the whole stroke onto the exposed strip of canvas. Preserve
 // a finger's width above the top and space for the price tag below.
 const height=Math.max(138,bottom-head);
 const frame=Math.max(92,Math.min((height-84)/.59,width*1.18));
 return {pos:[-.90,16.46,-6.28],look:[0,19.39,-1.17],fov:74,mask:0,roll:0,
  frameHeight:frame/h,viewCentre:[(width*.5+.014*frame)/w,(head+height*.5-15)/h]}
}

import {clamp,ease} from '../director/math';
import {DOOR_HINGE_X,DOOR_HINGE_Z,doorAngleRad} from '../boxpassage/collision';
import type {Lens} from '../director/camera';
import type {XYZ} from '../contracts';
import {BOXCUTS,DOOR_TIME,THRESHOLD} from './path';

// The projection follows the actual brass handle, including its arc.
export function knob(open:number):XYZ{
 const a=doorAngleRad(open),c=Math.cos(a),s=Math.sin(a);
 const x=9.5025-DOOR_HINGE_X,z=4.957-DOOR_HINGE_Z;
 return [DOOR_HINGE_X+c*x+s*z,4.10,DOOR_HINGE_Z-s*x+c*z]
}
export function pull(dx:number,dy:number,height:number){
 const distance=clamp(height*.23,72,179);
 const amount=clamp(Math.max(dy,-dx)/distance);
 return {t:THRESHOLD+DOOR_TIME*.72*amount,commit:amount>=.56}
}

// Keep the walk on its clear path. Ease attention back to the handle
// before reaching it, and to the falling crystal above the stalls.
export class Glance{
 private x=0;
 private y=0;
 private ox=0;
 private oy=0;
 start(){this.ox=this.x;this.oy=this.y}
 reset(){this.x=this.y=this.ox=this.oy=0}
 move(dx:number,dy:number,width:number,height:number){
  this.x=clamp(this.ox-dx*2.45/width,-1.10,1.10);
  this.y=clamp(this.oy-dy*1.81/height,-.56,.63)
 }
 apply(lens:Lens,t:number){
  const weight=1-ease(5.99,7.69,t)+ease(9.15,10.93,t)*(1-ease(BOXCUTS[3],BOXCUTS[4],t));
  lens.yaw=weight*this.x;
  lens.pitch=weight*this.y
 }
}

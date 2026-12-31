import * as T from 'three';
import {variation} from '../street/kit';
import {clamp,ease,lerp} from './math';
import {frameTime,roofs,type Cover} from './roofMotion';

// Each half frame is drawn in local coordinates, measured from its wall seat
// towards the ridge. The surviving heel and the loose section share a matrix
// right up to the failure of their joint. No state from the previous frame.
export const tie=14.32;
const g=9.81;
export type FrameJoint={
 cover:Cover;side:number;z:number;ordinal:number;delay:number;fixed:boolean;
 step:number;cut:number;height:number;rise:number;seed:number;lean:number;
 split:number;stop:number;speed:number;pitch:number;yaw:number;
 roll:number;cx:number;cy:number;vx:number;vy:number;x0:number;y0:number;
 hit:number;bed:number;bias:number;
};

export function frameJoint(cover:Cover,side:number,ordinal:number):FrameJoint{
 const {start,span,rise,masonry}=roofs[cover],height=masonry+.125;
 const z=start-.54-(span-1.08)*ordinal/8;
 const delay=frameTime(z,cover,side);
 const seed=variation(113*z+side),lean=variation(771*z-side);
 const a=variation(151*z+61*side),b=variation(227*z-32*side);
 const step=1+Math.floor(3.72*a),cut=tie*step/5;
 const split=.33+.26*seed,speed=1.23+.37*b,pitch=.5*speed*split*split;
 const stop=.33+1.14*lean;
 const fixed=ordinal===0||ordinal===8;
 const cx=(tie+cut)*.5,cy=rise*(.21+.22*step/5);
 const x0=cx*Math.cos(pitch)+cy*Math.sin(pitch);
 const y0=cy*Math.cos(pitch)-cx*Math.sin(pitch);
 const vx=y0*speed*split,vy=-x0*speed*split;
 // As it rolls down, the crown tips away from the nearest masonry end.
 const roll=(ordinal<3?1:ordinal>5?-1:a>.45?1:-1)*side*(1.13+.39*b);
 const j:FrameJoint={cover,side,z,ordinal,delay,fixed,step,cut,height,rise,seed,lean,
  split,stop,speed,pitch,yaw:(b-.5)*(ordinal===1||ordinal===7?.43:.77),roll,cx,cy,vx,vy,x0,y0,hit:0,bed:1.26+.44*seed,bias:(a-.5)*.42};
 // First contact of the rotating rigid hull. Compute once per truss.
 let lo=0,hi=3;
 for(let k=0;k<26;k++){
  const u=.5*(lo+hi);
  const angle=freeAngle(j,u),tilt=freeRoll(j,u);
  if(height+y0+vy*u-.5*g*u*u-j.bed>support(j,angle,tilt))lo=u;else hi=u
 }
 j.hit=(lo+hi)*.5;
 return j
}

function freeAngle(j:FrameJoint,u:number){return j.pitch+j.split*j.speed*u}
function freeRoll(j:FrameJoint,u:number){return j.roll*.62*u}
// World height of the lower of the two tie ends about the moving centre.
// Roll stays inside ±90°, so the inclined chord cannot precede the tie.
function support(j:FrameJoint,pitch:number,roll:number){
 return Math.abs(Math.sin(pitch))*(tie-j.cut)*.5+j.cy*Math.cos(pitch)*Math.cos(roll)
}
export function framePose(j:FrameJoint,t:number,inner:boolean,out:T.Matrix4,strain=0){
 const {height,z,side,fixed,delay,stop,speed,split,seed}=j;
 const d=fixed?0:Math.max(0,t-delay);
 const end=Math.sqrt(2*stop/speed),age=Math.max(0,d-end);
 let pitch=.5*speed*Math.min(d,end)**2-.084*Math.sin(age*9.1)*Math.exp(-3*age)*(1-ease(1,1.61,age));
 if(!fixed&&d<split)pitch+=.0155*strain*(1-ease(0,split,d));
 let roll=0,yaw=0;
 let x=side*tie,y=height,w=z,px=0,py=0;
 if(inner&&d>split){
  const u=Math.min(j.hit,d-split),after=Math.max(0,d-split-j.hit);
  const settling=ease(0,.59+.17*j.lean+.069*(4-j.step),after);
  const bump=after>=.86?0:Math.sin(13.2*after)*Math.exp(-after*4.56)*(1-ease(.59,.86,after));
  pitch=lerp(freeAngle(j,u),j.bias,settling)+.074*bump;
  roll=lerp(freeRoll(j,u),j.roll,settling)-.12*bump;
  yaw=j.yaw*(u+.17*settling);
  x-=side*(j.x0+j.vx*u+.24*settling);
  w+=side*(seed-.5)*.54*u;
  y=after>0?j.bed+support(j,pitch,roll)+.48*Math.abs(bump):height+j.y0+j.vy*u-.5*g*u*u;
  px=j.cx;py=j.cy
 }
 const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 const ca=Math.cos(yaw),sa=Math.sin(yaw);
 const ax=-side*cp*ca,ay=-sp,az=side*cp*sa;
 const bx=-side*(sp*cr*ca+sr*sa),by=cp*cr,bz=side*(sp*cr*sa-sr*ca);
 const cx=ay*bz-az*by,cy=az*bx-ax*bz,cz=ax*by-ay*bx;
 return out.set(ax,bx,cx,x-ax*px-bx*py,ay,by,cy,y-ay*px-by*py,az,bz,cz,w-az*px-bz*py,0,0,0,1)
}
export function tearStrength(j:FrameJoint,t:number){
 return j.fixed?0:ease(j.delay+j.split,j.delay+j.split+.27,t)
}

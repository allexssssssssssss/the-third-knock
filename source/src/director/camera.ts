import { PerspectiveCamera,Vector3 } from 'three';
import {dropAt,fallTime} from './score';
import {SITE,type XYZ} from '../contracts';
import {face as chalkFace,level as chalkLevel,tack as chalkTack} from '../chalkStrike/motion';
import type {HouseView} from '../contracts';
import {ease,lerp,pulse,ramp,clamp} from './math';

export type Shot={pos:XYZ;look:XYZ;fov:number;roll:number;mask:number;section?:boolean;viewCentre?:[number,number];frameHeight?:number;shortPortraitFov?:number;exterior?:boolean;atEntrance?:boolean};
const shot=(pos:XYZ,look:XYZ,fov=55,roll=0,mask=0):Shot=>({pos,look,fov,roll,mask});
function mix3(a:XYZ,b:XYZ,t:number):XYZ{return [lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]}
function blend(a:Shot,b:Shot,w:number):Shot{return shot(mix3(a.pos,b.pos,w),mix3(a.look,b.look,w),lerp(a.fov,b.fov,w),lerp(a.roll,b.roll,w),lerp(a.mask,b.mask,w))}
export const rail=shot(SITE.boxEye,SITE.notch,49);
// Match the 1821 workman's fingertip with the same scar under a new hand.
// Follow the eye after the phone has lowered out of the way.
export function returnToRail(t:number){
 const k=ease(1.28,3.19,t);
 return blend({...rail,fov:51},shot([7.521,4.362,5.541],[7.198,4.055,5.312],42,.019),k)
}
export const seats=shot([.1,1.07,15.5],[0,5.4,1.5],64);
export const balcony=shot([0,10.54,19.08],[0,4.88,4.1],72);
export const hero=balcony;
export const joint=shot([5.834,4.41,1.84],[7.05,4.6,.68],43,-.04);
export const jointDetail=shot([5.834,4.41,1.84],[6.45,4.59,.68],49);
export const guide=shot([4.88,2.05,4.79],[5.91,2.69,.33],66);
export const wings=shot([4.13,1.85,-1.05],[-.8,3.6,6.5],76);
export const ceiling=shot([1.45,16.85,10],[0,1,3.2],72,-.21);
export const mirror=shot([-5.55,5.54,7.85],[7,5.82,6.3],58);
export const orchestra=shot([0,1.04,3.16],[1.15,4.99,11.2],68);
// The opera house and its ruin are seen from the pit. The surviving boxes
// are photographed facing the damaged barrier to show both zones together.
export const plates={
 reopening:shot([0,1.52,2.39],[0,6.34,10.87],74),
 loss:shot([0,1.04,3.03],[0,3.06,10.3],68),
 partial:shot([0,4.41,18.9],[0,6.63,4.3],72)
};
export const yardShots={
 marks:shot([-5.78,.73,15.83],[-3.16,.19,12.31],56),
 plan:shot([7.37,5.98,17.91],[-.39,-.36,8.05],65),
 rail:shot([7.77,4.53,5.67],[7.12,4.015,5.25],53)
};
export const serviceCameras={
 store:shot([-5.55,1.58,-2.52],[-7.46,1.14,-2.025],67),
 water:shot([4.59,2.55,-2.75],[7.82,.94,-1.96],42),
 attic:shot([-1.82,16.96,-8.36],[0,18.32,-.35],51)
};
export const angles:Record<HouseView,Shot>={
 house:hero,guide,stage:wings,box:shot([6.72,4.7,6.84],[6.57,3.65,2.58],62),
 bird:ceiling,doors:shot([0,2,2.4],[0,.47,13.3],45),...serviceCameras
};
/** A falling chandelier must read against a fixed auditorium. Framing
 * opens out behind the first rows. The last move looks under the crystal. */
export function calamity(t:number):Shot{
 const u=fallTime(t),drop=dropAt(t),settle=ease(1.68,2.8,u);
 const track=ease(.22,1.86,u),brace=ease(1.27,2.06,u);
 const x=lerp(-2.48,-.22,ease(.05,2.18,u));
 const y=lerp(3.06,1.16,track)-.82*settle;
 const z=lerp(18.12,15.52,track)-1.39*settle;
 // Let the first break play in the upper half. Catch the free end of
 // the chains before following the brass through the smoke.
 const follow=drop*(.566+.434*ease(1.05,1.598,u));
 const target=lerp(10.28,2.27,follow)+.54*pulse(.06,.63,.91,1.54,u)-1.46*settle;
 return shot([x,y,z],[.06,target,10.3],64+6*track+7*brace-19*settle,-.065*(1-track)+.035*Math.sin(track*Math.PI)-.027*pulse(.43,.61,.65,.96,u)+.019*pulse(.82,1,1.16,1.51,u))
}
export const timberCutMask=(t:number)=>t<29.82?ease(29.61,29.82,t):1-ease(29.82,30.24,t);
export function storyCamera(t:number,stable=false,aspect=Infinity):Shot{
 let s:Shot=seats;
 // Match cuts avoid crossing solid cornices and the back of the boxes.
 if(t<4.8){
  s=calamity(t)
 }else if(t<5.06){
  const k=ease(4.8,5.06,t);
  s=blend(calamity(0),shot([-.74,3.5,16.58],[6.94,4.1,5.31],63,.12),k);
  s.mask=ease(4.991,5.06,t)
 }else if(t<10.45){
  const reach=ease(5.1,5.76,t);
  const focus=shot([7.513,4.367,5.505],[7.204,4.045,5.325-.042*ease(5.6,8.34,t)],42-5*ease(5.37,7.9,t),.048);
  s=blend(shot([7.77,4.7,5.96],[7.22,4.02,5.36],58,.42),focus,reach);
  s.mask=1-ease(5.06,5.22,t);
  if(t>8.1)s=blend(s,shot([7.65,4.54,5.98],[6.3,3.47,3.75],61),ease(8.1,10.45,t));
 }else if(t<18.45){
  const string=shot([5.665,1.046,.782],[5.87,.61,.23],61);
  // Start the move on the jamb that will take the chalk line, below the open roof.
  s=blend(shot([2.4,1.72,3.71],[5.49,.97,.18],57),string,ease(10.45,14,t));
  if(t>15.8)s=blend(s,shot([5.23,1.7,2.32],[5.84,.78,0],53),ease(15.8,18.45,t));
  // The nail and the far tack must fit at the same time as the hand.
  // Read the unpanned camera, so looking around never fights this move.
  if(aspect>0&&aspect<1.6){
    framing.set(s,aspect*1000,1000);
    const excess=framing.project([chalkFace,chalkLevel,chalkTack]).x-.925;
    if(excess>0)s.viewCentre=[.5-Math.min(.37,excess)*ease(10.45,14,t),.5]
  }
 }else if(t<29.82){
  s=blend(shot([7.88,4.76,6.03],[7.2,4.03,5.31],62),rail,ease(18.46,22,t));
  // Follow the finger across the foot of the box before cutting to the rising frame.
  if(t>24)s=blend(s,shot([7.95,4.88,5.72],[3.75,1.44,3.45],60),ease(24,29.82,t));
  s.mask=timberCutMask(t)
 }else if(t<39.85){
  s=blend(shot([-.73,12.14,18.38],[0,3.22,5.1],81),balcony,ease(29.82,37.68,t));
  s.mask=timberCutMask(t)+pulse(38.15,38.42,38.46,38.83,t)
 }else if(t<41.17){
  s=balcony
 }else if(t<43.8){
  s=blend(shot([-3.49,4.9,6.21],[-7.58,4.31,5.32],41),shot([-5.06,4.74,5.74],[-7.48,4.42,5.21],36),ease(41.17,43.8,t))
 }else if(t<45.98){
  s=blend(seats,shot([.05,1.62,13.98],[.76,3.6,1],56),ease(43.8,46.48,t))
 }else if(t<47.35){
  // Follow her hand from the auditorium to the reverse shot in the wings.
  s=blend(shot([1.26,1.28,-.32],[2.77,1.31,-3.45],33),shot([1.49,1.42,-.51],[2.92,1.39,-3.45],31),ease(45.78,47.55,t))
 }else if(t<50){
  s=blend(shot([-.7,1.37,5.89],[2.11,1.62,-3.12],45),shot([-.34,1.45,4.7],[2.38,1.65,-3.43],44),ease(47.35,50,t))
 }else if(t<53.2){
  s=blend(rail,shot([7.82,4.57,5.6],[7.18,4.12,5.29],42),ease(50,53.34,t))
 }else if(t<55){
  // The lens holds the nick as the glove moves. The theatre stays visible
  // behind the thread, ahead of the same view in the repaired box.
  s=shot([7.579,4.265,5.43],[7.214,4.077,5.32],33.5)
 }else if(t<62.7){
  s=blend(shot([5.1,1.44,2.54],[6.11,.66,.05],54),shot([4.55,1.28,3.82],[5.77,1.13,0],55),ease(55,61,t));
  // Raise the shared grip clear of the subtitle without moving either hand.
  s.viewCentre=[.5,.44];s.shortPortraitFov=5
 }else if(t<75.1){
  s=blend(shot([7.89,4.79,6.04],[6.56,4.14,4.94],59),rail,ease(62.8,68.4,t));
  if(t>70)s=blend(s,shot([7.89,4.77,6.26],[.4,7.24,9.1],71),ease(70,75.1,t))
 }else if(t<85.8){
  // The same place in the house is revisited during the fire and at the workbench.
  s=blend(balcony,shot([.14,10.68,18.26],[0,10.48,8.3],60),ease(79.4,85.77,t));
  s.mask=ease(85.54,85.8,t)
 }else if(t<93.2){
  s=blend(shot([1.52,16.58,10.12],[0,7.96,8.93],65,-.08),ceiling,ease(85.8,91.6,t));
  s.mask=1-ease(85.8,86.01,t)
 }else if(t<105.55){
  if(t<94.76){
   s=blend(ceiling,shot([1.57,16.95,9.56],[0,.3,1.15],57,.035),ease(93.2,94.74,t));
   s.mask=ease(94.55,94.76,t)
  }else{
   s=shot([-45,8.7,-.42],[0,8.7,-.42],37,0,1-ease(94.76,95,t)+ease(105.31,105.55,t));
   s.section=true
  }
 }else if(t<108){
  // The working stage after the public's last visit. Return to the same
  // edge of the orchestra that Lanet would reach in the smoke.
  s=blend(shot([2.38,1.86,4.49],[.19,3.04,-4.08],67),shot([1.95,1.74,3.93],[-.08,3.02,-4.3],65),ease(105.55,106.9,t));
  s.mask=1-ease(105.55,105.7,t)
 }else if(t<114){
  s=blend(shot([0,2.12,3.2],[5.46,4.66,5.36],67),orchestra,ease(108,113.8,t))
 }else if(t<126.7){
  s=blend(balcony,shot([.02,10.54,18.85],[0,2.39,7.27],67),ease(123.25,125.85,t))
 }else if(t<133.8){
  s=blend(shot([-.41,1.13,3.04],[.12,1.42,10.33],67),shot([0,1.23,3.12],[-1.72,13.94,13.09],83,.065),ease(126.85,130,t))
 }else if(t<136.53){
  const first=shot([1.27,7.54,7.83],[-4.46,10.33,16.95],64,-.012);
  const lower=shot([.87,7.41,8.27],[-3.45,7.77,16.1],64);
  s=blend(first,lower,stable?0:ease(134.57,136.53,t))
 }else if(t<148.6){
  const breach=shot([.14,1.51,3.27],[-1.66,13.61,13.4],81,.038);
  // Same floor as the prologue. Lower the horizon enough to hold the
  // bent fitting, gallery line and open roof together before turning.
  const aftermath=shot([-.46,.695,3.33],[-.46,3.86,11.57],79,.008);
  s=blend(breach,aftermath,ease(136.53,140,t));
  if(t>145)s=blend(s,shot([.07,1.14,3.27],[6.42,4.14,5.4],52),ease(145.85,148.69,t))
 }else{
  s=blend(shot([7.86,4.8,6.22],[7.18,4.16,5.2],65),rail,.79*ease(148.6,149.97,t)+.21*ease(149.07,153.4,t));
  if(t>155.1)s=blend(s,shot([7.42,4.449,5.39],SITE.notch,39),ease(155.1,157.7,t));
  if(t>157.7)s=blend(s,shot([7.89,4.68,5.84],[5.65,3.82,3.33],66),ease(157.7,166,t))
 }
 if(stable)s={...s,roll:0};
 const shake=stable?0:.047*pulse(123.7,126,135,139,t);
 if(shake)s={...s,look:[s.look[0]+shake*Math.sin(t*42),s.look[1]+shake*Math.sin(t*62),s.look[2]]};
 return s
}
export class Lens{
 camera=new PerspectiveCamera(52,1,.028,85);
 yaw=0;pitch=0;zoom=1;
 reset(){this.yaw=0;this.pitch=0;this.zoom=1}
 pan(dx:number,dy:number){this.yaw=clamp(this.yaw-dx*2.9,-2.74,2.74);this.pitch=clamp(this.pitch+dy*2.15,-1.09,1.09)}
 set(s:Shot,w:number,h:number){
  const c=this.camera;c.aspect=w/h;c.position.set(...s.pos);
  // In a short portrait the header and the subtitle share the same narrow
  // column as the grip. Ease out just there, without a resize discontinuity.
  const margin=(s.shortPortraitFov??0)*(1-ease(.62,.87,c.aspect))*(1-ease(640,760,h));
  c.fov=clamp((s.fov+margin+(1-clamp(c.aspect/.98))*41)/this.zoom,29,91);
  if(s.frameHeight)c.fov=2*Math.atan(Math.tan(s.fov*Math.PI/360)/s.frameHeight)*180/Math.PI;
  if(s.section){
   c.position.x=-Math.max(55.7,26.2/c.aspect/Math.tan(37*Math.PI/360));
   c.fov=37;c.far=-c.position.x+58;c.near=1;
  }else if(s.exterior){
   c.far=238;c.near=s.atEntrance?Math.min(.116,.23/Math.hypot(1,Math.tan(c.fov*Math.PI/360)*Math.hypot(c.aspect,1))):.116
  }
  else{c.far=85;c.near=.028}
  c.up.set(0,1,0);c.lookAt(...s.look);c.rotateZ(s.roll);c.rotateY(this.yaw);c.rotateX(this.pitch);
  if(s.viewCentre)c.setViewOffset(w,h,(.5-s.viewCentre[0])*w,(.5-s.viewCentre[1])*h,w,h);
  else c.clearViewOffset();
  c.updateProjectionMatrix();c.updateMatrixWorld(true)
 }
 project(point:XYZ){
  const v=new Vector3(...point).project(this.camera);
  return {x:(v.x+1)/2,y:(1-v.y)/2,on:v.z<=1&&v.z>=-1&&Math.abs(v.x)<=1&&Math.abs(v.y)<=1}
 }
}
const framing=new Lens();

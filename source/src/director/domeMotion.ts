import * as T from 'three';
import {SITE} from '../contracts';
import {debrisSupportHeight,GRAVITY_MPS2 as g} from '../kinetics';
import {frameTime,roofs} from './roofMotion';
import {clamp,ease} from './math';
import {variation} from '../street/kit';

// A separate interior set. Match the painted dome, and use only the
// longitudinal fraction to register a bay against the exterior roof.
export const count=24,rx=8.6,rz=10.2,cz=SITE.rosette[2];
const tau=Math.PI*2;
export const domeAngle=(i:number)=>tau*(i%count)/count;
export function domePoint(a:number,r:number){
 const u=.24+.76*r;
 return new T.Vector3(rx*u*Math.cos(a),16.38+2.1*Math.sqrt(Math.max(0,1-r*r)),cz+rz*u*Math.sin(a))
}
export function ribTime(a:number){
 const r=roofs.hall;
 return frameTime(r.start-r.span*(.5-.398*Math.sin(a)),'hall',Math.cos(a)<0?-1:1)
}
const unit=new T.Vector3(1,1,1),up=new T.Vector3(0,1,0);
const tangent=(a:number)=>new T.Vector3(-rx*Math.sin(a),0,rz*Math.cos(a)).normalize();

/** Plate fracture: ride a moment about the outer key, inherit its tangential
 * speed, then solve for the first corner touching the raked debris bed.
 * An outer fragment may remain keyed to the cornice. The caster never runs
 * the model clock, so two sides, stops and reverse seeks sample identically. */
export class Leaf{
 readonly delay:number;
 readonly hit:number;
 readonly seat:boolean;
 readonly pivot:T.Vector3;
 readonly origin:T.Vector3;
 readonly impact=new T.Vector3();
 readonly matrix=new T.Matrix4();
 private axis:T.Vector3;
 private radial:T.Vector3;
 private span:number;
 private speed:number;
 private accel:number;
 private rotation:number;
 private slide:T.Vector3;
 private restSpan:number;
 private turn:number;
 private q=new T.Quaternion();
 private bank=new T.Quaternion();
 private final=new T.Quaternion();
 private p=new T.Vector3();
 private launch=new T.Vector3();
 private v=new T.Vector3();
 private bed:number;
 private support=new T.Vector3();
 private grain:number;
 private hull:T.Vector3[];
 constructor(i:number,band:number,anchor:T.Vector3,centre:T.Vector3,vertices:T.Vector3[]){
  const a=domeAngle(i+.5),seed=variation(i*84+band*5.13+11),other=variation(i*31.9+band*141.1+831);
  this.radial=new T.Vector3(Math.cos(a),0,Math.sin(a));
  this.grain=variation(81.46*i+band*17.12+3.32);
  const twist=this.grain-.5;
  // The last fastenings are not all radial. Diagonal fractures give the
  // two sides of a bay different angular momenta at release.
  this.axis=tangent(a).addScaledVector(this.radial,.96*twist).normalize();
  this.pivot=anchor;this.origin=centre;
  this.hull=vertices.map(v=>v.clone().sub(centre));
  this.seat=band===2;
  const b=ribTime(a);
  this.delay=band===0?.08+.49*b+.16*seed:band===1?.38+.81*b+.23*seed:.79+b+.28*seed;
  this.accel=.86*g/Math.max(.74,anchor.distanceTo(centre));
  this.rotation=.115+seed*1.31;
  this.span=this.seat?Math.sqrt(2*this.rotation/this.accel):.19+.124*other;
  this.speed=this.accel*this.span;
  this.turn=(other-.5)*2.58;
  this.restSpan=.36+.26*other;
  this.slide=tangent(a).multiplyScalar(1.57*twist).addScaledVector(this.radial,(seed-.63)*1.14);
  this.q.setFromAxisAngle(this.axis,.5*this.speed*this.span);
  this.launch.copy(centre).sub(anchor).applyQuaternion(this.q);
  this.v.crossVectors(this.axis,this.launch).multiplyScalar(this.speed);
  this.launch.add(anchor);
  // No artificial sideways thrust in free flight. At the floor, one
  // broken bench carries the next course of laths. Some paintings finish
  // face up. Others bury their gilding under the charred backing.
  this.bed=.118+.074*this.grain+(band===1?.118:0);
  const bank=new T.Quaternion().setFromAxisAngle(this.radial,.37*(seed-.5));
  const exposed=seed>.32||i===12;
  const steep=(i===9&&band===0)||(i===15&&band===1)||(i===1&&band===1);
  const reach=new T.Vector3().subVectors(this.pivot,this.origin);
  const slope=Math.atan2(-reach.y,this.radial.dot(reach));
  const pitch=(exposed?Math.PI:0)+slope+(other-.5)*.34+(steep?.56:0);
  this.final.setFromAxisAngle(tangent(a),pitch).multiply(bank);
  this.final.premultiply(new T.Quaternion().setFromAxisAngle(up,this.turn));
  let lo=0,hi=3;
  if(!this.seat){
   for(let k=0;k<23;k++){
    const t=(lo+hi)/2;
    this.flying(t);
    if(this.p.y>this.low())lo=t;else hi=t
   }
  }
  const free=.5*(lo+hi);
  this.hit=this.seat?Infinity:this.delay+this.span+free;
  this.flying(free);this.impact.copy(this.p)
 }
 private flying(u:number){
  this.q.setFromAxisAngle(this.axis,this.speed*(.5*this.span+u));
  this.p.copy(this.launch).addScaledVector(this.v,u);
  this.p.y-=.5*g*u*u
 }
 private low(){
  let height=-Infinity;
  for(const local of this.hull){
   const v=this.support.copy(local).applyQuaternion(this.q);
   const floor=debrisSupportHeight(this.p.x+v.x,this.p.z+v.z,'roof');
   height=Math.max(height,floor-v.y)
  }
  return height+this.bed
 }
 at(time:number){
  if(time<=this.delay)return this.matrix.identity();
  const d=time-this.delay,u=d-this.span;
  if(u<=0||this.seat){
   const age=Math.max(0,u),h=Math.min(d,this.span);
   const recoil=age>=1?0:.091*Math.sin(age*12.8)*Math.exp(-3.7*age)*(1-ease(.68,1,age));
   this.q.setFromAxisAngle(this.axis,.5*this.accel*h*h-recoil);
   this.p.copy(this.origin).sub(this.pivot).applyQuaternion(this.q).add(this.pivot)
  }else{
   const age=time-this.hit;
   this.flying(Math.min(this.hit-this.delay-this.span,u));
   if(age>=0){
    const rest=ease(0,this.restSpan,age);
    const bounce=age>=.73?0:Math.sin(age*15.2)*Math.exp(-age*5.12)*(1-ease(.49,.73,age));
    this.q.slerp(this.final,rest);
    this.q.premultiply(this.bank.setFromAxisAngle(this.axis,.071*bounce));
    this.p.addScaledVector(this.slide,rest);
    this.p.y=this.low()+.22*Math.abs(bounce);
   }
  }
  this.p.sub(this.bankPoint.copy(this.origin).applyQuaternion(this.q));
  return this.matrix.compose(this.p,this.q,unit)
 }
 private bankPoint=new T.Vector3();
}

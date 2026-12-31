import * as T from 'three';
import {GRAVITY_MPS2 as gravity} from '../kinetics';
import {clamp,ease} from './math';

export const daybreakDuration=4.6;
export type Side=-1|1;
export type Bearing={
 side:Side;rod:T.Vector3;stay:T.Vector3;shoe:T.Vector3;pitch:number;level:number;
};

/** The fly loft in the cutaway has already gone. Measure the actual first
 * crossbeam and the surviving hemp ends in the auditorium model. */
export function bearing(theatre:T.Group,side:Side):Bearing{
 const grid=theatre.getObjectByName('stage_fly_grid'),deck=theatre.getObjectByName('stage_floor');
 if(!grid||!deck)throw Error('Daybreak requires the auditorium fly grid and raked deck');
 grid.updateWorldMatrix(true,false);deck.updateWorldMatrix(true,false);
 const x=side*3.1,ray=new T.Raycaster();
 const contact=(obj:T.Object3D,z:number,up:boolean)=>{
  ray.set(new T.Vector3(x,up?11.5:2,z),new T.Vector3(0,up?1:-1,0));
  const h=ray.intersectObject(obj,false)[0];
  if(!h)throw Error('Missing daybreak bearing on '+obj.name);
  return h.point
 };
 const rod=contact(grid,-1.50,true),stay=contact(grid,-3.02,true);
 // A 23 cm forward offset below the head of the stay leaves the heel
 // clear of the surviving velvet slat and broken ornament upstage.
 const shoe=new T.Vector3(rod.x,stay.y-.52,rod.z+.23);
 const a=contact(deck,-1,false),b=contact(deck,-2,false);
 return {side,rod,stay,shoe,pitch:Math.atan(b.y-a.y),level:2*a.y-b.y}
}

const zAxis=new T.Vector3(0,0,1),xAxis=new T.Vector3(1,0,0);
const massHeight=.157;

/** One span with a failing central scarf and two staggered outer pins.
 * The shoe is the lower outer corner. Both toes touch the actual rake,
 * first the broken inner end, then the other end after an inelastic pivot.
 * This is a staged mechanism, not a second loss in the fire simulation. */
export class BridgeHalf{
 readonly length:number;
 readonly joint:number;
 readonly release:number;
 readonly hit:number;
 readonly slap:number;
 readonly stop:number;
 readonly impact=new T.Vector3();
 readonly heel=new T.Vector3();
 readonly matrix=new T.Matrix4();
 readonly centre=new T.Vector3();
 readonly velocity=new T.Vector3();
 private readonly tip:T.Vector3;
 private readonly mass:T.Vector3;
 private readonly deck=new T.Quaternion();
 private readonly q=new T.Quaternion();
 private readonly rotated=new T.Vector3();
 private readonly p=new T.Vector3();
 private readonly launch=new T.Vector3();
 private readonly acceleration:number;
 private readonly spin:number;
 private readonly roll:number;
 private readonly returning:number;
 private readonly restore:number;
 private readonly rebound:number;
 private readonly hitAngle:number;
 constructor(readonly support:Bearing){
  const {side,shoe,pitch}=support;
  const length=this.length=Math.abs(shoe.x),half=length*.5;
  this.mass=new T.Vector3(-side*half,massHeight,0);
  this.tip=new T.Vector3(-side*length,0,0);
  this.deck.setFromAxisAngle(xAxis,pitch);
  this.joint=side<0?.98:1.164;
  const duration=side<0?.144:.113;
  this.release=this.joint+duration;
  // Uniform charred rail with a small eccentric load above its heel.
  const i0=length*length/12+.062,inertia=i0+half*half+massHeight*massHeight;
  this.acceleration=gravity*half*Math.cos(pitch)/inertia;
  this.spin=duration*this.acceleration;
  this.roll=this.sag(this.joint)+.5*this.spin*duration;
  this.turn(this.roll);
  this.launch.copy(this.mass).applyQuaternion(this.q).add(shoe);
  this.velocity.crossVectors(zAxis,this.mass).applyQuaternion(this.q).multiplyScalar(side*this.spin);
  let lo=0,hi=2;
  for(let i=0;i<38;i++){
   const t=(lo+hi)/2;
   this.fly(t);
   const end=this.rotated.copy(this.tip).applyQuaternion(this.q).add(this.p);
   if(this.height(end)>0)lo=t;else hi=t
  }
  this.hit=this.release+hi;
  this.fly(hi);this.impact.copy(this.tip).applyQuaternion(this.q).add(this.p);
  this.hitAngle=this.roll+this.spin*hi;
  // Project angular momentum about the first contact, losing energy
  // to the crushed joint. Its lower edge stays planted during the roll.
  const tangent=this.rotated.copy(this.mass).sub(this.tip);
  tangent.crossVectors(zAxis,tangent).applyQuaternion(this.q).multiplyScalar(side);
  const landing=this.p.copy(this.velocity);landing.y-=gravity*hi;
  this.returning=Math.max(0,-.51*(tangent.dot(landing)+i0*this.spin)/inertia);
  this.restore=this.acceleration*Math.cos(.65*this.hitAngle);
  const incoming=Math.sqrt(this.returning**2+2*this.restore*this.hitAngle);
  this.slap=this.hit+(incoming-this.returning)/this.restore;
  this.rebound=.078*incoming;
  this.stop=this.slap+2*this.rebound/this.acceleration;
  this.heel.copy(this.impact).sub(this.rotated.copy(this.tip).applyQuaternion(this.deck));
  this.at(0)
 }
 height(point:T.Vector3){
  return point.y+point.z*Math.tan(this.support.pitch)-this.support.level
 }
 private sag(t:number){return .141*ease(.16,.98,t)}
 private turn(theta:number){
  this.q.setFromAxisAngle(zAxis,theta*this.support.side).premultiply(this.deck)
 }
 private fly(dt:number){
  this.turn(this.roll+this.spin*dt);
  this.centre.copy(this.launch).addScaledVector(this.velocity,dt);
  this.centre.y-=.5*gravity*dt*dt;
  this.p.copy(this.centre).sub(this.rotated.copy(this.mass).applyQuaternion(this.q))
 }
 at(seconds:number){
  const t=clamp(seconds,0,this.stop);
  if(t<=this.release){
   const s=Math.max(t-this.joint,0);
   this.turn(this.sag(t)+.5*this.acceleration*s*s);
   this.p.copy(this.support.shoe)
  }else if(t<this.hit)this.fly(t-this.release);
  else{
   const dt=t-this.hit,b=t-this.slap;
   const angle=t>=this.stop?0:b>=0?b*(this.rebound-.5*this.acceleration*b):
    this.hitAngle-dt*(this.returning+.5*this.restore*dt);
   this.turn(Math.max(0,angle));
   this.p.copy(this.impact).sub(this.rotated.copy(this.tip).applyQuaternion(this.q))
  }
  this.centre.copy(this.mass).applyQuaternion(this.q).add(this.p);
  return this.matrix.makeRotationFromQuaternion(this.q).setPosition(this.p)
 }
}

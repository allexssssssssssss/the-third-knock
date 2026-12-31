import * as T from 'three';
import {debrisSupportHeight,GRAVITY_MPS2 as g} from '../kinetics';
import {variation} from '../street/kit';
import {clamp,ease} from './math';
import {Leaf} from './domeMotion';

const up=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1);
const ground=(p:T.Vector3)=>debrisSupportHeight(p.x,p.z,'roof');

/** Friable sections let go at the first edge impact. Each key starts at
 * the exact parent transform, breaks along the plaster grid, and finds
 * the downstage rake under its own corners. The slide is dissipative.
 * Dust carries away material from thin edges. No inter-key solver. */
export class PlasterBreak{
 private pivot=new T.Vector3();
 private start=new T.Vector3();
 private rest=new T.Vector3();
 private from=new T.Quaternion();
 private to=new T.Quaternion();
 private q=new T.Quaternion();
 private size=new T.Vector3();
 private center=new T.Vector3();
 private delta=new T.Vector3();
 private out=new T.Matrix4();
 private duration:number;
 private drop:number;
 private strength:number;
 private survive:number;
 constructor(readonly leaf:Leaf,ix:number,points:T.Vector3[]){
  const u=variation(ix*83+91),v=variation(ix*143.3+51),w=variation(ix*42.62+381);
  this.survive=.49+.48*w;
  for(const p of points)this.pivot.addScaledVector(p,1/points.length);
  const impact=leaf.at(leaf.hit);
  this.from.setFromRotationMatrix(impact);
  this.start.copy(this.pivot).applyMatrix4(impact);
  const n=new T.Vector3().subVectors(points[1],points[0])
   .cross(new T.Vector3().subVectors(points[2],points[0])).normalize();
  const axis=new T.Vector3((w-.5)*.53,v>.28?1:-1,(v-.41)*.47).normalize();
  this.to.setFromUnitVectors(n,axis).premultiply(this.q.setFromAxisAngle(up,6.283*u));
  this.rest.copy(this.start);
  // The fragments fan out between the timber members instead of
  // forming an intact second ceiling at floor level.
  this.rest.x=clamp(this.rest.x+(u-.5)*2.37,-6.92,6.92);
  this.rest.z=clamp(this.rest.z+(v-.52)*1.96,1.47,18.9);
  let seat=-Infinity;
  for(const p of points){
   const dp=this.delta.copy(p).sub(this.pivot).applyQuaternion(this.to).multiplyScalar(this.survive);
   const y=dp.y;
   seat=Math.max(seat,ground(dp.add(this.rest))-y)
  }
  this.rest.y=seat+.127+.09*w;
  this.drop=Math.max(.074,Math.sqrt(2*Math.max(0,this.start.y-this.rest.y)/g));
  this.duration=this.drop+.26+.29*v;
  this.strength=.068+.083*u
 }
 at(time:number){
  const t=time-this.leaf.hit;
  if(t<=0)return this.leaf.matrix;
  const slide=1-(1-clamp(t/this.duration))**2;
  const off=t-this.drop;
  const bounce=off<=0||off>.46?0:this.strength*Math.abs(Math.sin(14*off))*Math.exp(-7*off)*(1-ease(.32,.46,off));
  this.center.lerpVectors(this.start,this.rest,slide);
  this.center.y=off<0?this.start.y+(this.rest.y-this.start.y)*(t/this.drop)**2:this.rest.y+bounce;
  this.q.copy(this.from).slerp(this.to,ease(0,this.drop+.08,t));
  this.size.copy(one).multiplyScalar(1+(this.survive-1)*ease(0,.23,t));
  this.center.sub(this.delta.copy(this.pivot).applyQuaternion(this.q).multiply(this.size));
  return this.out.compose(this.center,this.q,this.size)
 }
}

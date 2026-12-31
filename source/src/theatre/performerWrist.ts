import {Quaternion,Vector3,type BufferGeometry} from 'three';

type Attribute=ReturnType<BufferGeometry['getAttribute']>;
const halfSpan=.031;
const up=new Vector3(0,1,0);
const identity=new Quaternion();

/** Replace the corner between two straight centre lines with their common
 * circular fillet. Each skin section is perpendicular to its tangent. This
 * leaves the radius intact on the inside of the highly flexed baton grip.
 * Angles, lengths and vectors live in the arm frame, including on the left. */
export class Carpus {
 private readonly normal=new Vector3();
 private readonly axis=new Vector3();
 private readonly swing=new Quaternion();
 private readonly roll=new Quaternion();
 private readonly section=new Quaternion();
 private readonly inverse=new Quaternion();
 private readonly center=new Vector3();
 private readonly point=new Vector3();
 private angle=0;
 private radius=0;

 private row(start:Float32Array, p:Attribute, first:number, count:number, hand:boolean){
  const y=start[first*3+1];
  if(y<=-halfSpan||y>=halfSpan)return;
  const u=(y+halfSpan)/(2*halfSpan);
  const a=this.angle*u;
  this.center.copy(this.normal).multiplyScalar(this.radius*(1-Math.cos(a)));
  this.center.y=this.angle<1e-7?y:this.radius*Math.sin(a)-halfSpan;
  this.swing.setFromAxisAngle(this.axis,a);
  this.section.slerpQuaternions(identity,this.roll,u*u*(3-2*u)).premultiply(this.swing);
  if(hand){
   this.section.premultiply(this.inverse);
   this.center.applyQuaternion(this.inverse);
  }
  for(let j=first;j<first+count;j++){
   const v=this.point.set(start[3*j],0,start[3*j+2]).applyQuaternion(this.section).add(this.center);
   p.setXYZ(j,v.x,v.y,v.z);
  }
 }

 /** The cuff is rigid in arm space, the palm is in hand space. Feed the
  * same rest section through both transforms to seal the common boundary. */
 fit(q:Quaternion,arm:BufferGeometry,palm:Attribute,start:Float32Array,limit:number,columns:number){
  this.inverse.copy(q).invert();
  this.normal.copy(up).applyQuaternion(q);
  this.angle=up.angleTo(this.normal);
  this.radius=this.angle<1e-7?0:halfSpan/Math.tan(this.angle/2);
  this.normal.y=0;
  this.normal.normalize();
  this.axis.crossVectors(up,this.normal).normalize();
  if(this.angle<1e-7)this.axis.set(1,0,0);
  this.swing.setFromAxisAngle(this.axis,this.angle);
  this.roll.copy(this.swing).invert().multiply(q);
  const rest=arm.getAttribute('actorRest').array as Float32Array;
  const p=arm.getAttribute('position');
  for(let i=p.count-columns;i>=0&&rest[3*i+1]>-halfSpan;i-=columns)this.row(rest,p,i,columns,false);
  for(let i=0;i<limit;i+=columns)this.row(start,palm,i,columns,true);
  p.needsUpdate=true;
  arm.computeVertexNormals();
  if(arm.boundingBox)arm.computeBoundingBox();
 }
}

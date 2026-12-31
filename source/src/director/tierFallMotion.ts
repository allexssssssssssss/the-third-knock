import * as T from 'three';
import type {Quality} from '../contracts';
import {GRAVITY_MPS2 as g,debrisSupportHeight} from '../kinetics';
import {HALL_PLAN,sampleFlank,sampleHorseshoeArc,type Point2D} from '../theatre/geometry';
import {clamp,ease,seeded} from './math';

const up=new T.Vector3(0,1,0),v=new T.Vector3(),aux=new T.Matrix4(),q=new T.Quaternion();

/** Rigid motion in the coordinate system of the theatre. The pivot belongs
 * to the wall, not the centre of the room or the centre of the mesh. */
function about(m:T.Matrix4,at:T.Vector3,axis:T.Vector3,angle:number){
 m.makeRotationAxis(axis,angle);
 return m.setPosition(v.copy(at).applyMatrix4(m).negate().add(at))
}
function swing(d:number,extent:number,duration:number){
 if(d<=0)return 0;
 if(d<duration)return extent*(d/duration)**2;
 const x=d-duration;
 return x>=.54?extent:extent*(1-.065*Math.sin(x*18)*Math.exp(-6*x)*(1-ease(.34,.54,x)))
}

/** Solve once at separation. Centre and angular speed are inherited from
 * the moving parent. The unimpeded arc begins at the actual rail, outside
 * the pit envelope, and ends on the pit rake or an amphitheatre riser. */
export class Flight {
 private touch=0;
 private end=0;
 private positive=0;
 private negative=0;
 constructor(readonly start:number,readonly origin:T.Vector3,readonly axis:T.Vector3,
  readonly velocity:T.Vector3,readonly pitch:number,readonly speed:number,
  readonly turn:number,readonly height:number,readonly thickness:number,
  private bounce=.12,private tumble=0){
  this.fit(thickness,thickness)
 }
 fit(positive:number,negative:number){
  this.positive=positive;this.negative=negative;
  const {velocity:w,origin:o,pitch,speed}=this;
  let drop=o.y-debrisSupportHeight(o.x,o.z,'hall');
  for(let i=0;i<4;i++){
   const dt=this.touch=(w.y+Math.sqrt(w.y**2+2*g*drop))/g;
   // Rest on the face or backing. Use the actual medallion or crown
   // projection on that side, including the curvature of the loge.
   this.end=Math.PI*.5+Math.PI*Math.max(0,Math.round((pitch+speed*dt-Math.PI*.5)/Math.PI));
   drop=o.y-debrisSupportHeight(o.x+w.x*dt,o.z+w.z*dt,'hall')-this.extent(this.end)
  }
 }
 private extent(angle:number){
  const s=Math.sin(angle);
  return (s>0?this.positive:-this.negative)*s+this.height*Math.abs(Math.cos(angle))
 }
 place(time:number,m:T.Matrix4){
  const t=clamp(time-this.start,0,this.touch),u=t/this.touch;
  const age=Math.max(0,time-this.start-this.touch);
  const skid=clamp(age/.34),path=t+.075*(2-skid)*skid;
  const {origin:o,velocity:w,axis}=this,x=o.x+w.x*path,z=o.z+w.z*path;
  const roll=this.pitch+this.speed*t+(this.end-this.pitch-this.speed*this.touch)*u*u;
  const angle=age>0?this.end:roll;
  const limit=debrisSupportHeight(x,z,'hall')+this.extent(angle);
  const kick=age<.42?this.bounce*Math.abs(Math.sin(11.4*age))*Math.exp(-5*age)*(1-ease(.25,.42,age)):0;
  const y=age>0?limit+kick:Math.max(limit,o.y+w.y*t-g*t*t*.5);
  m.makeRotationFromQuaternion(q.setFromAxisAngle(up,this.turn*(u+.18*skid*(2-skid))));
  if(this.tumble&&u<.92){
   const spin=this.tumble*Math.sin(Math.PI*u/.92);
   m.multiply(aux.makeRotationAxis(v.set(-axis.z,0,axis.x),spin))
  }
  m.multiply(aux.makeRotationAxis(axis,angle)).setPosition(x,y,z)
 }
}

type Bearing={angle:number;tip:number;breaks:boolean};
class HingedMember {
 readonly pose=new T.Matrix4();
 private flight?:Flight;
 private readonly centre:T.Vector3;
 private readonly duration:number;
 private positive=-Infinity;
 private negative=-Infinity;
 private retained?:T.Vector3;
 private roll=0;
 constructor(private bay:Bay,private pivot:T.Vector3,private start:number,
  private travel:number,halfHeight:number,thickness:number,loose:boolean,turn:number){
  this.centre=pivot.clone().addScaledVector(up,halfHeight);
  this.duration=loose?.39+.15*halfHeight:.51+.17*halfHeight;
  if(!loose){
   if(pivot===bay.front&&travel>.2){
    const side=bay.id%2?1:-1;
    this.retained=pivot.clone().addScaledVector(bay.axis,side*bay.width*.47);
    this.roll=side*(.12+.29*bay.seed)
   }
   return
  }
  const t=start+this.duration;
  const before=this.attached(t-.001),prior=this.centre.clone().applyMatrix4(this.pose);
  const now=this.attached(t),origin=this.centre.clone().applyMatrix4(this.pose);
  const w=origin.clone().sub(prior).multiplyScalar(1000);
  // The lip is kicked inward as the supporting joist lets go.
  w.addScaledVector(bay.normal,Math.max(0,1.62-w.dot(bay.normal)));
  this.flight=new Flight(t,origin,bay.axis,w,now,(now-before)*1000,turn,halfHeight,thickness)
 }
 measure(p:T.BufferAttribute|T.InterleavedBufferAttribute,start=0,end=p.count,base?:T.Matrix4){
  if(!this.flight)return;
  for(let i=start;i<end;i++){
   v.fromBufferAttribute(p,i);
   if(base)v.applyMatrix4(base);
   const z=v.sub(this.centre).dot(this.bay.normal);
   this.positive=Math.max(z,this.positive);this.negative=Math.max(-z,this.negative)
  }
 }
 fit(){
  if(this.flight&&Number.isFinite(this.positive))this.flight.fit(this.positive,this.negative)
 }
 private attached(t:number){
  const a=this.bay.rotateDeck(t,this.pose);
  const b=swing(t-this.start,this.travel,this.duration);
  this.pose.multiply(about(aux,this.pivot,this.bay.axis,b));
  if(this.retained)this.pose.multiply(about(aux,this.retained,this.bay.normal,swing(t-this.start-.22,this.roll,.56)));
  return a+b
 }
 apply(t:number){
  if(!this.flight||t<this.flight.start){this.attached(t);return}
  this.flight.place(t,this.pose);
  this.pose.multiply(aux.makeTranslation(-this.centre.x,-this.centre.y,-this.centre.z))
 }
}

export class Bay {
 readonly rim:{mid:T.Vector3;yaw:number;length:number}[]=[];
 readonly deck=new T.Matrix4();
 readonly divider=new T.Matrix4();
 readonly soffit=new T.Matrix4();
 readonly axis:T.Vector3;
 readonly anchor:T.Vector3;
 private ceiling:T.Vector3;
 readonly rail:HingedMember;
 readonly column:HingedMember;
 readonly seed:number;
 readonly pitch:number;
 readonly loose:boolean;
 readonly onset:number;
 private fold:number;
 constructor(readonly id:number,readonly top:boolean,readonly front:T.Vector3,readonly normal:T.Vector3,
  readonly depth:number,readonly width:number,delay:number,b:Bearing){
  this.axis=new T.Vector3(normal.z,0,-normal.x);
  this.anchor=front.clone().addScaledVector(normal,-depth);
  this.ceiling=this.anchor.clone();this.ceiling.y=15.6;
  const rand=seeded(8953+8971*id+(top?791:0));
  this.seed=rand();
  this.onset=delay+(top?.23+.12*rand():0);
  this.pitch=b.angle;this.loose=b.breaks;
  this.fold=(rand()>.5?1:-1)*Math.min(1.17,b.tip*(.75+rand()*.56));
  const foot=front.clone().addScaledVector(normal,-.14);
  foot.y+=.05;
  this.column=new HingedMember(this,foot,this.onset,b.breaks?.63:b.tip*.62,
   top?1.526:1.42,top?.174:.131,b.breaks&&rand()>.48,(rand()-.5)*1.18);
  this.rail=new HingedMember(this,front,this.onset+.17,b.tip,top?.44:.465,.102,b.breaks,(rand()-.5)*.86)
 }
 rotateDeck(t:number,m:T.Matrix4){
  // The lower deck seats on the surviving tier-two soffit below it.
  const a=swing(t-this.onset-.08,this.pitch,this.top?.56:.32);
  about(m,this.anchor,this.axis,a);
  return a
 }
 apply(t:number){
  this.rotateDeck(t,this.deck);
  const d=t-this.onset;
  this.divider.copy(this.deck).multiply(about(aux,this.front,this.normal,swing(d,this.fold,.6)));
  if(this.top)about(this.soffit,this.ceiling,this.axis,swing(d-.27,this.pitch*.62,.72));
  this.rail.apply(t);this.column.apply(t)
 }
}

function wallDistance(p:T.Vector3,n:T.Vector3,shell:Point2D[]){
 // Intersect the actual faceted shell, including the low detail chord lengths.
 let distance=Infinity;
 for(let i=1;i<shell.length;i++){
  const a=shell[i-1],b=shell[i],dx=b.x-a.x,dz=b.z-a.z;
  const den=n.x*dz-n.z*dx;
  if(Math.abs(den)<1e-6)continue;
  const x=p.x-a.x,z=p.z-a.z,s=(x*dz-z*dx)/den,u=(z*n.x-x*n.z)/den;
  if(u>=-1e-6&&u<=1.000001&&s>0)distance=Math.min(distance,s)
 }
 if(!Number.isFinite(distance))throw Error('Missing outer wall at loge bearing');
 return distance
}

/** A pair of boxes on each straight flank, individual loges on the curve.
 * Indices follow physical neighbours from stage left around to stage right.
 * Face boundaries always coincide with real vertices of the original arc. */
export function planBays(quality:Quality){
 const high=quality==='high',arcSteps=high?28:18,flankSteps=high?6:4;
 const shell=sampleHorseshoeArc(2.35,{zStartRight:.85,zEndLeft:.85,arcSteps,flankSteps});
 const rear=high?10:7,perTier=4+rear;
 const bays:Bay[]=[];
 const {flankStartZ:start,centerZ:centre}=HALL_PLAN;
 for(const top of [false,true]){
  const offset=top?.52:.36;
  const section=(pts:Point2D[],count:number)=>{
   for(let i=0;i<count;i++){
    const a=pts[Math.round(i*(pts.length-1)/count)],b=pts[Math.round((i+1)*(pts.length-1)/count)];
    const n=new T.Vector3(a.nx+b.nx,0,a.nz+b.nz).normalize();
    const p=new T.Vector3((a.x+b.x)*.5,top?12.42:9.32,(a.z+b.z)*.5);
    const id=bays.length%perTier;
    // The first tear runs from the left flank. One pocket on the curve
    // hangs on its ledger until the return to the auditorium.
    const late=p.x<-.3&&p.x>-6&&p.z>15;
    const centreBay=Math.abs(p.x)<1.85&&p.z>17;
    const delay=late?3.1+(p.x+5.75)*.072:.03+.127*id+.12*(id%3);
    const breaks=!centreBay&&(late?top||p.x<-3:(id+(top?1:0))%3!==1);
    const angle=top?(centreBay?.16:breaks?.56+.12*(id%4):.19+.113*(id%4)):.025+.011*(id%4);
    const tip=breaks?(top?.57:.76):centreBay?.14:.27+.19*(id%4);
    bays.push(new Bay(id,top,p,n,wallDistance(p,n,shell),Math.hypot(b.x-a.x,b.z-a.z),delay,{angle,tip,breaks}))
   }
  };
  section(sampleFlank(-1,start,centre,offset,flankSteps),2);
  section(sampleHorseshoeArc(offset,{includeLeftFlank:false,includeRightFlank:false,arcSteps}).reverse(),rear);
  section(sampleFlank(1,centre,start,offset,flankSteps),2)
 }
 return bays
}

import * as T from 'three';
import {GRAVITY_MPS2 as gravity} from '../kinetics';
import {domePoint,cz} from './domeMotion';
import {LAMP_HOLD} from './score';
import {seeded} from './math';

type Point={x:number;y:number};
const radius=5.3,circumference=Math.PI*2*radius,rise=6.98;
const relative=(x:number)=>x-circumference*Math.round(x/circumference);
const clean=(x:number)=>Math.round(x*1e6)*1e-6;

/** A continuous plaster surface unrolled around the central oculus. Each
 * crown is a convex Voronoi cell in the development, including the wrap.
 * Cut coordinates are recomputed from the same sites for either detail. */
function sites(){
 const rng=seeded(2107821),list:Point[]=[];
 for(let i=0;i<186;i++){
  let best={x:0,y:0},score=-1;
  for(let j=0;j<5;j++){
   const p={x:rng()*circumference,y:.08+rng()*(rise-.16)};
   let d=100;
   for(const s of list)d=Math.min(d,relative(p.x-s.x)**2+(p.y-s.y)**2);
   if(d>score){best=p;score=d}
  }
  list.push(best)
 }
 // Closely spaced keys beside the first fastenings to fail. A second,
 // smaller group sits beside the opposite timber, well out of phase.
 for(let i=0;i<64;i++){
  const p={x:(i<44?3.96:.42)*radius+(rng()-.5)*(i<44?8:5),y:rng()*(i<44?4.9:3.3)};
  if(list.every(s=>relative(p.x-s.x)**2+(p.y-s.y)**2>.096))list.push(p)
 }
 return list
}
function cell(s:Point,all:Point[]){
 let ring=[{x:s.x-5,y:0},{x:s.x+5,y:0},{x:s.x+5,y:rise},{x:s.x-5,y:rise}];
 for(const p of all){
  if(s===p)continue;
  const dx=relative(p.x-s.x),dy=p.y-s.y;
  if(dx*dx+dy*dy>36)continue;
  const d=(q:Point)=>(q.x-s.x-.5*dx)*dx+(q.y-s.y-.5*dy)*dy;
  const next:Point[]=[];
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],u=d(a),v=d(b);
   if(u<=0)next.push(a);
   if((u>0)!==(v>0)){
    const t=u/(u-v);next.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
   }
  }
  ring=next
 }
 return ring
}
// A keyed joint is shared by both plaster islands. Use absolute space,
// never an island number or direction, to chip both sides identically.
function place(p:Point){
 const a=clean(relative(p.x))/radius,r=clean(p.y/rise);
 const pt=domePoint(a,r);
 return pt.set(clean(pt.x),clean(pt.y),clean(pt.z))
}
function outline(poly:Point[],detail:boolean){
 const result:T.Vector3[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length];
  const len=clean(Math.hypot(a.x-b.x,a.y-b.y));
  if(len<.000001)continue;
  const n=Math.max(1,Math.ceil(len*(detail?3.5:1.72)));
  for(let j=0;j<n;j++){
   const f=j/n,x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
   const w=Math.min(.043,.072*len,.25*y,.25*(rise-y))*Math.sin(Math.PI*f);
   const u=clean(relative(x)),v=clean(y);
   result.push(place({x:x+w*Math.sin(72*u+29*v),y:y+w*Math.cos(67*v-15*u)}))
  }
 }
 return result
}
/** The lamp swings clear of the fastening block before the heavy pieces
 * arrive. Failure starts on the prompt side, travels along a timber, then
 * crosses a seam. It never makes a complete lap of the cornice in this shot. */
export function openingPlaster(detail:boolean){
 const seeds=sites(),rand=seeded(18731108);
 return seeds.map((point,index)=>{
  const boundary=cell(point,seeds),vertices=outline(boundary,detail),centre=place(point);
  const dx=centre.x,dz=centre.z-cz;
  const flaw=Math.hypot(dx+2.04,dz+1.56);
  const travel=Math.min(.13+.137*flaw+.041*Math.abs(dx+dz+3.65),
    .39+.075*Math.abs(dx+3.04)+.218*Math.abs(dz+2.13),
    .65+.16*Math.hypot(dx-2.24,dz-1.23));
  const delay=travel+.34*rand()+(point.y>4.9?.31*(point.y-4.9):0);
  const radius0=Math.atan2(dz,dx)+.94*(rand()-.5);
  const axis=new T.Vector3(-Math.sin(radius0),0,Math.cos(radius0));
  const out=new T.Vector3(axis.z,0,-axis.x);
  const reach=boundary.map(place).reduce((v,q)=>Math.max(v,q.dot(out)-centre.dot(out)),0);
  const pin=centre.clone().addScaledVector(out,reach*.79);
  const chip=new FallingKey(centre,pin,axis,delay,.073+.196*rand(),rand(),point.y>5.02||rand()<.088);
  return {index,vertices,centre,chip}
 })
}

const unit=new T.Vector3(1,1,1);
export class FallingKey{
 readonly matrix=new T.Matrix4();
 readonly speed:number;
 private omega:number;
 private axis0:T.Vector3;
 private q=new T.Quaternion();
 private start=new T.Vector3();
 private velocity=new T.Vector3();
 private pivotToCentre:T.Vector3;
 private translation=new T.Vector3();
 private temp=new T.Vector3();
 private stop:number;
 constructor(readonly centre:T.Vector3,readonly pin:T.Vector3,axis:T.Vector3,readonly delay:number,
  readonly hinge:number,roll:number,readonly hanging:boolean){
  this.axis0=axis;
  this.pivotToCentre=centre.clone().sub(pin);
  this.omega=gravity*(.49+.22*roll)/Math.max(.31,this.pivotToCentre.length());
  this.speed=this.omega*hinge;
  this.stop=.43+.68*roll;
  this.q.setFromAxisAngle(axis,.5*this.speed*hinge);
  this.start.copy(this.pivotToCentre).applyQuaternion(this.q);
  this.velocity.crossVectors(axis,this.start).multiplyScalar(this.speed);
  this.start.add(pin);
 }
 at(t:number){
  const age=Math.min(t,LAMP_HOLD)-this.delay;
  if(age<=0)return this.matrix.identity();
  const p=this.translation;
  if(this.hanging||age<this.hinge){
   let a=.5*this.omega*age*age;
   if(this.hanging){
    // Loss of a single key leaves an edge pivot, with damped recoil.
    const v=age*Math.sqrt(this.omega/this.stop);
    a=this.stop*(1-Math.exp(-.53*v)*(Math.cos(.85*v)+.53/.85*Math.sin(.85*v)))
   }
   this.q.setFromAxisAngle(this.axis0,a);
   p.copy(this.pivotToCentre).applyQuaternion(this.q).add(this.pin)
  }else{
   const free=age-this.hinge;
   this.q.setFromAxisAngle(this.axis0,this.speed*(free+this.hinge*.5));
   p.copy(this.start).addScaledVector(this.velocity,free);p.y-=.5*gravity*free*free;
  }
  p.sub(this.temp.copy(this.centre).applyQuaternion(this.q));
  return this.matrix.compose(p,this.q,unit)
 }
}

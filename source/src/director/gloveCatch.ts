import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Matrix4,Mesh,Vector3,type Group,type Object3D} from 'three';
import {SITE,type Quality} from '../contracts';
import {ease,pulse} from './math';

const site=new Vector3(...SITE.notch);
const start=53.48, taut=53.765, release=53.94, segments=11, sides=6;
const drawn=new Vector3(.003,.03818,-.002);
const full=drawn.length(), cut=.57;
const cos=Array.from({length:sides},(_,i)=>Math.cos(2*Math.PI*i/sides));
const sin=Array.from({length:sides},(_,i)=>Math.sin(2*Math.PI*i/sides));
const crown=(x:number)=>site.y+.002-.004*Math.min(1,((x-site.x)/.058)**2);

/** Two runs of one stitch, meeting at the future break. The material and
 * the draw are borrowed from the existing thread. No animation clock. */
function strand(){
 const g=new BufferGeometry(),indices:number[]=[];
 const count=2*(segments+1)*sides;
 for(const name of ['position','normal'])g.setAttribute(name,
   new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage));
 for(let k=0;k<2;k++)for(let j=0;j<segments;j++)for(let a=0;a<sides;a++){
   const off=(k*(segments+1)+j)*sides,i=off+a,next=off+(a+1)%sides;
   indices.push(i,next,i+sides,i+sides,next,next+sides);
 }
 g.setIndex(indices);
 return g
}

/** The silk unravels from the thumb, catches on the forward lip of the
 * real V and parts. The lower half remains on the wood as the glove leaves.
 * The two ends use the same hand-local mesh, even when one is stationary
 * in world space. A free camera cannot slide the snag along the rail. */
export class GloveCatch{
 private readonly cord:Mesh;
 private silk?:Mesh;
 private disposed=false;
 private readonly original;
 private readonly thumb:Mesh;
 private readonly vertex:number;
 private readonly lip=new Vector3();
 private readonly geometry=strand();
 private readonly inverse=new Matrix4();
 private readonly end=new Vector3();
 private readonly d=new Vector3();
 private readonly x=new Vector3();
 private readonly y=new Vector3();
 private readonly z=new Vector3();
 private readonly points=Array.from({length:segments+1},()=>new Vector3());
 constructor(private readonly hand:Group,q:Quality){
  this.thumb=hand.getObjectByName('finger_thumb_skin') as Mesh;
  this.cord=hand.getObjectByName('performer_snagged_thread') as Mesh;
  this.original={geometry:this.cord.geometry,material:this.cord.material};
  this.cord.geometry=this.geometry;
  // Lower pad ring of the thumb on the two existing Digit grids.
  // Start the closest-vertex lookup next to the lip for each tessellation.
  this.vertex=q==='high'?282:96;
  if(q==='high')this.lip.set(.014700,.001743,.002566);else this.lip.set(.017088,.001653,.001054);
  this.lip.add(site)
 }
 bind(theatre:Object3D){
  const groove=theatre.getObjectByName('hero_notch') as Mesh;
  const silk=theatre.getObjectByName('hero_notch_thread') as Mesh;
  if(!groove||!silk)throw Error('Missing glove bearing');
  groove.updateWorldMatrix(true,false);
  const a=groove.geometry.attributes.position;
  let best=Infinity,index=0;
  for(let i=0;i<a.count;i++){
   const d=this.x.fromBufferAttribute(a,i).applyMatrix4(groove.matrixWorld).distanceToSquared(this.lip);
   if(d<best){best=d;index=i}
  }
  this.lip.fromBufferAttribute(a,index).applyMatrix4(groove.matrixWorld);
  this.silk=silk;
  this.cord.material=silk.material
 }

 apply(t:number){
  // The theatre restores its distant, static fibre at the start of each
  // view. In this shot it must not appear before contact or double the tail.
  if(this.silk)this.silk.visible=false;
  this.cord.visible=false;
  if(t<50.75)return;
  // Carry the soft pad across the crown. The palm marker alone misses
  // the change in depth of the thumb as the four fingers begin to curl.
  this.thumb.updateWorldMatrix(true,false);
  const p=this.thumb.geometry.attributes.position,m=this.thumb.matrixWorld;
  let lift=0;
  for(let i=0;i<p.count;i++){
   this.x.fromBufferAttribute(p,i).applyMatrix4(m);
   if(Math.abs(this.x.x-site.x)<.09)
    lift=Math.max(lift,crown(this.x.x)+.0001-this.x.y)
  }
  this.end.fromBufferAttribute(p,this.vertex).applyMatrix4(m);
  this.hand.position.y+=lift;this.end.y+=lift;
  const hold=pulse(53.26,start,54.025,54.415,t);
  if(hold>0){
   const rise=ease(start,taut,t),free=ease(release,54.25,t);
   // A check at full extension and a short, damped recoil into the exit.
   const dt=Math.max(0,t-release),kick=.017*Math.sin(dt*24)*Math.exp(-dt*11);
   const target=this.x.copy(this.lip).addScaledVector(drawn,rise);
   target.x+=.018*free;
   target.y+=.00018+.026*free+kick;
   target.z+=.015*free;
   this.d.copy(target).sub(this.end).multiplyScalar(hold);
   this.hand.position.add(this.d);
   this.end.add(this.d)
  }
  if(t<start)return;
  this.cord.updateWorldMatrix(true,false);
  this.inverse.copy(this.cord.matrixWorld).invert();
  this.cord.visible=true;
  const dt=t-release;
  for(let half=0;half<2;half++){
   if(dt<=0){
    // Feed the strand from the seam, losing the last bow as it pulls tight.
    const length=this.lip.distanceTo(this.end);
    const bow=.0021*Math.sin(Math.PI*Math.min(1,length/full));
    for(let i=0;i<=segments;i++){
     const u=i/segments,s=half?1-(1-cut)*u:cut*u;
     const a=this.points[i].lerpVectors(this.lip,this.end,s);
     a.z+=bow*Math.sin(Math.PI*s);
     a.applyMatrix4(this.inverse)
    }
    this.write(half,Math.min(.0011,length*.19))
   }else{
    this.loose(half,dt);
    this.write(half,.0011)
   }
  }
  this.geometry.attributes.position.needsUpdate=this.geometry.attributes.normal.needsUpdate=true;
  this.geometry.computeBoundingSphere()
 }

 private loose(half:number,t:number){
  // One short tail follows the thumb, the other settles along the crown.
  const u=ease(0,half?.092:.133,t);
  const flutter=Math.sin(t*35)*Math.exp(-t*11);
  const length=full*(half?1-cut:cut);
  this.d.copy(drawn).normalize().multiplyScalar(half?-1:1);
  if(half)this.x.set(.36+.24*flutter,-.84,.45+.37*flutter);
  else this.x.set(-.42,.08*Math.max(0,flutter),.91);
  this.d.lerp(this.x,u).normalize();
  for(let i=0;i<=segments;i++){
   const s=i/segments,a=this.points[i].copy(half?this.end:this.lip).addScaledVector(this.d,length*s);
   const bend=u*Math.sin(s*Math.PI);
   a.x+=bend*(half?.0024:-.0022);
   if(!half){
    const floor=crown(a.x)+Math.min(1,s*6)*(.0011+.0018*Math.sin(s*Math.PI));
    a.y=Math.max(a.y,floor)
   }
   a.applyMatrix4(this.inverse)
  }
 }

 private write(half:number,radius:number){
  const p=this.geometry.attributes.position,n=this.geometry.attributes.normal;
  for(let i=0;i<=segments;i++){
   const point=this.points[i];
   const tangent=this.z.subVectors(this.points[Math.min(i+1,segments)],this.points[Math.max(i-1,0)]).normalize();
   if(Math.abs(tangent.x)>.85)this.x.set(0,1,0);else this.x.set(1,0,0);
   this.y.crossVectors(tangent,this.x).normalize();
   this.x.crossVectors(this.y,tangent);
   const size=radius*(.54+.46*ease(0,2,i));
   for(let j=0;j<sides;j++){
    const v=((segments+1)*half+i)*sides+j;
    const axis=this.d.copy(this.x).multiplyScalar(cos[j]).addScaledVector(this.y,sin[j]);
    n.setXYZ(v,axis.x,axis.y,axis.z);
    p.setXYZ(v,point.x+size*axis.x,point.y+size*axis.y,point.z+size*axis.z)
   }
  }
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;
  this.cord.geometry=this.original.geometry;
  this.cord.material=this.original.material;
  this.geometry.dispose()
 }
}

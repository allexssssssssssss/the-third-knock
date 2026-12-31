import {Matrix4,Quaternion,Vector3,type BufferGeometry} from 'three';
import {SITE} from '../contracts';
import {GRAVITY_MPS2 as g} from '../kinetics';
import {supportSurfaceAt} from '../kinetics/math';
import {ease} from './math';
import {glassLevel} from './glassLevel';

type Bed={lift:(geometry:BufferGeometry,world:Matrix4)=>number};
const down=new Vector3(0,-1,0),yawAxis=new Vector3(0,1,0),pitchAxis=new Vector3(1,0,0);
const p=new Vector3(),rot=new Quaternion(),offset=new Vector3(),inv=new Quaternion();
const world=new Matrix4(),scale=new Vector3(),normal=new Vector3();
const board=(z:number)=>supportSurfaceAt(0,z,'hall');
const rake=board(SITE.lamp[2]),pitch=Math.tan(-rake.pitchX),plane=rake.y-SITE.lamp[2]*pitch;
const identity=new Quaternion();

/** Profile of one closed convex piece after the instance scale. The model
 * origins are attachment points. The mass centre is generally elsewhere. */
class Profile{
 readonly centre=new Vector3();
 readonly face=new Vector3();
 readonly vertices:number[];
 constructor(geometry:BufferGeometry,size:Vector3){
  const pos=geometry.getAttribute('position'),index=geometry.index;
  const count=index?.count??pos.count;
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3();
  const read=(out:Vector3,i:number)=>out.fromBufferAttribute(pos,index?index.getX(i):i).multiply(size);
  const seen=new Set<string>(),xyz:number[]=[];
  for(let i=0;i<pos.count;i++){
   a.fromBufferAttribute(pos,i).multiply(size);
   const id=a.x+' '+a.y+' '+a.z;
   if(!seen.has(id)){seen.add(id);xyz.push(a.x,a.y,a.z)}
  }
  this.vertices=xyz;
  let volume=0;
  for(let i=0;i<count;i+=3){
   read(a,i);read(b,i+1);read(c,i+2);
   const v=n.crossVectors(b,c).dot(a);
   this.centre.addScaledVector(a.add(b).add(c),v);
   volume+=v
  }
  if(Math.abs(volume)<1e-14)throw new RangeError('Degenerate chandelier glass');
  this.centre.multiplyScalar(1/(4*volume));
  // Lower the centre of mass onto a broad stable facet. For a convex
  // solid the closest supporting plane contains the foot of the normal.
  let height=Infinity;
  for(let i=0;i<count;i+=3){
   read(a,i);read(b,i+1);read(c,i+2);
   n.crossVectors(b.sub(a),c.sub(a));
   if(n.lengthSq()<1e-20)continue;
   n.normalize();
   const h=n.dot(a.sub(this.centre));
   if(h>0&&h<height){height=h;this.face.copy(n)}
  }
  if(!Number.isFinite(height))throw new RangeError('Unoriented chandelier glass')
 }
}

const profiles=new WeakMap<BufferGeometry,Map<string,Profile>>();
function profileFor(geometry:BufferGeometry,size:Vector3){
 let cache=profiles.get(geometry);
 if(!cache){cache=new Map();profiles.set(geometry,cache)}
 // Uniformly scaled copies share the exact same resting face.
 const aspect=size.clone().divideScalar(size.x);
 const key=aspect.y.toFixed(7)+'/'+aspect.z.toFixed(7);
 let profile=cache.get(key);
 if(!profile){profile=new Profile(geometry,aspect);cache.set(key,profile)}
 return profile
}

/** Rigid, reversible drop of a complete pendant or a broken lamp globe.
 * The fracture, spin, resistance of the wood and restitution are staging
 * choices. Gravity and the game clock match the chandelier's main body. */
export class GlassDrop{
 private profile:Profile;
 private pivot:Vector3;
 private start:Vector3;
 private target:Vector3;
 private rest:Quaternion;
 private correction=new Quaternion();
 private speed=0;
 private spin=0;
 private kick=0;
 private floorCentre=0;
 private readonly levels=[0,0];

 hit=0;
 constructor(private geometry:BufferGeometry,private size:Vector3,position:Vector3,
   targetX:number,targetZ:number,private axis:Vector3,private turn:number,
   private lift:number,yaw:number,private delay=0,private grow=false){
  this.profile=profileFor(geometry,size);
  this.pivot=this.profile.centre.clone().multiplyScalar(size.x);
  this.start=position.clone().add(this.pivot);
  this.target=new Vector3(targetX,0,targetZ);
  this.rest=new Quaternion().setFromUnitVectors(this.profile.face,down)
   .premultiply(rot.setFromAxisAngle(yawAxis,yaw))
   .premultiply(rot.setFromAxisAngle(pitchAxis,board(targetZ).pitchX));
  this.floorCentre=this.floorClearance(targetZ,this.rest)
 }
 /** Minimum permitted centre over the actual rake, including the seam
  * with the flat boards. This field is well forward of the rear risers. */
 private floorClearance(z:number,q:Quaternion){
  const s=this.size.x,a=this.profile.vertices,h=this.pivot;
  inv.copy(q).invert();
  const along=(x:number,y:number,nz:number)=>{
   normal.set(x,y,nz).applyQuaternion(inv);
   let min=Infinity;
   for(let i=0;i<a.length;i+=3){
    const d=a[i]*normal.x+a[i+1]*normal.y+a[i+2]*normal.z;
    if(d<min)min=d
   }
   return h.dot(normal)-s*min
  };
  const base=SITE.floor+along(0,1,0);
  return Math.max(base,plane+z*pitch+along(0,1,-pitch))
 }
 measure(bed:Bed,hall:0|1){
  // A later arrangement may be prepared while the current one is live.
  // Never move the active centre or a visible matrix during that work.
  p.copy(this.target).setY(this.floorCentre).sub(offset.copy(this.pivot).applyQuaternion(this.rest));
  world.compose(p,this.rest,this.size);
  this.levels[hall]=this.floorCentre+bed.lift(this.geometry,world)
 }
 /** The ends come from the live meshes. Pre-sampled contact heights
  * track the same seat rotating and sliding away between the ends. */
 place(hall:number,total=0,index=0){
  const [whole,broken]=this.levels;
  this.target.y=glassLevel(total,index,hall,whole,broken);
  const delta=this.target.y-this.start.y;
  // A crushed seat may be higher than the lowest drop on the boss.
  this.speed=Math.max(this.lift,Math.sqrt(Math.max(0,2*g*delta))+.08);
  const approach=Math.sqrt(Math.max(0,this.speed*this.speed-2*g*delta));
  this.hit=(this.speed+approach)/g;
  this.kick=Math.min(.57,approach*.112);
  this.spin=Math.sign(this.turn)*Math.min(Math.abs(this.turn),this.hit*15);
  this.correction.setFromAxisAngle(this.axis,-this.spin).multiply(this.rest)
 }
 matrix(seconds:number,out:Matrix4,parent:Vector3){
  const t=Math.max(0,seconds-this.delay),b=t-this.hit;
  if(b>=0){
   p.copy(this.target);
   if(b<2*this.kick/g)p.y+=b*(this.kick-.5*g*b);
   rot.copy(this.rest)
  }else{
   const f=t/this.hit;
   rot.setFromAxisAngle(this.axis,this.spin*f)
    .multiply(inv.slerpQuaternions(identity,this.correction,ease(.28,.96,f)));
   p.lerpVectors(this.start,this.target,f);
   p.y=this.start.y+t*(this.speed-.5*g*t);
   if(p.y<.34)p.y=Math.max(p.y,this.floorClearance(p.z,rot))
  }
  const k=this.grow?ease(0,.044,t):1;
  p.sub(parent).sub(offset.copy(this.pivot).applyQuaternion(rot).multiplyScalar(k));
  return out.compose(p,rot,scale.copy(this.size).multiplyScalar(k))
 }
}

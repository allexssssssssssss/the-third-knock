import * as T from 'three';
import type {Quality} from '../contracts';
import {ease,seeded} from './math';
import {Flight,type Bay} from './tierFallMotion';

/** Torn end grain has its own facets. Both the tenons and airborne
 * splinters reuse this one longitudinal profile. */
function stock(){
 const g=new T.BoxGeometry(1,1,1,1,1,2),p=g.getAttribute('position'),n=g.getAttribute('normal');
 const tint=new Float32Array(3*p.count);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const fibre=Math.sin(z*31.141+y*6.92+x*4.85);
  const end=Math.abs(n.getX(i))>.8;
  const k=end?.93+.24*fibre:.68+.18*fibre;
  p.setX(i,x*(.924+.076*fibre));
  tint.set([k*(end?1.44:1),k,k*(end?.69:1)],i*3)
 }
 g.setAttribute('color',new T.BufferAttribute(tint,3));g.computeVertexNormals();return g
}
type Fixed={base:T.Matrix4;pose:T.Matrix4;color:number;exposed?:number};
type Loose={base:T.Matrix4;flight:Flight;color:number};
const oak=0x825037,coal=0x392625,gilt=0xefaf55,cut=0xd5955b;
const m=new T.Matrix4(),size=new T.Vector3();
export class TierWood {
 private attached:Fixed[]=[];
 private fragments:Loose[]=[];
 readonly mesh:T.InstancedMesh;
 constructor(bays:Bay[],quality:Quality){
  const high=quality==='high',rest=new T.Matrix4(),rand=seeded(175378),profile=stock();
  for(const b of bays){
   const {front,normal:n,axis,depth:d,width:w,top,loose}=b;
   const yaw=Math.atan2(n.x,n.z);
   const point=(x:number,y:number,z:number)=>front.clone().addScaledVector(axis,x).addScaledVector(n,z).add(new T.Vector3(0,y,0));
   const beam=(pose:T.Matrix4,x:number,y:number,z:number,l:number,h:number,r:number,color:number,a=0,tilt=0,exposed?:number)=>{
    const base=new T.Matrix4().compose(point(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(0,yaw+a,tilt,'YXZ')),new T.Vector3(l,h,r));
    this.attached.push({base,pose,color,exposed})
   };
   // Wall plate, doubled joist ends in the sockets and a dark beam across the front.
   beam(rest,0,.01,-d+.04,w*1.2,.206,.225,coal);
   beam(b.deck,0,.012,-.163,w,.142,.17,oak);
   for(const s of [-1,1]){
    const x=s*w*.37;
    beam(b.deck,x,.009,-d*.51,d,.163,.158,oak,Math.PI*.5);
    beam(rest,x,-.05,-d+.26,.74,.178,.18,coal,Math.PI*.5);
    if(top){
     // Two courses of joists under the outer ledge, the inner pieces
     // remaining in their wall sockets when the deck turns away.
     beam(rest,x,-.35,-d+.39,1.05,.15,.151,oak,Math.PI*.5,-.69);
     beam(b.deck,x,-.128,-d*.47,d*.85,.145,.132,0x71412a,Math.PI*.5)
    }
    if(loose){
     for(let i=0;i<(high?3:1);i++){
      const len=.23+rand()*.42;
      beam(b.deck,x+(rand()-.5)*.083,.068+rand()*.078,-.08+len*.27,len,.024+rand()*.035,.053,cut,Math.PI*.5,(rand()-.5)*.72,b.onset+.21)
     }
    }
   }
   // The plaster and velvet of the old mesh were one-sided. Leave a real
   // dark carcass and a return of gilt visible as each parapet peels forwards.
   const h=top?.88:.93;
   for(const chord of b.rim){
    const {mid,yaw:a,length:l}=chord;
    const facing=new T.Vector3(Math.sin(a),0,Math.cos(a));
    const trim=(y:number,z:number,H:number,D:number,color:number)=>{
     const centre=mid.clone().addScaledVector(facing,z);centre.y+=y;
     const base=new T.Matrix4().makeRotationY(a).scale(new T.Vector3(l*1.065,H,D)).setPosition(centre);
     b.rail.measure(profile.getAttribute('position'),0,undefined,base);
     this.attached.push({base,pose:b.rail.pose,color})
    };
    trim(h*.49,-.071,.9*h,.111,coal);
    trim(h-.042,-.063,.082,.113,oak);
    trim(h-.111,.027,.034,.042,0xb87b37);
    trim(.044,.014,.046,.036,0xc59147)
   }
   // Start from the lip in its deformed pose, not a random point in the pit.
   const count=(loose?5:2)*(high?2:1);
   for(let i=0;i<count;i++){
    const when=b.onset+.18+rand()*.41;
    b.apply(when);
    const x=(rand()-.5)*w*.88,large=loose&&i===0;
    const length=large?.8+rand()*.6:.105+rand()*.42;
    const width=large?.105:.03+.05*rand();
    const origin=point(x,i%2===0?h-.08:.115,.041).applyMatrix4(b.rail.pose);
    const speed=n.clone().multiplyScalar(1.56+rand()*1.57).addScaledVector(axis,(rand()-.5)*1.93);
    speed.y=rand()*1.23-.64;
    const flight=new Flight(when,origin,axis,speed,b.pitch*.43,5+rand()*6,(rand()-.5)*4,
      width*.5,width*.43,.17+rand()*.18,2.5*Math.sin(i*2.87+b.id*3.51));
    const base=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(length,width,width*.86));
    this.fragments.push({base,flight,color:i%4===1?gilt:i%3===0?oak:cut})
   }
  }
  this.fragments.sort((a,b)=>a.flight.start-b.flight.start);
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.84});
  const all=[...this.attached,...this.fragments];
  this.mesh=new T.InstancedMesh(profile,mat,all.length);
  this.mesh.name='tier_sockets_and_torn_wood';
  this.mesh.frustumCulled=false;
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  this.mesh.userData.fixedCount=this.attached.length;
  all.forEach((item,i)=>this.mesh.setColorAt(i,new T.Color(item.color)))
 }
 apply(t:number){
  let i=0;
  for(const item of this.attached){
   m.multiplyMatrices(item.pose,item.base);
   if(item.exposed!==undefined){
    const e=Math.max(.001,ease(0,.26,t-item.exposed));
    m.scale(size.set(e,e,e))
   }
   this.mesh.setMatrixAt(i++,m)
  }
  for(const item of this.fragments){
   if(t<item.flight.start)break;
   item.flight.place(t,m);
   this.mesh.setMatrixAt(i++,m.multiply(item.base))
  }
  this.mesh.count=i;this.mesh.instanceMatrix.needsUpdate=true
 }
 dispose(){
  this.mesh.dispose();this.mesh.geometry.dispose();
  (this.mesh.material as T.Material).dispose()
 }
}

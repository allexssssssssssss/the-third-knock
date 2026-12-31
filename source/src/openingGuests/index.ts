import {Box3,BufferGeometry,DoubleSide,Euler,Float32BufferAttribute,Group,Matrix4,Mesh,
 MeshBasicMaterial,MeshStandardMaterial,Object3D,Sphere,Vector3} from 'three';
import type {Quality} from '../contracts';
import {Sculpt,type Joint,tau,cos,sin} from '../theatre/vignetteSculpt';
import {identify,release} from '../finish/assembly';
import {ease,pulse} from '../director/math';
import {marksFor,shoe,onStreet,type Guest} from './plan';
import {fixed,torso,armAtRest} from './costume';
import {invite} from './invitation';
import {portrait} from './portrait';

class Visitor{
 private frame=new Matrix4();
 private tilt=new Matrix4();
 private shift=new Vector3();
 private angles=new Euler();
 private shoulders:Joint;
 private gaze:Joint;
 private arm?:ReturnType<typeof invite>;
 readonly parts:{id:string;start:number;waist:number;face:number;hand:number;end:number};
 constructor(private g:Guest,s:Sculpt){
  const start=s.count;
  fixed(s,g);s.transform(start,g.world);
  const waist=s.count,solo=g.rank===4;
  s.frame=this.frame;
  this.shoulders=s.joint(()=>{
   torso(s,g);
   if(!solo||g.gown)armAtRest(s,g,-1);
   if(!solo||!g.gown)armAtRest(s,g,1)
  });
  const face=s.count;
  this.gaze=s.joint(()=>portrait(s,g));
  const hand=s.count;
  if(solo)this.arm=invite(s,g);
  this.parts={id:g.id,start,waist,face,hand,end:s.count}
 }
 pose(t:number){
  const g=this.g,beat=t*(1.97+.39*g.turn)+g.phase;
  const breath=.004*sin(beat),turn=ease(.24+.062*g.i,1.96+.057*g.i,t),question=pulse(.19,.89,1.13,2.24,t);
  let forward=.018+.023*cos(.63*beat),yaw=.052*sin(.66*beat),roll=.020*g.turn;
  let glance=.17*g.turn+.11*cos(.51*beat),pitch=.037*sin(beat),incline=.029*g.turn;
  if(g.id==='invitation'){
   forward+=.146*question;yaw+=.14*turn;
   glance=.186-.081*turn;pitch=.122+.16*question;incline=-.058*question
  }else if(g.id==='fan'){
   const nod=pulse(1.48,2.03,2.23,2.96,t);
   yaw-=.19*turn;forward+=.067*nod;
   glance=-.167+.129*turn;pitch=-.103+.124*nod-.107*ease(2.6,3.54,t);incline=.076-.103*turn
  }else if(g.id==='neck'){
   glance=.005+.26*turn;pitch=-.177-.569*turn+.054*sin(beat);forward=-.047*turn
  }else if(g.id==='escort'){
   yaw-=.088*turn;glance=-.033-.561*turn;pitch=.134-.344*turn
  }else if(g.id==='side'||g.id==='threshold'||g.id==='bell'||g.id==='steps'){
   forward+=.063*turn;glance=(g.id==='side'?1:-1)*.34*(1-turn)
  }else if(g.id==='turn'||g.id==='wait'||g.id==='answer'){
   glance-=.27*turn;forward+=.055*question;pitch+=.084*question-.09*turn
  }
  // Body pivots about the hips. The soles and the weighted hems do not slide.
  this.tilt.makeRotationFromEuler(this.angles.set(forward,yaw,roll,'YXZ'));
  const pivot=this.shift.set(0,.965,0).applyMatrix4(this.tilt);
  this.tilt.setPosition(-pivot.x,.965+breath-pivot.y,-pivot.z);
  this.frame.multiplyMatrices(g.world,this.tilt);
  this.shoulders.turn(0,0,0);
  this.gaze.turn(0,g.gown?1.555:1.571,.054,glance,pitch,incline);
  this.arm?.(t)
 }
}

function contacts(people:Guest[],high:boolean){
 const position:number[]=[],rgba:number[]=[],indices:number[]=[],v=new Vector3();
 const n=high?10:7;
 for(const g of people){
  const skirt=g.gown,step=g.y>.25;
  for(const k of skirt?[0]:[-1,1]){
   const [x,z]=shoe(g,k);
   const p=position.length/3;
   for(let j=0;j<=n;j++){
    const a=tau*(j-1)/n,f=j?1:0;
    const rx=skirt?.435:.124,rz=skirt?.384:step?.144:.217;
    v.set(x+f*rx*sin(a),.0025,z+(skirt?-.04:step?.025:.014)+f*rz*cos(a)).applyMatrix4(g.world);
    position.push(v.x,v.y,v.z);rgba.push(.012,.006,.003,j?0:.83);
    if(j)indices.push(p,p+j,p+1+(j%n))
   }
  }
 }
 const geo=new BufferGeometry();
 geo.setAttribute('position',new Float32BufferAttribute(position,3));
 geo.setAttribute('color',new Float32BufferAttribute(rgba,4));
 geo.setIndex(indices);
 const mesh=new Mesh(geo,new MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 mesh.name='opening_ground_contact';return mesh
}
function company(root:Group,q:Quality){
 const plan=marksFor(q),sculpt=new Sculpt(q==='high');
 const players=plan.map(g=>new Visitor(g,sculpt));
 const geo=sculpt.finish();
 const body=new Mesh(geo,new MeshStandardMaterial({roughness:.80,side:DoubleSide,vertexColors:true}));
 body.name='opening_evening_dress';body.receiveShadow=true;
 body.userData.parts=players.map(p=>p.parts);
 // Shared bounds include hat brims and the entire fan arc in both passes.
 geo.boundingBox=new Box3(new Vector3(-27.46,.11,-2),new Vector3(7.7,2.7,9.45));
 geo.boundingSphere=geo.boundingBox.getBoundingSphere(new Sphere());
 root.add(body,contacts(plan,q==='high'));
 identify(root,'Invented opening-night guests, dress and conversation. Placement follows the existing street geometry.');
 return players
}

/** Pass source.view.time, the story score, and the opening-night flag.
 * No geometry or material is built on a visit to a cold site or a fire. */
export function createOpeningGuests(parent:Object3D,quality:Quality){
 const root=new Group();
 root.name='opening_guests';root.visible=false;
 parent.add(root);
 let actors:Visitor[]|undefined,disposed=false;
 function update(enabled:boolean,t:number){
  if(disposed)return;
  if(!onStreet(enabled,t)){if(root.visible)root.visible=false;return}
  actors??=company(root,quality);
  // The shot runs for 3.71 screen seconds across 2.71 score units.
  const seconds=(t-38.46)*(3.71/2.71);
  for(let i=0;i<actors.length;i++)actors[i].pose(seconds);
  root.visible=true
 }
 function dispose(){
  if(disposed)return;
  disposed=true;root.visible=false;
  release(root);root.clear();actors=undefined
 }
 return {root,update,dispose}
}

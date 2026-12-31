import * as T from 'three';
import {SITE,type Quality,type View} from '../contracts';
import {LAMP_FREEFALL_SEC} from '../kinetics';
import {contactTime} from './lampWreck';
import {COUNT,LINKS,SETTLED,STRANDS,STRIDE,SuspensionMotion,thickness} from './suspensionMotion';

// The opening holds above the benches and then runs backwards. Its
// actual drop already includes Stage's hold, unlike the score clock.
export function suspensionTime(view:View,experiment:number|null){
 if(experiment!==null)return experiment;
 if(view.time<8||view.fall.lamp<1)return (Math.sqrt(view.fall.lamp)-1)*LAMP_FREEFALL_SEC;
 return contactTime(view,null)
}

/** The detached suspension outlives Cascade's sparks and pieces of glass.
 * A single indexed skin takes over at release and remains through contact. */
export class Suspension{
 private motion=new SuspensionMotion();
 private mesh:T.Mesh;
 private position:T.BufferAttribute;
 private normal:T.BufferAttribute;
 private sides:number;
 private circle:Float64Array;
 private last=NaN;
 private hall=-1;
 private tangent=new T.Vector3();
 private prior=new T.Vector3();
 private u=new T.Vector3();
 private v=new T.Vector3();
 private turn=new T.Quaternion();
 constructor(private straight:T.Mesh,quality:Quality){
  const geo=new T.BufferGeometry(),sides=this.sides=quality==='high'?8:5;
  this.circle=new Float64Array(2*sides);
  for(let j=0;j<sides;j++){
   this.circle[2*j]=Math.cos(2*Math.PI*j/sides);
   this.circle[2*j+1]=Math.sin(2*Math.PI*j/sides)
  }
  const indices:number[]=[];
  for(let s=0;s<STRANDS;s++){
   const start=s*(LINKS+1)*sides,end=start+LINKS*sides;
   for(let base=start;base<end;base+=sides)for(let j=0;j<sides;j++){
    const a=base+j,b=base+(j+1)%sides;
    indices.push(a,b,a+sides,b,b+sides,a+sides)
   }
   for(let j=1;j<sides-1;j++)indices.push(start,start+j+1,start+j,end,end+j,end+j+1)
  }
  geo.setIndex(indices);
  this.position=new T.BufferAttribute(new Float32Array(COUNT*sides),3).setUsage(T.DynamicDrawUsage);
  this.normal=new T.BufferAttribute(new Float32Array(COUNT*sides),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',this.position);
  geo.setAttribute('normal',this.normal);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,3,0),7);
  this.mesh=new T.Mesh(geo,straight.material);
  this.mesh.name='suspension_fallen';
  this.mesh.userData={evidence:'invented',basis:'staged-lamp-break'};
  this.mesh.position.set(SITE.lamp[0],SITE.lampStopBottom,SITE.lamp[2]);
  this.mesh.castShadow=straight.castShadow;
  this.mesh.receiveShadow=straight.receiveShadow;
  this.mesh.visible=false;
  straight.parent!.add(this.mesh)
 }
 apply(view:View,experiment:number|null){
  const t=Math.min(SETTLED,suspensionTime(view,experiment));
  this.mesh.visible=view.fall.lamp>0;
  this.mesh.position.y=this.mesh.visible&&t<0?
   SITE.lampBottom-(SITE.lampBottom-SITE.lampStopBottom)*view.fall.lamp:SITE.lampStopBottom;
  // The intact state is reset by theatre.apply before Cascade on every seek.
  if(!this.mesh.visible)return;
  this.straight.visible=false;
  const hall=view.era==='ruin'?1:view.fall.hall;
  if(t===this.last&&hall===this.hall)return;
  this.last=t;this.hall=hall;
  const p=this.motion.sample(t,hall);
  const {u,v,prior,tangent,turn,sides,circle,position,normal}=this;
  let i=0;
  for(let s=0;s<STRANDS;s++){
   const base=s*STRIDE,end=base+LINKS*3,r=thickness(s);
   // Transport each circular section with the tangent. Start from the
   // cylinder's +Z seam, never from the last rendered frame.
   prior.set(0,1,0);u.set(0,0,1);
   for(let k=base;k<=end;k+=3){
    const a=Math.max(base,k-3),b=Math.min(end,k+3);
    tangent.set(p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]).normalize();
    u.applyQuaternion(turn.setFromUnitVectors(prior,tangent));
    v.crossVectors(tangent,u);
    prior.copy(tangent);
    for(let j=0;j<sides;j++){
     const c=circle[2*j],d=circle[2*j+1];
     const x=u.x*c+v.x*d,y=u.y*c+v.y*d,z=u.z*c+v.z*d;
     normal.setXYZ(i,x,y,z);
     position.setXYZ(i++,p[k]+r*x,p[k+1]+r*y,p[k+2]+r*z)
    }
   }
  }
  position.needsUpdate=true;normal.needsUpdate=true
 }
 dispose(){
  this.mesh.removeFromParent();
  this.mesh.geometry.dispose()
 }
}

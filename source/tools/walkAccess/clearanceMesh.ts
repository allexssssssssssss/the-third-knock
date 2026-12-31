import * as T from 'three';
import {type Run,type Quality,LAST_TICK} from '../../src/contracts';
import {viewFor} from '../../src/app/experiment';
import {createTheatre} from '../../src/theatre';
import {RoomSet} from '../../src/finish/room';
import {SectionHouse} from '../../src/finish/sectionHouse';
import {Fracture,releaseTimes} from '../../src/director/fracture';
import {TierFall} from '../../src/director/tierFall';
import {DomeFall} from '../../src/director/domeFall';
import {LampWreck} from '../../src/director/lampWreck';
import {grandLift} from '../../src/director/score';

export function makeFloor(quality:Quality){
 const scene=new T.Scene(),t=createTheatre(quality),room=new RoomSet(scene,t.root,quality);
 const section=new SectionHouse(quality),lamp=new LampWreck(t.root),fracture=new Fracture(t.root,quality);
 const tiers=new TierFall(t.root,quality),dome=new DomeFall(t.root,quality,{value:null});
 scene.add(t.root,section.root,fracture.root,tiers.root,dome.root);
 const pose=(run:Run,tick=LAST_TICK)=>{
  const v=viewFor(run,tick),frame=run.at(tick),times=releaseTimes(v,run,frame);
  t.apply(v);section.apply(v);room.apply(v,run.input,run,frame,grandLift(v.time,'experiment'));
  lamp.apply(v,times.lamp);fracture.apply(times,720,run.input.seed,true);tiers.apply(v,times);
  dome.apply(v,times,{t:v.time,day:.96,fire:0,smoke:0,haze:0,glow:0,burn:0,evening:0,ash:0},true);
  scene.updateMatrixWorld(true);
  return scene
 };
 function dispose(){
  lamp.dispose();dome.dispose();tiers.dispose();fracture.dispose();room.dispose();section.dispose();t.dispose();scene.clear()
 }
 return {pose,dispose}
}

export type XY=readonly [number,number];
type V=T.Vector3;
export type Face={name:string;id:number;pts:V[];x0:number;x1:number;z0:number;z1:number};
export function clip(p:V[],axis:'x'|'y'|'z',at:number,above:boolean){
 const out:V[]=[];
 let a=p[p.length-1];
 for(const b of p){
  const da=a[axis]-at,db=b[axis]-at;
  if(da*db<0)out.push(a.clone().lerp(b,-da/(db-da)));
  if(above?db>=0:db<=0)out.push(b);
  a=b
 }
 return out
}
export function face(name:string,id:number,pts:V[]):Face{
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
 for(const p of pts){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)}
 return {name,id,pts,x0,x1,z0,z1}
}
// The eye is 1.62 m over the local floor. Leave the toe kick and walkable treads out.
export function slices(scene:T.Scene,xMin:number,zMin:number,xMax:number,zMax:number,yMin:number,yMax:number){
 const matrix=new T.Matrix4(),b=new T.Box3(),result:Face[]=[];
 const bounds=new T.Box3(new T.Vector3(xMin,yMin,zMin),new T.Vector3(xMax,yMax,zMax));
 scene.traverseVisible(o=>{
  if(!(o instanceof T.Mesh)||o.material.visible===false||
   /_contact|threshold_light|auditorium_parterre_floor|stage_floor/.test(o.name))return;
  const g=o.geometry as T.BufferGeometry,p=g.getAttribute('position'),ix=g.index,dr=g.drawRange;
  const count=Math.min(ix?.count??p.count,dr.start+dr.count);
  if(!g.boundingBox)g.computeBoundingBox();
  const a=new T.Vector3(),b1=new T.Vector3(),c=new T.Vector3();
  const vertex=(q:V,i:number)=>q.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(matrix);
  for(let i=0;i<(o instanceof T.InstancedMesh?o.count:1);i++){
   if(o instanceof T.InstancedMesh){o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld)}
   else matrix.copy(o.matrixWorld);
   if(!b.copy(g.boundingBox!).applyMatrix4(matrix).intersectsBox(bounds))continue;
   for(let j=dr.start;j+2<count;j+=3){
    vertex(a,j);vertex(b1,j+1);vertex(c,j+2);
    if(Math.max(a.x,b1.x,c.x)<xMin||Math.min(a.x,b1.x,c.x)>xMax||
       Math.max(a.z,b1.z,c.z)<zMin||Math.min(a.z,b1.z,c.z)>zMax||
       Math.max(a.y,b1.y,c.y)<yMin||Math.min(a.y,b1.y,c.y)>yMax)continue;
    let pts=[a.clone(),b1.clone(),c.clone()];
    if(Math.min(a.y,b1.y,c.y)<yMin)pts=clip(pts,'y',yMin,true);
    if(Math.max(a.y,b1.y,c.y)>yMax)pts=clip(pts,'y',yMax,false);
    if(pts.length)result.push(face(o.name||o.parent?.name||'?',i,pts))
   }
  }
 });
 return result
}

function closest(x:number,z:number,a:V,b:V){
 const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
 return [a.x+t*dx,a.z+t*dz] as const
}
export function nearest(faces:Face[],x:number,z:number,max=1){
 let r=max,where:XY=[Infinity,Infinity],name='',id=-1;
 for(const face of faces){
  if(face.x0>x+r||face.x1<x-r||face.z0>z+r||face.z1<z-r)continue;
  const ps=face.pts;let a=ps[ps.length-1],inside=false;
  for(const b of ps){
   const q=closest(x,z,a,b),d=Math.hypot(q[0]-x,q[1]-z);
   if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
   if(d<r){where=q;r=d;name=face.name;id=face.id}
   a=b
  }
  if(inside)return {r:0,x,z,where:[x,z] as XY,name:face.name,id:face.id}
 }
 return {r,x,z,where,name,id}
}

export function line(faces:Face[],points:readonly XY[],spacing=.002){
 let best=nearest(faces,...points[0]);
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],n=Math.ceil(Math.hypot(dx,dz)/spacing);
  for(let j=1;j<=n;j++){
   const hit=nearest(faces,a[0]+dx*j/n,a[1]+dz*j/n,best.r);
   if(hit.r<best.r)best=hit
  }
 }
 return best
}

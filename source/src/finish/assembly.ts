import * as T from 'three';
import type {XYZ} from '../contracts';

/** Repeated carpentry and brasswork, batched by primitive. */
export class Assembly {
 private items:{p:T.Matrix4;c:number}[]=[];
 get count(){return this.items.length}
 box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0){
  const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
  this.items.push({p:new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d)),c})
 }
 link(from:XYZ,to:XYZ,w:number,d:number,c:number){
  const a=new T.Vector3(...from),b=new T.Vector3(...to),v=b.clone().sub(a);
  if(v.lengthSq()<1e-9)return;
  const dims=new T.Vector3(w,v.length(),d);
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  this.items.push({p:new T.Matrix4().compose(a.lerp(b,.5),q,dims),c})
 }
 build(name:string,mat:T.Material,geo:T.BufferGeometry=new T.BoxGeometry()){
  const o=new T.InstancedMesh(geo,mat,this.items.length);o.name=name;
  this.items.forEach(({p,c},i)=>{o.setMatrixAt(i,p);o.setColorAt(i,new T.Color(c))});
  o.receiveShadow=true;o.castShadow=true;o.computeBoundingSphere();
  return o
 }
}
export function identify(root:T.Object3D,basis:string){
 root.traverse(o=>Object.assign(o.userData,{evidence:'invented',basis}))
}
export function release(root:T.Object3D){
 const geo=new Set<T.BufferGeometry>(),mat=new Set<T.Material>();
 root.traverse(o=>{
  if(o instanceof T.InstancedMesh)o.dispose();
  if(o instanceof T.Mesh){
   geo.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))mat.add(m)
  }
 });
 geo.forEach(g=>g.dispose());mat.forEach(m=>m.dispose());root.removeFromParent()
}

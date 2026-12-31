import {Mesh,Vector3,Matrix4,Box3,Ray} from 'three';

// Broad phase in world coordinates, exact segment/triangle tests in
// the other half's local coordinates. No material-side culling.
export function cuts(m:Mesh,n:Mesh){
 const box=new Box3().setFromObject(n,true);
 if(!box.intersectsBox(new Box3().setFromObject(m,true)))return false;
 const mat=new Matrix4().copy(n.matrixWorld).invert().multiply(m.matrixWorld);
 const p=m.geometry.attributes.position,q=n.geometry.attributes.position;
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3(),e=new Vector3(),h=new Vector3();
 const ray=new Ray(),extent=n.geometry.boundingBox!;
 for(let i=0;i<p.count;i++){
  a.fromBufferAttribute(p,i).applyMatrix4(mat);
  b.fromBufferAttribute(p,i%3===2?i-2:i+1).applyMatrix4(mat);
  if((a.x<extent.min.x&&b.x<extent.min.x)||(a.x>extent.max.x&&b.x>extent.max.x))continue;
  const len=b.distanceTo(a);
  ray.origin.copy(a);ray.direction.subVectors(b,a).normalize();
  for(let k=0;k<q.count;k+=3){
   const x=q.getX(k),y=q.getX(k+1),z=q.getX(k+2);
   if(Math.max(a.x,b.x)<Math.min(x,y,z)||Math.min(a.x,b.x)>Math.max(x,y,z))continue;
   c.fromBufferAttribute(q,k);d.fromBufferAttribute(q,k+1);e.fromBufferAttribute(q,k+2);
   if(ray.intersectTriangle(c,d,e,false,h)&&h.distanceTo(a)>1e-7&&h.distanceTo(a)<len-1e-7)return true
  }
 }
 return false
}

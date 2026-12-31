import {Box3,BufferAttribute,DynamicDrawUsage,Sphere,type BufferGeometry} from 'three';

/** These are indexed triangles with three different indices per triangle and
 * tightly packed Float32 positions. Accumulate area-weighted normals in index
 * order, rounding at every addition exactly as a BufferAttribute would. */
export function finishSilk(g:BufferGeometry){
 const p=g.getAttribute('position').array as Float32Array;
 const i=g.index!.array;
 let normal=g.getAttribute('normal');
 if(!normal){
  normal=new BufferAttribute(new Float32Array(p.length),3).setUsage(DynamicDrawUsage);
  g.setAttribute('normal',normal)
 }
 const n=normal.array as Float32Array;n.fill(0);
 for(let k=0;k<i.length;k+=3){
  const a=i[k]*3,b=i[k+1]*3,c=i[k+2]*3;
  const bx=p[b],by=p[b+1],bz=p[b+2];
  const u=p[c]-bx,v=p[c+1]-by,w=p[c+2]-bz;
  const x=p[a]-bx,y=p[a+1]-by,z=p[a+2]-bz;
  const nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x;
  n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
  n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
  n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz
 }
 // The box, sphere and normals depend on the same pose. Reuse the objects,
 // and centre the sphere on the box just as the general-purpose path does.
 const box=g.boundingBox??=new Box3();
 let lx=Infinity,ly=Infinity,lz=Infinity,hx=-Infinity,hy=-Infinity,hz=-Infinity;
 for(let k=0;k<n.length;k+=3){
  const nx=n[k],ny=n[k+1],nz=n[k+2];
  const scale=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
  n[k]=nx*scale;n[k+1]=ny*scale;n[k+2]=nz*scale;
  const x=p[k],y=p[k+1],z=p[k+2];
  lx=Math.min(lx,x);ly=Math.min(ly,y);lz=Math.min(lz,z);
  hx=Math.max(hx,x);hy=Math.max(hy,y);hz=Math.max(hz,z)
 }
 normal.needsUpdate=true;
 box.min.set(lx,ly,lz);box.max.set(hx,hy,hz);
 const sphere=g.boundingSphere??=new Sphere();
 const centre=box.getCenter(sphere.center);
 let far=0;
 for(let k=0;k<p.length;k+=3){
  const x=centre.x-p[k],y=centre.y-p[k+1],z=centre.z-p[k+2];
  far=Math.max(far,x*x+y*y+z*z)
 }
 sphere.radius=Math.sqrt(far)
}

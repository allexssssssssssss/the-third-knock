import * as T from 'three';
import {portals,passageTop,type Portal} from './survey';

/** Subtract a radial tunnel from actual triangle buffers. No alpha, late
 * stencil, or painted doorway. The hole also exists in the depth pass,
 * shadow maps and the raycaster. Uncut vertices retain their attributes. */
function volume(p:Portal){
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw),d=p.w*.5+.006,along=s*p.x+c*p.z,lateral=c*p.x-s*p.z;
 // Each signed distance is non-negative in the opening.
 return [[0,-1,0,passageTop(p)],[s,0,c,.61-along],[c,0,-s,d-lateral],[-c,0,s,d+lateral],[-s,0,-c,4.18+along]]
}
const cuts=portals.map(volume);
export function pierce(geo:T.BufferGeometry){
 const pos=geo.getAttribute('position');
 if(!pos)return;
 if(!geo.boundingBox)geo.computeBoundingBox();
 if(geo.boundingBox!.min.y>=2.6)return;
 const names=Object.keys(geo.attributes);
 const attrs=names.map(n=>geo.getAttribute(n) as T.BufferAttribute);
 const size=attrs.map(a=>a.itemSize);
 const index=geo.index?.array;
 const count=index?.length??pos.count;
 const heights=pos.array;
 const fields=attrs.map(()=>[] as number[]);
 const xyz=names.indexOf('position');
 const get=(i:number,k:number)=>i<pos.count?heights[3*i+k]:fields[xyz][3*(i-pos.count)+k];
 const added=()=>pos.count+fields[xyz].length/3;
 const append=(a:number,b:number,t:number)=>{
  const id=added();
  for(let j=0;j<attrs.length;j++){
   const old=attrs[j].array,f=fields[j],n=size[j];
   for(let k=0;k<n;k++){
    const x=a<pos.count?old[n*a+k]:f[n*(a-pos.count)+k],y=b<pos.count?old[n*b+k]:f[n*(b-pos.count)+k];
    f.push(x+(y-x)*t)
   }
  }
  return id
 };
 const out:number[]=[];
 const addTriangle=(a:number,b:number,c:number)=>{if(a!==b&&b!==c&&c!==a)out.push(a,b,c)};
 const dist=(i:number,h:number[])=>get(i,0)*h[0]+get(i,1)*h[1]+get(i,2)*h[2]+h[3];
 function cut(a:number,b:number,c:number,from:number){
  for(let j=from;j<cuts.length;j++){
   const planes=cuts[j];
   let skip=false;
   for(const h of planes)if(dist(a,h)<0&&dist(b,h)<0&&dist(c,h)<0){skip=true;break}
   if(skip)continue;
   // At each plane keep the outside polygon. Only the remaining interior
   // continues to the next plane. The final intersection is discarded.
   let inside=[a,b,c];
   for(const h of planes){
    let prev=inside[inside.length-1],u=dist(prev,h);
    const keep:number[]=[],next:number[]=[];
    for(const v of inside){
     const t=dist(v,h);
     if((t<0)!==(u<0)){
      const midpoint=append(prev,v,u/(u-t));
      keep.push(midpoint);next.push(midpoint)
     }
     if(t<0)keep.push(v);else next.push(v);
     prev=v;u=t;
    }
    for(let k=2;k<keep.length;k++)cut(keep[0],keep[k-1],keep[k],j+1);
    if(next.length<3)return;
    inside=next
   }
   return
  }
  addTriangle(a,b,c)
 }
 for(let i=0;i<count;i+=3){
  const a=index?.[i]??i,b=index?.[i+1]??i+1,c=index?.[i+2]??i+2;
  if(Math.min(heights[a*3+1],heights[b*3+1],heights[c*3+1])>2.6)addTriangle(a,b,c);
  else cut(a,b,c,0)
 }
 if(!fields[xyz].length&&out.length===count)return;
 for(let i=0;i<attrs.length;i++){
  const v=attrs[i],array=new Float32Array(v.array.length+fields[i].length);
  array.set(v.array);array.set(fields[i],v.array.length);
  geo.setAttribute(names[i],new T.BufferAttribute(array,size[i]))
 }
 geo.setIndex(out);
 geo.computeBoundingBox();geo.computeBoundingSphere()
}
const details=new Set(['hall_bay_ornaments','hall_columns','hall_sconce_brackets','hall_sconce_globes','hall_box_swags']);
function moveClear(o:T.InstancedMesh){
 let n=0;
 const m=new T.Matrix4(),b=new T.Box3(),pt=new T.Vector3();
 if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
 for(let i=0;i<o.count;i++){
  o.getMatrixAt(i,m);b.copy(o.geometry.boundingBox!).applyMatrix4(m);
  b.getCenter(pt);let blocks=false;
  if(b.min.y<2.55){
   for(const p of portals){
    const u=(pt.x-p.x)*Math.cos(p.yaw)-(pt.z-p.z)*Math.sin(p.yaw);
    if(Math.abs(u)<p.w*.5+(o.name==='hall_bay_ornaments'?.73:.32)&&Math.hypot(pt.x-p.x,pt.z-p.z)<3.53){blocks=true;break}
   }
  }
  if(blocks)continue;
  if(i!==n)o.setMatrixAt(n,m);
  n++
 }
 o.count=n;o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere()
}
export function cutPassages(theatre:T.Group){
 const done=new Set<T.BufferGeometry>();
 theatre.traverse(o=>{
  if(o instanceof T.InstancedMesh){if(details.has(o.name))moveClear(o);return}
  if(!(o instanceof T.Mesh)||done.has(o.geometry))return;
  if(!/^hall_(left|rear|right|upper|timber)_|^auditorium_outer_shell$/.test(o.name))return;
  done.add(o.geometry);pierce(o.geometry)
 })
}

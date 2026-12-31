import {Box3,BufferGeometry,Group,InstancedMesh,Matrix4,Object3D} from 'three';
import {SITE} from '../contracts';
import {benchCells,benchPose} from '../finish/parterre';

type Piece={
 geometry:BufferGeometry;matrix:Matrix4;box:Box3;mark:number;points?:Float64Array
};

// A half-metre bin contains candidates, never a support height.
const cell=(x:number)=>Math.floor(x*2);
const key=(x:number,z:number)=>x+64*z;

// Snapshot even if the renderer has not visited the group yet. The live
// matrices, including their update flags, must not be changed by sampling.
function worldOf(o:Object3D){
 const result=new Matrix4(),m=new Matrix4();
 for(let p:Object3D|null=o;p;p=p.parent){
  if(!p.matrixWorldAutoUpdate){result.premultiply(p.matrixWorld);break}
  result.premultiply(p.matrixAutoUpdate?m.compose(p.position,p.quaternion,p.scale):p.matrix)
 }
 return result
}

function transform(g:BufferGeometry,m:Matrix4,out:Float64Array){
 const a=g.getAttribute('position'),e=m.elements;
 for(let i=0,j=0;i<a.count;i++,j+=3){
  const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
  out[j]=e[0]*x+e[4]*y+e[8]*z+e[12];
  out[j+1]=e[1]*x+e[5]*y+e[9]*z+e[13];
  out[j+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
 }
 return out
}

// The glass is flat shaded: many facets duplicate exactly the same corner.
// Reuse each projection and clearance once per candidate rail triangle.
function profile(g:BufferGeometry){
 const pos=g.getAttribute('position'),index=g.index?.array;
 const unique=new Map<string,number>(),points:number[]=[];
 const {start,count}=g.drawRange;
 const end=Math.min(start+count,index?.length??pos.count),f=new Uint32Array(Math.max(0,end-start));
 for(let j=start;j<end;j++){
  const i=index?index[j]:j;
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),key=x+' '+y+' '+z;
  if(!unique.has(key)){unique.set(key,points.length);points.push(x,y,z)}
  f[j-start]=unique.get(key)!
 }
 return {f,points}
}

// Clip in the supporting triangle's barycentric coordinates (u,v,1-u-v).
// The third component interpolates vertical clearance along each cut.
function clip(p:Float64Array,n:number,out:Float64Array,edge:number){
 let k=0;
 for(let i=0,j=n-3;i<n;j=i,i+=3){
  const a=edge===2?1-p[j]-p[j+1]:p[j+edge],b=edge===2?1-p[i]-p[i+1]:p[i+edge];
  if((a<0)!==(b<0)){
   const t=a/(a-b);
   out[k++]=p[j]+(p[i]-p[j])*t;out[k++]=p[j+1]+(p[i+1]-p[j+1])*t;
   out[k++]=p[j+2]+(p[i+2]-p[j+2])*t
  }
  if(b>=0){out[k++]=p[i];out[k++]=p[i+1];out[k++]=p[i+2]}
 }
 return k
}

/** One snapshot, taken after Parterre.apply(). Bench skins stay in their posed
 * instance frames. Only actual overlapping triangles can hold a falling piece.
 * Passing hall samples lamp=1 at that endpoint without posing the live benches.
 * Bench and glass geometries stay immutable for the life of this snapshot. */
export class GlassBed{
 private bins=new Map<number,Piece[]>();
 private stamp=0;
 private shapes=new WeakMap<BufferGeometry,ReturnType<typeof profile>>();
 private coordinates=new Float64Array(0);
 private masks=new Uint8Array(0);
 private minX=0;private minZ=0;private maxX=0;private maxZ=0;private minY=0;
 private bounds=new Box3();
 private points=new Float64Array(0);
 private polys=[new Float64Array(24),new Float64Array(24)];
 // Top plane of the raked board box in finish/parterre.ts when tested in isolation.
 private dx=0;
 private dz=.014/.553;
 private base=-1.016+.1035*Math.hypot(1,this.dz)-11.66*this.dz;

 constructor(root:Group,hall?:0|1){
  const room=root.getObjectByName('debret_parterre')??root.parent?.children.find(o=>o.name==='debret_parterre');
  if(!room||(!room.visible&&hall===undefined))return;
  const frame=new Matrix4(),pad=new Matrix4(),bits=new Float32Array(16);
  const boards=room.getObjectByName('raked_boards');
  if(boards instanceof InstancedMesh&&boards.visible&&boards.count){
   // Instance zero is the single pit deck. The remaining steps start beyond the fall area.
   boards.getMatrixAt(0,frame);frame.premultiply(worldOf(boards));
   const e=frame.elements;
   this.dx=-e[4]/e[5];this.dz=-e[6]/e[5];
   this.base=e[13]+e[5]*.5-this.dx*(e[12]+e[4]*.5)-this.dz*(e[14]+e[6]*.5)
  }
  for(const split of [false,true]){
   const label=split?'numbered_stalls':'continuous_benches';
   const batch=(tag:string)=>{
    const o=room.getObjectByName(label+tag);
    if(!(o instanceof InstancedMesh)||!o.visible)return;
    const g:BufferGeometry=o.geometry;
    const box=g.boundingBox??new Box3().setFromArray(g.getAttribute('position').array);
    return {o,g,box,world:worldOf(o)}
   };
   const wood=batch('_joinery'),cloth=batch('_upholstery');
   if(!wood&&!cloth)continue;
   const cells=hall===undefined?undefined:benchCells(split);
   const add=(part:ReturnType<typeof batch>,i:number,m:Matrix4)=>{
    if(!part||i>=part.o.count)return;
    if(hall===undefined)part.o.getMatrixAt(i,m);
    else {m.toArray(bits,0);m.fromArray(bits)} // setMatrixAt stores the pose as Float32
    this.insert(part.g,m.premultiply(part.world),part.box)
   };
   const n=Math.max(wood?.o.count??0,cloth?.o.count??0);
   for(let i=0;i<n;i++){
    if(hall!==undefined&&cells)benchPose(cells[i],1,hall,frame,pad);
    add(wood,i,frame);add(cloth,i,pad)
   }
  }
 }

 private insert(geometry:BufferGeometry,m:Matrix4,box:Box3){
  const posed=this.bounds.copy(box).applyMatrix4(m),{min,max}=posed;
  if(max.x< -4.5||min.x>4.5||max.z<5.5||min.z>15.5)return;
  const piece:Piece={geometry,matrix:m.clone(),box:posed.clone(),mark:0};
  for(let x=cell(min.x);x<=cell(max.x);x++)for(let z=cell(min.z);z<=cell(max.z);z++){
   const id=key(x,z),bin=this.bins.get(id);
   if(bin)bin.push(piece);else this.bins.set(id,[piece])
  }
 }

 /** Signed world Y correction for a rigid vertical drop. Neither input is modified. */
 lift(mesh:BufferGeometry,world:Matrix4):number{
  let shape=this.shapes.get(mesh);
  if(!shape){shape=profile(mesh);this.shapes.set(mesh,shape)}
  const {f:faces,points:local}=shape,count=local.length,e=world.elements;
  if(count===0)return 0;
  if(this.points.length<count){
   this.points=new Float64Array(count);
   this.coordinates=new Float64Array(count);this.masks=new Uint8Array(count)
  }
  const p=this.points;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minY=Infinity,best=-Infinity;
  for(let i=0;i<count;i+=3){
   const X=local[i],Y=local[i+1],Z=local[i+2];
   const x=p[i]=e[0]*X+e[4]*Y+e[8]*Z+e[12];
   const y=p[i+1]=e[1]*X+e[5]*Y+e[9]*Z+e[13];
   const z=p[i+2]=e[2]*X+e[6]*Y+e[10]*Z+e[14];
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
   minY=Math.min(minY,y);
   best=Math.max(best,Math.max(SITE.floor,this.base+this.dx*x+this.dz*z)-y)
  }
  this.minX=minX;this.minZ=minZ;this.maxX=maxX;this.maxZ=maxZ;this.minY=minY;
  const stamp=++this.stamp;
  for(let x=cell(minX);x<=cell(maxX);x++)for(let z=cell(minZ);z<=cell(maxZ);z++){
   const bin=this.bins.get(key(x,z));
   if(!bin)continue;
   for(const piece of bin){
    if(piece.mark===stamp)continue;
    piece.mark=stamp;
    const {min,max}=piece.box;
    if(max.x<minX||min.x>maxX||max.z<minZ||min.z>maxZ||max.y<=minY+best)continue;
    const g=piece.geometry,idx=g.index?.array;
    const b=piece.points??=transform(g,piece.matrix,new Float64Array(g.getAttribute('position').count*3));
    const {start,count:limit}=g.drawRange,end=Math.min(start+limit,idx?.length??b.length/3);
    for(let f=start;f+2<end;f+=3){
     const i=idx?3*idx[f]:3*f,j=idx?3*idx[f+1]:i+3,k=idx?3*idx[f+2]:i+6;
     const high=Math.max(b[i+1],b[j+1],b[k+1]);
     if(high<=minY+best)continue;
     const l=Math.min(b[i],b[j],b[k]),r=Math.max(b[i],b[j],b[k]);
     if(r<minX||l>maxX)continue;
     const s=Math.min(b[i+2],b[j+2],b[k+2]),t=Math.max(b[i+2],b[j+2],b[k+2]);
     if(t<minZ||s>maxZ)continue;
     best=this.support(b,i,j,k,faces,count,best)
    }
   }
  }
  return best
 }

 private support(b:Float64Array,i:number,j:number,k:number,
  faces:Uint32Array,count:number,best:number){
  const x=b[i],y=b[i+1],z=b[i+2],bx=b[j]-x,bz=b[j+2]-z,cx=b[k]-x,cz=b[k+2]-z;
  const det=bx*cz-bz*cx;
  if(Math.abs(det)<1e-13)return best; // vertical faces have no support area
  const ux=cz/det,uz=-cx/det,vx=-bz/det,vz=bx/det,uy=b[j+1]-y,vy=b[k+1]-y;
  // The maximum of each affine half-space (and of the supporting plane)
  // over the glass bounds occurs at one of its four projected corners.
  const xl=this.minX-x,xh=this.maxX-x,zl=this.minZ-z,zh=this.maxZ-z;
  const wx=ux+vx,wz=uz+vz,dx=ux*uy+vx*vy,dz=uz*uy+vz*vy;
  if(y+dx*(dx>0?xh:xl)+dz*(dz>0?zh:zl)<=this.minY+best||
    ux*(ux>0?xh:xl)+uz*(uz>0?zh:zl)<0||vx*(vx>0?xh:xl)+vz*(vz>0?zh:zl)<0||
    wx*(wx>0?xl:xh)+wz*(wz>0?zl:zh)>1)return best;
  const a=this.polys[0],temp=this.polys[1],p=this.points,uv=this.coordinates,masks=this.masks;
  let max=-Infinity,all=7;
  for(let h=0;h<count;h+=3){
   const X=p[h]-x,Z=p[h+2]-z;
   const u=uv[h]=ux*X+uz*Z,v=uv[h+1]=vx*X+vz*Z;
   const gap=uv[h+2]=y+u*uy+v*vy-p[h+1];
   const outside=masks[h]=(u<0?1:0)|(v<0?2:0)|(u+v>1?4:0);
   all&=outside;max=Math.max(max,gap);
   if(!outside)best=Math.max(best,gap)
  }
  if(all||max<=best)return best;
  for(let f=0;f+2<faces.length;f+=3){
   const i=faces[f],j=faces[f+1],k=faces[f+2];
   if((masks[i]&masks[j]&masks[k])||(uv[i+2]<=best&&uv[j+2]<=best&&uv[k+2]<=best))continue;
   for(let h=0;h<3;h++){a[h]=uv[i+h];a[h+3]=uv[j+h];a[h+6]=uv[k+h]}
   // An edge may touch the rail even when none of the six vertices lies inside.
   const cuts=masks[i]|masks[j]|masks[k];
   let m=9,current=a,spare=temp;
   for(let edge=0;edge<3&&m;edge++)if(cuts&(1<<edge)){
    m=clip(current,m,spare,edge);
    const swap=current;current=spare;spare=swap
   }
   for(let d=2;d<m;d+=3)best=Math.max(best,current[d])
  }
  return best
 }
}

import * as T from 'three';

type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const byte=(x:number)=>Math.round(255*clamp(x));
const size=256;

// The first row contains the actual creases of the faceted glass. Two
// co-planar triangles on a single bevel must not leave a diagonal line.
function facets(glass:T.BufferGeometry,bytes:Uint8Array){
 const p=glass.getAttribute('position'),n=glass.getAttribute('normal');
 if(glass.index||p.count>size)throw new Error('Unsupported cut of the lamp glass');
 const links=new Map<string,number>(),a=new T.Vector3(),b=new T.Vector3();
 const key=(i:number)=>p.getX(i)+','+p.getY(i)+','+p.getZ(i);
 for(let i=0;i<p.count;i+=3){
  for(let k=0;k<3;k++){
   const u=key(i+(k+1)%3),v=key(i+(k+2)%3),edge=u<v?u+'|'+v:v+'|'+u;
   const pair=links.get(edge);
   if(pair===undefined)links.set(edge,i+k);
   else{
    const cosine=a.fromBufferAttribute(n,i).dot(b.fromBufferAttribute(n,pair));
    for(const j of [pair,i+k]){
     const channel=j%3,start=j-channel;
     // Interpolate a barycentric distance from the opposite corner.
     for(let q=0;q<3;q++){
      const index=(start+q)*4;
      bytes[index+channel]=cosine>.99999||q===channel?255:0;
      bytes[index+3]=Math.max(bytes[index+3],byte((1-cosine)*3.2))
     }
    }
   }
  }
 }
}

// A repeated vertex in the intact triangle soup is a break edge only if
// two formerly coincident copies actually separate in the folded frame.
function twins(p:Attribute){
 const seen=new Map<number,number>(),root=new Int32Array(p.count);
 const pack=(x:number)=>Math.round(x*10000)+32768;
 for(let i=0;i<p.count;i++){
  const hash=(pack(p.getX(i))*65536+pack(p.getY(i)))*65536+pack(p.getZ(i));
  const other=seen.get(hash);
  if(other===undefined)seen.set(hash,i);
  root[i]=other??i
 }
 return root
}

function length2(p:Attribute,i:number,j:number){
 const x=p.getX(i)-p.getX(j),y=p.getY(i)-p.getY(j),z=p.getZ(i)-p.getZ(j);
 return x*x+y*y+z*z
}

// Extra data stays in a private vertex lookup. Neither pose gains an
// attribute, a group or a new material slot. One RGBA byte tuple per vertex.
export class WearMap{
 readonly texture:T.DataTexture;
 private readonly rest:Attribute;
 private readonly root:Int32Array;
 private readonly bytes:Uint8Array;
 private revision=-1;
 constructor(intact:T.BufferGeometry,glass:T.BufferGeometry){
  const pos=this.rest=intact.getAttribute('position'),n=intact.getAttribute('normal');
  if(intact.index||pos.count%3)throw new Error('Unsupported lamp frame');
  const height=Math.ceil(pos.count/size)+1;
  this.root=twins(pos);
  const bytes=this.bytes=new Uint8Array(4*size*height);
  facets(glass,bytes);
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=pos.getZ(i),k=4*(i+size);
   const outward=(x*n.getX(i)+z*n.getZ(i))/Math.max(.001,Math.hypot(x,z));
   bytes[k+2]=byte(.14+.82*outward+.22*n.getY(i));
   bytes[k+3]=byte(pos.getY(i)/3.2)
  }
  this.texture=new T.DataTexture(bytes,size,height,T.RGBAFormat,T.UnsignedByteType);
  this.texture.name='impact_wear_lookup';
 }
 update(folded:T.BufferGeometry){
  const p=folded.getAttribute('position') as T.BufferAttribute;
  if(this.revision===p.version)return;
  this.revision=p.version;
  const bytes=this.bytes,base=this.rest;
  for(let i=0;i<p.count;i+=3){
   // Relative changes in edge lengths reject translation and rigid tilt.
   // This is a material mask, not a second fracture simulation.
   let bend=0;
   for(let j=0;j<3;j++){
    const u=i+j,v=i+(j+1)%3;
    const d=length2(base,u,v);
    if(d>1e-8)bend=Math.max(bend,Math.abs(Math.sqrt(length2(p,u,v)/d)-1));
   }
   const red=byte((bend-.045)/.31);
   for(let j=i;j<i+3;j++){
    const k=4*(j+size),root=this.root[j];
    bytes[k]=red;
    if(root===j)bytes[k+1]=0;
    else if(length2(p,j,root)>.02*.02)bytes[4*(size+root)+1]=255;
   }
  }
  for(let j=0;j<p.count;j++)bytes[4*(size+j)+1]=bytes[4*(size+this.root[j])+1];
  this.texture.needsUpdate=true
 }
 dispose(){this.texture.dispose()}
}

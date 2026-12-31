import {BufferGeometry,Color,BufferAttribute} from 'three';
import type {Quality} from '../contracts';
import {slate,shade,cream,ashlar,variation} from '../street/kit';

// Existing Cut batches are indexed boxes, individual quads and (for the
// pots and gables) other triangles. Read the actual dimensions, including
// the two opposite orientations of the courtyard and distant streets.
type P=[number,number,number];
type Block={start:number;first:number;x:number;y:number;z:number;w:number;h:number;d:number;rgb:number};
type Opening={u:number;y:number;a:number;b:number;glowing?:boolean;rgb:number;seed:number};
type Face={nx:number;nz:number;distance:number;left:number;right:number;top:number;holes:Opening[];wall:Block};
const near=(x:number,y:number)=>Math.abs(x-y)<.0001;
const dye=new Color();
const rentalPane=0x30454d;
const sillDepth=.166;
const angle=(n:number)=>n>0?0:1;
const houseKey=(x:number,y:number,z:number)=>variation(Math.round(15*x+51*y+143*z));

class Patch{
 pos:Float32Array;
 rgb:Float32Array;
 normal:Float32Array;
 trim:Float32Array;
 readonly index:Int32Array;
 private append:number[]=[];
 private used:number;
 readonly blocks:Block[]=[];
 readonly panes:Opening[]=[];
 private free:number[]=[];
 constructor(g:BufferGeometry){
  const a=g.attributes;
  this.used=a.position.count;
  const n=Math.ceil(this.used*1.1);
  this.pos=new Float32Array(3*n);this.pos.set(a.position.array);
  this.normal=new Float32Array(3*n);this.normal.set(a.normal.array);
  this.rgb=new Float32Array(3*n);this.rgb.set(a.color.array);
  this.trim=new Float32Array(4*n);
  const ids=this.index=new Int32Array(g.index!.array);
  for(let i=0;i<ids.length;){
   const f=ids[i];
   // BoxGeometry (one segment), six consecutive four-vertex faces.
   if(ids[i+1]===f+2&&ids[i+2]===f+1&&ids[i+30]===f+20&&ids[i+35]===f+21){
    const [x,y,z,w,h,d]=this.bounds(f,24);
    const rgb=dye.fromArray(this.rgb,3*f).getHex();
    this.blocks.push({start:i,first:f,x,y,z,w,h,d,rgb});
    i+=36
   }else if(ids[i+1]===f+1&&ids[i+2]===f+2&&ids[i+3]===f&&ids[i+4]===f+2&&ids[i+5]===f+3&&
     dye.fromArray(this.rgb,3*f).getHex()===rentalPane){
    const [u,y,,w,h]=this.bounds(f,4);
    this.panes.push({u,y,a:w/2,b:h/2,rgb:rentalPane,seed:houseKey(u,y,0)});
    this.hide(i);i+=6
   }else i+=3
  }
 }
 bounds(f:number,n:number){
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  for(let i=f*3;i<(f+n)*3;i+=3){
   const a=this.pos[i],b=this.pos[i+1],c=this.pos[i+2];
   x=Math.min(x,a);y=Math.min(y,b);z=Math.min(z,c);
   X=Math.max(X,a);Y=Math.max(Y,b);Z=Math.max(Z,c)
  }
  return [(x+X)/2,(y+Y)/2,(z+Z)/2,X-x,Y-y,Z-z]
 }
 // Cut gives every box face and pane four private consecutive vertices.
 // Reuse these slots so a full street of new reveals fits the old buffer.
 hide(i:number,n=6){
  for(let j=i;j<i+n;j+=6)this.free.push(this.index[j]);
  this.index.fill(-1,i,i+n)
 }
 mark(b:Block,kind:number,seed=houseKey(b.x,b.y,b.z)){
  for(let i=b.first;i<b.first+24;i++){
   const x=this.pos[3*i]-b.x,y=this.pos[3*i+1]-b.y,z=this.pos[3*i+2]-b.z;
   const uv=kind===2?[x,z]:kind===1||kind===3?[x+z,b.h/2-y]:[x/b.w+.5,y/b.h+.5];
   this.trim[4*i]=uv[0];this.trim[4*i+1]=uv[1];this.trim[4*i+2]=kind;this.trim[4*i+3]=seed
  }
 }
 quad(a:P,b:P,c:P,d:P,rgb:number,kind=0,key=0,top=0){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],
   ex=d[0]-a[0],ey=d[1]-a[1],ez=d[2]-a[2];
  const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex,len=Math.hypot(nx,ny,nz);
  if(len<.0000001)return;
  const i=this.free.pop()??this.used;
  if(i===this.used){
   this.used+=4;
   if(this.used*3>this.pos.length){
    const grow=(a:Float32Array,n:number)=>{const copy=new Float32Array(n*this.used*2);copy.set(a);return copy};
    this.pos=grow(this.pos,3);this.normal=grow(this.normal,3);this.rgb=grow(this.rgb,3);this.trim=grow(this.trim,4)
   }
  }
  dye.setHex(rgb);
  let vert=i;
  for(const p of [a,b,c,d]){
   const j=3*vert,k=4*vert;
   this.pos[j]=p[0];this.pos[j+1]=p[1];this.pos[j+2]=p[2];
   this.normal[j]=nx/len;this.normal[j+1]=ny/len;this.normal[j+2]=nz/len;
   this.rgb[j]=dye.r;this.rgb[j+1]=dye.g;this.rgb[j+2]=dye.b;
   if(kind===1||kind===8){this.trim[k]=p[0]+p[2];this.trim[k+1]=top-p[1]}
   else{this.trim[k]=p===a||p===d?0:1;this.trim[k+1]=p===a||p===b?0:1}
   this.trim[k+2]=kind;this.trim[k+3]=key;vert++
  }
  this.append.push(i,i+1,i+2);
  if(c[0]!==d[0]||c[1]!==d[1]||c[2]!==d[2])this.append.push(i,i+2,i+3)
 }
 finish(){
  const g=new BufferGeometry();
  const ids=new (this.used<65535?Uint16Array:Uint32Array)(this.index.length+this.append.length);
  let k=0;
  for(const i of this.index)if(i>=0)ids[k++]=i;
  ids.set(this.append,k);
  g.setIndex(new BufferAttribute(ids.subarray(0,k+this.append.length),1));
  g.setAttribute('position',new BufferAttribute(this.pos.subarray(0,this.used*3),3));
  g.setAttribute('normal',new BufferAttribute(this.normal.subarray(0,this.used*3),3));
  g.setAttribute('color',new BufferAttribute(this.rgb.subarray(0,this.used*3),3));
  g.setAttribute('tenancy',new BufferAttribute(this.trim.subarray(0,this.used*4),4));
  g.computeBoundingBox();g.computeBoundingSphere();
  return g
 }
}

function facade(wall:Block,nx:number,nz:number):Face{
 const u=wall.x*nz-wall.z*nx,span=nx?wall.d:wall.w;
 return {wall,nx,nz,left:u-span/2,right:u+span/2,top:wall.y+wall.h/2,
  distance:wall.x*nx+wall.z*nz+(nx?wall.w:wall.d)/2,holes:[]}
}

// Replace one solid face with strips up to each real opening. Reveals are
// part of the same batch. The glass remains in its original material slot.
function pierce(p:Patch,f:Face,light?:Patch){
 const {nx,nz,distance,left,right,top,holes,wall}=f;
 const at=(u:number,v:number,z=0):P=>[u*nz+(distance+z)*nx,v,-u*nx+(distance+z)*nz];
 const key=houseKey(wall.x,wall.y,wall.z);
 const masonry=(l:number,r:number,b:number,t:number)=>{
  p.quad(at(l,b),at(r,b),at(r,t),at(l,t),wall.rgb,1,key,top)
 };
 p.hide(wall.start+6*((nx?0:4)+angle(nx||nz)));
 const rows=new Map<number,Opening[]>();
 for(const o of holes){
  const row=rows.get(o.y)??[];row.push(o);rows.set(o.y,row)
 }
 let last=wall.y-wall.h/2;
 for(const [y,row] of [...rows].sort(([a],[b])=>a-b)){
  const bottom=y-row[0].b,head=y+row[0].b;
  masonry(left,right,last,bottom);
  let edge=left;
  for(const o of row.sort((a,b)=>a.u-b.u)){
   const l=o.u-o.a,r=o.u+o.a;
   masonry(edge,l,bottom,head);
   const a=at(l,bottom),b=at(r,bottom),c=at(r,head),d=at(l,head);
   const e=at(l,bottom,-sillDepth),g=at(r,bottom,-sillDepth),h=at(r,head,-sillDepth),i=at(l,head,-sillDepth);
   p.quad(a,e,i,d,0x867159);p.quad(g,b,c,h,0x927d65);
   p.quad(d,i,h,c,0x594a40);p.quad(a,b,g,e,0xb7a58d);
   (o.glowing?light!:p).quad(e,g,h,i,o.rgb,5,o.seed);
   edge=r
  }
  masonry(edge,right,bottom,head);
  last=head
 }
 masonry(left,right,last,top)
}

function markCommon(p:Patch,b:Block){
 if(b.rgb===slate)p.mark(b,2);
 else if(b.h>5.5&&b.w>1&&b.d>1)p.mark(b,1);
 else if(b.y>7&&b.h>1.3&&b.w>.4&&b.w<1.6&&b.d>.35&&b.d<1.4)p.mark(b,3)
}

export function rental(body:BufferGeometry,windows:BufferGeometry){
 const p=new Patch(body),lit=new Patch(windows);
 const wall=p.blocks.find(b=>b.h>10&&b.d>10&&near(b.z+b.d/2,0));
 if(!wall||!p.panes.length)throw Error('Missing rental frontage');
 const f=facade(wall,0,1);
 f.holes=[...p.panes,...lit.panes.map(o=>({...o,glowing:true}))];
 for(const b of p.blocks){
  markCommon(p,b);
  if(b.z<0||b.z>.25)continue;
  const o=f.holes.find(o=>near(b.y,o.y)&&near(b.x,o.u));
  if(o&&b.w<.1){
   // Seat upright against the glass. Both ends are closed by the reveal.
   for(let j=b.first;j<b.first+24;j++){
    p.pos[3*j+2]-=b.z-b.d/2+sillDepth;
    p.pos[3*j+1]=o.y+Math.sign(p.pos[3*j+1]-o.y)*o.b
   }
   for(const face of [2,3,5])p.hide(b.start+face*6)
  }else if(b.y>4&&b.h<.1&&b.w>1&&b.w<1.3){
   for(let j=b.first;j<b.first+24;j++)p.pos[3*j+2]-=b.z-b.d/2+sillDepth;
   p.hide(b.start+30)
  }else if(b.w<.6&&b.h>1&&b.y>4){
   // The hinge side touches the wall. A few leaves are ajar.
   const side=Math.sign(b.x-f.holes.find(o=>near(o.y,b.y)&&Math.abs(o.u-b.x)<1)!.u);
   const angle=.07+.49*variation(Math.round(b.y*65+b.x*152))**3;
   p.mark(b,4);
   for(let j=b.first;j<b.first+24;j++){
    const i=3*j,dx=(p.pos[i]-b.x)*side+b.w/2,z=p.pos[i+2]-b.z+b.d/2;
    p.pos[i]=b.x+side*(b.w*-.5+dx*Math.cos(angle)-z*Math.sin(angle));
    p.pos[i+2]=dx*Math.sin(angle)+z*Math.cos(angle);
    const a=p.normal[i]*side,c=p.normal[i+2];
    p.normal[i]=side*(a*Math.cos(angle)-c*Math.sin(angle));
    p.normal[i+2]=a*Math.sin(angle)+c*Math.cos(angle)
   }
  }else if(b.rgb===cream||b.w>9||b.y<3){
   // Rear faces are embedded in stone or the shopfront. Close the
   // original tiny clearance behind the projecting sill.
   if(b.rgb===cream)for(let j=b.first;j<b.first+24;j++)if(p.pos[3*j+2]<b.z)p.pos[3*j+2]=-.008;
   if(b.y<3&&b.h>3&&b.w>1)p.mark(b,6);
   p.hide(b.start+30)
  }
 }
 pierce(p,f,lit);
 return [p.finish(),lit.finish()]
}

export function streetHouses(geometry:BufferGeometry,q:Quality){
 const p=new Patch(geometry);
 const walls=p.blocks.filter(b=>b.w>5&&b.d>5&&b.h>6);
 const faces=walls.flatMap(b=>[facade(b,0,1),facade(b,0,-1),facade(b,1,0),facade(b,-1,0)]);
 for(const b of p.blocks){
  markCommon(p,b);
  if(![0x514e47,0x423f3e,0x384149,0x66412d].includes(b.rgb))continue;
  const f=faces.find(f=>Math.abs(f.distance-b.x*f.nx-b.z*f.nz)<.08&&
   Math.abs(b.x*f.nz-b.z*f.nx-(f.left+f.right)*.5)<(f.right-f.left)*.5&&b.y+b.h*.5<f.top);
  if(!f)continue;
  const u=b.x*f.nz-b.z*f.nx;
  f.holes.push({u,y:b.y,a:(f.nx?b.d:b.w)*.5,b:b.h*.5,rgb:b.rgb,seed:houseKey(b.x,b.y,b.z)});
  p.hide(b.start,36)
 }
 for(const f of faces)if(f.holes.length){
  if(f.nz===1&&f.wall.w>20){
   for(const b of p.blocks){
    if(b.rgb===ashlar&&near(b.z-f.distance,.118)&&b.w<2){
     // The old casing stood 23.5 mm clear of its support. Tie the stone
     // back into the wall and omit the concealed joints between jambs.
     for(let j=b.first;j<b.first+24;j++)if(p.pos[3*j+2]<b.z)p.pos[3*j+2]=f.distance-.012;
     p.hide(b.start+30);
     if(near(b.h,.114))p.hide(b.start,12)
    }else if(b.rgb===shade&&b.z-f.distance>.13&&b.z-f.distance<.15&&b.w<2){
     const o=f.holes.find(o=>near(o.u,b.x)&&Math.abs(o.y-b.y)<.3);
     if(!o)continue;
     const horizontal=b.w>b.h;
     for(let j=b.first;j<b.first+24;j++){
      p.pos[3*j+2]-=b.z-b.d/2-f.distance+sillDepth;
      if(horizontal)p.pos[3*j]=o.u+Math.sign(p.pos[3*j]-o.u)*o.a;
      else p.pos[3*j+1]=o.y+Math.sign(p.pos[3*j+1]-o.y)*o.b
     }
     p.hide(b.start+30);p.hide(b.start+(horizontal?0:12),12)
    }
   }
  }
  pierce(p,f)
 }
 const back=faces.find(f=>f.nz===1&&f.wall.w>50);
 if(back)yard(p,back,q);
 return p.finish()
}

// The blank court wall stays blind. Discoloured brick infill, shallow
// relieving arches and coping are conjectural, not surveyed openings.
function yard(p:Patch,f:Face,q:Quality){
 const z=f.distance,y=5.28,r=1.36,R=1.65;
 const stone=0x867159;
 const panel=(x:number,y:number,d:number,w:number,h:number,c:number,kind=0)=>{
  const a=x-w/2,b=x+w/2,t=y+h;
  p.quad([a,y,z+d],[b,y,z+d],[b,t,z+d],[a,t,z+d],c,kind,houseKey(x,y,z),t);
  if(w>2)return;
  p.quad([a,y,z],[a,y,z+d],[a,t,z+d],[a,t,z],c);
  p.quad([b,y,z+d],[b,y,z],[b,t,z],[b,t,z+d],c);
  p.quad([a,t,z+d],[b,t,z+d],[b,t,z],[a,t,z],c);
  p.quad([a,y,z],[b,y,z],[b,y,z+d],[a,y,z+d],c)
 };
 for(const side of [-1,1]){
  for(const x of [16.87,21.28,25.69]){
   const u=side*x,key=houseKey(u,0,z),n=q==='high'?13:7;
   const brick=x<19?0x73594b:x<24?0x786656:0x805948;
   const edge=(t:number,d:number,h:number):P=>[u+d*Math.cos(t),y+d*Math.sin(t),z+h];
   p.quad([u-r,.14,z+.013],[u+r,.14,z+.013],[u+r,y,z+.013],[u-r,y,z+.013],brick,8,key,y);
   for(let j=0;j<n;j++){
    const a=Math.PI*j/n,b=Math.PI*(j+1)/n;
    p.quad(edge(a,r,.013),edge(b,r,.013),[u,y,z+.013],[u,y,z+.013],brick,8,key,y);
    p.quad(edge(a,r,.19),edge(a,R,.19),edge(b,R,.19),edge(b,r,.19),j%2?stone:0x917d65);
    p.quad(edge(a,r,0),edge(a,r,.19),edge(b,r,.19),edge(b,r,0),0x6a5240);
    p.quad(edge(a,R,.19),edge(a,R,0),edge(b,R,0),edge(b,R,.19),stone)
   }
   for(const d of [-1,1]){
    const x0=u+d*r,x1=u+d*R;
    const a=Math.min(x0,x1),b=Math.max(x0,x1);
    p.quad([a,0,z+.19],[b,0,z+.19],[b,y,z+.19],[a,y,z+.19],stone);
    p.quad([a,0,z],[a,0,z+.19],[a,y,z+.19],[a,y,z],0x725f4e);
    p.quad([b,0,z+.19],[b,0,z],[b,y,z],[b,y,z+.19],0x725f4e)
   }
   // Vent covers in two of the infills. Closed blades against the
   // brick, with their own angled facets and no light behind them.
   if(x>19){
    const y0=x>24?4.28:3.85,w=x>24?.95:1.28;
    panel(u,y0,.026,w,1.08,0x443a34);
    for(let i=0;i<5;i++){
     const y=y0+.09+i*.194,l=u-w*.43,r=u+w*.43;
     p.quad([l,y,z+.125],[r,y,z+.125],[r,y+.134,z+.026],[l,y+.134,z+.026],0x65594c)
    }
    panel(u,y0-.12,.13,w+.22,.15,0x94816a);
    panel(u,y0+1.06,.145,w+.2,.11,0x786652)
   }
  }
  // The continuous dressed base keeps the former openings blind.
  const a=side*15.05,b=side*28.5,l=Math.min(a,b),right=Math.max(a,b);
  panel((a+b)*.5,0,.265,right-l,1.52,0x65594e,9);
  panel((a+b)*.5,1.52,.265,right-l,.13,0x746454);
  p.quad([l,1.65,z+.265],[right,1.65,z+.265],[right,1.65,z],[l,1.65,z],0x86715c);
  p.quad([l,0,z],[l,0,z+.265],[l,1.65,z+.265],[l,1.65,z],0x62584f);
  p.quad([right,0,z+.265],[right,0,z],[right,1.65,z],[right,1.65,z+.265],0x62584f);
  const x=side*19;
  for(let j=0;j<4;j++){
   const a=Math.PI*j/4,b=Math.PI*(j+1)/4;
   const pt=(t:number,y:number):P=>[x+.115*Math.cos(t),y,z+.135*Math.sin(t)];
   p.quad(pt(b,0),pt(a,0),pt(a,f.top),pt(b,f.top),0x505054)
  }
 }
}

import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {seeded} from './math';
import {setMaterial} from './joineryLight';

const V=T.Vector3,up=new V(0,1,0),front=new V(0,0,1);
const oak=0x8b603e,sawn=0xb17a4e,heart=0x614334,hemp=0xb68b57;
const iron=0x433a33,stone=0x827e74;
const pi=Math.PI,cos=Math.cos,sin=Math.sin;

/** Local metres along and across each piece, including the little bevels.
 * The building is static and the vertices are emitted in a single batch. */
class Frame{
 private positions:number[]=[];
 private tones:number[]=[];
 private normals:number[]=[];
 private mapping:number[]=[];
 private indices:number[]=[];
 private pigment=new T.Color();
 private normal=new V();
 private random=seeded(182101);
 private offset=0;
 private kind=0;
 private paint(color:number,kind:number){
  this.pigment.setHex(color).multiplyScalar(.76+.42*this.random());
  this.offset=19*this.random();
  this.kind=kind
 }
 private vertex(p:T.Vector3,x:number,y:number,tint:number){
  const {pigment:c,normal:n}=this;
  this.positions.push(p.x,p.y,p.z);
  this.mapping.push(x+this.offset,y+.63*this.offset,this.kind);
  this.tones.push(tint*c.r,tint*c.g,tint*c.b);
  this.normals.push(n.x,n.y,n.z)
 }
 private quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,tint=1){
  const j=this.positions.length/3;
  const u=a.distanceTo(b),v=b.distanceTo(c);
  this.vertex(a,0,0,tint);this.vertex(b,u,0,tint);
  this.vertex(c,u,v,tint);this.vertex(d,0,v,tint);
  this.indices.push(j,j+1,j+2,j,j+2,j+3)
 }
 // Facing the stalls. The voussoirs and spandrels need non-rectangular faces.
 facade(a:XYZ,b:XYZ,c:XYZ,d:XYZ,color:number,kind=1){
  this.paint(color,kind);this.normal.copy(front);
  this.quad(new V(...b),new V(...a),new V(...d),new V(...c))
 }
 timber(a:XYZ,b:XYZ,w:number,h:number,color:number,kind=0,bevel=0){
  const start=new V(...a),finish=new V(...b);
  const axis=finish.clone().sub(start).normalize();
  const side=axis.clone().cross(Math.abs(axis.y)>.999?front:up).normalize();
  const high=side.clone().cross(axis).normalize();
  this.paint(color,kind);
  const x=w/2,y=h/2,k=bevel;
  const section=k>0?
   [[-x,-y+k],[-x+k,-y],[x-k,-y],[x,-y+k],[x,y-k],[x-k,y],[-x+k,y],[-x,y-k]]:
   [[-x,-y],[x,-y],[x,y],[-x,y]];
  const slice=(p:T.Vector3)=>section.map(([s,t])=>p.clone().addScaledVector(side,s).addScaledVector(high,t));
  const left=slice(start),right=slice(finish),n=section.length;
  for(let i=0;i<n;i++){
   const j=(i+1)%n,[u,v]=section[i],[s,t]=section[j];
   this.normal.copy(side).multiplyScalar(t-v).addScaledVector(high,u-s).normalize();
   this.quad(left[i],right[i],right[j],left[j],k>0&&i%2===0?1.17:1)
  }
  for(const [i,ring] of [left,right].entries()){
   this.normal.copy(axis).multiplyScalar(i?1:-1);
   const base=this.positions.length/3;
   for(let j=0;j<n;j++){
    this.vertex(ring[j],section[j][0],section[j][1],kind===0?.73:1);
    if(j>=2)this.indices.push(base,base+j-1+i,base+j-i)
   }
  }
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,kind=0,bevel=0){
  this.timber([x-w/2,y,z],[x+w/2,y,z],d,h,color,kind,bevel)
 }
 post(x:number,z:number,foot:number,head:number,w:number,color:number,d=w){
  this.timber([x,foot,z],[x,head,z],w,d,color)
 }
 mesh(q:Quality){
  const g=new T.BufferGeometry();
  for(const [name,data] of [['position',this.positions],['normal',this.normals],['cut',this.mapping],
   ['pigment',this.tones]] as const)g.setAttribute(name,new T.Float32BufferAttribute(data,3));
  g.setIndex(this.indices);g.computeBoundingSphere();
  const house=new T.Mesh(g,setMaterial(q));
  house.name='rough_sawn_horseshoe';
  return house
 }
}

function platform(f:Frame,high:boolean){
 const rng=seeded(1809);
 // The tops of these planks all meet Y=0. The guest model already provides
 // the penumbrae under each shoe, the feet of the bench and the plane.
 for(let j=0;j<47;j++){
  const z=4.27-.254*j;
  const split=-3.2+6.4*rng();
  for(const [a,b] of [[-8,split-.003],[split+.003,8]]){
   f.box((a+b)/2,-.048,z,b-a,.096,.25,[0x977355,0xb58962,0xb68559,0x95694a][j%4],0,high?.004:0);
   if(j<22)for(const s of [-1,1])f.box(a+.039,.00045,z+s*.074,.012,.0009,.012,iron,2)
  }
 }
 f.box(0,-.196,-2,18,.16,17,0x312720);
 f.box(0,-.065,-8.98,18,.11,2.95,0x503926);
 // Stock waiting to be dressed. Keep a clear path to the holdfast.
 for(const s of [-1,1]){
  for(let j=0;j<(s<0?5:3);j++){
   const x=s*(2.83+rng()*.21),z=-.87+.3*rng();
   f.timber([x,.054+j*.109,z-1.41],[x+.095,.054+j*.109,z+.97],.37,.106,
    j%2?oak:sawn,0,.006)
  }
  const pier=s<0?-3.35:2.65;
  f.box(pier+.19,.94,-2.55,.94,.081,.097,heart);
  for(let j=0;j<4;j++){
   const x=pier-.074+j*.171;
   f.timber([x+.215,.02,-1.88],[x-.112,1.32+.42*rng(),-2.85],.128,.054,j%2?oak:sawn)
  }
 }
 for(let j=0;j<(high?139:70);j++){
  const x=(rng()-.5)*4.4,z=.47+1.03*rng(),size=.004+rng()*.035;
  f.timber([x,.003,z],[x+size,.003,z+size*Math.sin(j)],.006,.004,j%7?0xcd9d65:heart)
 }
}

function balconies(f:Frame){
 // Bare studs and segmented fascia on the auditorium's horseshoe.
 // Successive rails step out by 18 cm just as in the finished house.
 const segments=16;
 const arc=(i:number,h:number,dr=0):XYZ=>{
  const a=pi*(i/segments-.5);
  return [(7.22+dr)*sin(a),h,.85-(8.6+dr)*cos(a)]
 };
 for(let tier=0;tier<3;tier++){
  const h=[0,3.1,6.22][tier],r=.18*Math.max(0,tier-1);
  for(let i=0;i<=segments;i++){
   if(i>=4&&i<=6)continue; // unfinished sunward opening
   const a=arc(i,h,r),head=arc(i,h+3.14,r+.18);
   f.timber(a,head,.185,.186,heart);
   f.timber(arc(i,h+.06,r),arc(i,h+.32,r),.26,.25,oak);
   f.timber(arc(i,h+2.79,r),arc(i,h+2.98,r),.275,.29,sawn);
   f.timber(arc(i,h+3.03,r-.13),arc(i,h+3.03,r+1.96),.15,.218,oak);
   f.timber(arc(i,h+2.07,r),arc(i,h+2.995,r+.72),.118,.137,sawn);
   if(i===segments||i===3)continue;
   const band=(y:number,w:number,d:number,col:number,dr=0)=>
    f.timber(arc(i,h+y,r+dr),arc(i+1,h+y,r+dr),w,d,col);
   band(3.07,.33,.293,oak);
   band(2.91,.36,.048,sawn);band(3.21,.38,.069,sawn);
   band(3.12,.021,.024,0xc2935e,-.174);
   band(2.97,.023,.054,0x503528,-.174);
   band(3.05,1.52,.085,heart,.88);
   if(i>=11&&i<=13&&tier>0)continue;
   band(.927,.134,.085,sawn,-.012);
   band(.209,.10,.091,oak);
   band(.796,.072,.068,heart);
   for(let j=1;j<4;j++){
    const k=i+.25*j;
    f.timber(arc(k,h+.2,r),arc(k,h+.92,r),.052,.046,oak)
   }
   if(tier===0&&i%3!==2)band(.508,.031,.56,0x64402b,.04);
   if(i%4===0||i%4===3){
    // The back of each divided box is still unplastered.
    band(1.46,.099,2.91,0x4b403a,1.68);
    for(let j=1;j<10;j++){
     f.timber(arc(i+j*.1,h,r+1.622),arc(i+j*.1,h+2.935,r+1.622),.031,.044,heart)
    }
    f.timber(arc(i,h+.06,r+1.58),arc(i+1,h+2.73,r+1.58),.08,.117,oak)
   }
   for(const j of [0,1]){
    f.timber(arc(i+j,h+2.3,r),arc(i+.33+.34*j,h+2.928,r),.102,.117,oak)
   }
  }
 }
}

function scaffold(f:Frame,high:boolean){
 const pier=(s:number)=>s<0?-3.35:2.65;
 for(const s of [-1,1]){
  const x=pier(s),z=-2.67;
  for(const X of [x,x+s*2.02]){
   for(const Z of [z,-5.53]){
    f.post(X,Z,0,7.42,.16,X===x?oak:heart);
    for(const y of [.11,2.78,5.58]){
     f.box(X,y,Z,.228,.113,.216,sawn);
     f.box(X,y,Z+.11,.035,.037,.02,iron,2);
     for(let k=0;k<3;k++)f.box(X,y+.146+.026*k,Z,.18,.023,.181,hemp,2)
    }
   }
  }
  for(const y of [2.92,5.72]){
   f.timber([x-.21*s,y,z],[x+2.4*s,y,z],.185,.187,heart);
   f.timber([x,y-2.63,z-.09],[x+1.98*s,y,z-.09],.121,.158,oak);
   f.timber([x,y-1.12,z],[x+.92*s,y,z],.091,.09,sawn);
   for(const X of [x,x+2.02*s])f.timber([X,y,z+.23],[X,y,z-3.03],.13,.15,oak);
   f.timber([x,y,-5.53],[x+s*2.02,y,-5.53],.155,.153,oak);
   for(let j=0;j<6;j++)f.timber([x+.32*s*j,y+.116,z+.39],[x+.32*s*j,y+.116,z-2.93],.287,.075,oak);
   f.timber([x,y+.88,z],[x+2*s,y+.88,z],.088,.08,sawn)
  }
 }
 // A trussed temporary lifting beam spanning the working aisle.
 for(const z of [-2.63,-5.53]){
  f.box(-.35,5.78,z,10.6,.232,.21,heart);
  for(const s of [-1,1]){
   f.timber([pier(s),4.32,z],[pier(s)-s*1.47,5.71,z],.18,.186,oak);
   f.timber([4.6*s,5.88,z],[0,7.94,z],.21,.215,oak);
   f.timber([.04*s,5.87,z],[1.97*s,7,z],.127,.11,sawn)
  }
  f.post(0,z,5.57,7.95,.21,heart)
 }
 // A pegged ladder reaches the first platform at audience right.
 const rung=(a:number,y:number):XYZ=>[3.44+a-.23*y,y,-1.22-.47*y];
 for(const s of [-.272,.272])f.timber(rung(s,.01),rung(s,3.57),.062,.09,oak);
 for(let j=0;j<11;j++){
  const y=.24+j*.287;
  f.timber(rung(-.295,y),rung(.295,y),.052,.043,sawn)
 }
 // A hanging block on the near end of the truss, with reeved rope.
 const x=2.085,z=-2.617,y=1.86;
 for(const dx of [-.097,.097,.149])f.post(x+dx,z,y,5.82,.017,hemp);
 f.post(x,z,y-.45,y-.128,.025,iron);
 for(const dz of [-.041,.041]){
  f.box(x,y,z+dz,.153,.237,.034,oak,0,.012);
  f.box(x,y,z+dz,.064,.043,.041,iron,2);
 }
 const loop=(r:number,start:number,stop:number,color:number,sz:number,cy=y)=>{
  const n=high?20:10;
  const pt=(i:number):XYZ=>[x+r*cos(start+(stop-start)*i/n),cy+r*sin(start+(stop-start)*i/n),z];
  for(let i=0;i<n;i++)f.timber(pt(i),pt(i+1),sz,sz,color,2)
 };
 loop(.097,pi,2*pi,hemp,.017);
 loop(.065,pi/2,1.96*pi,iron,.021,y-.51)
}

function daylightBay(f:Frame){
 const z=-10.2,x=-4.85,h=5.55,r=1.68;
 const point=(i:number,d=0,Z=z):XYZ=>[x+(r+d)*cos(pi*i/18),h+(r+d)*sin(pi*i/18),Z];
 f.box(0,1.035,z-.24,22,2.07,.48,stone,1);
 f.box(x-r-2.5,6.52,z-.24,5,8.9,.48,stone,1);
 f.box(x+r+7.1,6.52,z-.24,14.2,8.9,.48,stone,1);
 f.box(x,h,z-.49,r*2+.08,7.09,.02,0xffffff,3);
 for(let i=0;i<18;i++){
  const a=point(i),b=point(i+1);
  f.facade(a,b,[b[0],11,z],[a[0],11,z],stone);
  f.timber(point(i,.12,z+.03),point(i+1,.12,z+.03),.17,.25,0xac9b80,1);
  if(i%3===0)f.timber([x,h,z-.052],a,.049,.049,heart)
 }
 for(const s of [-1,1]){
  f.box(x+s*(r+.12),3.81,z+.045,.242,3.48,.17,0x9f917d,1);
  f.box(x+s*r,h,z+.071,.448,.152,.216,0xac9b7e,1);
  f.box(s*9.24,5.2,-3.7,.34,10.4,13.94,0x605952,1)
 }
 f.box(x,2.05,z+.06,3.93,.215,.32,0x9c8770,1);
 f.timber([x-1.68,2.505,z+.07],[x+1.68,6.24,z+.07],.14,.145,oak);
 f.post(x,z,2.05,h,.088,heart);
 for(const y of [3.82,h])f.box(x,y,z,3.39,.087,.11,heart);
 // Recessed rear passage under the architrave, squared billets on dunnage.
 f.box(-2.11,1.355,z+.024,1.66,2.71,.039,0x251f1e,2);
 f.box(-2.11,2.734,z+.17,2.06,.18,.38,heart);
 for(const dx of [-.889,.889])f.post(-2.11+dx,z+.12,0,2.68,.145,0x56392b);
 for(let j=0;j<7;j++){
  f.box(-4.26+.064*sin(j),.11+j*.192,-6.37,3.49,.174,.38,j%2?oak:heart);
  f.box(-4.26+.064*cos(j),.11+j*.192,-5.96,3.38,.174,.378,j%2?heart:oak);
  for(const x of [-5.43,-3.08])f.box(x,.011+j*.192,-6.14,.086,.024,.86,heart);
 }
 for(let i=0;i<9;i++)f.box(1.36,.41+.824*i,z+.004,8.99,.018,.012,0x585649,1)
}

export function buildJoinerySet(q:Quality){
 const f=new Frame();
 platform(f,q==='high');scaffold(f,q==='high');balconies(f);daylightBay(f);
 // A low pegged stand for the tool chest at the vice end. Its cross
 // members and pegged feet carry a 760 mm-high well clear of the plane.
 for(const z of [-.278,.038]){
  for(const x of [1.727,2.159])f.box(x,.36,z,.057,.72,.061,heart);
  f.box(1.944,.652,z,.54,.071,.062,oak);
  f.box(1.944,.205,z,.54,.049,.046,oak);
  for(const x of [1.727,2.159])f.box(x,.652,z+.036,.011,.012,.02,iron,2)
 }
 for(const x of [1.727,2.159])f.box(x,.276,-.119,.061,.055,.34,heart);
 f.box(1.944,.74,-.119,.616,.04,.446,sawn,0,.006);
 const root=f.mesh(q);
 return {root,dispose(){root.geometry.dispose();root.material.dispose()}}
}

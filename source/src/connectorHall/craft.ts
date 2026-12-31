import * as T from 'three';

export type Kind='pit'|'landing'|'artists'|'service';
export type Place=readonly [number,number,number];
export const {sin,cos,PI}=Math;
export const white=0xead8b6,stone=0xbaaa8f,buff=0x907961,bronze=0x694334,gilt=0xd79a4c,
 paleGold=0xf4c878,oak=0x74422a,nut=0x41251e,oil=0x274441,iron=0x2b3031,red=0x7d2335,
 black=0x221916;
export const M={lime:0,wood:1,metal:2,fabric:3,globe:4,light:5,floor:6,stone:7,iron:8,ash:9} as const;

export function rand(i:number){
 const n=sin(87.278*i+8.54)*13577.31;
 return n-Math.floor(n)
}

type Body={xyz:number[],tint:number[],m:number[],index:number[]};
const empty=():Body=>({xyz:[],tint:[],m:[],index:[]});
const yAxis=new T.Vector3(0,1,0);

/** Everything, including light sources, is laid out in metres in a door's
 * local frame. +Z looks into the passage. No transformations at render time. */
export class Craft{
 readonly fixed=empty();
 readonly fallen=empty();
 private batch=this.fixed;
 private readonly color=new T.Color();
 private readonly pt=new T.Vector3();
 private frame=new T.Matrix4();
 readonly lamps:T.Vector4[]=[];
 readonly high:boolean;
 readonly public:boolean;
 readonly width:number;
 readonly height:number;
 readonly spring:number;
 constructor(readonly kind:Kind,high:boolean){
  this.high=high;
  this.public=kind==='pit'||kind==='landing';
  this.width={pit:1.62,landing:1.98,artists:1.295,service:1.53}[kind];
  this.height={pit:3.65,landing:4.18,artists:2.96,service:3.54}[kind];
  this.spring={pit:2.74,landing:3.10,artists:2.36,service:2.61}[kind]
 }
 project(x:number,y:number,z:number){return new T.Vector3(x,y,z).applyMatrix4(this.frame)}
 place(x:number,y:number,z:number,yaw:number,draw:()=>void){
  const old=this.frame;
  this.frame=old.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
  draw();this.frame=old
 }
 damage(draw:()=>void){
  this.batch=this.fallen;draw();this.batch=this.fixed
 }
 source(x:number,y:number,z:number,power:number){
  const p=this.project(x,y,z);
  this.lamps.push(new T.Vector4(p.x,p.y,p.z,power))
 }
 private point(p:Place,c:number,m:number,tone=1){
  const a=this.batch,rgb=this.color.set(c),v=this.pt.set(...p).applyMatrix4(this.frame);
  a.xyz.push(v.x,v.y,v.z);
  a.tint.push(rgb.r*tone,rgb.g*tone,rgb.b*tone);
  a.m.push(m)
 }
 tri(a:Place,b:Place,c:Place,col:number,m:number){
  const j=this.batch.m.length;
  this.point(a,col,m);this.point(b,col,m);this.point(c,col,m);
  this.batch.index.push(j,j+1,j+2)
 }
 quad(a:Place,b:Place,c:Place,d:Place,col:number,m:number,tone=1){
  const j=this.batch.m.length;
  this.point(a,col,m,tone);this.point(b,col,m,tone);this.point(c,col,m,tone);this.point(d,col,m,tone);
  this.batch.index.push(j,j+1,j+2,j,j+2,j+3)
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,m:number=M.lime){
  const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
  const a:Place=[l,b,f],c:Place=[r,b,f],e:Place=[r,t,f],g:Place=[l,t,f];
  const aa:Place=[l,b,k],cc:Place=[r,b,k],ee:Place=[r,t,k],gg:Place=[l,t,k];
  this.quad(a,c,e,g,col,m);this.quad(aa,gg,ee,cc,col,m);
  this.quad(a,g,gg,aa,col,m,.95);this.quad(c,cc,ee,e,col,m,.95);
  this.quad(a,aa,cc,c,col,m,.68);this.quad(g,e,ee,gg,col,m,1.02)
 }
 surround(x:number,y:number,z:number,w:number,h:number,b:number,d:number,col:number,m:number){
  for(const s of [-1,1]){
   this.box(x+s*w*.5,y,z,b,h+b,d,col,m);
   this.box(x,y+s*h*.5,z,w-b,b,d,col,m)
  }
 }
 // Parametric ribbon. Duplicate the section endpoints only where a sharp
 // crease is desired. A closed hoop wraps its index instead.
 strip(n:number,rows:number,f:(u:number,j:number)=>Place,col:number,m:number,closed=false){
  const w=closed?n:n+1,base=this.batch.m.length;
  for(let j=0;j<=rows;j++)for(let i=0;i<w;i++){
   this.point(f(i/n,j),col,m);
   if(i<n&&j<rows){
    const a=base+j*w+i,b=base+j*w+(i+1)%w;
    this.batch.index.push(a,b,a+w,a+w,b,b+w)
   }
  }
 }
 arch(x:number,y:number,z:number,r:number,h:number,s:number,d:number,col:number,m:number,n=this.high?28:16){
  // A true elliptic moulding with a visible intrados, measured to its inside.
  const p=(u:number,t:number,a:number):Place=>[x+(r+t)*cos(PI*u),y+(h+t)*sin(PI*u),z+a];
  this.strip(n,1,(u,j)=>p(u,s*(1-j),d/2),col,m);
  this.strip(n,1,(u,j)=>p(u,0,d*(.5-j)),col,m);
  this.strip(n,1,(u,j)=>p(u,s,d*(j-.5)),col,m);
  this.strip(n,1,(u,j)=>p(u,s*j,-d/2),col,m)
 }
 lathe(x:number,y:number,z:number,profile:readonly XY[],col:number,m:number,n=this.high?12:7){
  this.strip(n,profile.length-1,(u,j)=>[x+profile[j][1]*sin(2*PI*u),y+profile[j][0],z+profile[j][1]*cos(2*PI*u)],col,m,true)
 }
 rod(a:Place,b:Place,r:number,col:number,m:number,r2=r,n=this.high?8:5){
  const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const h=dir.length();if(h<.00001)return;
  const old=this.frame;
  this.frame=old.clone().multiply(new T.Matrix4().makeRotationFromQuaternion(
   new T.Quaternion().setFromUnitVectors(yAxis,dir.normalize())).setPosition(...a));
  this.lathe(0,0,0,[[0,r],[h,r2]],col,m,n);
  this.frame=old
 }
 // Transport a closed round section along the curved bracket. Avoid a
 // discontinuity where a vertical segment changes direction.
 scroll(n:number,f:(t:number)=>Place,r:number,col:number,m:number){
  const nodes=Array.from({length:n+1},(_,i)=>new T.Vector3(...f(i/n)));
  const normal=new T.Vector3(1,0,0),binormal=new T.Vector3(),a=new T.Vector3();
  const sides=this.high?6:4;
  this.strip(sides,n,(u,j)=>{
   if(u===0){
    const d=a.subVectors(nodes[Math.min(n,j+1)],nodes[Math.max(0,j-1)]).normalize();
    normal.addScaledVector(d,-d.dot(normal));
    if(normal.lengthSq()<1e-8)normal.set(0,0,1);
    normal.normalize();binormal.crossVectors(d,normal)
   }
   return a.copy(nodes[j]).addScaledVector(normal,r*cos(2*PI*u)).addScaledVector(binormal,r*sin(2*PI*u)).toArray()
  },col,m,true)
 }
 finish(b:Body){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
  g.setAttribute('tint',new T.Float32BufferAttribute(b.tint,3));
  g.setAttribute('stock',new T.Float32BufferAttribute(b.m,1));
  g.setIndex(b.index);g.computeVertexNormals();g.computeBoundingSphere();return g
 }
}
export type XY=readonly [number,number];

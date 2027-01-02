import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {finish} from './surface';

export type Place='foyer'|'vestibule'|'dance';
export type AnnexState={time:number,smoke:number,heat:number,soot:number,collapse:number,glow:number,door:number,day:number,lampPower?:number};
export type View={pos:XYZ,look:XYZ,fov:number};
export type Port={center:XYZ,width:number,height:number,normal:XYZ};
export type Point=[number,number,number];
export const pi=Math.PI,tau=pi*2,{cos,sin}=Math;
export const pale=0xfff1d2,stone=0xc8bba3,shade=0x746758,gold=0xe6ac4d,honey=0xffdb82,
  oak=0x753d26,walnut=0x3c211c,green=0x345456,iron=0x293039,carmine=0x861139;
export const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const smooth=(n:number)=>clamp(n)**2*(3-2*clamp(n));
export const noise=(i:number)=>{const v=sin(i*12.9898+23)*43758.5453;return v-Math.floor(v)};
export const clean:AnnexState={time:0,smoke:0,heat:0,soot:0,collapse:0,glow:0,door:0,day:0};
type Step=(s:Readonly<AnnexState>)=>void;
const yAxis=new T.Vector3(0,1,0);
export function tag(o:T.Object3D,basis:string,evidence='invented'){
  Object.assign(o.userData,{basis,evidence});return o;
}

// Indexed, single-material batches. Scratch primitives are shared within
// one build, never between rooms. Coordinates stay local to each hinge.
export class Batch {
  xyz:number[]=[];rgb:number[]=[];idx:number[]=[];uv:number[]=[];
  constructor(public k:Kit,public name:string,public mode:string,public basis:string){}
  vertex(p:XYZ,c:number,u=0,v=0,f=1){
    const colour=this.k.colour.set(c);
    this.rgb.push(f*colour.r,f*colour.g,f*colour.b);
    this.uv.push(u,v);this.xyz.push(...p);return this.xyz.length/3-1;
  }
  quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,col:number){
    const i=this.vertex(a,col,0,0);
    this.vertex(b,col,1,0);this.vertex(c,col,1,1);this.vertex(d,col,0,1);
    this.idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  grid(n:number,m:number,fn:(u:number,v:number)=>void){
    const at=this.xyz.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      fn(i/n,j/m);
      if(i<n&&j<m){
        const a=at+j*(n+1)+i,b=a+n+1;this.idx.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  push(g:T.BufferGeometry,p:XYZ,d:XYZ,c:number,q:T.Quaternion){
    const pos=g.getAttribute('position'),a=g.index!,base=this.xyz.length/3;
    const v=this.k.tmp;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);v.set(v.x*d[0],v.y*d[1],v.z*d[2]).applyQuaternion(q);
      this.vertex([p[0]+v.x,p[1]+v.y,p[2]+v.z],c);
    }
    for(let i=0;i<a.count;i++)this.idx.push(base+a.getX(i));
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0){
    this.push(this.k.cube,[x,y,z],[w,h,d],c,this.k.q.setFromEuler(this.k.e.set(rx,ry,rz,'YXZ')));
  }
  egg(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rz=0){
    this.push(this.k.ball,[x,y,z],[w,h,d],c,this.k.q.setFromEuler(this.k.e.set(0,0,rz)));
  }
  rod(a:XYZ,b:XYZ,r:number,c:number,r2=r,n=this.k.high?10:6){
    const dir=this.k.dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const len=dir.length();if(len<1e-6)return;
    const id=n+'_'+r2/r;
    let g=this.k.tubes.get(id);
    if(!g){g=new T.CylinderGeometry(r2/r,1,1,n);this.k.tubes.set(id,g)}
    this.push(g,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,len,r],c,
      this.k.q.setFromUnitVectors(yAxis,dir.normalize()));
  }
  post(x:number,y:number,z:number,r:number,h:number,c:number,top=r,n?:number){
    this.rod([x,y,z],[x,y+h,z],r,c,top,n);
  }
  // Parallel transport of a section along the curve. The seam is shared.
  cord(fn:(t:number)=>Point,r:number,col:number,n=this.k.high?18:10,sides=this.k.high?6:4){
    const path=Array.from({length:n+1},(_,i)=>new T.Vector3(...fn(i/n)));
    const normal=new T.Vector3(0,0,1),d=new T.Vector3(),b=new T.Vector3();
    const base=this.xyz.length/3;
    for(let i=0;i<=n;i++){
      d.subVectors(path[Math.min(n,i+1)],path[Math.max(0,i-1)]).normalize();
      normal.addScaledVector(d,-normal.dot(d));
      if(normal.lengthSq()<.00001)normal.set(1,0,0).cross(d);
      normal.normalize();b.crossVectors(d,normal);
      for(let j=0;j<sides;j++){
        const a=j*tau/sides;
        const v=this.k.tmp.copy(path[i]).addScaledVector(normal,r*cos(a)).addScaledVector(b,r*sin(a));
        const k=this.vertex([v.x,v.y,v.z],col),l=base+i*sides+(j+1)%sides;
        if(i<n)this.idx.push(k,l,k+sides,l,l+sides,k+sides);
      }
    }
  }
  frame(x:number,y:number,z:number,w:number,h:number,r:number,d:number,c:number){
    for(const s of [-1,1]){
      this.box(x+s*w/2,y,z,r,h+r,d,c);
      this.box(x,y+s*h/2,z,w-r,r,d,c);
    }
  }
}

export class Kit {
  root=new T.Group();main=new T.Group();
  views:View[]=[];ports:Port[]=[];steps:Step[]=[];
  cube=new T.BoxGeometry();ball:T.SphereGeometry;tubes=new Map<string,T.CylinderGeometry>();
  tmp=new T.Vector3();dir=new T.Vector3();q=new T.Quaternion();e=new T.Euler();colour=new T.Color();
  batches:Batch[]=[];high:boolean;X:number;Z:number;H:number;slope:number;
  architecture:Batch;detail:Batch;metal:Batch;lit:Batch;sky:Batch;
  constructor(public place:Place,quality:Quality){
    this.high=quality==='high';
    this.ball=new T.SphereGeometry(1,this.high?12:7,this.high?8:5);
    [this.X,this.Z,this.H]=place==='dance'?[4.9,3.8,4.35]:[18.2,2.9,place==='foyer'?5.95:4.45];
    this.slope=place==='dance'?.022:0;
    this.root.name='annex_'+place;this.main.name='interior';this.root.add(this.main);
    tag(this.root,'Donnet et Orgiazzi, pl. 20, scaled to the game auditorium','estimate');
    tag(this.main,'Separate local observation volume','estimate');
    this.architecture=this.batch('envelope','plaster','Donnet pl. 20 / Debret 8 and 11, estimated bays');
    this.detail=this.batch('joinery','plaster','Reconstructed mouldings and furnishings');
    this.metal=this.batch('gilding','gold','Decorative metalwork, interpreted profiles');
    this.lit=this.batch('lamp_glass','lamp','Gas fittings, inferred arrangement');
    this.sky=this.batch('daylight','sky','Courtyard or sky beyond the glazing');
  }
  batch(name:string,mode='plaster',basis='Original period interpretation'){
    const b=new Batch(this,name,mode,basis);this.batches.push(b);return b;
  }
  objects=new Map<Batch,T.Mesh>();
  // A hinge can be allocated before its geometry is filled.
  pivot(b:Batch){
    let o=this.objects.get(b);
    if(!o){o=new T.Mesh(new T.BufferGeometry(),this.mat(b.mode));o.name=b.name;
      tag(o,b.basis,b===this.architecture?'estimate':'invented');
      this.main.add(o);this.objects.set(b,o)}
    return o;
  }
  materials=new Map<string,T.MeshStandardMaterial>();
  uniforms={sunset:{value:0},pulse:{value:new T.Vector4()},air:{value:new T.Vector4()}};
  mat(mode:string){
    let m=this.materials.get(mode);
    if(!m){m=finish(this,mode);this.materials.set(mode,m)}return m;
  }
  build(){
    for(const b of this.batches)if(b.idx.length){
      const g=this.pivot(b).geometry;
      g.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
      g.setAttribute('color',new T.Float32BufferAttribute(b.rgb,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      g.setIndex(b.idx);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
      b.xyz=[];b.rgb=[];b.uv=[];b.idx=[];
    }
    this.cube.dispose();this.ball.dispose();this.tubes.forEach(g=>g.dispose());this.tubes.clear();
  }
}


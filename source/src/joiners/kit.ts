import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {surface} from './surface';

export type Point=[number,number,number];
export const pi=Math.PI,tau=pi*2,{cos,sin}=Math;
export const brass=0xcb9144,steel=0x53535a,oak=0x99552e,walnut=0x552817,linen=0xe6d3ad,leather=0x97512c;
export const skin=(old:boolean)=>old?0xb77855:0xcd8c65;
export const tint=(c:number,f:number)=>new T.Color(c).multiplyScalar(f).getHex();
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export const ease=(t:number,a:number,b:number)=>smooth((t-a)/(b-a));
export const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const smooth=(n:number)=>clamp(n)**2*(3-2*clamp(n));
export const noise=(i:number)=>{const v=sin(i*12.9898+23)*43758.5453;return v-Math.floor(v)};
const yAxis=new T.Vector3(0,1,0);
export function tag(o:T.Object3D,basis:string,evidence='invented'){
  Object.assign(o.userData,{basis,evidence});return o;
}

// Indexed, single-material batches. Scratch primitives are shared within
// one build. All meshes use local joint coordinates.
export class Batch {
  xyz:number[]=[];rgb:number[]=[];idx:number[]=[];uv:number[]=[];
  get high(){return this.k.high}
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
  seams:number[]=[];
  grid(n:number,m:number,fn:(u:number,v:number)=>void,closed=false){
    const at=this.xyz.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      fn(i/n,j/m);
      if(closed&&i===0)this.seams.push(at+j*(n+1),at+j*(n+1)+n);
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
  rod(a:XYZ,b:XYZ,r:number,c:number,r2=r,n=this.k.high?9:6){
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
  cord(fn:(t:number)=>Point,r:number|((u:number)=>number),col:number,n=this.k.high?12:7,sides=this.k.high?6:4){
    const path=Array.from({length:n+1},(_,i)=>new T.Vector3(...fn(i/n)));
    const normal=new T.Vector3(0,0,1),d=new T.Vector3(),b=new T.Vector3();
    const base=this.xyz.length/3;
    for(let i=0;i<=n;i++){
      const radius=typeof r==='number'?r:r(i/n);
      d.subVectors(path[Math.min(n,i+1)],path[Math.max(0,i-1)]).normalize();
      normal.addScaledVector(d,-normal.dot(d));
      if(normal.lengthSq()<.00001)normal.set(1,0,0).cross(d);
      normal.normalize();b.crossVectors(d,normal);
      for(let j=0;j<sides;j++){
        const a=j*tau/sides;
        const v=this.k.tmp.copy(path[i]).addScaledVector(normal,radius*cos(a)).addScaledVector(b,radius*sin(a));
        const k=this.vertex([v.x,v.y,v.z],col),l=base+i*sides+(j+1)%sides;
        if(i<n)this.idx.push(k,l,k+sides,l,l+sides,k+sides);
      }
    }
  }
  // Cross sections [height, width radius, depth radius, centre Z, centre X, tint].
  loft(rows:number[][],col:number,n=this.high?16:10,folds=0){
    this.grid(n,rows.length-1,(u,v)=>{
      const [y,w,d,z=0,x=0,tone=1]=rows[Math.round(v*(rows.length-1))];
      const a=tau*u,f=sin(a*7+4*v)+.47*cos(a*4-v*11);
      const r=1+folds*f;
      this.vertex([x+w*r*sin(a),y,z+d*r*cos(a)],col,u,v,tone*(1+folds*f*1.8));
    },true);
  }
  mount(parent:T.Object3D){
    const g=new T.BufferGeometry();
    for(const [name,arr,size] of [['position',this.xyz,3],['color',this.rgb,3],['uv',this.uv,2]] as const)
      g.setAttribute(name,new T.Float32BufferAttribute(arr,size));
    g.setIndex(this.idx);g.computeVertexNormals();
    const normal=g.getAttribute('normal'),v=this.k.tmp;
    for(let i=0;i<this.seams.length;i+=2){
      const a=this.seams[i],b=this.seams[i+1];
      v.fromBufferAttribute(normal,a).add(this.k.dir.fromBufferAttribute(normal,b)).normalize();
      normal.setXYZ(a,v.x,v.y,v.z);normal.setXYZ(b,v.x,v.y,v.z);
    }
    g.computeBoundingSphere();
    const o=new T.Mesh(g,this.k.material(this.mode));
    o.name=this.name;tag(o,this.basis);parent.add(o);
    this.xyz=[];this.rgb=[];this.uv=[];this.idx=[];this.seams=[];
    return o;
  }
}
export function joint(p:T.Object3D,name:string,x=0,y=0,z=0){
  const o=new T.Group();o.name=name;o.position.set(x,y,z);
  tag(o,'Joinery workshop, reconstructed pose');p.add(o);return o;
}
export class Kit{
  root=new T.Group();high:boolean;
  cube=new T.BoxGeometry();ball:T.SphereGeometry;tubes=new Map<string,T.CylinderGeometry>();
  tmp=new T.Vector3();dir=new T.Vector3();q=new T.Quaternion();e=new T.Euler();colour=new T.Color();
  mats=new Map<string,T.Material>();
  constructor(q:Quality){
    this.high=q==='high';this.root.name='joiners';tag(this.root,'Two fictional theatre carpenters, 1821');
    this.ball=new T.SphereGeometry(1,this.high?10:7,this.high?6:4);
  }
  batch(name:string,mode='cloth',basis='Original workshop study'){return new Batch(this,name,mode,basis)}
  material(mode:string){
    if(!this.mats.has(mode))this.mats.set(mode,surface(mode));
    return this.mats.get(mode)!;
  }
  finish(){
    this.ball.dispose();this.cube.dispose();this.tubes.forEach(g=>g.dispose());this.tubes.clear();
    const geometry=new Set<T.BufferGeometry>();
    this.root.traverse(o=>{if(o instanceof T.Mesh)geometry.add(o.geometry)});
    return ()=>{
      this.root.removeFromParent();this.root.clear();geometry.forEach(g=>g.dispose());
      geometry.clear();this.mats.forEach(m=>m.dispose());this.mats.clear();
    };
  }
}
export function shade(b:Batch,x:number,y:number,z:number,w:number,d:number,strength:number){
  b.grid(1,1,(u,v)=>b.vertex([x+(u-.5)*2*w,y,z+(.5-v)*2*d],0xffffff,u,v,strength));
}


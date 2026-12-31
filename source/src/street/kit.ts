import * as T from 'three';
import type {XYZ,Quality,Zone} from '../contracts';
import {surface} from './surface';

type Field=Record<Zone,number>;
export type StreetState={time:number;build:number;age:number;day:number;lamps:number;attack:number;
  smoke:Field;heat:Field;fall:Field;soot:Field;foyer:{heat:number;fall:number;soot:number};sideSmoke?:number};
export type StreetPort={pos:XYZ;radius:number;zone:Zone|'foyer'};
export type Pose=Readonly<StreetState>;
export type P=[number,number,number];
export const {sin,cos,PI:pi}=Math;
export const tau=2*pi,step=5.2;
export const bound=(t:number)=>Math.max(0,Math.min(1,t));
export const ease=(t:number)=>bound(t)**2*(3-2*bound(t));
export function variation(i:number){const v=sin(914.234*i+9.14)*45458;return v-Math.floor(v)}
export const cream=0xf3e2c3,ashlar=0xceba99,ochre=0xb09776,shade=0x746451,slate=0x415059,
 dark=0x233038,iron=0x243333,pine=0xa06b3a,oak=0x66412d,brass=0xca8c44,glass=0x304554;
export const bays=[-3,-2,-1,0,1,2,3].map(i=>i*step);
export const axes=Array.from({length:8},(_,i)=>(i-3.5)*step);
const up=new T.Vector3(0,1,0);
type Tick=(s:Pose)=>void;
type Rule=(s:Pose)=>boolean;
type Evidence='estimate'|'invented'|'documented';
const always=()=>true;
export const at=(x:number,y=0,z=0,yaw=0)=>new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z);

export class Shop{
  root=new T.Group();high:boolean;steps:Tick[]=[];
  materials=new Map<string,T.MeshStandardMaterial>();
  cube=new T.BoxGeometry();globe:T.SphereGeometry;tubes=new Map<string,T.CylinderGeometry>();
  rgb=new T.Color();q=new T.Quaternion();e=new T.Euler();v=new T.Vector3();dir=new T.Vector3();
  state={ember:{value:new T.Vector4()},dirt:{value:new T.Vector4()},air:{value:new T.Vector4()},
    climate:{value:new T.Vector4()},loss:{value:new T.Vector4()}};
  constructor(q:Quality){
    this.high=q==='high';this.globe=new T.SphereGeometry(1,this.high?10:7,this.high?7:4);
    this.root.name='rue_le_peletier';
    this.root.userData={evidence:'estimate',basis:'Donnet 19 and 20, game scale'};
  }
  cut(name:string,mode='stone',basis='Street reconstruction, inferred detailing',evidence:Evidence='invented'){
    return new Cut(this,name,mode,{basis,evidence});
  }
  finish(){
    this.cube.dispose();this.globe.dispose();this.tubes.forEach(t=>t.dispose());this.tubes.clear();
  }
  mat(mode:string){
    let m=this.materials.get(mode);
    if(!m){m=surface(this,mode);this.materials.set(mode,m)}
    return m;
  }
}

// Coordinates of a batch are local to its hinge or to its repeat axis.
// Independently built ranges are submitted as a single growing index prefix.
export class Cut{
  xyz:number[]=[];rgb:number[]=[];ids:number[]=[];uv:number[]=[];
  intervals:{end:number;build:number}[]=[];
  constructor(public k:Shop,public name:string,public mode:string,public meta:{basis:string;evidence:Evidence}){}
  get high(){return this.k.high}
  mark(build:number){this.intervals.push({end:this.ids.length,build})}
  vertex(p:XYZ,c:number,f=1,u=0,v=0){
    const a=this.k.rgb.set(c);
    this.xyz.push(...p);this.rgb.push(a.r*f,a.g*f,a.b*f);this.uv.push(u,v);
    return this.xyz.length/3-1;
  }
  quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,col:number){
    const i=this.vertex(a,col,1,0,0);
    this.vertex(b,col,1,1,0);this.vertex(c,col,1,1,1);this.vertex(d,col,1,0,1);
    this.ids.push(i,i+1,i+2,i,i+2,i+3);
  }
  triangle(a:XYZ,b:XYZ,c:XYZ,col:number){
    this.ids.push(this.vertex(a,col),this.vertex(b,col),this.vertex(c,col));
  }
  insert(g:T.BufferGeometry,p:XYZ,d:XYZ,c:number,q:T.Quaternion){
    const pos=g.getAttribute('position'),a=g.index!,offset=this.xyz.length/3,v=this.k.v;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);v.set(v.x*d[0],v.y*d[1],v.z*d[2]).applyQuaternion(q);
      this.vertex([p[0]+v.x,p[1]+v.y,p[2]+v.z],c);
    }
    for(let i=0;i<a.count;i++)this.ids.push(offset+a.getX(i));
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0){
    this.insert(this.k.cube,[x,y,z],[w,h,d],c,this.k.q.setFromEuler(this.k.e.set(rx,ry,rz,'YXZ')));
  }
  egg(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rz=0){
    this.insert(this.k.globe,[x,y,z],[w,h,d],c,this.k.q.setFromEuler(this.k.e.set(0,0,rz)));
  }
  rod(a:XYZ,b:XYZ,r:number,c:number,r2=r,n=this.high?9:6){
    const v=this.k.dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=v.length();if(length<.00001)return;
    const id=n+'_'+r2/r;
    let g=this.k.tubes.get(id);
    if(!g){g=new T.CylinderGeometry(r2/r,1,1,n);this.k.tubes.set(id,g)}
    this.insert(g,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,length,r],c,
      this.k.q.setFromUnitVectors(up,v.normalize()));
  }
  column(x:number,y:number,z:number,r:number,h:number,c:number,top=r,n?:number){
    this.rod([x,y,z],[x,y+h,z],r,c,top,n);
  }
  frame(x:number,y:number,z:number,w:number,h:number,r:number,d:number,c:number){
    for(const s of [-1,1]){
      this.box(x+s*w/2,y,z,r,h+r,d,c);
      this.box(x,y+s*h/2,z,w-r,r,d,c);
    }
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.ids);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    this.xyz=[];this.rgb=[];this.ids=[];this.uv=[];
    return g;
  }
  put(rule:Rule=always){
    const m=new T.Mesh(this.geometry(),this.k.mat(this.mode));
    this.register(m);
    const stages=this.intervals;
    this.k.steps.push(s=>{
      m.visible=rule(s);
      if(stages.length){
        let end=0;
        for(const part of stages)if(s.build>=part.build)end=part.end;
        m.geometry.setDrawRange(0,end);m.visible=m.visible&&end>0;
      }
    });return m;
  }
  repeat(frames:T.Matrix4[],show:(s:Pose,i:number)=>boolean){
    const m=new T.InstancedMesh(this.geometry(),this.k.mat(this.mode),frames.length);
    this.register(m);
    frames.forEach((f,i)=>m.setMatrixAt(i,f));
    // Conservative sphere covers every subset on both sides of a split.
    m.computeBoundingSphere();m.computeBoundingBox();
    this.k.steps.push(s=>{
      let n=0;
      for(let i=0;i<frames.length;i++)if(show(s,i))m.setMatrixAt(n++,frames[i]);
      m.count=n;m.visible=n!==0;
      // Restore the unused tail too, so scrubbing is byte-stable.
      for(let i=n;i<frames.length;i++)m.setMatrixAt(i,frames[i]);
      m.instanceMatrix.needsUpdate=true;
    });return m;
  }
  register(m:T.Mesh){
    m.name=this.name;m.userData=this.meta;
    m.castShadow=!['lamp','frontGlass','hallGlass','stageGlass','road'].includes(this.mode);
    m.receiveShadow=true;
    this.k.root.add(m);
  }
}


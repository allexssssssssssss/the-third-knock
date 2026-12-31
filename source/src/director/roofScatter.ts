import * as T from 'three';
import {Shop,variation} from '../street/kit';
import {roofs,strip,placeStrip,pose,type Cover,type Strip} from './roofMotion';
import type {StreetReading} from './streetTime';
import type {Quality} from '../contracts';
import {clamp,ease,seeded} from './math';

type Chip={
 cover:Cover;side:number;wood:boolean;release:number;tone:number;
 x:number;y:number;z:number;angle:number;yaw:number;length:number;width:number;depth:number;
 vx:number;vy:number;vz:number;spin:number;turn:number;roll:number;
 bed:number;hit:number;rest:number;
};
type Hanger={p:Strip;seed:number;reach:number;offset:number;tip:number;width:number};
type Panel=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;

function slateFlake(){
 const k=new Shop('low'),b=k.cut('chipped_slate');
 type V=[number,number,number];
 const outline=[[-.5,-.42],[.27,-.5],[.5,-.23],[.41,.49],[-.37,.5],[-.46,.12]];
 const point=(i:number,y:number):V=>[outline[i][0],y,outline[i][1]];
 for(let i=0;i<6;i++){
  const j=(i+1)%6;
  b.quad(point(i,-.5),point(i,.5),point(j,.5),point(j,-.5),0x99887a);
  b.triangle([0,.53,0],point(j,.5),point(i,.5),i%2?0xf1eddb:0xe6e5de);
  b.triangle([0,-.5,0],point(i,-.5),point(j,-.5),0xa59483)
 }
 const g=b.geometry();k.finish();return g
}
const gravity=9.81;
function layout(high:boolean){
 const chips:Chip[]=[],hooks:Hanger[]=[];
 for(const cover of ['stage','hall'] as const)for(const side of [-1,1]){
  const {start,span}=roofs[cover],n=high?32:16;
  // Travel from the fracture front, never from a free-floating random volume.
  // Each piece samples the moving panel twice to inherit its launch velocity.
  for(let i=0;i<n;i++){
   const p=strip(cover,side,i,0,n);
   const rand=seeded((cover==='stage'?1831:1873)+17*i+811*side);
   for(let k=0;k<(high?3:2);k++){
    const seed=rand();
    hooks.push({p,seed,reach:.41+2.63*rand(),offset:(rand()-.5)*p.depth*.94,
      tip:.22+.95*rand(),width:.055+.126*rand()})
   }
   const a=pose(),b=pose();
   for(let k=0;k<3;k++){
    const sheet=strip(cover,side,i,k+1,n);
    if(sheet.stopped)continue;
    for(let q=0;q<(high?5:3);q++){
     const release=sheet.delay+.07+.48*rand(),u=sheet.length*(rand()-.5)*.92;
     placeStrip(sheet,release,a);placeStrip(sheet,release-.008,b);
     const x=a.x-side*Math.cos(a.angle)*u,z=a.z+(rand()-.5)*p.depth*.82,y=a.y+Math.sin(a.angle)*u+.049;
     const wood=q===0;
     const length=wood?1.35+3.17*rand():.29+.74*rand(),depth=wood?.098+.11*rand():.14+.42*rand();
     const width=wood?.084+.107*rand():.036+.058*rand();
     const seed=rand(),spin=(rand()-.5)*(wood?3.9:8.1);
     const angle=-side*a.angle,turn=(rand()-.5)*2.53;
     const tone=wood?seed>.62?0xb2906b:0x785033:seed<.32?0x56616e:seed>.87?0xaca296:0x81796d;
     const vy=(y-.049-b.y-Math.sin(b.angle)*u)/.008+.17+.87*rand();
     const vx=(x-b.x+side*Math.cos(b.angle)*u)/.008+(rand()-.5)*1.94;
     const bed=1.21+Math.pow(rand(),1.57)*(1.36+.8*ease(3.5,9.5,Math.abs(x)));
     const hit=(vy+Math.sqrt(vy*vy+2*gravity*(y-bed)))/gravity;
     // Keep the rest footprint inside the wall, even at an oblique yaw.
     const r=.5*Math.hypot(length,depth)+.05;
     if(z>start-.67-r||z<start-span+.7+r)continue;
     const vz=clamp((a.z-b.z)/.008+turn*.93,(start-span+.7+r-z)/hit,(start-.67-r-z)/hit);
     const travel=clamp(vx,(-13.9+r-x)/hit,(13.9-r-x)/hit);
     chips.push({cover,side,wood,release,tone,x,y,z,angle,yaw:0,length,width,depth,vx:travel,vy,vz,
      spin,turn,roll:(rand()-.5)*6.7,bed,hit,rest:(rand()-.5)*.87})
    }
   }
  }
 }
 return {chips,hooks}
}
function batch(name:string,geo:T.BufferGeometry,n:number):Panel{
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:.012,side:T.DoubleSide});
 const group=new T.InstancedMesh(geo,m,n);
 group.frustumCulled=false;group.name=name;group.receiveShadow=true;
 group.userData={evidence:'invented',basis:'Torn laths and broken slates, reconstructed trajectories and rest beds'};
 group.instanceMatrix.setUsage(T.DynamicDrawUsage);
 group.setColorAt(0,new T.Color(0xffffff));group.instanceColor!.setUsage(T.DynamicDrawUsage);
 return group
}

/** Secondary fracture. Small pieces keep their own trajectories and
 * settle around the fallen principal members, including in a cold replay. */
export class RoofScatter{
 readonly boards:Panel;
 readonly flakes:Panel;
 private chips:Chip[];
 private hooks:Hanger[];
 private slate=0;
 private wood=0;
 private dummy=new T.Object3D();
 private ink=new T.Color();
 private sample=pose();
 constructor(q:Quality,geometry:T.BufferGeometry){
  const {chips,hooks}=layout(q==='high');
  this.chips=chips;this.hooks=hooks;
  this.flakes=batch('slate_fragments',slateFlake(),chips.length);
  this.boards=batch('exposed_laths',geometry,hooks.length+chips.length+512)
 }
 private put(wood:boolean,tone:number,dark:number,x:number,y:number,z:number,length:number,width:number,depth:number,
  turn:number,angle:number,roll:number){
  const mesh=wood?this.boards:this.flakes,i=wood?this.wood++:this.slate++;
  const v=this.dummy;
  v.position.set(x,y,z);v.scale.set(length,width,depth);
  v.rotation.set(roll,turn,angle,'YZX');v.updateMatrix();
  mesh.setMatrixAt(i,v.matrix);
  mesh.setColorAt(i,this.ink.set(tone).multiplyScalar(dark))
 }
 apply(s:StreetReading){
  this.slate=this.wood=0;
  for(const h of this.hooks){
   const {p,reach,offset,seed,tip,width}=h;
   const t=s.release[p.cover];
   if(t<=p.delay||p.edge<1.12)continue;
   const m=placeStrip(p,t,this.sample),d=t-p.delay;
   const a=ease(0,.27,d),l=reach*(.28+.72*a);
   const r=m.angle-Math.min(.97,tip)*ease(.035,.68,d);
   const angle=Math.max(-1.57,r)+Math.sin(10.7*d)*.08*Math.exp(-2.37*d)*a*(1-ease(1.03,1.4,d));
   const arm=p.length*.47,side=p.side;
   const x=m.x-side*(arm*Math.cos(m.angle)+l*.5*Math.cos(angle));
   const y=m.y+arm*Math.sin(m.angle)+l*.5*Math.sin(angle)-.094;
   this.put(true,0xa2724f,.39+.55*seed,x,y,p.z+offset,l,width*a,.124,(seed-.5)*a*.18,-side*angle,0)
  }
  for(const a of this.chips){
   const d=s.release[a.cover]-a.release;
   if(d<=0)continue;
   const t=Math.min(a.hit,d),w=Math.max(0,d-a.hit);
   const j=w<.61?Math.sin(19*w)*Math.exp(-6.1*w)*(1-ease(.36,.61,w)):0;
   const rest=ease(a.hit-.34,a.hit,t);
   // Settle to the nearest face. Absolute Euler zero would unwind the
   // whole free spin in the last few frames of descent.
   const pitch=a.angle+a.spin*t;
   const final=a.rest+Math.PI*Math.round((a.angle+a.spin*a.hit-a.rest)/Math.PI);
   const bank=Math.PI*Math.round(a.roll*a.hit/Math.PI);
   const x=a.x+a.vx*t,y=a.y+a.vy*t-.5*gravity*t*t+.24*Math.abs(j),z=a.z+a.vz*t;
   const scale=.4+.6*ease(0,.059,d);
   this.put(a.wood,a.tone,.69+.29*Math.cos(a.spin*6.3),x,y,z,a.length*scale,a.width*scale,a.depth*scale,
     a.yaw+a.turn*t,pitch+(final-pitch)*rest+.143*j,a.roll*t*(1-rest)+bank*rest+.1*j)
  }
  for(const cover of ['stage','hall'] as const){
   const f=s.fall[cover];
   if(f<.67)continue;
   const r=roofs[cover],a=ease(.67,.78,f);
   // The three galleries disappear as a unit in the original shell.
   // Charred ledgers, piers and broken corbels stay attached to their walls.
   for(let i=0;i<9;i++)for(const side of [-1,1]){
    const seed=variation(i*611+side*42+r.span),z=r.start-1-i*(r.span-2)/8;
    const h=6.7+seed*11.37;
    this.put(true,0x644d39,.53,side*12.93,h*.5,z,h*a,.36,.34,0,Math.PI*.5+.042*(seed-.5),0);
    for(let j=0;j<3;j++){
     const u=variation(i*459.3+32*j+side);
     const size=1.06+2.37*u;
     if(u<.2&&j)continue;
     const angle=.02+Math.pow(u,2)*.89,y=j===0?7:j===1?13:18.84;
     this.put(true,0x785843,.39+.23*seed,side*(13.97-size*.5*Math.cos(angle)),y-size*.5*Math.sin(angle),z,
      size*a,.27,.23,0,side*angle,.03);
     if(seed>.35)this.put(true,0x514037,.68,side*13.68,y-.34,z,1.57+1.6*a,.24,.17,Math.PI*.5,(seed-.5)*.11,0)
    }
   }
  }
  for(const mesh of [this.boards,this.flakes]){
   mesh.count=mesh===this.boards?this.wood:this.slate;
   mesh.visible=mesh.count>0;
   if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true}
  }
 }
 dispose(){
  this.flakes.geometry.dispose();
  // Timber geometry is shared with RoofLine.
  for(const o of [this.boards,this.flakes]){o.material.dispose();o.dispose()}
 }
}

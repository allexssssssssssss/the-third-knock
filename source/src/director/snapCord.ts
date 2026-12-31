import * as T from 'three';
import {SITE} from '../contracts';
import {ease,seeded} from './math';

const hand=5.93;
const length=SITE.chalk[0]-.027;
const datum=SITE.chalk[1],depth=SITE.chalk[2];
const snap=15.78;
const N=90,r=8;

/** Two fixed pegs and one moving pinch. The hand puts a kink in the line,
 * then lets go. A damped wave follows the release along the span. */
export function cordHeight(x:number,t:number,lift:number){
 const f=x<=hand?(x+length)/(hand+length):(length-x)/(length-hand);
 const dt=t-snap;
 const wave=dt<0?0:Math.sin(Math.PI*(x+length)/(2*length))*.025*Math.sin(72*dt)*Math.exp(-6*dt);
 const kick=dt<0?0:-f*.031*Math.sin(54*dt)*Math.exp(-8*dt);
 return datum+f*lift+wave+kick
}
const tau=2*Math.PI;
export class SnapCord{
 readonly group=new T.Group();
 private dust:T.Points<T.BufferGeometry,T.PointsMaterial>;
 private dustSeed=new Float32Array(5*156);
 private strand:T.BufferGeometry;
 private axis=new Float32Array(N+1);
 private last=-1;
 constructor(){
  this.group.name='carpenter.taut-line';
  const anchors=new T.InstancedMesh(new T.CylinderGeometry(.006,.005,.048,10),
   new T.MeshStandardMaterial({color:0x6b5c4d,metalness:.67,roughness:.46}),2);
  for(let i=0;i<2;i++)anchors.setMatrixAt(i,new T.Matrix4().makeRotationZ(Math.PI/2).setPosition((i?1:-1)*(length+.006),datum,depth));
  anchors.name='carpenter.peg';this.group.add(anchors);
  const g=this.strand=new T.BufferGeometry();
  const pos=new Float32Array((N+1)*r*3),color=new Float32Array(pos.length),index:number[]=[];
  const random=seeded(182142);
  // Concentrate the rings around the fingers where the cord is in focus.
  for(let j=0;j<=N;j++){
   this.axis[j]=j<=24?-length+(length+4.35)*j/24:j<=67?4.35+(hand-4.35)*(j-24)/43:hand+(length-hand)*(j-67)/(N-67);
   for(let k=0;k<r;k++){
    const i=r*j+k,next=r*j+(k+1)%r;
    if(j<N)index.push(i,next,i+r,next,next+r,i+r);
    const a=k/r*tau,v=.49+.31*random()+.085*Math.sin(3*a+j*2.24);
    color[3*i]=v;color[3*i+1]=v*.873;color[3*i+2]=v*.65;
    pos[3*i]=this.axis[j];pos[3*i+2]=depth+.0048*Math.sin(a)
   }
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('color',new T.BufferAttribute(color,3));g.setIndex(index);
  const body=new T.Mesh(g,new T.MeshStandardMaterial({roughness:.95,vertexColors:true}));
  body.name='carpenter.line';body.frustumCulled=false;this.group.add(body);
  for(let i=0;i<this.dustSeed.length;i+=5){
   this.dustSeed[i]=hand+.32*random()-.91*random()**2;
   this.dustSeed[i+1]=.12*random();this.dustSeed[i+2]=.17*(random()-.58);
   this.dustSeed[i+3]=.34*random()-.12;this.dustSeed[i+4]=.41*(random()-.5)
  }
  const air=new T.BufferGeometry();
  air.setAttribute('position',new T.BufferAttribute(new Float32Array(3*this.dustSeed.length/5),3));
  this.dust=new T.Points(air,new T.PointsMaterial({color:0xf1ddbf,size:.0028,opacity:.63,transparent:true,depthWrite:false}));
  this.dust.name='carpenter.chalk-dust';this.dust.frustumCulled=false;
  this.group.add(this.dust);this.group.traverse(n=>Object.assign(n.userData,{evidence:'invented',basis:'builders-rule'}));
  this.apply(0,0)
 }
 apply(t:number,lift:number){
  if(this.last===t)return;
  this.last=t;
  const p=this.strand.getAttribute('position');
  for(let j=0;j<=N;j++){
   const x=this.axis[j],height=cordHeight(x,t,lift);
   for(let i=0;i<r;i++)p.setY(j*r+i,height+.0048*Math.cos(i/r*tau))
  }
  p.needsUpdate=true;this.strand.computeVertexNormals();
  const dt=t-snap;
  const cloud=this.dust;cloud.visible=dt>0&&dt<.81;
  if(!cloud.visible)return;
  const b=cloud.geometry.getAttribute('position'),source=this.dustSeed;
  cloud.material.opacity=.67*(1-ease(.19,.81,dt));
  for(let i=0;i<source.length;i+=5){
   const u=Math.max(0,dt-source[i+1]),drag=1-Math.exp(-u*3.7);
   b.setXYZ(i/5,source[i]+source[i+2]*drag,datum+source[i+3]*drag*.39-.232*u*u,depth+source[i+4]*drag)
  }
  b.needsUpdate=true
 }
}

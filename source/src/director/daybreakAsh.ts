import * as T from 'three';
import type {Quality} from '../contracts';
import {GRAVITY_MPS2 as gravity} from '../kinetics';
import {variation} from '../street/kit';
import {clamp,ease,pulse} from './math';
import {splitTimber} from './roofLine';
import type {BridgeHalf} from './daybreakMotion';

const vertex=`
 attribute vec2 loading;
 varying vec3 at;
 varying vec3 centre;
 varying vec3 extent;
 varying vec2 phase;
 void main(){
  phase=loading;
  centre=instanceMatrix[3].xyz;
  extent=.5*vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
  at=(instanceMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
 }`;
const fragment=`
 precision highp sampler3D;
 uniform sampler3D eddy;
 varying vec3 at;
 varying vec3 centre;
 varying vec3 extent;
 varying vec2 phase;
 void main(){
  vec3 ray=normalize((at-cameraPosition)/extent);
  vec3 eye=(cameraPosition-centre)/extent;
  vec3 p=eye-ray*dot(eye,ray);
  float r=dot(p,p);
  if(r>=1.)discard;
  float depth=sqrt(1.-r);
  vec3 seed=centre*.027+vec3(.03,-.046,.02)*phase.y;
  float sum=0.,light=0.;
  for(int i=0;i<STEPS;i++){
   vec3 local=p+depth*ray*(2.*(float(i)+.5)/float(STEPS)-1.);
   vec3 world=centre+local*extent;
   if(world.y+world.z/24.<0.)continue;
   vec3 a=seed+local*.077;
   float n=texture(eddy,a).r;
   float f=texture(eddy,a*3.12+vec3(.23*n,-.047*phase.y,.13*n)).r;
   float ash=(1.-smoothstep(.03,1.,dot(local,local)))*smoothstep(.24,.76,.64*n+.36*f);
   sum+=ash;light+=ash*(.45+.63*n+.32*local.y-.16*local.x);
  }
  float density=1.-exp(-4.*phase.x*depth*sum/float(STEPS));
  if(density<.002)discard;
  gl_FragColor=vec4(vec3(.231,.261,.282)*(.29+light/max(sum,.001)),density);
 }`;
type Event={t:number;from:T.Vector3;scale:number;air:boolean};

function contacts(){
 const g=new T.BufferGeometry(),ix:number[]=[];
 for(let h=0;h<2;h++)for(let i=0;i<14;i++)for(let j=0;j<4;j++){
  const k=h*75+i*5+j;
  ix.push(k,k+1,k+5,k+5,k+1,k+6)
 }
 g.setIndex(ix);
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(150*3),3).setUsage(T.DynamicDrawUsage));
 g.setAttribute('color',new T.BufferAttribute(new Float32Array(150*4),4).setUsage(T.DynamicDrawUsage));
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
 mat.forceSinglePass=true;
 const m=new T.Mesh(g,mat);m.name='daybreak_floor_contact';m.frustumCulled=false;m.renderOrder=2;
 return m
}

/** The cold mineral cloud is restricted to the break and two pairs of
 * actual contacts. The existing noise volume is borrowed, never owned. */
export class DaybreakAsh{
 readonly root=new T.Group();
 private events:Event[]=[];
 private dust:T.InstancedMesh;
 private chips:T.InstancedMesh;
 private loading:T.InstancedBufferAttribute;
 private shade=contacts();
 private dummy=new T.Object3D();
 private matrix=new T.Matrix4();
 private sample=new T.Vector3();
 private full:boolean;
 constructor(private halves:BridgeHalf[],q:Quality,eddy:T.IUniform){
  this.full=q==='high';
  const g=new T.BoxGeometry();
  this.loading=new T.InstancedBufferAttribute(new Float32Array(56*2),2).setUsage(T.DynamicDrawUsage);
  g.setAttribute('loading',this.loading);
  this.dust=new T.InstancedMesh(g,new T.ShaderMaterial({uniforms:{eddy},
   transparent:true,depthWrite:false,defines:{STEPS:this.full?5:3},vertexShader:vertex,fragmentShader:fragment}),56);
  this.chips=new T.InstancedMesh(splitTimber(),new T.MeshStandardMaterial({
   roughness:.96,vertexColors:true,color:0xa7947c,side:T.DoubleSide}),48);
  for(const mesh of [this.chips,this.dust]){
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false
  }
  this.chips.name='daybreak_chips';this.dust.name='daybreak_cold_ash';this.dust.renderOrder=8;
  this.root.add(this.dust,this.chips,this.shade);
  const first=halves[0];
  const end=new T.Vector3(first.length,0,0).applyMatrix4(first.at(first.joint));first.at(0);
  this.events.push({t:first.joint,from:end,scale:.64,air:true});
  for(const half of halves){
   this.events.push({t:half.release,from:half.support.shoe,scale:.39,air:true},
     {t:half.hit,from:half.impact,scale:1,air:false},
     {t:half.slap,from:half.heel,scale:.78,air:false})
  }
 }
 private cloud(t:number){
  this.dust.instanceMatrix.array.fill(0);this.loading.array.fill(0);
  let count=0;
  for(let j=0;j<this.events.length;j++){
   const {from,t:start,scale,air}=this.events[j];
   const n=air?(this.full?4:3):(this.full?9:5);
   for(let i=0;i<n;i++){
    const seed=237*j+21.51*i;
    const age=t-start-(i?variation(seed+4)*.115:0);
    const a=pulse(0,.047,.34,air?.89:1.44,age);
    if(a<.002)continue;
    const f=1-Math.exp(-2.9*age),theta=i*2.4+j;
    const radius=scale*(.18+f*(.84+.87*variation(seed+98)));
    const drift=scale*f*(.37+1.76*variation(seed+8));
    const x=from.x+drift*Math.cos(theta)+.17*age;
    const y=from.y+(air?-.74*age*age:scale*(f*(.41+1.14*variation(seed+7))-.22*age));
    const z=from.z+.62*drift*Math.sin(theta);
    this.matrix.makeScale(radius*2,radius*(air?1.68:1.39),1.76*radius).setPosition(x,y,z);
    this.dust.setMatrixAt(count,this.matrix);
    this.loading.setXY(count++,a*(air?.37:.61),age)
   }
  }
  this.dust.count=count;this.dust.visible=count>0;
  if(count)this.loading.needsUpdate=this.dust.instanceMatrix.needsUpdate=true
 }
 private shards(t:number){
  this.chips.instanceMatrix.array.fill(0);
  const o=this.dummy,pitch=this.halves[0].support.pitch;
  const slope=Math.tan(pitch),unit=.5/Math.cos(pitch);
  let count=0;
  for(let j=0;j<this.events.length;j++){
   const {from,t:start,scale,air}=this.events[j];
   const n=this.full?6:3;
   for(let i=0;i<n;i++){
    const seed=348*j+i*49.78;
    const age=t-start-.076*variation(seed+1);
    if(age<0)continue;
    const l=.067+.20*variation(seed+10),h=.021+.021*variation(seed+3);
    // The scarf sheds towards the empty upstage strip. The heels shed
    // downstage, clear of the fallen gilding and velvet on either side.
    const dir=Math.abs(from.x)<2?-1:1;
    const y0=from.y+(air?0:.024)+unit*h,z0=from.z+.294*dir;
    const vx=(variation(seed+2)-.5)*(air?1.09:3.36);
    const vy=air?-.7*variation(seed+9):scale*(1.36+1.24*variation(seed+8));
    const vz=dir*(air?.106:.49)*variation(seed+4);
    const v=vy+vz*slope,clear=y0+z0*slope-unit*h;
    const flight=(v+Math.sqrt(v*v+2*gravity*clear))/gravity;
    const dt=Math.min(age,flight),z=z0+dt*vz;
    const angle=(i%2?-1:1)*(air?3:1)*Math.PI*(1-dt/flight);
    const radius=unit*(Math.abs(Math.sin(angle))*l+Math.abs(Math.cos(angle))*h);
    const y=Math.max(-z*slope+radius,y0+dt*(vy-.5*gravity*dt));
    o.position.set(from.x+vx*dt,y,z);
    o.rotation.set(pitch,0,angle);o.scale.set(l,h,h);
    o.updateMatrix();this.chips.setMatrixAt(count++,o.matrix)
   }
  }
  this.chips.count=count;this.chips.visible=count>0;
  if(count)this.chips.instanceMatrix.needsUpdate=true
 }
 private contact(){
  const p=this.shade.geometry.getAttribute('position'),c=this.shade.geometry.getAttribute('color');
  let n=0,visible=false;
  for(const half of this.halves){
   for(let i=0;i<15;i++){
    const s=i/14,x=half.length*s;
    const point=this.sample.set(-half.support.side*x,0,0).applyMatrix4(half.matrix);
    const h=Math.max(0,half.height(point));
    const intensity=.78*(1-ease(.02,.91,h))*(.47+.53*ease(0,.103,Math.min(s,1-s)));
    if(intensity>.001)visible=true;
    for(let j=-2;j<=2;j++){
     const z=point.z+j*(.221+.08*clamp(h));
     p.setXYZ(n,point.x,.004-z/24,z);
     c.setXYZW(n++,.006,.005,.007,intensity*(j===0?1:Math.abs(j)===1?.81:0))
    }
   }
  }
  if(visible)p.needsUpdate=c.needsUpdate=true;
  this.shade.visible=visible
 }
 apply(t:number){
  this.cloud(t);this.shards(t);this.contact()
 }
}

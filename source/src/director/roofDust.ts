import * as T from 'three';
import type {Quality} from '../contracts';
import {frameJoint,framePose,tie,type FrameJoint} from './roofFrame';
import {ImpactAir} from './impactAir';
import {ease,pulse,seeded} from './math';
import type {StreetReading} from './streetTime';

type Source={joint:FrameJoint;lift:T.Vector3;thud:T.Vector3;embers:{delay:number;dx:number;dz:number;vy:number;size:number;stay:number}[]};
function rupture(joint:FrameJoint,high:boolean):Source{
 const j=joint,release=j.delay+j.split;
 const m=new T.Matrix4();
 // Origins follow the actual top chord at separation and the lower toe
 // of the free half at its first ground contact.
 const lift=new T.Vector3(j.cut,j.cut/tie*j.rise,0)
  .applyMatrix4(framePose(j,release,true,m));
 const thud=new T.Vector3(tie,0,0).applyMatrix4(framePose(j,release+j.hit,true,m));
 const rand=seeded(1681+j.ordinal*61+(j.cover==='hall'?143:317)+j.side*9);
 const embers=Array.from({length:high?37:17},()=>({
   delay:rand()*.43,dx:(rand()-.5)*6.65,dz:(rand()-.5)*5.51,vy:1.15+rand()*7.2,size:15+rand()*55,stay:.55+rand()*1.73
 }));
 return {joint,lift,thud,embers}
}

/** Dust at individual failure sites and at floor level. The uprush contains
 * embers only while the corresponding fuel bed has residual heat. */
export class RoofDust extends ImpactAir{
 private sources:Source[]=[];
 constructor(q:Quality,eddy:T.IUniform){
  super(q,eddy,'broken_bay',128,1100);
  for(const cover of ['stage','hall'] as const)for(const side of [-1,1])for(let i=1;i<8;i++)
   this.sources.push(rupture(frameJoint(cover,side,i),q==='high'))
 }
 apply(s:StreetReading){
  this.begin();
  for(const {joint:j,lift,thud,embers} of this.sources){
   const k=j.cover,age=s.release[k]-j.delay-j.split;
   if(age<=0||age>j.hit+3.76)continue;
   const heat=s.embers[k],day=s.day;
   const peel=pulse(0,.24,.52,2.36,age);
   if(peel>0){
    const u=1-Math.exp(-age*2.6);
    this.cloud(lift.x-1.04*age,lift.y+2.12*u+.83*age,lift.z+.55*age,
     .54+u*(1.64+1.21*j.seed)+age*.68,age,.42*peel,.38*heat*(1-.71*u),day);
    this.cloud(lift.x+.76*j.side-.62*age,lift.y-.66+1.29*age,lift.z-1.42,
     .73+age*1.46,age,.29*peel,.17*heat,day)
   }
   // A second, heavier pulse rolls upwards from the impact in the pit.
   const d=age-j.hit;
   if(d>0){
    const u=1-Math.exp(-d*1.8),b=pulse(0,.38,.96,3.76,d);
    this.cloud(thud.x+j.side*u*2.41,thud.y+1.37+4.22*u+1.21*d,thud.z+.45*d,
     1.3+3.53*u+.72*d,d,.46*b,.16*heat*(1-.77*u),day);
    this.cloud(thud.x-2.36*u,thud.y+.69+3.14*u,thud.z-1.84*u,
     1.12+3.12*u,d,.34*b,.11*heat,day)
   }
   if(heat<.017)continue;
   for(const p of embers){
    const u=age-p.delay;
    if(u<=0||u>p.stay)continue;
    const v=1-Math.exp(-u*1.66);
    const x=lift.x+p.dx*v-1.72*u+.34*Math.sin(4*u+p.dz);
    const z=lift.z+p.dz*v+.71*u;
    const y=lift.y+p.vy*v+1.63*u-.48*u*u;
    const energy=heat*pulse(0,.103,.35*p.stay,p.stay,u)*(.53+.44*Math.sin(10.71*u+p.dx)**2);
    this.coalAt(x,y,z,p.size,energy)
   }
  }
  const open=s.foyer.fall>=.58,t=s.release.hall;
  if(t>4.4&&t<9.37){
   this.impact(t-4.47,-.8,21.1,-5.86,1.24,s);
   this.impact(t-4.44,-9.1,13.72,-4.2,1.81,s);
   this.impact(t-(open?5.28:4.72),-5.4,open?6.52:13.7,open?-3.5:-4.2,1.69,s);
   this.impact(t-5.86,8.8,13.72,-4.2,1.49,s);
   this.impact(t-(open?6.3:5.8),-.6,open?6.65:13.7,open?-3.2:-3.9,2.24,s)
  }
  this.end()
 }
 private impact(d:number,x:number,y:number,z:number,w:number,s:StreetReading){
  if(d<=0||d>=2.94)return;
  const rise=1-Math.exp(-d*1.96);
  for(let i=-1;i<=1;i++){
   const r=w*rise*(1.38-.36*Math.abs(i));
   this.cloud(x+rise*w*i*.94-.74*d,y+.14+r*.72+.68*d,z+.4+.36*d-.41*i,
    r,d,.66*pulse(0,.21,.73,2.94,d),.071*s.embers.hall,s.day)
  }
 }
}

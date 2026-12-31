import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Mesh,MeshStandardMaterial} from 'three';
import {seeded} from '../director/math';
import {Bridle,centre,face,level,peg,radius,strike,tack} from './motion';

/** One indexed batch for the chalking return, its two small bindings, tack
 * and a few grains released at the face. The original plume still follows
 * the long span. None of its points or cached positions is replaced. */
export function makeThread(eyeX:number,high:boolean){
 const bridle=new Bridle(eyeX);
 const sides=high?8:6,half=high?10:6,n=high?32:16;
 const random=seeded(281821),index:number[]=[],col:number[]=[];
 const cos:number[]=[],sin:number[]=[];
 for(let i=0;i<sides;i++){
  cos.push(Math.cos(i*Math.PI*2/sides));sin.push(Math.sin(i*Math.PI*2/sides))
 }
 function strip(rings:number,red:number,green:number,blue:number,twist=false){
  const first=col.length/3;
  for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
   const k=first+j*sides+i,next=first+j*sides+(i+1)%sides;
   if(j+1<rings)index.push(k,next,k+sides,next,next+sides,k+sides);
   const v=.72+.35*random()+(twist?.29*Math.cos(i*4*Math.PI/sides+j*1.7):0);
   col.push(v*red,v*green,v*blue)
  }
  return first
 }
 const thread=strip(2*half+1,.32,.222,.102,true);
 const tie=strip(9,.41,.275,.145,true);
 const binding=strip(5,.41,.243,.094);
 const hitch=strip(4,.25,.135,.056);
 const pin=strip(6,.082,.057,.037);
 const shade=col.length/3;
 // Project the marking strand onto the wood along the daylight direction
 // (-6,12,-7) in Stage. Its penumbra widens as it leaves the post.
 for(let j=0;j<=2*half;j++)for(let k=0;k<5;k++){
  col.push(.024,.012,.005);
  const i=shade+5*j+k;
  if(j<2*half&&k<4)index.push(i,i+5,i+1,i+1,i+5,i+6)
 }
 const base=index.length,grain=col.length/3;
 const speeds=new Float32Array(5*n);
 for(let i=0;i<n;i++){
  const a=grain+4*i;
  index.push(a,a+2,a+1,a,a+3,a+2,a,a+1,a+3,a+1,a+2,a+3);
  const light=.62+.24*random();
  for(let j=0;j<4;j++)col.push(light,.89*light,.69*light);
  const k=i*5;
  speeds[k]=peg+.012+(tack-peg-.024)*(i+random())/n;
  speeds[k+1]=.1+.63*random();
  speeds[k+2]=.04+.56*random();
  speeds[k+3]=.4*(random()-.5);
  speeds[k+4]=.00065+.00115*random()
 }
 const geo=new BufferGeometry(),pos=new BufferAttribute(new Float32Array(col.length),3).setUsage(DynamicDrawUsage);
 geo.setAttribute('position',pos);
 const color=new BufferAttribute(new Float32Array(col.length/3*4),4).setUsage(DynamicDrawUsage);
 for(let j=0;j<color.count;j++)color.setXYZW(j,col[3*j],col[3*j+1],col[3*j+2],1);
 geo.setAttribute('color',color);
 geo.setIndex(index);
 const body=new Mesh(geo,new MeshStandardMaterial({roughness:.92,vertexColors:true,transparent:true,alphaTest:.001}));
 body.name='carpenter.chalk-return';
 body.userData={evidence:'invented',basis:'builders-rule'};
 body.frustumCulled=false;body.visible=false;body.renderOrder=1;
 // Ring in the XY plane (axis +Z), or the YZ plane (axis +X).
 function ring(at:number,x:number,y:number,z:number,r:number,across=false){
  for(let j=0;j<sides;j++){
   const u=cos[j]*r,v=sin[j]*r;
   if(across)pos.setXYZ(at+j,x,y+u,z+v);
   else pos.setXYZ(at+j,x+u,y+v,z)
  }
 }
 const rest=face-radius;
 // Flat headed tack. Its shank enters the post by 3 mm.
 ring(pin,face-.014,level,tack,0,true);
 ring(pin+sides,face-.0135,level,tack,.0058,true);
 ring(pin+2*sides,face-.011,level,tack,.0062,true);
 ring(pin+3*sides,face-.0105,level,tack,.00265,true);
 ring(pin+4*sides,face+.003,level,tack,.00265,true);
 ring(pin+5*sides,face+.003,level,tack,0,true);
 function apply(t:number,lift:number){
  bridle.apply(t,lift);
  const {bow,rise,sag}=bridle;
  const x=rest-bow,y=level+rise;
  for(let j=0;j<=2*half;j++){
   const f=j/half,w=Math.min(f,2-f);
   const z=peg+(centre-peg)*f,h=level+w*rise,d=radius+w*bow;
   ring(thread+j*sides,face-d,h,z,radius);
   const blur=.0032+.13*d;
   for(let i=0;i<5;i++){
    const idx=shade+j*5+i;
    pos.setXYZ(idx,face-.00045,h-2*d+(i-2)*blur,z+7*d/6);
    color.setW(idx,(i===2?.37:i===1||i===3?.135:0)/(1+16*d))
   }
  }
  // The tie swings slack on release. Its centre falls on the side of
  // gravity, never through the timber. Make both bindings meet their cores.
  const dx=x-eyeX,dy=rise-lift,k=sag/Math.hypot(dx,dy);
  for(let j=0;j<=8;j++){
   const f=j/8,g=4*f*(1-f)*k;
   ring(tie+j*sides,eyeX+f*dx+g*dy,level+lift+f*dy-g*dx,peg+f*(centre-peg),.0014)
  }
  for(let j=0;j<5;j++){
   const a=(j-2)*.003;
   ring(binding+j*sides,eyeX+a,level+lift*(1-a/(face-.027-eyeX)),peg,j===0||j===4?.0046:.0061,true)
  }
  for(let j=0;j<4;j++){
   const v=j===0||j===3?radius:.00365;
   ring(hitch+j*sides,x-(v-radius),y,centre+(j-1.5)*.003,v)
  }
  const age=t-strike,scatter=age>0&&age<.52;
  geo.setDrawRange(0,scatter?index.length:base);
  // Linear drag under gravity. Grains leave the actual contact strip
  // with an initial velocity away from the face. No radial screen burst.
  if(scatter){
   const dt=(1-Math.exp(-9*age))/9;
   for(let i=0;i<n;i++){
    const b=grain+4*i,j=i*5;
    const r=speeds[j+4]*(1-age/.52),cx=face-.002-speeds[j+1]*dt;
    const cy=level+speeds[j+2]*dt-9.81/9*(age-dt),cz=speeds[j]+speeds[j+3]*dt;
    pos.setXYZ(b,cx-r,cy-r,cz-r);pos.setXYZ(b+1,cx+r,cy-r,cz);
    pos.setXYZ(b+2,cx,cy+r,cz);pos.setXYZ(b+3,cx,cy,cz+r)
   }
  }else if(pos.getX(grain)!==0)(pos.array as Float32Array).fill(0,3*grain);
  pos.needsUpdate=color.needsUpdate=true;
  geo.computeVertexNormals()
 }
 return {body,apply}
}

import * as T from 'three';
import type {Quality,View,XYZ} from '../contracts';
import {clamp,ease,seeded} from '../director/math';
import {identify} from './assembly';

// Interior lining of the section only. Leave the upper faces open to the
// cutaway camera. The street has its own external slate roof and fall.
function lining(group:T.Group,name:string){
 const points:number[]=[],colors:number[]=[],index:number[]=[],ends=[0];
 const ink=new T.Color();
 function quad(sign:number,a:XYZ,b:XYZ,c:XYZ,d:XYZ,wood:number,tone=1,fade=1){
  const i=points.length/3;
  ink.setHex(wood).multiplyScalar(tone);
  const {r,g,b:blue}=ink;
  points.push(...a,...b,...c,...d);
  colors.push(r,g,blue,r*fade,g*fade,blue*fade,r*fade,g*fade,blue*fade,r,g,blue);
  if(sign>0)index.push(i,i+1,i+2,i,i+2,i+3);
  else index.push(i,i+2,i+1,i,i+3,i+2)
 }
 function finish(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
  const mesh=new T.Mesh(g,m);
  mesh.name=name;mesh.receiveShadow=true;
  identify(mesh,'Invented boarded linings between the two roof pitches');
  group.add(mesh);
  return (built:number,loss:number,soot:number)=>{
   // Each prefix is a complete run of boards laid from the two eaves.
   const n=ends[Math.floor((ends.length-1)*Math.min(built,1-loss))];
   mesh.visible=n>0;
   g.setDrawRange(0,n);
   m.color.setScalar(1-.72*clamp(soot))
  }
 }
 return {quad,end:()=>ends.push(index.length),finish}
}

const flyTop=(x:number)=>25.28+.105*Math.hypot(1,2.53/9.8)-x*2.53/9.8;
// On the transverse rafters near the ridge, on the outboard arrises
// of the three longitudinal purlins lower down the pitch.
const pitch=3.77/9.82;
const hallTop=(x:number)=>22.43+Math.max(.105*Math.hypot(1,pitch)-pitch*x,.075-.38*(x-.07));
// Behind the first bent, against its posts. The interior lower edge
// returns over the hall purlins, above the proscenium smoke throat.
const front=-.410;
const foot=(x:number)=>Math.max(21.08,22.70-.38*x);
const board=[0x634632,0x714e35,0x65442e,0x674933,0x74533a];

function gable(tower:T.Group,high:boolean){
 const {quad,end,finish}=lining(tower,'fly_gable'),rng=seeded(92178);
 const n=high?40:32,w=9.8/n;
 for(let i=n-1;i>=0;i--){
  const a=i*w,b=(i+1)*w;
  for(const s of [-1,1]){
   const oak=board[Math.floor(rng()*board.length)],m=(a+b)/2;
   const face=(x:number,t:number,d=0):XYZ=>[s*x,foot(x)+(flyTop(x)-foot(x))*t,front+d];
   // Recessed seams and tapered streaks, with a deeper edge in shadow.
   quad(s,face(a,0),face(a,1),face(b-.014,1),face(b-.014,0),oak,.83,.68);
   quad(s,face(b-.014,0),face(b-.014,1),face(b,1),face(b,0),0x382a20,.72);
   const seed=rng(),cut=a+w*(.17+seed*.62),v=.07+.44*rng(),tip=.61+.35*seed;
   quad(s,face(cut,v,-.003),face(cut+.011,tip,-.002),face(cut+.014,tip,-.002),
    face(cut+.018,v,-.003),i%3?0x543d2b:0x825e41,.74,.81);
   // Seat a thin packing strip between the sloped rafter (rear face
   // at -.425) and the boards. The outer post itself reaches -.410.
   const block=(x:number,d:number):XYZ=>[s*x,flyTop(x)-.198,d];
   if(b<=9.51)quad(s,block(a,-.425),block(b,-.425),block(b,front),block(a,front),0x38291f);
   // Forged nail heads over the rafter and the sloping sole.
   const depth=flyTop(m)-foot(m);
   for(const t of [.072/depth,1-.103/depth]){
    const u=m+(rng()-.5)*.055,r=.017,h=r/depth;
    quad(s,face(u-r,t,-.004),face(u,t+h),face(u+r,t,-.004),face(u,t-h,-.006),0x251d18,1,1.64)
   }
   // Return the lining to the second bent. The near and far ends
   // are on the two actual sloped rafters, short of the stage outlet.
   const roof=(x:number,z:number):XYZ=>[s*x,flyTop(x),z];
   quad(s,roof(a,-3.04),roof(b,-3.04),roof(b,front),roof(a,front),oak,.49,.89);
   if(foot(a)>21.08){
    // Turn down towards the lower roof, leaving room for its own roll.
    const tip=Math.min(b,(22.70-21.08)/.38);
    const lip=(x:number,z:number):XYZ=>[s*x,foot(x),z];
    quad(s,lip(a,front),lip(tip,front),lip(tip,.44),lip(a,.44),oak,.59,.74)
   }
  }
  end()
 }
 return finish()
}

function sarking(shell:T.Group,high:boolean){
 const {quad,end,finish}=lining(shell,'hall_sarking'),rng=seeded(73461);
 // Stop beside the 200 mm ridge timber. Leave a 100 mm allowance on
 // either side of the 1.50 m flue while the first boards roll away.
 const n=high?36:24;
 const edge=(i:number)=>i<3?.1+i*.25:.85+(9.82-.85)*(i-3)/(n-3);
 for(let i=n-1;i>=0;i--){
  const a=edge(i),b=edge(i+1);
  for(const s of [-1,1]){
   const pt=(x:number,z:number):XYZ=>[s*x,hallTop(x),z];
   const plank=(z:number,to:number)=>{
    const oak=board[Math.floor(rng()*board.length)];
    quad(s,pt(a,z),pt(b-.019,z),pt(b-.019,to),pt(a,to),oak,.57,.84);
    quad(s,pt(b-.019,z),pt(b,z),pt(b,to),pt(b-.019,to),0x30251d,.59)
   };
   if(i<3){plank(.006,9.55);plank(11.05,20.86)}
   else plank(.006,20.86)
  }
  end()
 }
 return finish()
}

export function createFlyGable(tower:T.Group,shell:T.Group,q:Quality){
 const upper=gable(tower,q==='high'),lower=sarking(shell,q==='high');
 return (v:View)=>{
  const built=ease(.72,1,v.build);
  upper(built,ease(.08,.64,v.fall.stage),v.soot.stage);
  lower(built,ease(0,.42,v.fall.roof),v.soot.roof)
 }
}

import {BoxGeometry,BufferGeometry,Color,Float32BufferAttribute} from 'three';
import type {Quality} from '../contracts';

// Dimensions are in theatre space. The inward return ends at |x|=10.10,
// z=.20 and the fly-tower wall at |x|=11, z=0. Keep all 900 mm clear to
// the lintel. Behind each threshold a short, blind return ends in oak.
const lime=0,stile=1,rail=2,iron=3,alloy=4;
export function cutReturns(q:Quality){
 const high=q==='high';
 const xyz:number[]=[],normals:number[]=[],rgb:number[]=[],stock:number[]=[];
 const block=new BoxGeometry(),a=block.attributes,p=a.position,n=a.normal,paint=new Color();
 const indices:number[]=[];
 let side=1;
 function stone(l:number,r:number,b:number,t:number,z:number,Z:number,tint:number,kind=lime){
  const first=xyz.length/3,foot=b===0&&z<0;
  paint.setHex(tint);
  for(let i=0;i<p.count;i++){
   const depth=p.getZ(i)<0?z:Z;
   // Scribe the two pieces of the near jamb to the existing 1:24 rake.
   xyz.push(side*(p.getX(i)<0?l:r),p.getY(i)<0?(foot?-depth/24:b):t,depth);
   if(foot&&n.getY(i)<0)normals.push(0,-24/Math.sqrt(577),-1/Math.sqrt(577));
   else normals.push(side*n.getX(i),n.getY(i),n.getZ(i));
   rgb.push(paint.r,paint.g,paint.b);stock.push(kind)
  }
  const id=block.index!;
  for(let i=0;i<id.count;i+=3)indices.push(first+id.getX(i),first+id.getX(i+(side>0?1:2)),first+id.getX(i+(side>0?2:1)))
 }
 for(side of [-1,1]){
  // One course bridges the two existing walls. The return never
  // extends downstage over the inclined boards at z < 0.
  stone(10.10,11,2.44,16.5,-.30,.20,0x64514a);
  stone(10.10,11,2.22,2.44,-.30,.20,0x907660);
  stone(9.985,10.10,0,2.41,.20,1.77,0xa88e6c);
  stone(11,11.16,0,2.41,0,1.77,0xac9474);
  stone(10.10,11,2.22,2.41,.20,1.77,0x726150);
  // Sill top meets the last vertices of the stage plane at y=z=0.
  stone(10.10,11,-.205,0,0,.445,0xad977a);
  stone(10.10,11,-.205,-.008,.445,1.77,0x755848,rail);
  stone(10.10,11,-.008,2.22,1.685,1.77,0x352923,stile);
  // Paired rough reveals on the short approach and a dressed head.
  stone(9.975,10.10,0,2.22,-.38,-.30,0x89715c);
  stone(9.975,11,2.22,2.44,-.38,-.30,0x967c63);
  stone(9.956,11,2.44,2.492,-.414,-.30,0xab9276);
  stone(9.958,10.10,0,.255,-.421,-.38,0x746355);
  stone(9.958,10.10,2.15,2.22,-.421,-.38,0xb19778);
  stone(10.10,10.128,-.008,.196,.445,1.685,0x674832,rail);
  stone(10.972,11,-.008,.196,.445,1.685,0x674832,rail);
 }
 const shellCount=indices.length;
 const boards=[0x865939,0x996c46,0x845d41,0x926446,0x926849,0x825c40];
 for(side of [-1,1]){
  // Boards are set back 1.65 m. Recessed seams keep their own depth
  // as the sightline moves from a wing to the working aisle.
  for(let i=0;i<6;i++){
   const x=10.184+i*.122;
   stone(x,x+.119,.013,2.094,1.643,1.685,boards[side>0?i:5-i],stile)
  }
  for(const x of [10.128,10.922])stone(x,x+.05,-.008,2.158,1.588,1.685,0x63422c,stile);
  stone(10.128,10.972,2.158,2.22,1.588,1.685,0x7d563c,rail);
  stone(10.178,10.922,2.095,2.158,1.632,1.685,0x704d34,rail);
  stone(10.184,10.913,.022,.126,1.62,1.643,0x51392d,rail);
  for(const y of [.302,1.821]){
   stone(10.196,10.594,y,y+.056,1.627,1.643,0x42413c,iron);
   stone(10.178,10.196,y-.018,y+.074,1.604,1.643,0x554f42,iron);
   if(high)for(const x of [10.232,10.387,10.556])
    stone(x,x+.014,y+.020,y+.034,1.619,1.627,0xab9270,alloy)
  }
  // An old thumb latch, set into the outer stile.
  stone(10.826,10.888,.888,1.111,1.631,1.643,0x4b4339,iron);
  for(const y of [.928,1.043])stone(10.847,10.868,y,y+.023,1.569,1.631,0x916a3d,alloy);
  stone(10.845,10.870,.925,1.069,1.547,1.569,0xd19b56,alloy);
  if(high){
   // Rubbed arrises of the lower wall stops and quiet joints between
   // jamb blocks. Keep them out of the clear opening on the rake.
   for(const x of [10.10,10.968]){
    stone(x,x+.032,.196,.219,.445,1.588,0x916343,rail);
    stone(x,x+.032,.925,.976,.293,1.588,0x8e6949,rail);
   }
   for(const y of [.49,1.036,1.536,2.028])stone(9.977,10.099,y,y+.008,-.382,-.38,0x453931);
   stone(9.989,10.069,.255,2.15,-.395,-.38,0x97795a);
   stone(9.991,11,2.227,2.254,-.394,-.38,0x675341)
  }
 }
 block.dispose();
 const geometry=new BufferGeometry();
 geometry.setIndex(indices);
 for(const [name,values,size] of [['position',xyz,3],['normal',normals,3],['color',rgb,3],['stockKind',stock,1]] as const)
  geometry.setAttribute(name,new Float32BufferAttribute(values,size));
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return {geometry,shellCount,fullCount:indices.length}
}

import {BufferGeometry,Float32BufferAttribute,Color} from 'three';
import type {Quality} from '../contracts';

type P=[number,number,number];
const oak=0xaa7144,box=0xd39b59,heart=0x734227,grain=0x875333,bone=0xf0d6a1,
      brass=0xe7ad53,patina=0x9b622f,thread=0x30201d;
const {sin,cos,PI}=Math;

// Stock, binding and turned parts are cut in millimetres. Batches
// share neither resources nor uniforms with the stage.
class Stock{
 xyz:number[]=[];rgb:number[]=[];paint=new Color();
 face(c:number,a:P,b:P,d:P,e?:P){
  const {r,g,b:blue}=this.paint.setHex(c);
  for(const [x,y,z] of e?[a,b,d,a,d,e]:[a,b,d]){
   this.xyz.push(.001*x,.001*y,.001*z);this.rgb.push(r,g,blue)
  }
 }
 // Counterclockwise section in ZX. The cut ends are perpendicular to Y.
 plank(c:number,y0:number,y1:number,l:number,r:number,L:number,R:number,z:number,b:number,k:number){
  function row(y:number,x:number,u:number):P[]{
   return [[x,y,z+k],[x,y,b-k],[x+k,y,b],[u-k,y,b],[u,y,b-k],[u,y,z+k],[u-k,y,z],[x+k,y,z]]
  }
  const a=row(y0,l,r),d=row(y1,L,R);
  for(let i=0;i<8;i++){
   const j=(i+1)%8;
   this.face(c,a[i],a[j],d[j],d[i]);
   if(i>0&&i<7){this.face(c,a[0],a[j],a[i]);this.face(c,d[0],d[i],d[j])}
  }
 }
 // Vertical profile of revolution, or a peg pointing along Z.
 turn(n:number,profile:[number,number,number][],pin?:[number,number]){
  const ring=(y:number,r:number,i:number):P=>{
   const a=2*PI*i/n;
   return pin?[pin[0]+r*cos(a),pin[1]+r*sin(a),y]:[r*sin(a),y,r*cos(a)]
  };
  for(let j=1;j<profile.length;j++){
   const [y,r]=profile[j-1],[u,s,c]=profile[j];
   for(let i=0;i<n;i++){
    const a=ring(y,r,i),b=ring(y,r,i+1),d=ring(u,s,i+1),e=ring(u,s,i);
    if(r&&s)this.face(c,a,b,d,e);
    else if(r)this.face(c,a,b,e);
    else if(s)this.face(c,a,d,e)
   }
  }
 }
 finish(){
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(this.xyz,3));
  g.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  return g
 }
}
export function cut(q:Quality){
 const high=q==='high',f=new Stock(),cord=new Stock(),weight=new Stock();
 const pin=high?12:7;
 // Two true bearing lands. Relieve the sole between them.
 for(const s of [-1,1]){
  const x=s*132;
  f.plank(heart,0,6,x-23,x+23,x-25,x+25,-30,29,3);
  const a=s*128,b=s*13;
  f.plank(s<0?oak:box,24,202,a-14,a+14,b-11,b+11,5,26,2.4);
  // A pair of narrow, irregular planing marks and a pegged joint.
  for(let j=0;j<(high?8:3);j++){
   const y=30+(j*31)%124,u=y+17+9*cos(j*7+s),off=7*sin(j*17+s);
   const p=a+(b-a)*(y-24)/178+off,r=a+(b-a)*(u-24)/178+off;
   f.face(j%3?grain:box,[p,y,4.91],[r,u,4.91],[p+1.12,y+4,4.91])
  }
  f.turn(pin,[[3,0,oak],[3,4,heart],[5,4,grain]],[s*119,39]);
  f.turn(pin,[[2.9,0,grain],[2.9,2.6,box],[3,2.6,grain]],[s*119,39])
 }
 f.plank(heart,6,24,-163,163,-163,163,-28,28,2.6);
 f.plank(box,7,10,-157,157,-157,157,-28.65,-28,.17);
 // Shallow scratch bead with a worn arris along the front of the rail.
 for(const s of [-1,1]){
  const lo=s<0?-159:44,hi=s<0?-44:159;
  f.plank(box,24,24.7,lo,hi,lo+1,hi-1,-27,-24,.45);
  f.plank(grain,24,24.38,lo,hi,lo,hi,-22,-19,.3);
  const x=s*132;
  f.turn(pin,[[-28.58,0,box],[-28.58,3.8,oak],[-28,3.8,oak]],[x,16.9]);
  f.face(grain,[x-2,15,-28.68],[x+1,19,-28.68],[x+2,18,-28.68]);
  if(high)for(let k=0;k<6;k++){
   const u=lo+7+k*12,z=-15+sin(k*5+s)*5;
   f.face(k%2?oak:grain,[u,24.11,z],[u+4,24.11,z+1],[u+23+cos(k)*5,24.11,z+.5])
  }
 }
 // Pale insert rises behind the free plummet. The witness line turns
 // over the near lip, ending directly below the point.
 f.plank(heart,24,92,-49,49,-29,29,5,19,2);
 f.plank(bone,24,89,-45,45,-26,26,4,5,.3);
 f.plank(bone,11,24,-43,43,-43,43,-28.9,-28,.22);
 f.plank(bone,24,25.39,-43,43,-43,43,-28.9,4,.28);
 f.face(thread,[-1.3,11,-29],[-1.3,25.46,-29],[1.3,25.46,-29],[1.3,11,-29]);
 f.face(thread,[-1.3,25.46,-29], [-1.3,25.46,-12],[1.3,25.46,-12],[1.3,25.46,-29]);
 for(const x of [-34,34])f.turn(pin,[[-29.3,0,brass],[-29.3,1.9,patina],[-28.9,1.9,brass]],[x,17]);
 // Mitred crown and transverse spindle. Cord leaves the bottom tangent.
 f.plank(heart,202,229,-24,24,-13,13,5,26,2);
 f.plank(box,229,233,-13,13,-8,8,7,24,2);
 f.turn(pin,[[-27,0,brass],[-27,4,brass],[-25,5,patina],[-23,5,brass],[-23,3,patina],[5,3,brass]],[0,222]);
 const loops=high?5:3;
 for(let j=0;j<loops;j++){
  const z=-22.5+j*7/loops;
  f.turn(high?10:7,[[z,3,thread],[z+.3,4.5,thread],[z+7/loops-.3,4.5,j%2?heart:thread],[z+7/loops,3,thread]],[0,222])
 }
 // Cord 143 mm to brass neck. Total pivot-to-point length 192 mm.
 cord.turn(high?10:7,[[-143,1.18,thread],[0,1.18,thread]]);
 weight.turn(high?24:12,[[-192,0,brass],[-188,1.66,brass],[-169,10.8,brass],
  [-166,11.6,box],[-164,11.6,brass],[-163,10.4,patina],[-161,10.4,patina],
  [-160,11.4,brass],[-158,11.4,brass],[-154,9.3,brass],[-151,5.1,brass],
  [-149,4.4,patina],[-147,5.5,brass],[-144,5.5,brass],[-143,4,brass],[-143,0,patina]]);
 return [f.finish(),cord.finish(),weight.finish()]
}

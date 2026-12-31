import {BufferGeometry,Float32BufferAttribute,Color} from 'three';
import type {Quality} from '../contracts';

type P=[number,number,number];
type Ring=P[];
const dark=0x5c3e24,oak=0x7c5534,slab=0x9b7246,beech=0xc39962,curl=0xe3ca98,
 template=0x8f6b43,chalk=0xf2eee3,iron=0x383e45;
const {sin,cos,PI}=Math;

// Millimetre sections in a right-handed frame. The first coordinate
// advances through the stock, the other two describe its end grain.
export function makeTools(quality:Quality){
 const high=quality==='high',xyz:number[]=[],rgb:number[]=[],uv:number[]=[],color=new Color();
 const ranges:{name:string,start:number,end:number}[]=[];
 let X=0,Z=0,C=1,S=0;
 function place(name:string,x:number,z:number,yaw=0){
  if(ranges.length)ranges[ranges.length-1].end=xyz.length/3;
  ranges.push({name,start:xyz.length/3,end:0});X=x;Z=z;C=cos(yaw);S=sin(yaw)
 }
 function tri(a:P,b:P,c:P,tint:number){
  color.setHex(tint);
  for(const [x,y,z] of [a,b,c]){
   xyz.push((X+x*C+z*S)*.001,(860+y)*.001,(Z+z*C-x*S)*.001);
   uv.push((x+.38*y)/250,(z+.83*y)/160);rgb.push(color.r,color.g,color.b)
  }
 }
 function loft(rows:Ring[],tint:number,end=tint){
  const n=rows[0].length;
  for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i];
   for(let j=0;j<n;j++){
    const k=(j+1)%n;
    tri(a[j],a[k],b[k],tint);tri(a[j],b[k],b[j],tint)
   }
  }
  const a=rows[0],b=rows[rows.length-1];
  for(let i=1;i<n-1;i++){tri(a[0],a[i+1],a[i],end);tri(b[0],b[i],b[i+1],end)}
 }
 // Section perpendicular to X, Y or Z. Flat lands separate bevels.
 function section(axis:number,t:number,u:number,v:number,w:number,h:number,b:number):Ring{
  const l=u-w/2,r=u+w/2,d=v-h/2,f=v+h/2;
  const path=b?[[l+b,d],[r-b,d],[r,d+b],[r,f-b],[r-b,f],[l+b,f],[l,f-b],[l,d+b]]:
   [[l,d],[r,d],[r,f],[l,f]];
  return path.map(([i,j]):P=>axis===0?[t,i,j]:axis===1?[j,t,i]:[i,j,t])
 }
 const along=(x:number,y:number,z:number,h:number,d:number,b=0)=>section(0,x,y,z,h,d,b);
 const up=(y:number,x:number,z:number,w:number,d:number,b=0)=>section(1,y,z,x,d,w,b);
 const across=(z:number,x:number,y:number,w:number,h:number,b=0)=>section(2,z,x,y,w,h,b);
 function timber(x:number,r:number,y:number,z:number,h:number,d:number,col:number,b=0){
  loft([along(x,y,z,h,d,b),along(r,y,z,h,d,b)],col)
 }

 // Shoulder, actual open mortise, knife lines and a tenon flush with the rail.
 place('rail',-218,19,.045);
 timber(-359,137,19,0,38,76,beech,2);
 timber(137,199,19,-24,38,28,beech,1);
 timber(137,199,19,24,38,28,beech,1);
 timber(199,354,19,0,38,76,beech,2);
 for(const x of [-304,-292,132,203,285,311]){
  timber(x,x+1.1,38.17,0,.34,65,template);
  if(high)timber(x+2,x+2.6,38.12,22,.24,17,slab)
 }
 timber(-347,-313,38.6,0,1.2,21,oak,.45);
 place('return',-218,19,.045);
 loft([across(-304,-315,19,70,38,3),across(-299,-315,19,78,38,3),across(-38,-315,19,78,38,3)],beech,slab);
 for(const z of [-248,-236,-54])timber(-348,-282,38.15,z,.3,1,template);

 // Two cheeks around a through mouth. Sloped bed, parallel iron,
 // tapered key, swept palm rest and turned front button.
 place('plane',80,171,-.31);
 for(const s of [-1,1]){
  loft([along(-121,25,s*29,44,8,2),along(-116,26,s*29,52,10,2),
   along(-50,26,s*29,52,10,2),along(-5,24,s*29,48,10,2),
   along(75,26,s*29,52,10,2),along(116,26,s*29,52,10,2),along(121,25,s*29,44,8,2)],beech,slab)
 }
 loft([up(0,-69,0,94,48),up(49,-85,0,62,48),up(52,-86,0,60,48)],beech,slab);
 loft([up(0,51,0,130,48),up(52,69.2,0,93.6,48)],beech,slab);
 loft([up(.2,-15.76,0,3.8,43),up(80,40.1,0,3.8,43),up(84,42.9,0,3.8,38)],iron);
 loft([up(4,-17.0,0,4,34),up(61,14.9,0,20,34),up(73,24.3,0,18,32),
  up(75,25.7,0,14,28)],dark,oak);
 loft([up(52,-86,0,41,33,6),up(57,-87,0,39,33,6),up(71,-94,0,27,25,5),
  up(94,-89,0,24,24,6),up(109,-83,0,32,28,6),up(115,-87,0,42,26,6),
  up(120,-91,0,32,21,5),up(122,-91,0,22,14,4)],oak,slab);
 const sides=high?16:7;
 loft([[52,19],[56,20],[59,16],[68,12],[77,16],[84,20],[90,19],[95,14],[97,8]].map(([y,r])=>
  Array.from({length:sides},(_,i):P=>[85+r*sin(i*2*PI/sides),y,r*cos(i*2*PI/sides)])),oak,slab);
 if(high)for(const z of [-30,30])timber(78,105,52.13,z,.26,1.2,slab);

 // Curved profile and separate straight reference edge.
 place('template',550,-228);
 const arch:Ring[]=[],line:Ring[]=[];
 const steps=high?38:11;
 for(let i=0;i<=steps;i++){
  const t=i/steps,x=468*t-234,z=115*sin(PI*t);
  arch.push(along(x,9,z,18,62,2));
  line.push(along(x,18.55,z+18,1.1,3))
 }
 loft(arch,template,dark);loft(line,oak);
 place('rule',550,-228);
 timber(-244,244,10,-54,20,39,dark,2);
 for(let i=-8;i<=8;i+=high?1:2)timber(26*i,26*i+1.2,20.18,-59,.36,i%4?10:21,beech);

 // End grain and a flared, flat-sided grip. The tenon exits the far cheek.
 place('mallet',703,171,.69);
 loft([along(-77,39,0,64,68,7),along(-73,39,0,72,76,8),along(-56,39,0,78,82,8),
  along(56,39,0,78,82,8),along(73,39,0,72,76,8),along(77,39,0,64,68,7)],dark,oak);
 loft([across(-244,0,22,26,35,6),across(-239,0,21,35,42,8),across(-225,0,21,36,42,8),
  across(-171,0,24,31,34,7),across(-94,0,33,25,29,6),across(-55,0,39,31,34,6),
  across(-41,0,39,35,37,5)],beech,slab);
 loft([across(41,0,39,35,37,5),across(45,0,39,31,33,4)],beech,slab);
 timber(-1,1,39,45.55,29,1.1,oak);

 place('chalk',405,197,.52);
 loft([along(-35,14,0,23,29,6),along(-29,15,0,30,39,7),along(18,16,0,32,41,7),
  along(29,14,-1,28,36,7),along(35,12,-5,18,24,5)],chalk);
 place('nub',475,209,-.31);
 loft([along(-16,9,0,15,17,4),along(-10,10,0,20,25,5),along(13,9,0,18,19,4)],chalk);
 // Thin closed ribbons. Each torn tip has unequal teeth. Roll the strip
 // around its width, taper inward and seat the actual lowest vertex.
 const curls=[[-105,171,24,.4],[267,82,21,-.85],[-315,-119,26,.76],
  [63,-155,22,-.6],[-349,216,16,-.95],[216,-208,27,.5],[-170,-210,17,-.37]];
 for(const [i,[x,z,r,angle]] of curls.slice(0,high?7:4).entries()){
  place('curl'+i,x,z,angle);
  const count=high?28:13,rows:Ring[]=[];
  let min=Infinity;
  for(let j=0;j<=count;j++){
   const t=j/count,theta=t*PI*(1.81+.35*(i%4))-.88;
   const radius=r*(1-.63*t),width=(i%2?7:10)*(1-.28*t);
   const at=(s:number,th:number,tear:number):P=>{
    const a=theta+(j===count?tear:0);
    const p:P=[(radius+th)*sin(a),-(radius+th)*cos(a),width*s+t*(6+3*i)];
    min=Math.min(min,p[1]);return p
   };
   rows.push([at(-1,-.35,.21),at(1,-.35,-.1),at(1,.35,-.1),at(-1,.35,.21)])
  }
  for(const row of rows)for(const p of row)p[1]-=min;
  loft(rows,curl,beech);
  // A split in the free end. Individual fibres leave the roll along
  // its tangent and separate by unequal lengths across the width.
  const teeth=high?5:2;
  const edge=(u:number,off:number):P=>{
   const a=rows[0][off?3:0],b=rows[0][off?2:1];
   return [a[0],a[1],a[2]+(b[2]-a[2])*u]
  };
  for(let n=0;n<teeth;n++){
   const l=n/teeth,r=(n+1)/teeth;
   const root=[edge(l,0),edge(r,0),edge(r,1),edge(l,1)];
   const tail=root.map(([x,y,z],k):P=>{
    const len=8+4*(i%3)+4*cos(11*n+2*i)+(k===0||k===3?3:-2);
    return [x-len,y+len*.49,z-len*.14]
   });
   loft([tail,root],n%3===2?beech:curl)
  }
 }
 ranges[ranges.length-1].end=xyz.length/3;
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
 geometry.setAttribute('color',new Float32BufferAttribute(rgb,3));
 geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
 geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return {geometry,ranges}
}

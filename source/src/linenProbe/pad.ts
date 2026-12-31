import {clamp,sample,Surface,type P,type Sample} from './surface';

const ivory=0xf5ecd7,flax=0xe6d7ba,edge=0xfff6df;
const {sin,cos,abs,exp}=Math;
const sq=(x:number)=>x*x;

// The two returning ends of one piece of folded linen have separate
// turned hems. The folds tighten behind the lash, away from the contact.
function depth(u:number,y:number){
 const v=u+.005*y;
 return 26-.0062*y*y+1.5*sin(9*v+.4)+.94*cos(16*u-.092*y)
   -3.1*exp(-sq((v+.31)/.089))-2.3*exp(-sq((v-.42)/.074))
   -2.35*exp(-sq(u/.205)-sq((y+1)/14))
}
function cloth(u:number,y:number,d:number,hex:number,light:number,smudge:number,v:number):Sample{
 const side=clamp((abs(u)-.79)/.21),c=side*side;
 const end=1-clamp((abs(y)-17)/17);
 const z=53*u+.75*sin(.22*y+3*u)*u*u+.8*sq(y/34)*sin(u*5-.4);
 const h=y*(1-.18*c)+1.08*sin(u*3.2)+.55*sin(u*10.4)*sq(y/33)+.45*sin(d*.3+u*5);
 const x=d*(1-.29*c)+(3.7+1.8*end)*c;
 const gather=exp(-sq(z/15)-sq((h+3)/13))*clamp((d-12)/9);
 return sample([-x,h,z],hex,light*(1-.39*gather)*(1-.13*c),[z+.1*h,v+.88*sin(5.2*u),smudge])
}
function base(b:Surface){
 // Nominal Y, depth behind the wall (-1 = gathered back), local value, folded uptake.
 const section:[number,number,number,number][]=[
  [-21,0,.98,.91],[0,0,1,.89],[21,0,.96,.53],[27,.4,.94,.44],[30,1.9,.98,.34],
  [32.5,5,.95,.23],[34,10.1,.89,.16],[33.4,15,.82,.08],[31,19,.74,.03],
  [26,-1,.77,0],[18,-1,.67,0],[6,-1,.64,0],[-8,-1,.61,.035],[-18,-1,.65,.08],
  [-26,-1,.68,.18],[-30.9,18.7,.78,.42],[-33,15.2,.89,.69],[-34,10.6,.96,.93],
  [-33.7,7.5,.97,.99],[-31.5,4.2,.98,1],[-28,1.5,.98,.99],[-24,.3,1,.96]
 ];
 const list=b.high?section:section.filter((_,i)=>![3,5,7,10,12,15,18,21].includes(i));
 const n=b.high?30:16,rows:Sample[][]=[];
 for(let i=0;i<=n;i++){
  const u=2*i/n-1;
  rows.push(list.map(([y,d,l,mark])=>{
   const back=d<0,dist=back?depth(u,y):d;
   const crease=back?.90+.08*cos(12*u-.058*y)+.055*sin(23*u+.061*y):1;
   return cloth(u,y,dist,d>14?flax:ivory,l*crease,mark,y+.32*dist)
  }))
 }
 b.loft(rows)
}

function lip(u:number,upper:boolean){
 return upper?4+7*u+2.7*sin(u*3.7+.3):-7+6*u+2.4*sin(u*4.4-.8)
}
function tuck(u:number,upper:boolean,t:number,lift:number,light:number,hex:number){
 const rim=lip(u,upper);
 const y=(upper?26.4:-26.4)*(1-t)+rim*t;
 const fold=.95+.2*sin(12*u+t*4)+.12*sin(21*u-.08*y)-.18*exp(-sq(u/.14));
 const end=clamp((abs(u)-.79)/.13);
 const d=depth(u,y)+lift*fold*(1-end)-1.9*end;
 const shade=(.96+.06*sin(17*u+.3*y))*(1-.15*end);
 const mark=upper?.04:.13+.52*sq(1-t);
 return cloth(u,y,d,hex,light*shade,mark,y+.43*t)
}
function flap(b:Surface,upper:boolean){
 // Both longitudinal edges sink back into the bundle. The turn under
 // the lip is a real return of the cloth, visible from below.
 const profile:[number,number,number,number][]=[
  [0,-1.7,.66,flax],[.09,2.4,.84,ivory],[.31,4.0,1,ivory],
  [.62,3.55,.97,ivory],[.78,3.1,.81,flax],[.87,4.8,.99,edge],
  [.958,5.25,1.04,edge],[1,4.25,.84,ivory],[1.015,2,.61,flax],[.95,-1.65,.53,flax]
 ];
 const list=b.high?profile:profile.filter((_,i)=>![2,5,8].includes(i));
 const n=b.high?24:12,rows:Sample[][]=[];
 for(let i=0;i<=n;i++){
  const u=(i/n*2-1)*.92;
  const row=list.map(([t,d,l,h])=>tuck(u,upper,t,d,l,h));
  rows.push(upper?row:row.reverse())
 }
 b.loft(rows)
}
function stitch(b:Surface){
 const n=b.high?12:7;
 for(let j=0;j<n;j++){
  const u=-.767+1.52*j/(n-1);
  const pts:P[]=[];
  for(const s of [-1,0,1]){
   const v=u+s*(b.high?.033:.047);
   const p=tuck(v,true,.85+.009*sin(j),s===0?5.15:3.18,1,edge).p;
   pts.push(p)
  }
  b.cord(pts,b.high?.46:.53,0xc0a37a,3,0)
 }
 // Frayed tails anchored just inside the rolled edge. They curl down
 // under gravity rather than following the wooden handle.
 for(const sign of [-1,1]){
  const anchor=tuck(sign*.752,false,.93,3.8,1,flax).p;
  const pts:P[]=[];
  const n=b.high?9:5;
  for(let i=0;i<=n;i++){
   const t=i/n,s=sin(t*Math.PI);
   pts.push([anchor[0]-3.4*s-2.8*t,anchor[1]-(sign>0?16:12)*t+2.6*sin(5*t),
    anchor[2]+sign*((sign>0?17:13)*t+4.4*s)])
  }
  b.cord(pts,.66,edge,b.high?5:3,.72)
 }
}
export function foldedLinen(high:boolean){
 const b=new Surface(high);
 base(b);flap(b,true);flap(b,false);stitch(b);
 return b.finish()
}

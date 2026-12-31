import * as T from 'three';
import {ashlar,cream,ochre,slate,variation} from '../street/kit';
import {clamp,ease,lerp,seeded} from './math';
import {frameTime} from './roofMotion';

// Positions reproduce the fifteen courses and their projecting slate stools
// in street/structure. The bond, fractures and outward slip are conjectural.
const base=20.3815,rise=.493,face=-6.556,gravity=9.81;
export const firstCrack=frameTime(-7.14,'hall',-1)+.04;
// Right joint, number of courses still in bond, delay, time to tear, lean.
// The end truss is still present behind the wall. The displaced upper
// courses tip towards the rue, into the bay above the public foyer.
const joints=[
 [-7.8,4,0,1.09,.32],[-5.48,3,.27,1.13,.221],[-2.41,2,.49,1.09,.167],
 [1.29,1,1.27,1.21,.146],[3.68,2,1.57,1.16,.152],[5.81,4,1.13,1.12,.219],
 [7.8,3,1.76,1.08,.268],[15,5,1.48,1.02,.356]
];
type Stop={hit:number;bed:number;x?:number;z?:number;yaw?:number};
type Flight={
 x:number;y:number;z:number;angle:number;vx:number;vy:number;vz:number;
 pitch:number;turn:number;bank:number;deck:Stop;floor:Stop;
};
export type Stone={
 x:number;y:number;z:number;size:T.Vector3;tint:number;
 joint:number;begin:number;end:number;flight?:Flight
};
// A sliding foot and a rotating leaf. The velocity at the instant of
// separation, including the contribution of the lever arm, seeds free fall.
function tilt(p:Stone,t:number,m:T.Matrix4){
 const [,seat,,duration,lean]=joints[p.joint],heel=base+seat*rise;
 const d=Math.max(0,t-p.begin)/duration;
 const shift=.865*d*d*(1.87-.87*d),angle=lean*d*d*(1.94-.94*d);
 const c=Math.cos(angle),s=Math.sin(angle),y=p.y-heel,z=p.z-face;
 return m.makeRotationX(angle).setPosition(p.x,heel+y*c-z*s,face+shift+y*s+z*c)
}
function detach(p:Stone,rng:()=>number):Flight{
 const [,seat,,duration,lean]=joints[p.joint],heel=base+seat*rise;
 const d=(p.end-p.begin)/duration,angle=lean*d*d*(1.94-.94*d);
 const m=tilt(p,p.end,new T.Matrix4()).elements;
 const omega=lean*d*(3.88-2.82*d)/duration;
 const push=.865*d*(3.74-2.61*d)/duration;
 const vy=-omega*((p.y-heel)*Math.sin(angle)+(p.z-face)*Math.cos(angle));
 const vz=push+omega*(m[13]-heel)+.31*(rng()-.35);
 // The split at ±7.8 follows the two standing gallery returns.
 const outer=Math.abs(p.x)>=7.8,rad=p.size.x*.41;
 const lo=outer?7.8+rad:0,hi=outer?13:7.8-rad;
 const vx=clamp((rng()-.5)*.84,(lo-Math.abs(p.x))/2.15,(hi-Math.abs(p.x))/2.15);
 const cap=p.tint===slate;
 return {x:p.x,y:m[13],z:m[14],angle,vx:Math.sign(p.x)*vx,vy,
  vz:clamp(vz,.89,(-1.34-m[14])/2.07),pitch:omega+(cap?3.7:1.91)*(rng()-.24),
  turn:1.43*(rng()-.5),bank:2.35*(rng()-.5),deck:{hit:0,bed:0},floor:{hit:0,bed:0}}
}
// Support distance of the rotating rectangular hull along world Y.
function support(p:Stone,pitch:number,bank:number){
 const s=p.size;
 return .5*(s.x*Math.abs(Math.sin(bank))+Math.abs(Math.cos(bank))*
  (s.y*Math.abs(Math.cos(pitch))+s.z*Math.abs(Math.sin(pitch))))
}
function contact(p:Stone,f:Flight,bed:number):Stop{
 let lo=0,hi=2.5;
 for(let i=0;i<22;i++){
  const t=(lo+hi)*.5,y=f.y+f.vy*t-.5*gravity*t*t;
  if(y-bed>support(p,f.angle+f.pitch*t,f.bank*t))lo=t;else hi=t
 }
 return {bed,hit:.5*(lo+hi)}
}
type Bed={x:number;z:number;c:number;s:number;w:number;d:number;top:number;upper:boolean};
function overlaps(a:Bed,b:Bed){
 const dx=a.x-b.x,dz=a.z-b.z;
 if(Math.abs(dx)>2.54||Math.abs(dz)>2.54)return false;
 const c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.c*b.s-a.s*b.c);
 return Math.abs(dx*a.c-dz*a.s)<a.w+b.w*c+b.d*s&&Math.abs(dx*a.s+dz*a.c)<a.d+b.w*s+b.d*c&&
  Math.abs(dx*b.c-dz*b.s)<b.w+a.w*c+a.d*s&&Math.abs(dx*b.s+dz*b.c)<b.d+a.w*s+a.d*c
}
// Two receiving surfaces. The gallery roof pitches by .056 rad. Three
// central bays may already have fallen, exposing the vestibule deck.
// Fit oriented footprints once in arrival order. A short impact slide
// into a lower pocket is cheaper than balancing on a neighbour's edge.
function land(stones:Stone[],open:boolean){
 const pile:Bed[]=[];
 const arrivals=stones.filter(p=>p.flight).map(p=>{
  const f=p.flight!,upper=!open||Math.abs(p.x)>=7.8;
  const root=upper?13.637:6.42;
  return {p,f,upper,root,time:p.end+contact(p,f,root).hit}
 }).sort((a,b)=>a.time-b.time);
 for(const {p,f,upper,root,time} of arrivals){
  const t=time-p.end,x=f.x+f.vx*t,z=f.z+f.vz*t,yaw=f.turn*(t+.13);
  const c=Math.cos(yaw),s=Math.sin(yaw),w=.497*p.size.x,d=.497*p.size.z;
  const dx=w*Math.abs(c)+d*Math.abs(s),dz=w*Math.abs(s)+d*Math.abs(c);
  const lo=!upper?-7.8:!open?-13:p.x<0?-13:7.8;
  const hi=!upper?7.8:!open?13:p.x<0?-7.8:13;
  const a:Bed={x,z,w,d,c,s,top:0,upper};
  let score=Infinity;
  const place={...a};
  for(let i=0;i<38;i++){
   const r=.228*Math.sqrt(i),theta=i*2.4+yaw;
   a.x=clamp(x+r*Math.cos(theta),lo+dx,hi-dx);
   a.z=clamp(z+r*Math.sin(theta),-6.06+dz,-.55-dz);
   const slip=(a.x-x)**2+(a.z-z)**2;
   if(root+.55*slip-.16>score)continue;
   a.top=root-(upper?.056*(a.z+3.57):0);
   let balance=0;
   for(const b of pile){
    if(b.upper!==upper||b.top<a.top||!overlaps(a,b))continue;
    const u=a.x-b.x,v=a.z-b.z;
    const penalty=Math.max(0,Math.abs(u*b.c-v*b.s)-b.w,Math.abs(u*b.s+v*b.c)-b.d);
    balance=a.top===b.top?Math.min(balance,penalty):penalty;
    a.top=b.top
   }
   const value=a.top+.55*slip+.91*balance;
   if(value<score){score=value;place.x=a.x;place.z=a.z;place.top=a.top}
  }
  const stop=contact(p,f,place.top);
  stop.x=place.x;stop.z=place.z;stop.yaw=yaw;
  if(open)f.floor=stop;else f.deck=stop;
  place.top+=p.size.y;pile.push(place)
 }
}
function landFlake(q:Stone,f:Flight,stones:Stone[],open:boolean){
 const upper=contact(q,f,13.637-.056*(f.z+3.57+1.5*f.vz));
 const deck=!open||Math.abs(f.x+f.vx*upper.hit)>=7.8;
 const stop=deck?upper:contact(q,f,6.42);
 const x=f.x+f.vx*stop.hit,z=f.z+f.vz*stop.hit;
 let bed=stop.bed;
 for(const p of stones){
  if(!p.flight||open&&deck!==(Math.abs(p.x)>=7.8))continue;
  const rest=open?p.flight.floor:p.flight.deck;
  if(rest.hit+p.end>q.end+stop.hit+.03||rest.bed+p.size.y<=bed)continue;
  const dx=x-rest.x!,dz=z-rest.z!;
  if(Math.abs(dx)>1.23||Math.abs(dz)>1.23)continue;
  const c=Math.cos(rest.yaw!),s=Math.sin(rest.yaw!);
  if(Math.abs(dx*c-dz*s)<.5*p.size.x&&Math.abs(dx*s+dz*c)<.5*p.size.z)bed=rest.bed+p.size.y
 }
 return bed===stop.bed?stop:{...contact(q,f,bed),x,z}
}
export function courses(){
 const stones:Stone[]=[],chips:Stone[]=[],rng=seeded(18731821);
 for(let j=0;j<15;j++){
  const edge=14.431-.946*j,y=base+rise*(j+.5);
  let left=-edge;
  for(let i=0;i<joints.length&&left<edge;i++){
   const [limit,seat,lag,duration]=joints[i];
   let right=limit+(Math.abs(limit)===7.8?0:.31*(variation(i*7+j*113)-.5));
   if(right<=left+.27)continue;
   if(edge-right<.27)right=edge;
   const begin=firstCrack+lag;
   const insert=(x:number,h:number,z:number,w:number,a:number,d:number,tint:number)=>{
    const end=begin+duration*(.949+.104*rng());
    const p:Stone={x,y:h,z,size:new T.Vector3(w,a,d),tint,joint:i,begin,end};
    if(j>=seat)p.flight=detach(p,rng);
    stones.push(p)
   };
   const n=Math.max(1,Math.round((right-left)/(1.06+.52*rng())));
   let last=left;
   for(let k=1;k<=n;k++){
    const x=lerp(left,right,(k+(k===n?0:.28*(rng()-.5)))/n);
    insert((x+last)*.5,y,-6.84,x-last,rise,.568,ashlar);
    last=x
   }
   if(left===-edge)insert(-edge+.444,y+.253,-6.843,1.123,.108,.723,slate);
   if(right===edge)insert(edge-.444,y+.253,-6.843,1.123,.108,.723,slate);
   left=right
  }
 }
 land(stones,false);land(stones,true);
 // Flakes start on the arrises of the moving stone. The same macro
 // fractures and flight paths are used in both detail levels.
 for(const p of stones){
  if(!p.flight||p.tint===slate)continue;
  const f=p.flight;
  for(let i=0;i<3;i++){
   const a=.066+.164*rng(),side=rng()<.5?-1:1;
   const x=f.x+side*p.size.x*.43,y=f.y+p.size.y*(rng()-.5),z=f.z+.246;
   const q:Stone={...p,x,y,z,size:new T.Vector3(a*(.9+.93*rng()),a,a*(.6+.6*rng())),
    tint:rng()<.45?cream:ochre};
   const flight=q.flight={...f,x,y,z,vx:f.vx+(rng()-.5)*1.72,vy:f.vy+.73*rng(),
    vz:clamp(f.vz+.65*(rng()-.26),.93,(-1-z)/2.19),pitch:5.8*rng(),bank:(rng()-.5)*8};
   flight.deck=landFlake(q,flight,stones,false);
   flight.floor=landFlake(q,flight,stones,true);
   chips.push(q)
  }
 }
 return {stones,chips}
}
const rotation=new T.Euler(0,0,0,'YZX');
export function stonePose(p:Stone,t:number,open:boolean,m:T.Matrix4){
 const f=p.flight;
 if(!f||t<=p.begin)return m.makeScale(p.size.x,p.size.y,p.size.z).setPosition(p.x,p.y,p.z);
 if(t<p.end)return tilt(p,t,m).scale(p.size);
 const stop=open?f.floor:f.deck,{bed,hit}=stop;
 const d=t-p.end,u=Math.min(d,hit),age=Math.max(0,d-hit);
 const settle=ease(0,.48,age),kick=age>=.58?0:Math.sin(18*age)*Math.exp(-6.1*age)*(1-ease(.34,.58,age));
 const flatten=(a:number)=>lerp(a,Math.PI*Math.round(a/Math.PI),settle);
 const pitch=flatten(f.angle+f.pitch*u)+.071*kick,bank=flatten(f.bank*u)+.093*kick;
 const slide=1-(1-Math.min(1,age/.47))**2;
 const ix=f.x+f.vx*u,iz=f.z+f.vz*u;
 const x=lerp(ix,stop.x??ix,slide),z=lerp(iz,stop.z??iz,slide);
 const y=age>0?bed+support(p,pitch,bank)+Math.abs(kick)*.167:f.y+f.vy*u-.5*gravity*u*u;
 const yaw=lerp(f.turn*u,stop.yaw??f.turn*(u+.13),settle);
 return m.makeRotationFromEuler(rotation.set(pitch,yaw,bank)).scale(p.size).setPosition(x,y,z)
}

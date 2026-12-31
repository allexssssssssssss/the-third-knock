import {BufferGeometry,Color,Float32BufferAttribute,Vector3} from 'three';
import {EAST_WALL_INNER_X as wall,SCONCE_POSITIONS_Z as centres} from '../boxpassage/collision';
import type {Quality} from '../contracts';

import {applyMetricBoxUVs} from '../brigade/geom';

const {sin,cos,PI}=Math,tau=2*PI;
const hollow=0x543b24,old=0x886035,bronze=0xad7e40,gold=0xd4aa61,wear=0xe6c88a;
type P=[number,number,number];
type Profile=[number,number,number];
const at=(n:number,point:(angle:number,i:number)=>P)=>Array.from({length:n},(_,i)=>point(tau*i/n,i));

// Millimetres in a right-handed frame: along the wall, up, into the passage.
class Relief{
 xyz:number[]=[];rgb:number[]=[];paint=new Color();
 z=0;
 face(a:P,b:P,c:P,tint:number,gain=1){
  const col=this.paint.setHex(tint).multiplyScalar(gain);
  for(const [u,v,d] of [a,b,c]){
   this.xyz.push(wall-d*.001,4.84+v*.001,this.z+u*.001);
   this.rgb.push(col.r,col.g,col.b)
  }
 }
 bridge(a:P[],b:P[],tint:number,flute=0){
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length;
   const gain=1+flute*((i%2?.62:-.61)+.32*sin(i*7.7+this.z));
   this.face(a[i],a[j],b[j],tint,gain);
   this.face(a[i],b[j],b[i],tint,gain)
  }
 }
 close(a:P[],center:P,tint:number){
  for(let i=0;i<a.length;i++)this.face(a[i],a[(i+1)%a.length],center,tint)
 }
}
function rose(f:Relief,high:boolean,hero:boolean){
 const n=high?(hero?40:28):(hero?20:12);
 // Swell at the shoulders, pinch under the two lobes.
 const outline=(scale:number,d:number)=>at(n,t=>{
  const k=1+.095*cos(6*t)-.055*cos(4*t);
  return [49*cos(t)*scale*k,139*sin(t)*scale,d]
 });
 let prev=outline(.975,0);
 const border:Profile[]=high?[[1,11,old],[.972,15,gold],[.935,16.3,wear],[.912,14,bronze],
  [.885,13.6,hollow],[.853,16.1,gold],[.83,16,old]]:
  [[1,12,old],[.943,16.4,wear],[.885,14,hollow],[.83,16,gold]];
 for(const [scale,d,c] of border){
  const next=outline(scale,d);f.bridge(prev,next,c,.12);prev=next
 }
 // The outer annulus is the actual seat for the two rubbed heads.
 const field=at(n,t=>[34*cos(t),84*sin(t),16]);
 f.bridge(prev,field,old,.13);
 const tips=at(n,(t,i)=>{
  // Keep the trough outside the raised ribs at every angular section.
  const k=i%2?.96:1;
  return [32*cos(t)*k,81*sin(t)*k,i%2?17:20.8]
 });
 const ribs=at(n,(t,i)=>[29*cos(t),51*sin(t),i%2?20:28+.58*sin(5*t)]);
 const neck=at(n,t=>[25*cos(t),30*sin(t),24]);
 const boss=at(n,t=>[24*cos(t),26*sin(t),35]);
 f.bridge(field,tips,hollow,.22);f.bridge(tips,ribs,gold,.57);
 f.bridge(ribs,neck,bronze,.6);f.bridge(neck,boss,gold,.18);
 f.close(boss,[0,0,35],bronze);
 for(const side of [-1,1]){
  const m=high?12:8;
  const disc=(r:number,d:number)=>at(m,t=>[r*cos(t),side*99+r*sin(t),d]);
  const seat=disc(10,16),shadow=disc(8.7,17.4),bead=disc(7,20.2),head=disc(4.7,22.4);
  f.bridge(seat,shadow,hollow);f.bridge(shadow,bead,old,.25);f.bridge(bead,head,wear,.31);
  f.close(head,[0,side*99,22.95],gold)
 }
}

// Parallel sections form a scrolled arm, ending in an upright round socket.
function branch(f:Relief,s:number,high:boolean){
 const path:number[][]=[
  [13,-6,35,7.8],[13,-6,41,8],[15,-8,47,9.3],[18,-11,53,7.4],
  [34,-32,75,6.6],[52,-54,92,6.8],[69,-64,108,7.7],
  [85,-63,125,8.3],[102,-52,147,7.6],[117,-31,170,7.1],
  [128,-5,190,7.2],[134,17,199,7.3],[135,31,200,7.9],[135,42,200,9],[135,51,200,9]
 ];
 const rows=high?path:[0,1,4,6,8,10,12,14].map(i=>path[i]);
 const n=high?8:5;
 let prev:P[]=[];
 for(const [i,[u,y,d,r]] of rows.entries()){
  const a=rows[Math.max(i-1,0)],b=rows[Math.min(rows.length-1,i+1)];
  const T=i===1&&!high?new Vector3(0,0,1):new Vector3(s*(b[0]-a[0]),b[1]-a[1],b[2]-a[2]).normalize();
  const B=new Vector3(1,0,0).addScaledVector(T,-T.x).normalize();
  const C=T.clone().cross(B);
  const row=at(n,t=>{
   const v=B.clone().multiplyScalar(cos(t)*r).addScaledVector(C,sin(t)*r);
   return [s*u+v.x,y+v.y,d+v.z]
  });
  if(i)f.bridge(prev,row,i===1?old:i===2?gold:0xc19653,.15);
  prev=row
 }
 // The dish and stem are a single profile. The return rolls down
 // to the very first 18 mm ring of the existing frosted tulip.
 const m=high?16:10;
 const turn=(r:number,y:number,groove=0)=>at(m,(t,i)=>{
  const R=r+groove*((i%2?1:-1)+.17*sin(5*t+f.z));
  return [135*s+R*cos(t),y,200-R*sin(t)]
 });
 const profile:Profile[]=high?
  [[13,52,old],[15,55,wear],[13,58,hollow],[22,62,bronze],[31,69,gold],[34,71,old],
   [34,73,wear],[31,74,gold],[23,72,hollow],[21,79,bronze],[23,82,wear],[22,85,gold],
   [18,85,old],[7,85,hollow],[5,117.05,bronze]]:
  [[14,54,gold],[13,58,hollow],[29,68,bronze],[34,71,gold],[33,74,wear],[22,73,hollow],
   [21,80,bronze],[23,85,gold],[18,85,old],[7,85,hollow],[5,117.05,bronze]];
 // Join unlike ring resolutions by advancing the next angular boundary.
 const base=turn(10.2,51.55);
 for(let i=0,j=0;i<n||j<m;){
  if((i+1)*m<=(j+1)*n){
   f.face(prev[i%n],prev[(i+1)%n],base[j%m],old);i++
  }else{
   f.face(prev[i%n],base[(j+1)%m],base[j%m],old);j++
  }
 }
 prev=base;
 for(const [r,y,c] of profile){
  const fluted=y>=62&&y<=69;
  const row=turn(r,y,fluted?.91:0);
  f.bridge(prev,row,c,fluted?.48:.12);prev=row
 }
 f.close(prev,[135*s,117.05,200],old)
}

function lip(f:Relief,s:number,high:boolean){
 const n=high?16:10;
 const row=(r:number,y:number)=>at(n,t=>[s*135+r*cos(t),y,200-r*sin(t)]);
 // Only the rolled return is new. No disc across the opening.
 let band=row(46,221);
 const layers:Profile[]=high?[[46.55,222.4,0xe3cca5],[44.4,223.1,0xfff9df],[42.3,218.8,0xcab597]]:
  [[45.4,222.9,0xfff7dc],[42.3,218.8,0xd3be9f]];
 for(const [r,y,c] of layers){
  const next=row(r,y);f.bridge(band,next,c,.034);band=next
 }
}
// Limit the operation to the five isolated metal clusters of A14.
// Unknown topology fails closed. All surviving attributes are copied verbatim.
export function chase(source:BufferGeometry,q:Quality,glass:boolean){
 const high=q==='high',f=new Relief(),p=source.getAttribute('position');
 const spans:{z:number,start:number,count:number}[]=[];
 const ranges:number[][]=[];
 if(!p||p.count===0||p.count%3||source.index||Object.entries(source.attributes).some(([k,a])=>
  !['position','normal','uv','color'].includes(k)||a.count!==p.count||a.itemSize!==(k==='uv'?2:3)||
  'isInterleavedBufferAttribute' in a||a.normalized))return;
 if(glass)ranges.push([0,p.count]);
 else{
  const removed=centres.map(()=>0);
  const [from,to]=source.userData.sconceRange??[0,p.count];
  if(!Number.isInteger(from)||!Number.isInteger(to)||from%3||to%3||from<0||from>=to||to>p.count)return;
  let start=0;
  for(let i=from;i<to;i+=3){
   if(p.getX(i)<11.81)continue;
   const slot=centres.findIndex(z=>Math.abs(p.getZ(i)-z)<.195);
   if(slot<0)continue;
   let match=true;
   for(let j=i;j<i+3;j++)
    if(p.getX(j)<11.81||p.getY(j)<4.69||p.getY(j)>5||Math.abs(p.getZ(j)-centres[slot])>.195)match=false;
   if(!match)continue;
   removed[slot]++;
   if(i>start)ranges.push([start,i]);
   start=i+3
  }
  if(removed.some(n=>n!==(high?624:368)))return;
  if(start<p.count)ranges.push([start,p.count])
 }
 const kept=ranges.reduce((a,[b,c])=>a+c-b,0);
 for(const z of centres){
  const start=kept+f.xyz.length/3;
  f.z=z;
  if(!glass)rose(f,high,z===5.25);
  for(const side of [-1,1])glass?lip(f,side,high):branch(f,side,high);
  spans.push({z,start,count:kept+f.xyz.length/3-start})
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(f.xyz,3));
 g.setAttribute('color',new Float32BufferAttribute(f.rgb,3));
 g.computeVertexNormals();
 // applyMetricBoxUVs writes in place. The generated bands need their own
 // attribute before they can be appended to the original passage buffers.
 g.setAttribute('uv',new Float32BufferAttribute(new Float32Array(f.xyz.length/3*2),2));
 applyMetricBoxUVs(g,glass?.4:1);
 for(const [key,a] of Object.entries(source.attributes)){
  const tail=g.getAttribute(key),size=a.itemSize;
  const buffer=new Float32Array(kept*size+tail.array.length);
  let offset=0;
  for(const [b,c] of ranges){
   buffer.set(a.array.subarray(b*size,c*size),offset);offset+=(c-b)*size
  }
  buffer.set(tail.array,offset);
  g.setAttribute(key,new Float32BufferAttribute(buffer,size))
 }
 g.name=source.name;
 // The former range no longer indexes the assembled replacement.
 g.userData={...source.userData,sconceChasing:{evidence:'invented',spans,
  basis:glass?'Rolled return on the existing frosted tulip.':'Imagined chased brass, worn fixings and fluted dishes on the five passage brackets.'}};
 if(!glass)delete g.userData.sconceRange;
 return g
}

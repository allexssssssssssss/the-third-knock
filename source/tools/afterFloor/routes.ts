import {type Run} from '../../src/contracts';
import {canStand, floorEntries, floorPlan, type Floor} from '../../src/director/walkFloor';
import {debrisAllows, nearestDebrisFree} from '../../src/afterFloor';

const spots: Record<Floor, Record<string,readonly [number,number]>> = {
 house:{ring:[-1,5.88],orchestra:[-.3,5.23],west:[-6.73,9.3],east:[6.73,9.3],foyer:[.52,21.32]},
 backstage:{props:[-3.1,-15.92],guide:[0,-3.3],screen:[0,-1.6],rear:[0,-22],edge:[-2.7,-10.3]}
};
const round = (n:number)=>Math.round(n*1e4)/1e4;

// Four-connected flood, no corner cutting. Use a denser grid in the hall,
// where the existing aisle clearance can be as short as seven centimetres.
export function routes(room:Floor,run:Run|null,perMetre=room==='house'?40:20){
 const [x0,z0,x1,z1]=floorPlan(room).bounds;
 const ox=Math.floor(x0*perMetre)-1,oz=Math.floor(z0*perMetre)-1;
 const w=Math.ceil(x1*perMetre)+2-ox,h=Math.ceil(z1*perMetre)+2-oz;
 const labels=new Int32Array(w*h),queue=new Int32Array(labels.length);
 let available=0,base=0;
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
  const x=(i+ox)/perMetre,z=(j+oz)/perMetre;
  if(!canStand(room,x,z))continue;
  base++;
  if(!run||debrisAllows(run,room,x,z)){
   labels[i+j*w]=-1;available++
  }
 }
 const offsets=[-w,-1,1,w];
 const areas:{id:number;n:number;m2:number;bounds:number[];entries:string[];spots:string[]}[]=[];
 for(let s=0;s<labels.length;s++){
  if(labels[s]!==-1)continue;
  const id=areas.length+1;
  let west=w,east=0,front=h,rear=0,end=1;
  labels[s]=id;queue[0]=s;
  for(let head=0;head<end;head++){
   const k=queue[head],x=k%w,z=(k-x)/w;
   west=Math.min(west,x);east=Math.max(east,x);front=Math.min(front,z);rear=Math.max(rear,z);
   for(const offset of offsets){
    const t=k+offset;
    if(labels[t]!==-1)continue;
    labels[t]=id;queue[end++]=t
   }
  }
  areas.push({id,n:end,m2:round(end/(perMetre*perMetre)),bounds:[west+ox,front+oz,east+ox,rear+oz].map(x=>x/perMetre),entries:[],spots:[]})
 }
 function locate(x:number,z:number){
  if(!canStand(room,x,z)||(run&&!debrisAllows(run,room,x,z)))return 0;
  let best=2,id=0;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const a=Math.round(x*perMetre)+i,b=Math.round(z*perMetre)+j;
   const candidate=labels[a-ox+(b-oz)*w],distance=(a-x*perMetre)**2+(b-z*perMetre)**2;
   if(candidate>0&&distance<best){best=distance;id=candidate}
  }
  return id
 }
 const entries=floorEntries(room).map(e=>{
  const p=run?nearestDebrisFree(run,room,e.x,e.z):e;
  const area=p?locate(p.x,p.z):0;
  if(area)areas[area-1].entries.push(e.id);
  return {id:e.id,corrected:!!p&&(p.x!==e.x||p.z!==e.z),point:p?[round(p.x),round(p.z)]:null,area}
 });
 const views=Object.entries(spots[room]).map(([id,point])=>{
  const area=locate(...point);
  if(area)areas[area-1].spots.push(id);
  return {id,point,area}
 });
 const reached=areas.reduce((sum,c)=>sum+(c.entries.length?c.n:0),0);
 return {room,perMetre,base,available,reached,entries,views,
  areas:areas.filter(c=>c.entries.length||c.spots.length||c.m2>.06)}
}

import {entrances,landingAt,doorstep,type Walk,type Journey,type WalkRoom} from './walk';
import {routes,HALL_LENGTH,destination,type Link} from './ways';
import {walkTarget,type WalkOrigin} from '../walkTarget';

export type TheatreRoute=Journey&{length:number};
type Floor=Pick<WalkOrigin,'room'|'x'|'z'>;
type Node=Floor&{id:string};
type Part={from:Node;to:Floor;gate?:Link;id:string};
type Candidate={at:Node;parts:Part[];cost:number};
const emptyHouse={},oldHouse={};
const costs=new WeakMap<object,Map<string,number>>();
const distance=(a:Floor,b:Floor)=>Math.hypot(b.x-a.x,b.z-a.z);
const here='@';

/** The two ends of a divided hall are different vertices. A bare room
 * adjacency search could otherwise cross a burnt partition. Only cache
 * landing-to-door distances for the same run and state of the building.
 * Never reuse a route starting at the player's moving feet. */
export function campusRoute(w:Walk,room:WalkRoom,local?:ReadonlyMap<Link,number>):TheatreRoute|null{
 if(w.crossing||w.watch||w.tour?.plumb||w.tour?.replay||!routes[room])return null;
 const tour=w.tour,index=0;
 const goal:Floor={room,...landingAt(room,index,tour)};
 const start:Node={room:w.room,x:w.x,z:w.z,id:here};
 const key=tour?(tour.before?oldHouse:tour.run):emptyHouse;
 let saved=costs.get(key);
 if(!saved)costs.set(key,saved=new Map());
 const cache=saved,live=new Map<string,number>();
 const nodes=new Map<string,Node>();
 // The two ends of a corridor may lead to different positions even
 // when their nearest named viewpoint is the same.
 const entranceId=(g:Link)=>g.arrival?g.to+'@'+g.arrival.x+','+g.arrival.z:g.to;
 const arrivals=new Set(Object.values(routes).flat().map(entranceId));
 function visit(g:Link){
  const id=entranceId(g);
  if(!nodes.has(id)){
   const k=destination(g),n=entrances(k).findIndex(e=>k+'/'+e.id===g.to);
   if(n<0)throw new RangeError(g.to);
   nodes.set(id,{room:k,...doorstep(k,n,g,tour),id})
  }
  return nodes.get(id)!
 }
 const store=(p:Part)=>p.from===start?live:cache;
 const price=(p:Part)=>store(p).get(p.id)??distance(p.from,p.to);
 const leaf=(a:Node,b:Floor,which:string,gate?:Link):Part=>({from:a,to:b,gate,id:a.id+'>'+which});
 /** Lower bounds are cheap. Verify the selected path first, excluding
  * any blocked edge and solving again. Each retry must delete an edge. */
 function candidate(){
  const queue:Candidate[]=[{at:start,parts:[],cost:0}];
  const best=new Map<string,number>([[here,0]]);
  let winner:Candidate|undefined;
  while(queue.length){
   queue.sort((a,b)=>b.cost-a.cost);
   const v=queue.pop()!,a=v.at;
   if(v.cost>best.get(a.id)!||v.cost>=(winner?.cost??Infinity))continue;
   if(a.room===room){
    const fin=leaf(a,goal,'end');
    const cost=v.cost+price(fin);
    if(cost<(winner?.cost??Infinity))winner={at:a,parts:[...v.parts,fin],cost}
   }
   routes[a.room].forEach((gate,i)=>{
    const p=leaf(a,{room:a.room,x:gate.x,z:gate.z},String(i),gate);
    if(a===start&&local?.has(gate))live.set(p.id,local.get(gate)!);
    const cost=v.cost+price(p)+(gate.hall?HALL_LENGTH:0)+2;
    const id=entranceId(gate);
    if(cost>=(best.get(id)??Infinity))return;
    best.set(id,cost);
    queue.push({at:visit(gate),cost,parts:[...v.parts,p]})
   })
  }
  return winner
 }
 const limit=1+(arrivals.size+1)*(1+Math.max(...Object.values(routes).map(a=>a.length)));
 for(let attempt=0;attempt<limit;attempt++){
  const path=candidate();if(!path)return null;
  let length=0;
  const steps:Link[]=[];
  for(const part of path.parts){
   const memo=store(part);
   if(!memo.has(part.id)){
    const a=part.from,b=part.to;
    const result=walkTarget({...a,tour},b.x,b.z);
    memo.set(part.id,result.kind==='clear'?result.length:result.kind==='here'?0:Infinity)
   }
   const d=memo.get(part.id)!;
   if(!Number.isFinite(d)){length=Infinity;break}
   length+=d;
   if(part.gate){steps.push(part.gate);if(part.gate.hall)length+=HALL_LENGTH}
  }
  if(Number.isFinite(length))return {room,index,steps,length}
 }
 return null
}

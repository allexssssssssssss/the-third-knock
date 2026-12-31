import {floorGuides} from '../director/walkFloor';

type Point={x:number;z:number};
type Node=Point&{next:number[]};
type Allowed=(x:number,z:number)=>boolean;
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const nodes:Node[]=[];
function join(a:number,b:number){
 if(a===b||nodes[a].next.includes(b))return;
 nodes[a].next.push(b);nodes[b].next.push(a)
}
// Share the measured aisle lines with the plan. Link coincident branches
// (the pit turns meet the door centrelines) and the two angled stair returns.
for(const line of floorGuides('house')){
 let prev=-1;
 for(const [x,z] of line){
  const index=nodes.length;
  nodes.push({x,z,next:[]});
  if(prev>=0)join(index,prev);
  for(let i=0;i<index;i++)if(dist(nodes[i],nodes[index])<.52)join(index,i);
  prev=index
 }
}

/** A bounded search of a few dozen turns instead of flooding the orchestra
 * on a 4 cm grid to reach the opposite stairs. The map is guidance only.
 * Check every candidate against the active rubble layer, including the
 * short crossovers between arms. No relocation and no door crossings. */
export function aisleRoute(start:Point,goal:Point,radius:number,allowed:Allowed,seen:Allowed):Point[]|null{
 const n=nodes.length,margin=Math.max(0,radius-.15);
 function clear(a:Point,b:Point){
  const dx=b.x-a.x,dz=b.z-a.z;
  if(!allowed(b.x,b.z)||!allowed(a.x+dx*.5,a.z+dz*.5))return false;
  const steps=Math.ceil(Math.hypot(dx,dz)/.004);
  // Start with points likely to intersect a corner, then check all of it.
  for(const u of [.06,.25,.75,.94])if(!allowed(a.x+dx*u,a.z+dz*u))return false;
  for(let k=1;k<steps;k++)if(!allowed(a.x+dx*k/steps,a.z+dz*k/steps))return false;
  return true
 }
 const costs=new Float64Array(n).fill(Infinity),prev=new Int16Array(n).fill(-1),done=new Uint8Array(n);
 let found=-1,end:Point|undefined,best=Infinity;
 for(let i=0;i<n;i++){
  const a=nodes[i],d=dist(start,a);
  if(d<4.5&&clear(start,a))costs[i]=d
 }
 for(let visit=0;visit<n;visit++){
  let i=-1,least=best;
  for(let j=0;j<n;j++){
   if(!done[j]&&costs[j]<least){i=j;least=costs[j]}
  }
  if(i<0)break;
  done[i]=1;
  const a=nodes[i],d=dist(a,goal);
  if(least+Math.max(0,d-margin)<best&&d-margin<4.5){
   const f=d<=margin?0:1-margin/d;
   const p=f===1?goal:{x:a.x+(goal.x-a.x)*f,z:a.z+(goal.z-a.z)*f};
   // A trace can be visible on the bend even when the radial projection
   // lands inside a bench. Keep this safe stand as another candidate.
   for(const b of [p,a]){
    const length=least+dist(a,b);
    if(length<best&&dist(b,goal)<=margin+1e-8&&seen(b.x,b.z)&&clear(a,b)){
     best=length;found=i;end={x:b.x,z:b.z}
    }
   }
  }
  for(const j of a.next){
   const length=least+dist(a,nodes[j]);
   if(done[j]||length>=costs[j]||length>=best||!clear(a,nodes[j]))continue;
   costs[j]=length;prev[j]=i
  }
 }
 if(!end)return null;
 const rev=[end];
 for(let i=found;i>=0;i=prev[i]){
  const {x,z}=nodes[i];
  if(dist(rev[rev.length-1],nodes[i])>1e-7)rev.push({x,z})
 }
 const out:Point[]=[];
 let a=start;
 // Remove straight stretches without cutting across a curved seating row.
 for(let i=rev.length-1;i>=0;i--){
  if(dist(a,rev[i])<1e-7)continue;
  let j=i;
  while(j>0&&clear(a,rev[j-1]))j--;
  a=rev[j];out.push(a);i=j
 }
 return out
}

import {aisleRoute} from './aisles';
import {forecourtRoute} from './forecourt';
import {DOOR_CENTER_Z,DOOR_WALL_INNER_X,EAST_WALL_INNER_X} from '../boxpassage/collision';

type Point={x:number;z:number};
type Target=Point&{radius:number};
type Allowed=(x:number,z:number)=>boolean;

type Node=Point&{i:number;j:number;distance:number;cost:number;score:number;parent:Node|null;slot:number};
const offsets=[1,0,1,1,0,1,-1,1,-1,0,-1,-1,0,-1,1,-1];

// Decrease-key heap. A node has exactly one slot until popped.
class Frontier{
 readonly a:Node[]=[];
 private insert(n:Node,i:number){
  const a=this.a;
  while(i>0){
   const j=(i-1)>>1;
   if(a[j].score<=n.score)break;
   a[i]=a[j];a[i].slot=i;i=j
  }
  a[i]=n;n.slot=i
 }
 push(n:Node){this.insert(n,n.slot<0?this.a.length:n.slot)}
 pop(){
  const a=this.a,first=a[0],last=a.pop()!;
  first.slot=-2;
  if(a.length){
   let i=0;
   while(i*2+1<a.length){
    let j=i*2+1;
    if(j+1<a.length&&a[j+1].score<a[j].score)j++;
    if(last.score<=a[j].score)break;
    a[i]=a[j];a[i].slot=i;i=j
   }
   a[i]=last;last.slot=i
  }
  return first
 }
}

/** Destinations only, excluding the current position. [] means the trace
 * can be read here. No animation, timers, simulation or state between clicks.
 * The caller supplies both floor predicates, treating the box door as open.
 * Only possible stopping points use the optional line-of-sight test.
 */
export function footRoute(room:string,start:Point,goal:Target,allowed:Allowed,visible?:Allowed):Point[]|null{
 if(!Number.isFinite(start.x+start.z+goal.x+goal.z+goal.radius)||goal.radius<0||!allowed(start.x,start.z))return null;
 const dx=goal.x-start.x,dz=goal.z-start.z,d0=Math.hypot(dx,dz);
 const inner=Math.max(0,goal.radius-.15);
 const inSight=(p:Point)=>!visible||visible(p.x,p.z);
 const canReadHere=d0<=goal.radius&&inSight(start);
 if(d0<=inner&&canReadHere)return [];
 // No two points in the same measured room are this far apart.
 if(d0-goal.radius>44)return null;

 function clear(a:Point,b:Point,smooth=false){
  const u=b.x-a.x,v=b.z-a.z,n=2*Math.ceil(Math.hypot(u,v)/.02);
  // Both endpoints are already legal. Include every 2 cm sample and its
  // midpoint. Catch a crossing between the two stair flights early.
  if(n&&!allowed(a.x+u*.5,a.z+v*.5))return false;
  for(let i=1;i<n;i++)if(i!==n/2&&!allowed(a.x+u*(i/n),a.z+v*(i/n)))return false;
  if(smooth){
   for(let i=1;i<n;i+=2){
    const x=a.x+u*(i/n),z=a.z+v*(i/n);
    if(!allowed(x+v/n,z-u/n)||!allowed(x-v/n,z+u/n))return false
   }
  }
  return true
 }
 function approach(a:Point){
  const u=goal.x-a.x,v=goal.z-a.z,d=Math.hypot(u,v);
  if(d<=inner)return null;
  const p={x:goal.x-u*(inner/d),z:goal.z-v*(inner/d)};
  return allowed(p.x,p.z)&&clear(a,p,true)&&inSight(p)?p:null
 }
 const direct=approach(start);
 if(room==='forecourt'&&(!direct||!inner)){
  const via=forecourtRoute(start,goal,allowed,visible??(()=>true),clear);
  if(via)return via
 }
 if(direct)return [direct];
 if(room==='house'&&(Math.max(Math.abs(start.x),Math.abs(goal.x))>4||start.z>6.5||goal.z>6.5)&&d0>1.5){
  const via=aisleRoute(start,goal,goal.radius,allowed,visible??(()=>true));
  if(via)return via
 }
 if(room==='box'&&start.x>DOOR_WALL_INNER_X&&goal.x<DOOR_WALL_INNER_X){
  // Turn in the centre of the passage, outside the swing. Approach the
  // opening squarely so the automatic hinge can begin moving in time.
  const gate={x:(DOOR_WALL_INNER_X+EAST_WALL_INNER_X)*.5,z:DOOR_CENTER_Z};
  if(allowed(gate.x,gate.z)){
   const finish=approach(gate);
   if(finish){
    if(clear(start,gate,true))return [gate,finish];
    const axis={x:gate.x,z:start.z};
    if(allowed(axis.x,axis.z)&&clear(start,axis)&&clear(axis,gate)){
     if(start.x===axis.x||axis.z===gate.z)return [gate,finish];
     return [axis,gate,finish]
    }
   }
  }
 }

 function simplify(end:Node){
  const points:Point[]=[];
  for(let node:Node|null=end;node;node=node.parent)points.push(node);
  const out:Point[]=[];
  for(let i=points.length-1;i>0;){
   // Remove lattice turns only after checking the whole new chord.
   // Back off geometrically and bisect the last gap, avoiding a long
   // sequence of nearly identical tests against the same wall.
   let j=0,blocked=-1;
   while(j<i&&!clear(points[i],points[j],j<i-1)){
    blocked=j;
    j+=Math.ceil((i-j)*.2)
   }
   if(j===i)return null;
   while(blocked>=0&&j-blocked>1){
    const t=(blocked+j)>>1;
    if(clear(points[i],points[t],true))j=t;else blocked=t
   }
   const {x,z}=points[j];out.push({x,z});i=j
  }
  return out
 }
 let fallback:Node|null=null;
 function search(step:number,budget:number,exact:boolean):Point[]|null{
  // Anchor the grid on the exact player position. No rounding across the
  // rail, a stair post or the door jamb on the first step.
  const queue=new Frontier(),seen=new Map<number,Node|null>();
  function node(i:number,j:number):Node|null{
   const k=i+j*8192;
   let v=seen.get(k);
   if(v!==undefined)return v;
   const x=start.x+i*step,z=start.z+j*step;
   v=allowed(x,z)?{x,z,i,j,distance:Math.hypot(goal.x-x,goal.z-z),
    cost:Infinity,score:Infinity,parent:null,slot:-1}:null;
   seen.set(k,v);
   return v
  }
  const first=node(0,0)!;
  first.cost=first.score=0;queue.push(first);
  while(queue.a.length&&budget-- > 0){
   const a=queue.pop();
   if(a.parent&&a.distance<=inner&&inSight(a))return simplify(a);
   // Exact arrival for point targets smaller than the grid pitch.
   if(inner<step&&a.distance<step*1.5&&allowed(goal.x,goal.z)&&clear(a,goal)&&inSight(goal)){
    const path=simplify(a);
    return path?[...path,{x:goal.x,z:goal.z}]:null
   }
   if(a.parent&&a.distance>inner&&a.distance<=goal.radius&&
      (!fallback||a.distance<fallback.distance)&&inSight(a))fallback=a;
   for(let k=0;k<offsets.length;k+=2){
    const u=offsets[k],v=offsets[k+1],b=node(a.i+u,a.j+v);
    if(!b||b.slot===-2)continue;
    const cost=a.cost+(u&&v?Math.SQRT2:1)*step;
    if(cost>=b.cost-1e-8)continue;
    // In the first search, defer substeps until simplifying a candidate.
    // Retry with strict edge tests if even one lattice edge was invalid.
    if(exact&&step<=.04){
     // One intermediate sample on a 4 cm edge, two on a diagonal.
     // The final string is checked at half that spacing as well.
     if(u&&v){
      if(!allowed((2*a.x+b.x)/3,(2*a.z+b.z)/3)||!allowed((a.x+2*b.x)/3,(a.z+2*b.z)/3))continue
     }else if(!allowed((a.x+b.x)*.5,(a.z+b.z)*.5))continue
    }else if(exact){
     if(!clear(a,b,!!(u&&v)))continue
    }else{
     if(u&&v&&(!node(a.i+u,a.j)||!node(a.i,a.j+v)))continue;
     if(!allowed((a.x+b.x)*.5,(a.z+b.z)*.5))continue
    }
    b.cost=cost;b.parent=a;
    b.score=cost+1.25*b.distance;
    queue.push(b)
   }
  }
  return null
 }
 // A coarse pass handles the broad stage and galleries. Reserve a finer
 // retry for narrow passages and small regions behind oblique debris.
 const fine=room==='house'?.04:room==='box'?.1:.19;
 const path=search(room==='box'?.17:.22,3072,false)??search(fine,2304,true);
 if(path)return path;
 return canReadHere?[]:fallback?simplify(fallback):null
}

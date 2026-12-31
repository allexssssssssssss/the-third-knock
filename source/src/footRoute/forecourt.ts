import {frontKnots,frontStrip,frontTread,nearestFront,openKnots} from '../frontWalk';

type Point={x:number;z:number};
type Allowed=(x:number,z:number)=>boolean;
const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z);
const copy=({x,z}:Point)=>({x,z});

// Station along a measured turn. Joining between knots is important on
// the long tread, particularly when the user interrupts a guided walk.
function measure(line:readonly Point[]){
 let s=0;
 return line.map(({x,z},i)=>{
  if(i)s+=distance(line[i-1],line[i]);
  return {x,z,s}
 })
}
const narrow=measure(frontKnots),wide=measure(openKnots);

function station(line:typeof narrow,p:Point){
 let s=0,offset=Infinity;
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z;
  const u=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
  const d=Math.hypot(p.x-a.x-dx*u,p.z-a.z-dz*u);
  if(d<offset){offset=d;s=a.s+u*(b.s-a.s)}
 }
 return {s,offset}
}

/** Continuous porch/pavement strip. A grid fixed to arbitrary current
 * feet can miss the 95 mm interval left for the centre of the body.
 * Use the same two turns in reverse, with no snapping to the line. */
export function forecourtRoute(start:Point,goal:Point&{radius:number},allowed:Allowed,
 seen:Allowed,clear:(a:Point,b:Point)=>boolean):Point[]|null{
 const line=wide.every(p=>allowed(p.x,p.z))?wide:narrow;
 const margin=Math.max(0,goal.radius-.15);
 let end=copy(goal);
 if(!allowed(end.x,end.z)){
  if(!goal.radius)return null;
  end=nearestFront(goal.x,goal.z);
  if(distance(goal,end)>goal.radius||!allowed(end.x,end.z))return null
 }
 const endSeen=seen(end.x,end.z);
 if(!margin&&!endSeen)return null;

 function free(a:Point,b:Point){
  if(!allowed(b.x,b.z))return false;
  // Between two measured X sections both edges are linear. Check
  // every break explicitly, including the 10 mm west return. The
  // shared substep check still applies any extra caller restrictions.
  const l=Math.min(a.x,b.x),r=Math.max(a.x,b.x);
  for(const [x] of frontStrip)if(l<x&&x<r&&!allowed(x,a.z+(b.z-a.z)*((x-a.x)/(b.x-a.x))))return false;
  return clear(a,b)
 }
 function check(points:Point[]){
  let a=start;
  const result:Point[]=[];
  for(const b of points){
   const d=distance(a,b);
   if(d<1e-9&&b!==end)continue;
   if(d<1e-9&&result.length){result[result.length-1]=copy(b);continue}
   if(!free(a,b))return null;
   if(margin&&distance(goal,b)<=margin){
    // The first intersection with the inner target circle can fall
    // on a bend, well before the last waypoint (or a duplicate end).
    if(distance(goal,a)>margin){
     const dx=(b.x-a.x)/d,dz=(b.z-a.z)/d,x=goal.x-a.x,z=goal.z-a.z;
     const t=x*dx+z*dz-Math.sqrt(Math.max(0,margin*margin-(x*dz-z*dx)**2));
     const p={x:a.x+dx*t,z:a.z+dz*t};
     if(t>0&&t<=d&&allowed(p.x,p.z)&&seen(p.x,p.z)){result.push(p);return result}
    }
    if(seen(b.x,b.z)){result.push(copy(b));return result}
   }
   result.push(copy(b));a=b
  }
  return endSeen&&result.length?result:null
 }

 const u=station(line,start),v=station(line,end),span=Math.abs(u.s-v.s);
 const delta=v.s>=u.s?1:-1;
 const onTurn=span>line[line.length-1].s-.35||Math.max(u.offset,v.offset)<.02;
 if(!onTurn&&endSeen&&free(start,end))return [end];
 // The tread crosses every X section, including the sloping returns.
 // Also bound detours when a click is off the long diagonal of the
 // undamaged pavement but still only a step away from the façade.
 const viaTread=()=>check([{x:start.x,z:frontTread},{x:end.x,z:frontTread},end]);
 const across=Math.abs(start.z-frontTread)+Math.abs(end.z-frontTread)+Math.abs(start.x-end.x);
 // Enter obliquely if there is room. Preserve both rounded corners on
 // a full crossing and never step back to an already passed waypoint.
 function along(s:number):Point{
  let i=1;
  while(i<line.length-1&&line[i].s<s)i++;
  const a=line[i-1],b=line[i],k=(s-a.s)/(b.s-a.s);
  return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k}
 }
 for(const lead of [1,0]){
  const a=u.s+delta*Math.min(span*.4,.95,u.offset*lead);
  const b=v.s-delta*Math.min(span*.4,.95,v.offset*lead);
  const via=line.filter(p=>delta*(p.s-a)>0&&delta*(b-p.s)>0);
  if(delta<0)via.reverse();
  const p=along(a),q=along(b);
  const path=check([p,...via,q,end]);
  if(path){
   if(!onTurn&&distance(start,p)+Math.abs(b-a)+distance(q,end)>across+.2)return viaTread()??path;
   return path
  }
 }
 return viaTread()
}

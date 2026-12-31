import type {Run} from '../contracts';
import {walkable,walkBounds,type WalkRoom} from '../app/walk';
import {debrisAllows} from '../afterFloor';
import {foyerAllows} from '../foyerFloor';

type Room='house'|'backstage'|'foyer';
type Point={x:number;z:number};
type Link=Point&{a?:Link;b?:Link;seen?:true};
type Ring=readonly Point[];
const empty:readonly Ring[]=[];
const cache=new WeakMap<Run,Map<Room,readonly Ring[]>>();
const step=.01,stride=8,pitch=step*stride;

// Flatten nearly straight runs to within 2 mm. Keep all curved edges and
// corners in metres. Zooming or changing DPR must not alter a clearance.
function simplify(loop:Point[]):Ring{
 const end=loop.length;
 loop.push(loop[0]);
 const keep=new Uint8Array(end+1);
 keep[0]=1;
 const stack=[0,end];
 while(stack.length){
  const to=stack.pop()!,from=stack.pop()!;
  const {x,z}=loop[from],dx=loop[to].x-x,dz=loop[to].z-z;
  const length=dx*dx+dz*dz;
  let index=-1,limit=.002**2;
  for(let i=from+1;i<to;i++){
   const u=loop[i].x-x,v=loop[i].z-z;
   const t=length?Math.max(0,Math.min(1,(u*dx+v*dz)/length)):0;
   const d=(u-t*dx)**2+(v-t*dz)**2;
   if(d>limit){limit=d;index=i}
  }
  if(index!==-1){
   keep[index]=1;
   stack.push(from,index,index,to)
  }
 }
 // Discard the temporary graph. A cached point never keeps a neighbour
 // or any of the sampled paths alive.
 return loop.filter((_,i)=>keep[i]).map(({x,z})=>({x,z}))
}

// A straight chord at a re-entrant corner can paint a sliver of clear
// floor. Probe only the simplified outline, not another full grid. Pull
// such a chord back to the nearest blocked side along its local normal.
function trim(ring:Ring,blocked:(x:number,z:number)=>boolean):Ring{
 const result:Point[]=[];
 function edge(a:Point,b:Point,depth:number){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  if(length<.002||depth===6)return;
  const n=Math.max(2,Math.ceil(length/.004));
  let count=0,longest=0,end=0;
  for(let i=1;i<n;i++){
   if(blocked(a.x+dx*i/n,a.z+dz*i/n))count=0;
   else if(++count>longest){longest=count;end=i}
  }
  if(!longest)return;
  const u=(end-.5*(longest-1))/n;
  const x=a.x+u*dx,z=a.z+u*dz,nx=-dz/length,nz=dx/length;
  for(let d=.0005;d<=.032;d*=2){
   let side=d;
   if(!blocked(x+nx*d,z+nz*d)){
    if(!blocked(x-nx*d,z-nz*d))continue;
    side=-d
   }
   let outside=0,inside=side;
   while(Math.abs(inside-outside)>.0005){
    const t=.5*(inside+outside);
    if(blocked(x+nx*t,z+nz*t))inside=t;else outside=t
   }
   const point={x:x+nx*inside,z:z+nz*inside};
   edge(a,point,depth+1);
   result.push(point);
   edge(point,b,depth+1);
   return
  }
 }
 for(let i=0;i<ring.length;i++){
  result.push(ring[i]);
  edge(ring[i],ring[(i+1)%ring.length],0)
 }
 return result
}

function trace(room:Room,run:Run):readonly Ring[]{
 const [left,top,right,bottom]=walkBounds(room);
 const blocked=room==='foyer'?
  (x:number,z:number)=>!foyerAllows(run,x,z)&&walkable(room,x,z):
  (x:number,z:number)=>!debrisAllows(run,room,x,z)&&walkable(room,x,z);
 const nx=Math.ceil((right-left)/pitch)+2,nz=Math.ceil((bottom-top)/pitch)+2;
 const width=(nx-1)*stride+1,height=(nz-1)*stride+1;
 const xOf=(i:number)=>left+i*step-pitch*.5;
 const zOf=(j:number)=>top+j*step-pitch*.5;
 // Survey first. Clear floors need neither the fine bitmap nor paths.
 const occupied:number[]=[];
 for(let j=0;j<height;j+=stride){
  const z=zOf(j);
  for(let i=0;i<width;i+=stride)if(blocked(xOf(i),z))occupied.push(j*width+i)
 }
 if(!occupied.length)return empty;

 // Bits: 1 blocked vertex, 2 vertex checked, 4 square already traced.
 // Only sample the 8 cm survey lines and 1 cm cells along an edge.
 const cells=new Uint8Array(width*height),queue:number[]=[];
 function sample(p:number){
  if(!(cells[p]&2))cells[p]|=blocked(xOf(p%width),zOf(Math.floor(p/width)))?3:2;
  return cells[p]&1
 }
 function seed(p:number,d:number){
  // Probe *between* blocked vertices as well. A thin clear slit between
  // two foyer slabs can leave both ends of a survey edge obstructed.
  let previous=cells[p]&1;
  for(let k=1;k<=stride;k++){
   const q=p-k*d,now=sample(q);
   if(previous!==now)queue.push(d>0?q:q+d);
   previous=now
  }
 }
 // Survey an occupied-to-occupied edge once, and an edge bordering
 // clear floor from its occupied end. The outside row is clear.
 for(const p of occupied)cells[p]=3;
 for(const p of occupied){
  seed(p,1);seed(p,width);
  if(!(cells[p+stride]&1))seed(p,-1);
  if(!(cells[p+width*stride]&1))seed(p,-width)
 }

 // Marching squares. Share each crossing by edge number, so coincident
 // corners never join unrelated paths. The endpoint stays on the blocked
 // side after eight bisections (less than .04 mm along the sampled edge).
 // Long straight ranks can otherwise lose a complete line of samples
 // when a newly traversable piece of floor shifts the survey origin.
 const links=new Map<number,Link>();
 function crossing(edge:number){
  const old=links.get(edge);
  if(old)return old;
  const u=edge>>1,vertical=edge&1;
  const x=xOf(u%width),z=zOf(Math.floor(u/width));
  const dx=1-vertical,dz=vertical;
  let inside=(cells[u]&1)?0:step,outside=step-inside;
  for(let i=0;i<8;i++){
   const d=.5*(inside+outside);
   if(blocked(x+dx*d,z+dz*d))inside=d;else outside=d
  }
  // A corner can land exactly on an inclusive boundary. Reuse its
  // sampled coordinates instead of recomputing (x + .01) via a second
  // floating-point path.
  const point:Link=inside===step?
   {x:xOf(u%width+dx),z:zOf(Math.floor(u/width)+dz)}:
   {x:x+dx*inside,z:z+dz*inside};
  links.set(edge,point);
  return point
 }
 function join(e:number,f:number){
  const a=crossing(e),b=crossing(f);
  if(a.a)a.b=b;else a.a=b;
  if(b.a)b.b=a;else b.a=a
 }
 while(queue.length){
  const p=queue.pop()!;
  if(cells[p]&4)continue;
  cells[p]|=4;
  const a=sample(p),b=sample(p+1),c=sample(p+1+width),d=sample(p+width);
  const code=a|b<<1|c<<2|d<<3;
  // Follow each edge to the adjacent square. The bit above prevents
  // retracing a loop when it crosses another survey line.
  if(a!==b)queue.push(p-width);
  if(b!==c)queue.push(p+1);
  if(c!==d)queue.push(p+width);
  if(d!==a)queue.push(p-1);
  const n=2*p,e=n+3,s=n+2*width,w=n+1;
  switch(code){
   case 1:case 14:join(n,w);break;
   case 2:case 13:join(n,e);break;
   case 3:case 12:join(w,e);break;
   case 4:case 11:join(e,s);break;
   case 6:case 9:join(n,s);break;
   case 7:case 8:join(w,s);break;
   case 5:case 10:{
    const centre=blocked(xOf(p%width+.5),zOf(Math.floor(p/width)+.5));
    if(centre===!!a){join(n,e);join(s,w)}
    else{join(n,w);join(e,s)}
    break
   }
  }
 }
 const rings:Ring[]=[];
 for(const start of links.values()){
  if(start.seen)continue;
  const loop:Link[]=[];
  let previous:Link|undefined,at:Link=start;
  do{
   const next:Link=at.a===previous?at.b!:at.a!;
   at.seen=true;loop.push(at);
   previous=at;at=next
  }while(at!==start);
  const ring=simplify(loop);
  if(ring.length>=3)rings.push(trim(ring,blocked))
 }
 return rings
}

/** Final obstruction outlines only. Never infer a closure from a room's
 * damage tier, nor seal off an isolated but otherwise standable patch. */
export function blockedContours(room:WalkRoom,run:Run):readonly Ring[]{
 if(room!=='house'&&room!=='backstage'&&room!=='foyer')return empty;
 let map=cache.get(run);
 if(!map)cache.set(run,map=new Map());
 const found=map.get(room);
 if(found)return found;
 const rings=trace(room,run);
 map.set(room,rings);
 return rings
}

import {walkBounds,walkable,type Walk} from '../app/walk';
import {footRoute} from '../footRoute';

type Point={x:number;z:number};
export type WalkTarget=
 | {kind:'clear';path:Point[];length:number}
 | {kind:'outside'|'fixture'|'debris'|'disconnected'|'here'};

const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z);

/** Plan coordinates and length are in metres. Only the current set is
 * searched. As for trace visits, the leaf is open for planning only.
 * Walk checks the actual door during every step. */
export type WalkOrigin=Pick<Walk,'x'|'z'|'room'|'tour'>;
export function walkTarget(w:WalkOrigin,x:number,z:number):WalkTarget {
 const {room,tour}=w;
 const [left,top,right,bottom]=walkBounds(room);
 if(!Number.isFinite(x)||!Number.isFinite(z)||x<left||x>right||z<top||z>bottom)
  return {kind:'outside'};
 if(!walkable(room,x,z))return {kind:'fixture'};
 if(tour&&!tour.permits(room,x,z))return {kind:'debris'};

 const allowed=(u:number,v:number)=>walkable(room,u,v)&&(!tour||tour.permits(room,u,v));
 if(!allowed(w.x,w.z))return {kind:'disconnected'};
 const goal={x,z};
 // The walker's substep phase varies with frame rate. Recheck each chord
 // more finely than either the route grid or the 18 mm walking steps.
 function clear(a:Point,b:Point){
  const n=Math.ceil(distance(a,b)/.004);
  for(let i=1;i<n;i++){
   const k=i/n;
   if(!allowed(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k))return false
  }
  return allowed(b.x,b.z)
 }
 if(distance(w,goal)<=.10+1e-10&&clear(w,goal))return {kind:'here'};

 function search(backwards:boolean):WalkTarget|null{
  const a=backwards?goal:w,b=backwards?w:goal;
  const path=footRoute(room,a,{x:b.x,z:b.z,radius:0},allowed);
  if(!path?.length)return null;
  if(backwards){
   // footRoute excludes the origin, but includes the destination.
   path.pop();path.reverse();path.push(goal)
  }
  let length=0,from:Point=w;
  for(const p of path){
   if(!clear(from,p))return null;
   length+=distance(from,p);from=p
  }
  return {kind:'clear',path,length}
 }

 // Search from the deeper end first on the stage. A player behind
 // the broad backdrop has few choices until reaching its side aisle.
 // The lattice is anchored to the origin, so the opposite search can
 // also find a turn in the narrow side aisles that the first missed.
 const reverse=room==='backstage'&&z<w.z;
 return search(reverse)??search(!reverse)??{kind:'disconnected'}
}

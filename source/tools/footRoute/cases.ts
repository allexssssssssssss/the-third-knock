import {LAST_TICK,NIGHT,type Run} from '../../src/contracts';
import {Walk,entrances,walkable} from '../../src/app/walk';
import {Inspection,finds,atFind} from '../../src/app/inspection';
import type {Game} from '../../src/app/session';
import {simulate} from '../../src/sim';

export const base=simulate({...NIGHT});
export const plans=[base,simulate({...NIGHT,work:'hire',fabric:'treated'})];

export function cases(run:Run){
 // Inspection only consumes the two completed runs. The test owns no UI.
 const tour=new Inspection({pair:{base,choice:run}} as Game,'finish');
 return finds.flatMap(f=>entrances(f.room).map(e=>{
  const room=f.room,w=new Walk(room,false,LAST_TICK,tour);
  w.visit(room+'/'+e.id);
  const start={x:w.x,z:w.z};
  const goal={...atFind(f,run),radius:f.radius};
  const allowed=(x:number,z:number)=>walkable(room,x,z)&&tour.permits(room,x,z);
  const fallen=run.at(LAST_TICK).zones.hall.damage==='lost';
  const reachable=room!=='house'||e.id==='front'||e.id==='east-pit'||(!fallen&&e.id!=='vestibule');
  return {room,entry:e.id,target:f.id,start,goal,allowed,reachable}
 }))
}
type Point={x:number;z:number};
export function check(start:Point,path:Point[],allowed:(x:number,z:number)=>boolean,pitch=.02){
 let a=start,length=0,samples=0;
 for(const b of path){
  const u=b.x-a.x,v=b.z-a.z,d=Math.hypot(u,v),n=Math.ceil(d/pitch);
  if(!Number.isFinite(d)||d===0||!allowed(b.x,b.z))throw Error('Invalid waypoint '+JSON.stringify(b));
  for(let i=1;i<n;i++){
   const x=a.x+u*i/n,z=a.z+v*i/n;
   if(!allowed(x,z))throw Error('Blocked at '+JSON.stringify({x,z,from:a,to:b}))
  }
  samples+=n;length+=d;a=b
 }
 return {length,samples,end:a}
}

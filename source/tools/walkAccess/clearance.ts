import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {NIGHT,LAST_TICK,type Quality,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {pitBend,floorGuides,floorEntries} from '../../src/director/walkFloor';
import {routes} from '../afterFloor/routes';
import {makeFloor,slices,line,nearest,type XY} from './clearanceMesh';

export function lead(side:-1|1):XY[]{
 const front=floorGuides('house')[0];
 const a=front.findIndex(([x])=>x===0);
 const entry=floorEntries('house').find(e=>e.id===(side===1?'east-pit':'west-pit'))!;
 return [[-1,5.88],...(side===1?front.slice(a):front.slice(0,a+1).reverse()),...pitBend(side).slice(1),[entry.x,entry.z]]
}

export const cases=()=>[simulate({...NIGHT}),simulate({...NIGHT,work:'hire',fabric:'treated'})] as const;
export const step=.006;
export function inspect(q:Quality,runs:readonly Run[]){
 const f=makeFloor(q);
 try{
  return [0,1,2].map(i=>{
   const scene=f.pose(i===1?runs[0]:runs[1],i===0?0:LAST_TICK);
   const rear=slices(scene,-3.28,17.62,3.28,18.86,-.13,1.61);
   const approaches=([-1,1] as const).map(side=>{
    const min=side<0?-7.12:4.12,max=side<0?-4.12:7.12;
    const full=slices(scene,min,3.14,max,5.96,-.93,.86);
    const seats=full.filter(b=>/^numbered_stalls/.test(b.name));
    // The ten-coin outcome permits stepping over the fallen laths. Retain
    // separate strict measurements for every cushion, frame and seat foot.
    const torso=i===1?slices(scene,min,3.14,max,5.96,-.65,.86):full;
    const corridor=slices(scene,Math.min(-1.5,min),3.14,Math.max(1.5,max),6.53,-.42,.86);
    const rearWall=rear.filter(b=>b.name==='hall_rear_wood'&&b.x1*side>0);
    // Upper bound on the narrowest physical width: one specific backrest
    // vertex to the actual wall surface. This cannot fit a 28 cm cylinder.
    let gap=nearest(rearWall,0,0);
    for(const b of rear)if(b.name==='continuous_benches_joinery'&&b.z1>17.84)
     for(const p of b.pts)if(side*p.x>2.4){
      const d=nearest(rearWall,p.x,p.z,gap.r);
      if(d.r<gap.r)gap=d
     }
    return {side,seat:line(seats,pitBend(side),step),bend:line(torso,pitBend(side),step),
     approach:i===1&&side<0?null:line(corridor,lead(side).slice(0,-1),step),rearWitness:i===1?null:gap}
   });
   return {quality:q,layer:['before','10','62'][i],approaches}
  })
 }finally{f.dispose()}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const runs=cases();
 const data={step,profiles:(['low','high'] as const).flatMap(q=>inspect(q,runs)),
  reachability:[null,...runs].map(r=>({cost:r?.estimate.cost??0,...routes('house',r,40)}))};
 console.log(JSON.stringify(data,(_k,v)=>typeof v==='number'?+v.toFixed(6):v,2))
}

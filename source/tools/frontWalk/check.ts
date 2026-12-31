import {pathToFileURL} from 'node:url';
import {LAST_TICK,NIGHT,type Quality,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {canStroll,frontBounds,frontEntries,frontKnots,frontStrip,nearestFront,openKnots} from '../../src/frontWalk';
import {clearance,fixture,sightlines,skyline} from './measure';

export function lengths(){
 function route(points:typeof frontKnots){
  return points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-points[i].x,p.z-points[i].z),0)
 }
 function area(damaged:boolean){
  let sum=0;
  for(let i=1;i<frontStrip.length;i++){
   const [x,a,b]=frontStrip[i-1],[u,c,d]=frontStrip[i];
   sum+=(u-x)*((damaged?b+d:2*frontBounds[3])-a-c)*.5
  }
  return sum
 }
 return {intact:{area:area(false),route:route(openKnots)},damaged:{area:area(true),route:route(frontKnots)}}
}

export function switches(){
 let count=0,moved=0,farthest=0;
 const [x0,z0,x1,z1]=frontBounds;
 for(let a=0;a<=248;a++)for(let b=0;b<=158;b++){
  const x=x0+(x1-x0)*a/248,z=z0+(z1-z0)*b/158;
  if(!canStroll(x,z,false))continue;
  count++;
  const p=nearestFront(x,z),distance=Math.hypot(p.x-x,p.z-z);
  if(!canStroll(p.x,p.z)||!canStroll(p.x,p.z,false)||canStroll(x,z)!==(distance===0))
   throw new Error('Unstable pavement switch at '+x+' '+z);
  if(distance>0)moved++;
  farthest=Math.max(farthest,distance)
 }
 return {count,moved,farthest}
}

export function survey(q:Quality,runs:readonly Run[],extended=false){
 const f=fixture(q);
 try{
  const base=runs[0];
  const cases:[Run,number][]=[[base,0],...runs.map(r=>[r,LAST_TICK] as [Run,number])];
  const samples=cases.map(([r,t])=>{
   const reading=f.place(r,t),fall=galleryAt(r,'foyer',t).collapse;
   const damaged=fall>=.41;
   const {contact,lower,seen}=clearance(f.scene,damaged);
   const bound=(pattern:RegExp)=>{
    const names=Object.keys(lower).filter(n=>pattern.test(n));
    return names.length?Math.min(...names.map(n=>lower[n])):null
   };
   const horizon=[[-9.55,7.18],[0,-.35],[-7.28,.422],[-11.7,7.25],[-.72,-.66],[-8.08,6.94],
    ...damaged?[]:[[.72,7.25],[0,4.06]]].map(([x,z])=>skyline(f.scene,{x,z},extended?8192:720));
   return {cost:r.estimate.cost,tick:t,street:reading.foyer.fall,fall,damaged,
    batches:Object.keys(seen).length,closest:Math.min(...Object.values(contact).map(p=>p.distance)),
    contact,boxLimits:{laneway:bound(/^laneway_/),rentals:bound(/^rental_/),stone:bound(/^fractured_courses$/),
     hoses:bound(/hose/),brigade:bound(/^ff_/)},
    skyline:{rays:horizon.reduce((n,p)=>n+p.count,0),miss:horizon.reduce((n,p)=>n+p.miss,0),
     far:Math.max(...horizon.map(p=>p.far))},...sightlines(f)}
  });
  // Reverse the already posed, damaged model back to the first visit.
  f.place(base,0);
  const restored=sightlines(f);
  const transitions=[];
  if(extended){
   // Sample the actual tick on both sides of the first canopy loss and
   // of the later fallen stones, independently of the fracture clock.
   for(const threshold of [.41,.68]){
    let k=1;
    while(k<=LAST_TICK&&galleryAt(base,'foyer',k).collapse<threshold)k++;
    if(k>LAST_TICK)continue;
    for(const tick of [k-1,k]){
     const fall=f.place(base,tick).foyer.fall;
     const {seen,contact}=clearance(f.scene,fall>=.41);
     transitions.push({tick,fall,torn:!!seen.torn_shelter,stones:!!seen.gallery_remains,
      closest:Math.min(...Object.values(contact).map(p=>p.distance))})
    }
   }
  }
  const camera=[390/844,4/3,16/9,21/9,32/9].map(aspect=>{
   f.lens.zoom=.75;
   f.place(base,0,frontEntries[1],Math.PI,1.09,aspect);
   const {near,far,fov}=f.lens.camera;
   return {aspect,near,far,fov,radius:near*Math.hypot(1,Math.tan(fov*Math.PI/360)*Math.hypot(1,aspect))}
  });
  return {samples,restored,camera,transitions}
 }finally{f.dispose()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const hired={...NIGHT,work:'hire'} as const;
 const protectedHouse={...hired,fabric:'treated'} as const;
 const runs=[simulate(NIGHT),simulate(hired),simulate(protectedHouse),
  simulate({...protectedHouse,care:'neglect',water:'pump'})];
 const byQuality=(q:Quality)=>{
  const {samples,restored,...other}=survey(q,runs,true);
  const {centre,surfaces}=samples[0];
  return {centre,surfaces,...other,rewind:JSON.stringify({centre,surfaces})===JSON.stringify(restored),
   samples:samples.map(({centre,surfaces,...s})=>({...s,centreDepth:centre.d,shelter:surfaces.shelter.mesh,beam:surfaces.across}))}
 };
 console.log(JSON.stringify({layout:lengths(),switches:switches(),low:byQuality('low'),high:byQuality('high')},
  (_k,v)=>typeof v==='number'?+v.toFixed(7):v,2))
}

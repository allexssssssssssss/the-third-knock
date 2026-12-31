import assert from 'node:assert/strict';
import {build} from '../../src/mirrorEdges/geometry';
import type {Quality} from '../../src/contracts';
export function boundary(q:Quality,baseline=false,make=build){
 const gs=make(q);
 const gaps:number[]=[],areas:number[]=[];
 for(const g of gs.slice(0,3)){
  const p=g.attributes.position,id=g.index!;
  let area=0;
  for(let i=0;i<id.count;i+=3){
   const a=id.getX(i),b=id.getX(i+1),c=id.getX(i+2);
   const z=[a,b,c].map(k=>p.getZ(k));
   if(Math.min(...z)>-3.785&&Math.max(...z)<-3.766){
    area+=Math.abs((p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-(p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a)))/2
   }
  }
  areas.push(area)
 }
 // Search each end in a local window, including both sides of each seam.
 for(const [j,x,y,edge] of [[1,-1.915,1.38,-1.9105],[0,-1.897,2.93,-1.8995],
   [0,1.914,2.69,1.9105],[1,1.898,2.07,1.8995],[2,-.0085,1.34,-.0055],[2,.007,.81,.0055],
   [0,3.808,1.38,3.81],[1,-3.807,1.88,-3.81],[0,.68,3.626,3.63],[2,3.79,3.627,3.63]]){
  const p=gs[j].attributes.position;let min=Infinity;
  for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i)-x)<.02&&Math.abs(p.getY(i)-y)<.02&&p.getZ(i)<-3.788){
   min=Math.min(min,(edge-(edge===3.63?p.getY(i):p.getX(i)))*Math.sign(edge-(edge===3.63?y:x))*1000)
  }
  gaps.push(min);
  if(!baseline)assert.ok(Math.abs(min-.15)<.001,String(min))
 }
 gs.forEach(g=>g.dispose());
 const upperPercent=100*areas.reduce((s,n)=>s+n,0)/(7.62*3.7136);
 assert.ok(upperPercent<24);
 const px=[69,29].map(fov=>gaps[0]*.001*360/(Math.hypot(.751,.1579)*Math.tan(fov*Math.PI/360)));
 return {gaps,upperPercent,areas,px}
}

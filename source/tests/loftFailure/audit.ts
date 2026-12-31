import {cuts} from './edges';
import assert from 'node:assert/strict';
import {Box3,Group,Mesh,InstancedMesh,Vector3 as V,Raycaster} from 'three';
import {NIGHT,EMPTY_VIEW,LAST_TICK,type Quality,type Measures} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {fractureAt} from '../../src/kinetics';
import {createProtection} from '../../src/protection';
import {createLoftFailure} from '../../src/loftFailure';
import {historyView} from '../../src/director/score';
import {SectionHouse} from '../../src/finish/sectionHouse';
import {crossings} from './deck';

function budget(group:Group){
 let draws=0,triangles=0;
 group.traverseVisible(m=>{
  if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3}
 });
 return {draws,triangles}
}
export function audit(q:Quality,draw?:(group:Group,f:number)=>void){
 const host=createProtection(q),house=new SectionHouse(q),service={reserve:1,delivery:0};
 const deck=house.root.getObjectByName('scene_loft_walkways') as InstancedMesh;
 const view={...EMPTY_VIEW,build:1,era:'night' as const};
 const group=host.root.getObjectByName('attic_open_group') as Group;
 const attic=group.parent as Group;
 const sill=attic.getObjectByName('attic_sill_masonry') as Mesh;
 const bed=new Box3().setFromObject(sill,true).max.y;
 const before=budget(group),sources=group.children.slice();
 const originals=sources.map(o=>(o as Mesh).geometry);
 let released=0;
 for(const g of originals)g.addEventListener('dispose',()=>released++);
 const driver=createLoftFailure(group,q);
 assert.equal(driver,createLoftFailure(group,q));
 const mesh=(name:string)=>group.getObjectByName('loft_'+name) as Mesh;
 const l=mesh('left_collar'),r=mesh('right_collar'),fixed=mesh('bearings');
 const a=new Box3(),b=new Box3(),v=new V();
 const box=(m:Mesh,out:Box3)=>out.setFromObject(m,true);
 function set(f:number){
  host.apply({...view,fall:{...view.fall,roof:f}},NIGHT,service);
  driver.apply(f,true);host.root.updateMatrixWorld(true);
  assert(group.visible&&group.position.lengthSq()===0&&group.rotation.z===0&&group.rotation.x===0);
  box(l,a);box(r,b)
 }
 set(0);
 const after=budget(group);
 assert(after.draws-before.draws<=3&&after.triangles-before.triangles<=4500);
 const standing=box(fixed,new Box3());
 const toe=[];
 for(const s of [-1,1])for(const x of [6.55,8.95]){
  const origin=new V(s*x,16.5,-.92);
  const bottom=new Raycaster(origin,new V(0,1,0)).intersectObject(fixed)[0].point.y;
  assert(Math.abs(bottom-bed)<.000003);toe.push(bottom)
 }
 for(let i=-21;i<=21;i++)for(let j=0;j<=18;j++)
  assert.equal(new Raycaster(new V(i*.2,16.8+j*.19,-2),new V(0,0,1)).intersectObject(group).filter(h=>h.object.visible).length,0);
 for(const m of [l,r,fixed])for(const attr of Object.values(m.geometry.attributes))assert(attr.array.every(Number.isFinite));
 const tips=[l,r].map(m=>{
  const p=m.geometry.attributes.position;let id=0;
  for(let i=0;i<p.count;i++){
   if(p.getY(i)>-.33)continue;
   if(Math.abs(p.getX(i))>Math.abs(p.getX(id))||Math.abs(p.getX(i))===Math.abs(p.getX(id))&&p.getY(i)<p.getY(id))id=i
  }
  return new V().fromBufferAttribute(p,id)
 });
 const end=(m:Mesh,i:number)=>v.copy(tips[i]).applyMatrix4(m.matrixWorld).toArray();
 const pose=()=>[l.rotation.z,r.rotation.z,...end(l,0),...end(r,1)];
 const collisions:number[]=[];
 const frames=[],rewind:number[][]=[];
 let lastA=Infinity,lastB=Infinity,minimum=Infinity,maxStep=0;
 for(let i=0;i<=1000;i++){
  set(i/1000);
  if([0,338,550,985].includes(i))draw?.(attic,i/1000);
  const sample=pose();
  assert(Math.abs(l.position.x+4.58)<1e-6&&Math.abs(r.position.x-4.58)<1e-6);
  assert(l.position.y===20.99&&r.position.y===20.99);rewind.push(sample);
  if(i)maxStep=Math.max(maxStep,...sample.map((x,k)=>Math.abs(x-rewind[i-1][k])));
  assert(a.min.y<=lastA+1e-7&&b.min.y<=lastB+1e-7);
  lastA=a.min.y;lastB=b.min.y;
  if(cuts(l,r)||cuts(r,l))collisions.push(i);
  minimum=Math.min(minimum,b.min.x-a.max.x);
  for(const bounds of [a,b]){
   assert(bounds.min.y>=bed-.000003&&bounds.max.y<22.5);
   assert(bounds.min.z> -1.31&&bounds.max.z<-.67);
  }
  assert(standing.equals(box(fixed,new Box3())));
  if([0,105,240,338,442,550,700,800,950,985,1000].includes(i))
   frames.push({f:i/1000,left:a.clone(),right:b.clone(),sample})
 }
 assert(Math.abs(lastA-bed)<.000003&&Math.abs(lastB-bed)<.000003);
 assert(maxStep<.02);assert.deepEqual(rewind[985],rewind[1000]);
 for(let i=1000;i>=0;i-=5){set(i/1000);assert.deepEqual(pose(),rewind[i])}
 const eps=1e-6;
 function velocity(f:number){
  set(f);const p=pose();set(f+eps);return pose().map((x,i)=>(x-p[i])/eps)
 }
 const pre=velocity(.55-eps),post=velocity(.55);
 assert(pre.every((x,i)=>Math.abs(x-post[i])<.001));
 const history=[];
 const reference=createProtection(q);
 const baseline=reference.root.getObjectByName('protection_attic')!;
 for(const t of [0,.7,1.2,1.4,1.6,1.75,2.1,5.5,32,78,100,116,119,121,122,123,124,125,132,151,1.2]){
  const h=historyView(t);
  house.apply(h);house.root.updateMatrixWorld(true);
  host.apply(h,NIGHT,service);host.root.updateMatrixWorld(true);
  let active=false;house.root.traverseVisible(o=>{if(o===deck)active=true});
  active=active&&host.root.visible;
  reference.apply(h,NIGHT,service);reference.root.updateMatrixWorld(true);
  const old=active?crossings(deck,baseline):{};
  driver.apply(h.era==='ruin'?1:h.era==='repaired'?0:h.fall.roof,true);
  host.root.updateMatrixWorld(true);
  const hits=active?crossings(deck,attic):{};
  history.push({t,active,stage:h.fall.stage,roof:h.fall.roof,old,hits});
  assert.deepEqual(hits,{},JSON.stringify(history.at(-1)))
 }
 assert.deepEqual(history[2],history.at(-1));
 reference.dispose();
 const runs=[];
 const wall={...NIGHT,attic:'partition'} as const;
 const base=simulate(NIGHT),alt=simulate(wall);
 const traces:number[][]=[];
 for(const measures of [NIGHT,wall] as Measures[]){
  const run=measures===NIGHT?base:alt;
  const trace=[];
  for(let tick=0;tick<=LAST_TICK;tick++){
   const {fall}=fractureAt(run,tick);
   host.apply({...view,fall},measures,service);
   driver.apply(fall.roof,measures===NIGHT);host.root.updateMatrixWorld(true);
   if(measures===NIGHT){if(fall.roof>0&&fall.roof<1)assert(!cuts(l,r)&&!cuts(r,l));trace.push(pose())}else assert(!group.visible&&budget(group).draws===0&&fall.roof===0)
  }
  traces.push(...trace);
  const zones=run.at(LAST_TICK).zones;
  runs.push({cost:run.estimate.cost,roof:zones.roof.damage,hall:zones.hall.damage,saved:run.saved,loss:run.events.find(e=>e.zone==='roof'&&e.kind==='lost')?.tick??null});
 }
 assert.deepEqual(runs.map(o=>[o.cost,o.roof,o.saved]),[[10,'lost',false],[25,'repairable',false]]);
 for(let i=LAST_TICK;i>=0;i--){set(fractureAt(base,i).fall.roof);assert.deepEqual(pose(),traces[i])}
 set(.55);driver.dispose();driver.dispose();
 assert.equal(released,0);assert.deepEqual(group.children,sources);
 assert(Math.abs(group.rotation.x-.099)<1e-10);
 for(const [i,m] of sources.entries())assert(m.visible&&(m as Mesh).geometry===originals[i]);
 const fresh=createLoftFailure(group,q);fresh.apply(1,true);assert.equal(budget(group).draws,after.draws);
 fresh.dispose();house.dispose();host.dispose();
 assert.deepEqual(collisions,[]);
 assert(history.slice(2,4).every(h=>h.active&&h.old.attic_open_trusses?.some(id=>id>=0&&id<7)));
 return {q,before,after,bed,toe,standing,frames,minAabbSeparation:minimum,collisions,maxStep,pre,post,history,runs,ticks:traces.length}
}

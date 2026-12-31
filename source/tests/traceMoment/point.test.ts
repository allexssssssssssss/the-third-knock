import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {FPS,LAST_TICK,NIGHT,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {fractureAt} from '../../src/kinetics/fracture';
import {createTheatre} from '../../src/theatre';
import {createAnnex} from '../../src/annex';
import {LampWreck} from '../../src/director/lampWreck';
import {releaseTimes} from '../../src/director/fracture';
import {viewFor} from '../../src/app/experiment';
import * as hall from '../../src/afterTrace';
import * as wing from '../../src/annexTrace';
import {traceMoment} from '../../src/traceMoment';
import {traceFocus} from '../../src/traceMoment/point';

const lost=simulate(NIGHT),saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
const ids=['lamp','beam','foyer-slab'];
const panelTrace=wing.traces.find(t=>t.id==='foyer-slab')!;
const point=(id:string,r:Run,t:number)=>{
 const p=traceFocus(id,r,t);
 assert.ok(p&&Number.isFinite(p.x+p.y+p.z),id+' @ '+t);
 return new T.Vector3(p.x,p.y,p.z)
};
const cold=(r:Run)=>JSON.stringify([hall.traces.map(t=>[hall.positionTrace(t,r),hall.readTrace(t.id,r,'en')]),
 wing.traces.map(t=>[wing.positionTrace(t,r),wing.readTrace(t.id,r,'en')]),r.input,r.events,r.at(LAST_TICK)]);

test('Only three tracked surfaces. Every seek is absolute and leaves the cold plate intact',()=>{
 assert.deepEqual([lost.estimate.cost,saved.estimate.cost],[10,62]);
 for(const id of [...hall.traces,...wing.traces,{id:'unknown'}].map(t=>t.id)){
  if(!ids.includes(id))assert.equal(traceFocus(id,lost,1600),null)
 }
 assert.equal(traceFocus('foyer-slab',{...lost},1600),null);
 for(const run of [lost,saved]){
  const other=run===lost?saved:lost,initial=cold(run);
  for(const id of ids){
   const ref=id==='foyer-slab'?wing.positionTrace(panelTrace,run):
    hall.positionTrace(hall.traces.find(t=>t.id===id)!,run);
   assert.deepEqual(traceFocus(id,run,LAST_TICK),{x:ref.x,y:ref.y,z:ref.z});
   const clip=traceMoment(id,run,'en')!;
   const snapshot=Array.from({length:clip.end-clip.start+1},(_,i)=>point(id,run,clip.start+i));
   for(let i=snapshot.length-1;i>=0;i--){
    const t=clip.start+i;
    point(id,other,t);
    assert.deepEqual(point(id,run,t),snapshot[i]);
    assert.deepEqual(point(id,run,t+.4),snapshot[i]);
    assert.deepEqual(point(id,run,t),snapshot[i])
   }
   for(const t of [-1,0,clip.tick,clip.tick+.51,LAST_TICK+1]){
    assert.deepEqual(point(id,run,t),point(id,run,run.at(t).tick))
   }
  }
  assert.equal(cold(run),initial)
 }
});

test('No drift after settling. The only beam rebound is the actual jam rotation',()=>{
 for(const r of [lost,saved]){
  const jam=traceMoment('beam',r,'en')!.tick;
  assert.ok(point('beam',r,jam).y>point('beam',r,jam-1).y);
  const beam=point('beam',r,jam);
  for(let t=jam;t<=LAST_TICK;t++)assert.deepEqual(point('beam',r,t),beam);
  const p=point('foyer-slab',r,0);
  for(let t=1;t<=LAST_TICK;t++){
   const next=point('foyer-slab',r,t);
   assert.ok(next.y<=p.y&&next.z<=p.z+1e-12);
   if(r===saved)assert.deepEqual(next,p);
   p.copy(next)
  }
  const impact=fractureAt(r,LAST_TICK).lampImpact;
  if(impact!==null){
   const rest=point('lamp',r,LAST_TICK);
   for(let t=Math.ceil(impact+1.6*FPS);t<=LAST_TICK;t++)assert.deepEqual(point('lamp',r,t),rest)
  }else{
   // In the saved house the ring still swings gently in the live view.
   for(let t=1;t<=LAST_TICK;t++)assert.ok(point('lamp',r,t).distanceTo(point('lamp',r,t-1))<.001)
  }
 }
});

// Distance to the actual indexed or non-indexed triangles, in world metres.
function surface(mesh:T.Mesh,target:T.Vector3){
 const a=mesh.geometry.getAttribute('position'),index=mesh.geometry.getIndex();
 const get=(i:number,p:T.Vector3)=>p.fromBufferAttribute(a,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
 const tri=new T.Triangle(),near=new T.Vector3();
 let best=Infinity;
 for(let i=0;i<(index?.count??a.count);i+=3){
  get(i,tri.a);get(i+1,tri.b);get(i+2,tri.c);
  const d=tri.closestPointToPoint(target,near).distanceTo(target);
  best=Math.min(best,d)
 }
 return best
}

for(const q of ['low','high'] as const){
 test('Rendered hoop vertex and beam face across impact, tilt and reverse seeks · '+q,ctx=>{
  const theatre=createTheatre(q),wreck=new LampWreck(theatre.root);
  try{
   const ring=theatre.root.getObjectByName('lamp_brass_frame') as T.Mesh;
   const beam=theatre.root.getObjectByName('device_bottom_beam') as T.Mesh;
   const original=ring.geometry.getAttribute('position'),vertex=new T.Vector3();
   let index=-1,dist=Infinity;
   // Identify the same piece of metal before and after the crush.
   const local=new T.Vector3(.765,1.82,-.765*Math.sqrt(3));
   for(let i=0;i<original.count;i++){
    const d=vertex.fromBufferAttribute(original,i).distanceTo(local);
    if(d<dist){index=i;dist=d}
   }
   assert.ok(dist<1e-6);
   let lampError=0,beamError=0,frames=0;
   function check(run:Run,t:number){
    const view=viewFor(run,t);
    theatre.apply(view);
    wreck.apply(view,releaseTimes(view,run,run.at(t)).lamp);
    theatre.root.updateMatrixWorld(true);
    const v=vertex.fromBufferAttribute(ring.geometry.getAttribute('position'),index).applyMatrix4(ring.matrixWorld);
    lampError=Math.max(lampError,v.distanceTo(point('lamp',run,t)));
    const face=point('beam',run,t);
    beamError=Math.max(beamError,surface(beam,face),
     face.distanceTo(beam.localToWorld(new T.Vector3(0,.14,-.01))));
    frames++
   }
   for(const r of [lost,saved]){
    const jam=traceMoment('beam',r,'en')!.tick;
    for(const t of [0,jam-120,jam-1,jam,jam+1,1127,LAST_TICK])check(r,t)
   }
   const f=fractureAt(lost,LAST_TICK),release=Math.ceil(f.lampRelease!);
   const contact=Math.ceil(f.lampBenchContact!),stop=Math.ceil(f.lampImpact!);
   for(const t of [release-1,release,release+12,release+28,contact-1,contact,stop-1,stop,
    stop+1,stop+3,stop+5,stop+12,stop+33,stop+49,LAST_TICK]){
    check(lost,t)
   }
   check(saved,stop);check(lost,stop);check(lost,release);check(lost,LAST_TICK);
   ctx.diagnostic(JSON.stringify({frames,index,lampError,beamError}));
   assert.ok(lampError<1e-6&&beamError<1e-6)
  }finally{wreck.dispose();theatre.dispose()}
 });

 test('The same slab point meets the exposed triangles on both faces · '+q,ctx=>{
  const foyer=createAnnex('foyer',q);
  try{
   const mesh=foyer.root.getObjectByName('slab_0') as T.Mesh;
   let maximum=0,frames=0;
   function check(run:Run,t:number){
    const state=galleryAt(run,'foyer',t);
    foyer.apply({...state,time:t/FPS,door:0,day:t===LAST_TICK?1:0});
    const p=point('foyer-slab',run,t);
    maximum=Math.max(maximum,surface(mesh,p));
    const local=mesh.worldToLocal(p.clone());
    assert.ok(Math.abs(local.x-panelTrace.x)<1e-6&&Math.abs(local.z-panelTrace.z)<1e-6);
    const back=mesh.localToWorld(new T.Vector3(panelTrace.x,panelTrace.y,panelTrace.z)).y<1.61;
    assert.ok(Math.abs(local.y-panelTrace.y-(back?.127:0))<1e-6);
    frames++
   }
   const at=traceMoment('foyer-slab',lost,'en')!.tick;
   for(let t=at-18;t<=at+2;t++)check(lost,t);
   for(const t of [LAST_TICK,0,at-2,at-1,at]){
    check(saved,t);check(lost,t)
   }
   ctx.diagnostic(JSON.stringify({frames,maximum}));
   assert.ok(maximum<1e-6)
  }finally{foyer.dispose()}
 });
}

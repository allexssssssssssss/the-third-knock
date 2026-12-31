import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Vector3} from 'three';
import {beamTick,beamTravel,beamX,beamZ} from '../../src/beamTravel';
import {LAST_TICK,NIGHT,parseEquipment,type Inputs,type Run} from '../../src/contracts';
import {computeEstimate,openStageFire,simulate} from '../../src/sim';
import {COINS,viewFor} from '../../src/app/experiment';
import {createTheatre} from '../../src/theatre';

function* plans(){
 for(const work of ['accept','delay','hire'] as const)for(const care of ['inspect','neglect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const input={...NIGHT,work,care,fabric,...parseEquipment(k.toString(2).padStart(3,'0'))};
  if(computeEstimate(input).cost<=COINS)yield input
 }
}
function mechanisms(){
 const groups=new Map<number,Inputs>();
 for(const i of plans()){
  const fit=computeEstimate(i).finalFit;
  if(!groups.has(fit))groups.set(fit,i)
 }
 return groups
}

test('All funded plans invert each measured step including the last jam or contact',()=>{
 const groups=new Map<number,Float64Array>();
 let count=0,lastStep=Infinity;
 for(const input of plans()){
  const r=simulate(input),s=beamTravel(r);
  assert.ok(s);
  count++;
  const {top,stop,heights:h}=s;
  assert.ok(h instanceof Float64Array);
  assert.equal(h.length,LAST_TICK+1);
  assert.ok(top>0&&top<stop&&stop<LAST_TICK);
  assert.ok(h[top]<=10.85&&h[top-1]>10.85);
  const event=r.events.find(e=>e.kind==='jam');
  if(event)assert.equal(stop,event.tick);
  else assert.equal(r.at(stop).gapM,0);
  assert.ok(!r.at(stop-1).jammed&&r.at(stop-1).gapM>0);
  assert.ok(r.at(stop).jammed||r.at(stop).gapM===0);
  assert.equal(h[stop]>r.at(stop).gapM,r.at(stop).jammed);
  lastStep=Math.min(lastStep,h[stop-1]-h[stop]);
  for(let t=0;t<=LAST_TICK;t++){
   const f=r.at(t);
   if(t<stop)assert.ok(f.gapM>0&&!f.jammed);
   if(!f.jammed)assert.equal(h[t],f.gapM);
   if(t<top)assert.ok(h[t]>10.85);
   if(t>stop)assert.equal(h[t],h[stop]);
   if(t<top||t>stop)continue;
   assert.equal(beamTick(s,h[t]),t);
   if(t===stop)continue;
   const d=h[t]-h[t+1];
   assert.ok(d>0);
   assert.equal(beamTick(s,h[t]-.499*d),t);
   assert.equal(beamTick(s,h[t]-.501*d),t+1);
   assert.equal(beamTick(s,(h[t]+h[t+1])*.5),t)
  }
  assert.equal(beamTick(s,Number.MAX_VALUE),top);
  assert.equal(beamTick(s,-Number.MAX_VALUE),stop);
  const first=groups.get(r.estimate.finalFit);
  if(first)assert.deepEqual(h,first);
  else groups.set(r.estimate.finalFit,h)
 }
 assert.equal(count,105);
 assert.equal(groups.size,6);
 assert.ok(lastStep>.00288&&lastStep<.00289)
});

test('The six moving tracks intersect the actual flange at fixed world X and Z in both meshes',()=>{
 assert.equal(beamX,-6.14);assert.equal(beamZ,-.04);
 const runs=[...mechanisms().values()].map(input=>simulate(input));
 assert.equal(runs.length,6);
 for(const q of ['low','high'] as const){
  const theatre=createTheatre(q);
  try{
   const beam=theatre.root.getObjectByName('device_bottom_beam');
   assert.ok(beam instanceof Mesh);
   const p=beam.geometry.getAttribute('position'),a=new Vector3(),b=new Vector3();
   let left=Infinity,right=-Infinity;
   // Read both corners from the real geometry, not an assumed rotation.
   for(let i=0;i<p.count;i++){
    if(Math.abs(p.getZ(i)-beamZ)>1e-7||Math.abs(p.getY(i))>1e-7)continue;
    if(p.getX(i)<left){a.fromBufferAttribute(p,i);left=p.getX(i)}
    if(p.getX(i)>right){b.fromBufferAttribute(p,i);right=p.getX(i)}
   }
   assert.ok(left<beamX&&right>beamX);
   const l=new Vector3(),r=new Vector3();
   for(const run of runs){
    const s=beamTravel(run);assert.ok(s);
    function check(tick:number){
     theatre.apply(viewFor(run,tick));
     l.copy(a).applyMatrix4(beam!.matrixWorld);r.copy(b).applyMatrix4(beam!.matrixWorld);
     const alpha=(beamX-l.x)/(r.x-l.x);
     assert.ok(alpha>0&&alpha<1);
     l.lerp(r,alpha);
     assert.ok(Math.abs(l.y-s!.heights[tick])<1e-7);
     assert.ok(Math.abs(l.z-beamZ)<1e-7)
    }
    for(let t=s.top;t<=s.stop;t++)check(t);
    for(const t of [s.stop+1,LAST_TICK,s.top-1,s.stop-1,s.stop,0,s.stop])check(t)
   }
  }finally{theatre.dispose()}
 }
});

test('Run identity caches a locked tail. Unsupported motion and invalid queries have no inverse',()=>{
 const real=simulate(NIGHT),other=simulate({...NIGHT,work:'hire'});
 let reads=0;
 const tracked:Run={...real,at(t){reads++;return real.at(t)}};
 const a=beamTravel(tracked);assert.ok(a);
 const b=beamTravel(other);assert.ok(b);
 const before=a.heights.slice();
 assert.ok(reads<=a.stop+2);
 const initial=reads;
 for(const t of [a.stop,a.top,a.stop-1,a.stop+1,0,a.stop]){
  assert.equal(beamTick(a,a.heights[t]),Math.min(a.stop,Math.max(a.top,t)));
  assert.equal(beamTravel(other),b);
  assert.equal(beamTravel(tracked),a)
 }
 assert.equal(reads,initial);
 assert.notEqual(a.heights,b.heights);
 assert.deepEqual(a.heights,before);
 assert.equal(beamTravel(openStageFire()),null);
 // Different seed: the physical tilt exceeds the final downward step.
 assert.equal(beamTravel(simulate({...NIGHT,seed:1})),null);
 for(const y of [Infinity,-Infinity,NaN])assert.equal(beamTick(a,y),null);
 assert.equal(beamTick(null,5),null)
});

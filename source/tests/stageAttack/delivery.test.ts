import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,ShaderMaterial,Vector3,type BufferGeometry} from 'three';
import {NIGHT,SITE,FPS,selected,LAST_TICK,type Inputs} from '../../src/contracts';
import {TraceReplay} from '../../src/app/traceReplay';
import {traceMoment} from '../../src/traceMoment';
import {canStand} from '../../src/director/walkFloor';
import {createProtection} from '../../src/protection';
import {mountedRoute} from '../../src/protection/delivery';
import {createPumpJet,pumpLoad} from '../../src/finish/pumpJet';
import {StageAttack} from '../../src/finish/stageAttack';
import {postStand,lineStand} from '../../src/firePost';
import {drawSegment} from '../../src/firePost/chalk';
import {computeEstimate,getRunTelemetry,simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';

const post={...NIGHT,water:'pump'} as const;

test('Following water keeps the tick, side, playback mode and selected lens independent',()=>{
 const own=simulate(post),base=simulate(NIGHT),rest={pos:[postStand.x,1.77,postStand.z],look:[7.95,.94,-1.89],fov:69,roll:0,mask:0} as const;
 for(let i=0;i<=100;i++){
  const u=i/100;
  assert.ok(canStand('backstage',postStand.x*(1-u)+lineStand[0]*u,postStand.z*(1-u)+lineStand[2]*u))
 }
 for(const stable of [true,false]){
  const clip=new TraceReplay('post',own,base,false,'en',stable,traceMoment('post',own,'en')!);
  const t=clip.tick,initial=clip.shot(rest),key=clip.id;
  assert.ok(clip.canFollow);clip.turnToLine();
  assert.ok(clip.alongLine);assert.notEqual(clip.id,key);assert.equal(clip.playing,!stable);
  assert.deepEqual(clip.shot(rest).pos,lineStand);
  clip.pan(-.07,.04);clip.scale(-5);
  const facing=clip.shot(rest);clip.compare(true);
  assert.equal(clip.tick,t);assert.equal(clip.playing,false);
  assert.deepEqual(clip.shot(rest),facing);assert.equal(clip.run,base);
  clip.compare(false);clip.seek(600);clip.jump();assert.equal(clip.tick,drawSegment(own)!.empty);
  assert.ok(clip.alongLine);clip.turnToLine();assert.deepEqual(clip.shot(rest),initial);
 }
 for(const [id,r] of [['post',base],['beam',own]] as const){
  const clip=new TraceReplay(id,r,base,false,'en',false,traceMoment(id,r,'en')!);
  const key=clip.id;clip.turnToLine();assert.equal(clip.id,key);assert.equal(clip.canFollow,false)
 }
});

for(const q of ['high','low'] as const){
 test(q+' mounted bore, ignition and first intersection on the raked deck',()=>{
  const deck=createProtection(q),rig=deck.root.getObjectByName('water_pump_rig')!;
  const {tip,velocity,flight,toFire,normal,along}=mountedRoute(rig)!;
  const point=(t:number)=>tip.clone().addScaledVector(velocity,t).addScaledVector(new Vector3(0,1,0),-4.905*t*t);
  assert.ok(flight>toFire&&toFire>0&&flight<.70);
  assert.ok(point(toFire).distanceTo(new Vector3(...SITE.ignition))<1e-9);
  assert.ok(along.clone().transformDirection(rig.matrixWorld).distanceTo(velocity.clone().normalize())<1e-10);
  assert.ok(Math.abs(normal.dot(point(flight)))<1e-9);
  for(let i=0;i<256;i++)assert.ok(normal.dot(point(flight*i/256))>0);
  assert.ok(normal.dot(point(flight+.005))<0);
  deck.root.updateMatrixWorld(true);
  const v=new Vector3(),axis=velocity.clone().normalize(),angles=new Set<string>();
  deck.root.traverse(o=>{
   if(!(o instanceof Mesh))return;
   const pos=o.geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).sub(tip);
    if(Math.abs(v.dot(axis))<1e-6&&Math.abs(v.length()-.012)<1e-6)angles.add(v.toArray().map(n=>n.toFixed(5)).join('/'))
   }
  });
  assert.equal(angles.size,10,'ten actual lip vertices in the nozzle exit plane');
  deck.dispose()
 });

 test(q+' absent at rest, hands on the live handle, tail at shutoff, no ghost after switching runs',()=>{
  const scene=new Group(),deck=createProtection(q),actor=new StageAttack(scene,deck.root,q);
  scene.add(deck.root);
  const run=simulate(post),base=simulate(NIGHT);
  const t=drawSegment(run)!,r=getRunTelemetry(run)!.service!;
  const snap=(tick:number,use=true)=>{
   const current=use?run:base,v=viewFor(current,tick),s=getRunTelemetry(current)!.service!;
   deck.apply(v,current.input,{reserve:s.reserve[tick]!,delivery:pumpLoad(s.delivery[tick]!)});
   actor.apply(v,current,tick,s.delivery);scene.updateMatrixWorld(true);
   const find=(k:string)=>scene.getObjectByName(k);
   const w=find('stage_watch'),stream=find('stage_handline');
   const jet=find('handline_jet') as Mesh<BufferGeometry,ShaderMaterial>|undefined;
   const face=w?.getObjectByName('ff_left_face');
   return {worker:!!w?.visible,jet:!!stream?.visible,pose:face?.matrixWorld.toArray(),
     feed:jet?Array.from(jet.material.uniforms.supply.value as Float32Array):[],
     lever:find('water_pump_rocker')!.rotation.z}
  };
  assert.equal(snap(0).worker,false);assert.equal(scene.getObjectByName('stage_handline'),undefined);
  assert.equal(snap(t.full-60).worker,false);
  const hold=snap(t.full);assert.ok(hold.worker&&!hold.jet);
  const first=snap(t.full+1);assert.ok(first.worker&&first.jet&&first.feed[0]!>0);
  assert.ok(first.feed.slice(1).every(n=>n===0));
  const result=snap(479);assert.ok(result.worker&&result.jet&&result.lever!==0);
  const other=snap(479,false);assert.ok(!other.worker&&!other.jet);
  const last=snap(t.empty),tail=snap(t.empty+1);
  assert.equal(last.feed[0],Math.fround(r.delivery[t.empty]!/.054));
  assert.ok(tail.worker&&tail.jet&&tail.lever===0&&tail.feed[0]===0&&tail.feed[1]===last.feed[0]);
  assert.ok(!snap(t.empty+48).worker);
  for(const stamp of [1381,1454,1800,0]){
   const check=snap(stamp);assert.ok(!check.worker&&!check.jet)
  }
  assert.deepEqual(snap(479),result);
  actor.hide();assert.equal(scene.getObjectByName('stage_handline')!.visible,false);
  assert.equal(scene.getObjectByName('stage_watch')!.visible,false);
  assert.deepEqual(snap(479),result);
  let live=0;scene.getObjectByName('stage_handline')!.traverseVisible(()=>live++);
  assert.equal(live,3,'two live objects and their group');
  actor.dispose();assert.equal(scene.getObjectByName('stage_watch'),undefined);
  assert.equal(scene.getObjectByName('stage_handline'),undefined);deck.dispose()
 })
}

test('Pump history at release time, including the final splash, for all 47 affordable installations',()=>{
 const scene=new Group(),p=createProtection('low'),rig=p.root.getObjectByName('water_pump_rig')!;
 const jet=createPumpJet(scene,rig,'low');
 const {flight}=mountedRoute(rig)!;
 const mat=(jet.root.getObjectByName('handline_jet') as Mesh<BufferGeometry,ShaderMaterial>).material;
 const feed=mat.uniforms.supply.value as Float32Array;
 assert.ok(feed.length-1>(flight+.77)*FPS&&feed.length<48);
 let count=0,ticks=0;
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<4;k++){
  const i:Inputs={...post,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost>65)continue;
  const r=simulate(i),s=drawSegment(r)!,history=getRunTelemetry(r)!.service!.delivery,original=history.slice();
  assert.equal(viewFor(r,s.empty+48).fall.stage,0);
  for(let t=0;t<=LAST_TICK;t++){
   jet.apply(t,history);
   assert.equal(jet.root.visible,t>s.full&&t<s.empty+feed.length);
   if(!jet.root.visible)continue;
   assert.equal(mat.uniforms.phase.value,t/FPS);
   for(const lag of [0,1,7,Math.floor(flight*FPS),feed.length-1])
    assert.equal(feed[lag],Math.fround((history[t-lag]??0)/.054));
   if(t<=s.empty)ticks++
  }
  assert.deepEqual(history,original);count++
 }
 jet.dispose();p.dispose();assert.equal(count,47);assert.equal(ticks,33484-47)
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Camera,Light,SkinnedMesh,type BufferGeometry,type Material} from 'three';
import {Experiment,viewFor} from '../../src/app/experiment';
import {NIGHT,FPS,LAST_TICK,crewViews,type Viewpoint,type Inputs} from '../../src/contracts';
import {streetAt} from '../../src/director/streetTime';
import {NozzleStage} from '../../src/director/nozzleStage';

function setup(opts:Partial<Inputs>={}){
 const p=new Experiment();
 p.input={...NIGHT,...opts};
 assert.ok(p.run('smoke-first'));
 p.angle='street';
 p.seek(40);
 return p
}
test('the voluntary street montage starts on the selected view and holds before the outcome',()=>{
 for(const [i,from] of crewViews.entries()){
  const p=setup({store:'depot'});
  p.angle=from;
  p.split=.281;
  const at=p.cityCue()!,receipt=p.input,trial=p.choice;
  assert.ok(at>0&&at<LAST_TICK-264);
  assert.ok(p.watchCrew(true)&&p.followingCrew);
  assert.equal(p.rate,1);
  for(let t=0;t<264;t++){
   assert.equal(p.angle,crewViews[(i+Math.floor(t/66))%4]);
   assert.equal(p.tick,at+t);assert.equal(p.playing,true);
   p.advance(1/FPS)
  }
  assert.equal(p.tick,at+264);
  assert.ok(!p.playing&&!p.finished&&!p.followingCrew);
  assert.equal(p.input,receipt);assert.equal(p.choice,trial);assert.equal(p.split,.281);
  p.play();p.advance(60);assert.ok(p.finished&&!p.playing);
 }
});
test('scrub, hold and reduced motion take precedence over the guided cameras',()=>{
 const p=setup();
 const at=p.cityCue()!;
 assert.equal(at,setup({water:'pump'}).cityCue());
 assert.ok(p.watchCrew(true));assert.equal(p.angle,'street4');
 p.advance(69/FPS);assert.equal(p.angle,'street5');
 p.play();p.advance(2);assert.equal(p.tick,at+69);
 p.play();p.advance(65/FPS);assert.equal(p.angle,'street6');
 p.stayHere();p.advance(67/FPS);assert.equal(p.angle,'street6');
 assert.ok(p.watchCrew(true));
 p.seek(at-20);p.play();p.advance(3);
 assert.equal(p.angle,'street6');assert.ok(!p.followingCrew);
 assert.ok(p.watchCrew(false));p.advance(220/FPS);
 assert.equal(p.angle,'street6');assert.ok(!p.followingCrew);
 p.angle='court' as Viewpoint;
 assert.equal(p.watchCrew(true),false);
 p.angle='street';p.history=true;
 assert.equal(p.watchCrew(true),false);
 p.history=false;p.watchCrew(true);p.advance(200);
 assert.equal(p.tick,at+264);assert.equal(p.angle,'street7');assert.ok(!p.playing)
});

for(const q of ['high','low'] as const)test(q+' / city nozzles appear with the ladder only, leave no resources or stale poses',()=>{
 const p=setup(),at=p.cityCue()!,camera=new Camera(),rig=new NozzleStage(q);
 const take=(t:number)=>streetAt({run:p.choice,view:viewFor(p.choice,t),frame:p.choice.at(t)});
 const active=take(at+95),off=take(at-190),still=take(LAST_TICK);
 const apply=(s:typeof active)=>{
  rig.apply(s,camera);rig.root.updateMatrixWorld(true);
  const points:number[]=[];
  rig.root.traverse(o=>{if(o instanceof SkinnedMesh)for(const b of o.skeleton.bones)points.push(...b.matrixWorld.elements)});
  return points
 };
 assert.ok(!rig.root.visible);
 assert.equal(apply(off).length,0);
 assert.equal(apply({...active,build:.82}).length,0);
 assert.equal(apply({...active,attack:.32}).length,0);
 const before=apply(active);
 assert.ok(before.length>300&&rig.root.visible);
 for(const k of ['west_lance','ladder_crew','ground_crew'])assert.ok(rig.root.getObjectByName(k)?.visible);
 assert.notDeepEqual(apply(still),before);
 assert.equal(still.water,0);assert.equal(rig.root.visible,true);
 apply(off);assert.equal(rig.root.visible,false);assert.deepEqual(apply(active),before);
 const tracked=new Map<BufferGeometry|Material,number>();
 rig.root.traverse(o=>{
  assert.ok(!(o instanceof Light));
  if(o instanceof Mesh){
   for(const obj of [o.geometry,...[o.material].flat()])tracked.set(obj,0)
  }
 });
 for(const obj of tracked.keys())obj.addEventListener('dispose',()=>tracked.set(obj,tracked.get(obj)!+1));
 const size=tracked.size;
 assert.ok(size>10);
 rig.dispose();rig.dispose();apply(active);
 assert.ok(!rig.root.visible&&!rig.root.children.length);
 assert.ok([...tracked.values()].every(n=>n===1));
})

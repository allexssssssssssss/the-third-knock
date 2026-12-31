import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Raycaster,Vector3,type Mesh} from 'three';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,walkable} from '../../src/app/walk';
import {Inspection,finds} from '../../src/app/inspection';
import {createAnnex} from '../../src/annex';
import {createFoyerRubble} from '../../src/foyerRubble';
import {nearestFoyerFree} from '../../src/foyerFloor';

function foyer(){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.pair.input={...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 const trip=new Inspection(g,'finish'),w=new Walk('foyer',false,0,trip);
 g.walk=w;g.overlay='walk';trip.switch(w,'base');
 return {g,w,trip}
}

for(const quality of ['high','low'] as const)test('Neither side can cross the debris but both can see the same slab · '+quality,()=>{
 const {w,g,trip}=foyer(),f=finds.find(f=>f.id==='foyer-slab')!;
 const model=createAnnex('foyer',quality),rubble=createFoyerRubble(model.root,quality);
 model.apply({time:60,smoke:0,heat:0,soot:.8,collapse:1,glow:0,door:.56,day:1,lampPower:0});
 rubble.update(true,1,.8);model.root.updateMatrixWorld(true);
 const visible:Mesh[]=[];
 model.root.traverseVisible(o=>{if((o as Mesh).isMesh)visible.push(o as Mesh)});
 const p=trip.point(f);assert.ok(p.y<.14);
 try{
  for(const entry of ['foyer/foyer','foyer/east']){
   w.visit(entry);trip.approach(w,f);
   for(let j=0;j<840&&w.walking;j++){
    g.step(1/60);
    assert.ok(trip.permits('foyer',w.x,w.z)&&walkable('foyer',w.x,w.z))
   }
   assert.ok(!w.walking&&trip.close(w,f));
   assert.ok(entry==='foyer/east'?w.x> -6.5:w.x< -7.5);
   const from=new Vector3(...w.shot.pos),delta=new Vector3(p.x,p.y,p.z).sub(from);
   const ray=new Raycaster(from,delta.clone().normalize(),0,delta.length()+.01);
   assert.equal(ray.intersectObjects(visible,false)[0]?.object.name,'slab_0')
  }
 }finally{rubble.dispose();model.dispose()}
});

test('Time change never leaves the visitor inside a slab or in an isolated pocket',()=>{
 const {g,w,trip}=foyer(),end=g.pair.result;
 for(const [x,z] of [[-6.5,0],[-4,.4],[-1.5,1.67],[-1,1.67],[-4,1.7],[.67,0],[1,0],[13.74,.44],[-13.74,.44]]){
  trip.switch(w,'before');assert.ok(walkable('foyer',x,z));
  w.relocate(x,z);trip.switch(w,'base');
  assert.equal(trip.layer,'base');
  assert.deepEqual({x:w.x,z:w.z},nearestFoyerFree(trip.run,x,z));
  assert.ok(walkable('foyer',w.x,w.z)&&trip.permits('foyer',w.x,w.z));
  const xy=[w.x,w.z];
  trip.switch(w,'after');assert.deepEqual([w.x,w.z],xy);
  assert.equal(g.pair.tick,LAST_TICK);assert.equal(g.pair.result,end)
 }
});

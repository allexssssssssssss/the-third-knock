import assert from 'node:assert/strict';
import test from 'node:test';
import {Raycaster,Vector3} from 'three';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {BLOWS,StoryClock,screenTime} from '../../src/director/score';
import {batonFootAt,blowHeight} from '../../src/strike/rail';

test('one sampled contact per sound at arbitrary refresh phase in both edits',()=>{
 for(const quick of [false,true])for(const hz of [12,24,30,60,90,120])for(const offset of [.06,.38,.87]){
  const seen:number[]=[],played:string[]=[];
  const c=new StoryClock({cinema:true,quick,premiere:quick,replay:false},id=>{
   if(['wood','opera','relic'].includes(id)){played.push(id);assert.ok(BLOWS.some(t=>t===c.t))}
  });
  let steps=0;
  while(c.t<155&&++steps<40000){
   if(c.hold)c.act('portal');
   c.advance((steps===1?offset:1)/hz);
   if(BLOWS.some(t=>c.t===t))seen.push(c.t);
  }
  assert.deepEqual(seen,[...BLOWS]);assert.deepEqual(played,['wood','opera','relic']);
 }
 const c=new StoryClock({cinema:true,quick:false,replay:true});
 c.advance(93);
 c.seek(BLOWS[0]-.012);c.pause=false;c.advance(.04);
 assert.equal(c.t,BLOWS[0]);c.advance(.04);
 assert.ok(Math.abs(c.t-(BLOWS[0]+.068))<1e-8);
 c.seek(BLOWS[1]-.009);c.pause=false;c.advance(.06);c.pause=true;
 c.seek(21.5);c.pause=false;c.advance(.04);
 assert.ok(Math.abs(screenTime(c.t)-screenTime(21.5)-.04)<1e-8)
});
test('brass, visual shaft and particle exclusion move together and leave the final push-in clear',()=>{
 for(const q of ['high','low'] as const){
  const cast=new Cast(q),lens=new Lens(),tip=new Vector3(),look=new Vector3();
  const foot=cast.group.getObjectByName('contact_baton_foot')!;
  const obj={x:0,y:0,z:0,radius:0};
  try{
   for(const [i,t] of BLOWS.entries()){
    const speedIn=blowHeight(-1e-5,i),speedOut=blowHeight(1e-5,i);
    assert.ok(speedOut>0&&speedOut<speedIn);
    for(let j=-50;j<=108;j+=2){
     const dt=j/60,now=t+dt;
     lens.set(storyCamera(now),1280,720);cast.apply(lens.camera,now,'past');
     cast.group.updateMatrixWorld(true);foot.getWorldPosition(tip);batonFootAt(dt,obj,i as 0|1|2);
     assert.ok(look.set(obj.x,obj.y,obj.z).distanceTo(tip)<.00001);
     if(i===2&&dt>.99)assert.ok(Math.hypot(lens.camera.position.x-tip.x,lens.camera.position.z-tip.z)>.23)
    }
   }
   for(let i=0;i<75;i++){
    const t=156.14+i*.006;
    lens.set(storyCamera(t),1280,720);cast.apply(lens.camera,t,'past');cast.group.updateMatrixWorld(true);
    const ray=new Raycaster(lens.camera.position,lens.camera.getWorldDirection(look));
    cast.group.traverseVisible(o=>{if(o.name.startsWith('baton_'))assert.equal(ray.intersectObject(o,false).length,0)});
   }
  }finally{cast.dispose()}
 }
});

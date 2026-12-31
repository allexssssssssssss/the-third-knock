import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,walkable} from '../../src/app/walk';
import {Inspection,availableInspection,finds,benchStand,benchSight} from '../../src/app/inspection';
import {benchLens} from '../../src/traceCloseup';
import {Lens} from '../../src/director/camera';
import {walkTarget} from '../../src/walkTarget';

function open(cost:number){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.pair.input=cost===10?{...NIGHT}:{...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 assert.equal(g.pair.choice.estimate.cost,cost);
 assert.equal(availableInspection(g),'finish');
 const trip=new Inspection(g,'finish'),w=new Walk('house',false,0,trip);
 g.walk=w;g.overlay='walk';
 return {g,w,trip}
}
const pos=(p:{x:number,z:number})=>[p.x,p.z];

const move=(w:Walk,t=12)=>{for(let i=0;i<60*t;i++)w.advance(1/60)};
const bench=finds.find(f=>f.id==='bench')!;
function arrive(cost:number,steady=false,before=false){
 const {w,g,trip:t}=open(cost);
 assert.ok(w.visit('backstage/stage'));
 if(before)t.switch(w,'before',steady);
 t.approach(w,bench,steady);move(w);
 assert.equal(t.examine(w,'bench',steady),!before);move(w,2);
 assert.equal(t.reading,bench);assert.ok(!t.atTools(w));
 return {w,g,t}
}

test('A measured path from the vice to the tools leads to one fixed comparison, never a second find',()=>{
 for(const cost of [10,62])for(const before of [false,true])for(const steady of [false,true]){
  const {w,g,t}=arrive(cost,steady,before);
  const old=pos(w),route=walkTarget(w,benchStand.x,benchStand.z);
  assert.ok(route.kind==='clear'&&route.length>3.7&&route.length<4.2);
  t.toggleDetail(w,steady);
  assert.deepEqual(pos(w),old);assert.ok(w.walking);
  let length=0;
  for(let i=0;i<240;i++){
   const x=w.x,z=w.z;w.advance(1/60);
   if(w.walking)assert.equal(t.reading,null);
   assert.ok(walkable(w.room,w.x,w.z)&&t.permits(w.room,w.x,w.z));
   const d=Math.hypot(w.x-x,w.z-z);assert.ok(d<=1.94/60+.000001);length+=d
  }
  assert.ok(Math.abs(route.length-length)<.04);
  assert.deepEqual(pos(w),pos(benchStand));assert.ok(t.atTools(w));
  assert.equal(t.reading,bench);assert.equal(t.magnified,false);
  t.toggleDetail(w,steady);assert.equal(t.focus,Number(steady));
  move(w,2);assert.equal(t.focus,1);const placed=w.shot;
  const tick=g.pair.tick;
  for(const time of ['after','before','after','base','before','after']){
   t.switch(w,time,steady);move(w,1);
   assert.equal(t.layer,time);assert.equal(t.focus,1);assert.equal(t.reading,bench);
   assert.deepEqual(w.shot,placed);assert.equal(t.found.size,before?0:1);
   assert.ok(!t.shifted);assert.equal(g.pair.tick,tick)
  }
  t.rewind(w,'en',steady);assert.ok(t.replay);t.toggleDetail(w,steady);
  move(w,1);t.returnToTrace();assert.equal(t.magnified,true);assert.deepEqual(w.shot,placed);
  t.toggleDetail(w,steady);move(w,1);assert.equal(t.focus,0);
  assert.deepEqual(pos(w),pos(benchStand));
  t.toggleDetail(w,steady);move(w,2);w.look(.01,.01);
  assert.equal(t.focus,0);assert.equal(t.magnified,false);
  t.examine(w,'bench',steady);assert.equal(t.reading,null)
 }
});

test('Stop, time change, turn and exit cannot place a level remotely',()=>{
 for(const method of ['stop','time','turn','exit']){
  const {w,t}=arrive(10);t.toggleDetail(w,false);move(w,.37);assert.ok(w.walking);
  if(method==='stop')t.examine(w,undefined);
  if(method==='time')t.switch(w,'before');
  if(method==='turn')w.look(.1,0);
  if(method==='exit')w.visit('house/front');
  const at=pos(w);move(w,4);
  assert.deepEqual(pos(w),at);assert.ok(!t.atTools(w));assert.ok(!w.walking);
  assert.equal(t.focus,0);assert.equal(t.reading,null);assert.ok(!t.magnified)
 }
});

test('Level optics have one target across portrait and landscape, preserve the eye and reverse with focus',()=>{
 const {w,t}=arrive(10);t.toggleDetail(w,true);move(w);
 const lens=new Lens(),eye=w.shot.pos;
 for(const [width,height] of [[1280,720],[320,568],[390,844],[568,320]]){
  const shot=w.shot,aspect=width/height;
  assert.equal(benchLens(shot,0,aspect,height),shot);
  let last=92;
  for(let j=0;j<=32;j++){
   const s=benchLens(shot,j/32,aspect,height);
   lens.set(s,width,height);
   assert.ok(lens.camera.fov<=last+1e-8);last=lens.camera.fov;
   assert.deepEqual(s.pos,eye);assert.deepEqual(s.look,shot.look)
  }
  const p=lens.project([benchSight.x,benchSight.y,benchSight.z]);
  assert.ok(p.on&&Math.abs(p.x-.5)<1e-6&&p.y>.29&&p.y<.415)
 }
})

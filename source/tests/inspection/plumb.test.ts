import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {NIGHT,LAST_TICK,selected,type Inputs} from '../../src/contracts';
import {simulate,computeEstimate} from '../../src/sim';
import {Game} from '../../src/app/session';
import {Walk} from '../../src/app/walk';
import {markTrace} from '../../src/app/markedTrace';
import {Inspection,finds} from '../../src/app/inspection';
import {plumbStand,plumbToe,plumbAim,headroom,Plumb,tapeAvailable,plumbLens} from '../../src/app/plumb';
import {fractionDown} from '../../src/ui/plumb';

const base=simulate(NIGHT),own=simulate({...NIGHT,work:'hire'}),beam=finds.find(f=>f.id==='beam')!;
function setup(input:Partial<Inputs>={work:'hire'}){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.unlocked=true;g.pair.input={...NIGHT,...input};assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 const t=new Inspection(g,'finish'),w=new Walk('house',false,0,t);
 g.walk=w;g.overlay='walk';
 assert.ok(w.visit('backstage/curtain'));assert.ok(t.examine(w,'beam',true));
 return {g,t,w}
}
function move(w:Walk,t:Inspection,steady=false){
 t.toggleDetail(w,steady);
 for(let i=0;i<80&&w.walking;i++)w.advance(.05);
 assert.ok(t.plumb);assert.equal(w.walking,false);
 return t.plumb
}

test('At the visible station, allow for the stage rake and a canted shoe inside the wall',()=>{
 assert.ok(Math.abs(headroom(base)-5.590870)<.00001);
 assert.ok(Math.abs(headroom(own)-1.537918)<.00001);
 assert.ok(headroom(own)>own.at(LAST_TICK).gapM);
 const upright=simulate({...NIGHT,work:'hire',care:'repair'});
 assert.equal(upright.at(LAST_TICK).gapM,0);assert.equal(headroom(upright),0)
});

test('All six final heights and all funded designs use exactly one visit without editing the model',()=>{
 let count=0;const mm=new Set<number>();
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost>65)continue;
  const {w,t,g}=setup(i);
  count++;assert.ok(t.canMeasure&&tapeAvailable(t.run));
  const note=t.note(beam,'en'),p=move(w,t,!!(k&1)),abc=g.pair.choice;
  assert.ok(Math.hypot(w.x-plumbStand.x,w.z-plumbStand.z)<.001);
  assert.ok(t.close(w,beam));assert.equal(t.found.size,1);
  mm.add(Math.round(100*p.height));
  if(!p.done){p.drop();w.advance(2)}assert.ok(p.done);
  assert.equal(p.length,headroom(abc));
  assert.equal(markTrace(g),null);
  const eye=[w.x,w.z];t.switch(w,'base');assert.deepEqual([w.x,w.z],eye);
  assert.equal(p.length,0);assert.ok(p.otherDone);
  p.drop(true);assert.equal(p.length,headroom(base));t.switch(w,'after');
  assert.equal(p.length,headroom(abc));assert.ok(p.done&&p.otherDone);
  t.putAway(w,true);assert.equal(t.plumb,null);assert.equal(t.reading,beam);
  assert.equal(t.note(beam,'en'),note);assert.equal(t.found.size,1);
  assert.equal(g.pair.tick,LAST_TICK);assert.equal(abc,g.pair.choice);
  assert.equal(g.pair.estimate.cost,abc.estimate.cost)
 }
 assert.equal(count,105);assert.equal(mm.size,6)
});

test('Free fall, release from half length, a hand change and cancelling a drag have separate states',()=>{
 const p=new Plumb(own,base,false,true);
 p.pull(.43);p.pull(NaN);assert.equal(p.length,.43);
 p.switch(true);assert.equal(p.held,false);assert.equal(p.length,0);
 p.switch(false);assert.equal(p.length,0);
 p.drop();
 for(let i=0;i<20;i++)p.advance(.01);
 assert.ok(Math.abs(p.length-.1962)<1e-8);
 p.advance(-5);p.advance(Infinity);p.advance(2);assert.ok(p.done);
 p.switch(true);p.pull(2);p.drop();p.advance(.2);assert.ok(Math.abs(p.length-2.1962)<1e-8);
 p.switch(false);assert.ok(p.done);assert.equal(p.advance(1.3),false);
 p.switch(true);assert.ok(p.moving);p.advance(1.3);assert.ok(p.done&&p.otherDone)
});

test('Stopping the approach, leaving the room, or taking control releases the instrument',()=>{
 for(const method of ['stop','walk','pan','zoom','room','exit','R']){
  const {w,t}=setup();
  if(method==='stop'){
   t.toggleDetail(w,false);w.advance(.1);w.stop();
   for(let i=0;i<80;i++)w.advance(.05);
   assert.equal(t.plumb,null);continue
  }
  const p=move(w,t);
  assert.equal(t.reading,beam);
  t.rewind(w,'en');assert.equal(t.replay,null);
  if(method==='room')w.visit('box/rail');
  if(method==='walk'){w.key('KeyD',true);w.advance(.1)}
  if(method==='pan')w.look(.01,.02);
  if(method==='zoom')w.zoom(-1);
  if(method==='R'){t.switch(w,'before',true);assert.equal(t.layer,'after')}
  if(method==='exit'){p.drop(true);t.examine(w,undefined,true)}
  assert.equal(t.plumb,null);assert.equal(t.found.size,1)
 }
});

test('A single fixed camera resolves both ends and perspective over the whole sliding range',()=>{
 const v=new Vector3(),p=new Plumb(own,base,false,true);
 for(const [width,height] of [[320,568],[390,844],[568,320],[800,600],[1280,720],[1920,1080]]){
  const shot={pos:[-1.35,1.765,-3.48] as const,look:[0,0,0] as const,fov:69,roll:0,mask:0};
  plumbLens(shot,height,width,p.maxHeight);
  const c=new PerspectiveCamera(shot.fov,width/height,.028,85);
  c.position.set(...shot.pos);c.lookAt(plumbAim.x,plumbAim.y,plumbAim.z);
  const centre=(shot as {viewCentre?:[number,number]}).viewCentre!;
  c.setViewOffset(width,height,(.5-centre[0])*width,(.5-centre[1])*height,width,height);
  c.updateProjectionMatrix();c.updateMatrixWorld(true);
  for(const length of [p.heights.after,p.heights.base]){
   const at=(d:number)=>v.set(plumbToe.x,plumbToe.y+length-d,plumbToe.z);
   const screen=(d:number)=>(1-at(d).project(c).y)*height*.5;
   const depth=(d:number)=>-at(d).applyMatrix4(c.matrixWorldInverse).z;
   const a={head:screen(0),floor:screen(length),upperDepth:depth(0),lowerDepth:depth(length)};
   assert.ok(a.head>44&&a.floor<height-59);
   for(let i=0;i<=100;i++)assert.ok(Math.abs(fractionDown(a,screen(i*length/100))-i/100)<1e-8)
  }
 }
});

test('Closing the gap does not disclose the unseen layer or record an unconfirmed drag',()=>{
 const {w,t}=setup({work:'hire',care:'repair'});
 t.switch(w,'base',true);
 const p=move(w,t,true);
 assert.equal(p.done,false);assert.equal(p.otherDone,false);
 p.pull(9);assert.ok(p.held);t.examine(w,undefined,true);assert.equal(t.plumb,p);
 p.cancel();assert.equal(p.length,0);
 p.drop(true);assert.ok(p.done&&!p.otherDone);
 assert.ok(Math.abs(p.minimum-5.5705)<.01&&p.minimum<p.height);
 t.switch(w,'after',true);assert.ok(p.done&&p.otherDone);
 assert.equal(p.minimum,0);assert.equal(p.height,0)
});

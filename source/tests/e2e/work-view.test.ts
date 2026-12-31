import test from 'node:test';
import assert from 'node:assert/strict';
import {FPS,LAST_TICK,NIGHT,parseEquipment,type Protection} from '../../src/contracts';
import {Experiment} from '../../src/app/experiment';
import {inspectWork,leavePrediction,inspectPrediction,witnessed,workAt,sightingLens} from '../../src/app/sighting';
import {workReading} from '../../src/ui/finding';
import {Lens} from '../../src/director/camera';
import {getRunTelemetry} from '../../src/sim';

test('only a single signed work gets the cut from the balcony, after the prediction',()=>{
 const p=new Experiment(),lens=new Lens(),allowed:number[]=[];
 let n=0;
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  p.input={...NIGHT,work,care,fabric,...parseEquipment(k.toString(2).padStart(3,'0'))};
  if(!p.canPay)continue;
  n++;assert.ok(p.run('mark-first'));
  const a=p.base,b=p.choice,at=Math.min(b.markTick??Infinity,b.smokeTick??Infinity);
  const t=at+4*FPS;
  p.seek(t-1);assert.equal(workAt(p),null);assert.ok(witnessed(p));
  p.seek(t);
  const spot=workAt(p);
  if(!spot){assert.equal(inspectWork(p,lens),false);continue}
  allowed.push(b.estimate.cost);
  assert.equal(b.input[spot],spot==='attic'?'partition':spot==='store'?'depot':'pump');
  p.history=true;assert.equal(inspectWork(p,lens),false);p.history=false;
  p.angle='guide';assert.equal(workAt(p),null);p.angle='house';
  p.input={...NIGHT};assert.equal(workAt(p),spot);
  lens.yaw=.16;lens.pitch=.13;lens.zoom=1.28;p.split=.27;p.play();
  assert.ok(inspectWork(p,lens));
  assert.equal(p.playing,false);assert.equal(p.angle,spot);assert.equal(p.tick,t);
  assert.equal(p.split,.5);assert.ok(p.sighting?.work);
  lens.set(sightingLens(p.sighting),1280,720);
  assert.ok(lens.camera.matrixWorld.elements.every(Number.isFinite));
  assert.equal(inspectPrediction(p,lens,null),false);assert.equal(inspectWork(p,lens),false);
  p.seek(0,true);p.split=.86;lens.pitch=-.1;
  assert.equal(workAt(p),spot);assert.equal(witnessed(p),null);
  assert.equal(leavePrediction(p,lens)?.tick,t);
  assert.equal(p.tick,t);assert.equal(p.angle,'house');assert.equal(p.split,.27);
  assert.deepEqual([lens.yaw,lens.pitch,lens.zoom],[.16,.13,1.28]);
  assert.equal(p.base,a);assert.equal(p.choice,b);assert.equal(p.playing,false);
  p.seek(LAST_TICK);assert.equal(workAt(p),null);
  assert.ok(inspectPrediction(p,lens,170));assert.equal(workAt(p),null);
  assert.equal(leavePrediction(p,lens)?.resultScroll,170)
 }
 assert.equal(n,105);assert.deepEqual(allowed.sort((a,b)=>a-b),[18,22,25])
});

function trial(spot:Protection){
 const p=new Experiment();
 p.input={...NIGHT,...(spot==='attic'?{attic:'partition'}:spot==='store'?{store:'depot'}:{water:'pump'})};
 assert.ok(p.run('smoke-first'));
 return (t:number)=>{p.seek(t);return workReading(p,spot)}
}

test('the caption reads what has happened at this tick and goes back with the clock',()=>{
 const store=trial('store'),water=trial('water'),loft=trial('attic');
 assert.match(store(600),/65%.*24%/);
 assert.match(store(905),/100%.*&lt;50%/);
 assert.match(store(1100),/100%.*4%/);
 assert.doesNotMatch(store(1481),/lost/);assert.match(store(1482),/lost/);
 assert.match(store(1100),/100%.*4%/);
 assert.match(water(600),/99%.*59%/);
 assert.match(water(1450),/Tank empty.*49%.*78%/);
 assert.match(loft(851),/58%.*49%/);assert.match(loft(1561),/Roof support/);
 assert.doesNotMatch(loft(1560),/Roof support/);
 assert.match(loft(1700),/Yours holds/)
});

test('two works and an unchanged receipt never attribute the result to one purchase',()=>{
 const p=new Experiment();
 for(const input of [{...NIGHT},{...NIGHT,water:'pump',store:'depot'}] as const){
  p.input=input;assert.ok(p.run('smoke-first'));p.seek(1100);
  assert.ok(getRunTelemetry(p.choice));assert.equal(workAt(p),null)
 }
});

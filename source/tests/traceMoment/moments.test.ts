import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,FPS,LAST_TICK,NIGHT,SITE,type Inputs,type Run,type Zone} from '../../src/contracts';
import {BOX_SMOKE_THRESHOLD,getRunTelemetry,openStageFire,simulate} from '../../src/sim';
import {fractureAt,LAMP_BENCH_Y} from '../../src/kinetics/fracture';
import {PASSAGE_COUNT,samplePassage} from '../../src/passageair';
import {passageAt} from '../../src/app/passageReading';
import {galleryAt,type Gallery} from '../../src/sim/galleries';
import {roomFirePower,SMOKE_READING,VISIBLE_TONGUE} from '../../src/sim/gallerySignal';
import {STACK_ARRIVAL_THRESHOLD,stackAt} from '../../src/stackflow';
import {traces as main} from '../../src/afterTrace';
import {traces as annex} from '../../src/annexTrace';
import {traceMoment} from '../../src/traceMoment';

const inputs:Inputs[]=[NIGHT,{...NIGHT,work:'hire'},
 {...NIGHT,work:'hire',care:'repair'},{...NIGHT,work:'hire',fabric:'treated'}];
const ids=[...main,...annex].map(t=>t.id);
const rooms=[['foyer-slab','foyer'],['dance-mirror','dance'],['vestibule-lintel','vestibule']] as const;

function first(test:(tick:number)=>boolean):number|null {
 for(let i=0;i<=LAST_TICK;i++)if(test(i))return i;
 return null
}
function peak(read:(tick:number)=>number,min=0):number|null {
 let best:number|null=null;
 for(let i=0;i<=LAST_TICK;i++){
  const v=read(i);
  if(v>min){best=i;min=v}
 }
 return best
}

function moment(run:Run,id:string){
 const cue=traceMoment(id,run,'en');
 assert.ok(cue,id);
 return cue
}

test('All twelve fire traces on four Night trials have stable bilingual, in-range windows',()=>{
 const runs=inputs.map(simulate);
 assert.deepEqual(runs.map(r=>r.estimate.cost),[10,40,58,62]);
 // Interleave rooms, languages and runs, including two distinct jammed gates.
 const records=runs.map((r,j)=>(j%2?ids.slice().reverse():ids).map(id=>{
  if(id==='library-volume'){
   assert.equal(traceMoment(id,r,'ru'),null);
   assert.equal(traceMoment(id,r,'en'),null);
   return null
  }
  const en=moment(r,id),ru=traceMoment(id,r,'ru');
  assert.ok(ru,id);
  const {tick,start,end}=en;
  assert.ok([tick,start,end].every(Number.isInteger),id);
  assert.ok(0<=start&&start<tick&&tick<end&&end<=LAST_TICK,id);
  assert.ok(end-start>=5*FPS&&end-start<=10*FPS,id);
  assert.deepEqual([ru.start,ru.tick,ru.end],[start,tick,end],id);
  assert.match(ru.title,/[А-Яа-яЁё]/);
  assert.match(en.title,/^[A-Za-z]/);
  for(const cue of [ru,en]){
   assert.ok(cue.title.trim().split(/\s+/).length<=5,id);
   assert.ok(Object.isFrozen(cue),id)
  }
  return {r,id,ru,en}
 }));
 for(const entry of records.flat().reverse()){
  if(!entry)continue;
  const {r,id,ru,en}=entry;
  assert.equal(traceMoment(id,r,'ru'),ru);
  assert.equal(traceMoment(id,r,'en'),en)
 }
});

function checkZone(run:Run,id:string,zone:Zone){
 const cue=moment(run,id);
 const lost=first(t=>run.at(t).zones[zone].damage==='lost');
 if(lost!==null){
  assert.match(cue.title,/collapse/);
  assert.equal(cue.tick,lost);
  assert.equal(fractureAt(run,cue.tick).fall[zone],0);
  assert.ok(fractureAt(run,cue.end).fall[zone]>.9);
 }else{
  assert.match(cue.title,/heat/);
  assert.equal(cue.tick,peak(t=>run.at(t).zones[zone].heat))
 }
}

function checkRoom(run:Run,id:string,room:Gallery){
 const cue=moment(run,id);
 const sample=(t:number)=>galleryAt(run,room,t);
 if(room!=='vestibule'){
  const threshold=room==='dance'?.29:.59;
  const crossed=first(t=>sample(t).collapse>=threshold);
  if(crossed!==null){
   assert.equal(cue.tick,crossed);
   assert.match(cue.title,room==='dance'?/silvering/:/parquet/);
   assert.equal(sample(cue.start).collapse,0);
   return
  }
 }
 const brightest=peak(t=>{const s=sample(t);return roomFirePower(s.glow,s.collapse)},VISIBLE_TONGUE);
 assert.equal(cue.tick,brightest??first(t=>sample(t).smoke>=SMOKE_READING));
 assert.match(cue.title,brightest!==null?/flames/i:/smoke/i)
}

for(const input of inputs){
 test('Cross-check actual frames and channels · '+[input.work,input.care,input.fabric].join('/'),()=>{
  const run=simulate(input),telemetry=getRunTelemetry(run)!;
  const cue=moment(run,'lamp');
  const contact=first(t=>{
   const drop=fractureAt(run,t).fall.lamp;
   return SITE.lampBottom-drop*(SITE.lampBottom-SITE.lampStopBottom)<=LAMP_BENCH_Y
  });
  if(contact!==null){
   assert.match(cue.title,/benches/);
   assert.equal(cue.tick,contact);
   assert.equal(fractureAt(run,cue.start).fall.lamp,0);
   assert.ok(fractureAt(run,cue.tick).fall.lamp<1);
   assert.equal(fractureAt(run,cue.end).fall.lamp,1)
  }else checkZone(run,'lamp','roof');
  checkZone(run,'rail','hall');
  checkZone(run,'bench','stage');

  const gate=moment(run,'beam'),end=run.at(LAST_TICK);
  assert.equal(gate.tick,first(t=>run.at(t).jammed||run.at(t).gapM===0));
  assert.match(gate.title,end.jammed?/jams/:/floor/);
  assert.ok(run.at(gate.tick-1).gapM>end.gapM);
  assert.equal(run.at(gate.tick).gapM,end.gapM);
  if(!end.jammed)assert.ok(gate.tick>run.markTick!);

  assert.equal(moment(run,'notch').tick,first(t=>telemetry.box[t]>=BOX_SMOKE_THRESHOLD));
  const field=new Float32Array(4*PASSAGE_COUNT);
  const z=main.find(t=>t.id==='soot')!.z;
  assert.equal(moment(run,'soot').tick,peak(t=>{
   samplePassage(run,t,field);
   return passageAt(field,z,0)
  }));
  const y=annex.find(t=>t.id==='staircase-sconce')!.y;
  assert.equal(moment(run,'staircase-sconce').tick,
   first(t=>stackAt(run,t,y).smoke>=STACK_ARRIVAL_THRESHOLD));
  for(const [id,room] of rooms)checkRoom(run,id,room)
 })
}

test('No invented cue when a reading is absent or the beam stayed raised',()=>{
 const quiet=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
 assert.equal(quiet.smokeTick,null);
 assert.equal(traceMoment('notch',quiet,'ru'),null);
 assert.equal(traceMoment('unknown',quiet,'en'),null);
 assert.equal(traceMoment('beam',openStageFire(),'en'),null);
 const legacy=simulate(BASELINE);
 for(const {id} of annex){
  assert.equal(traceMoment(id,legacy,'en'),null);
  assert.equal(traceMoment(id,{...quiet},'ru'),null)
 }
 assert.equal(traceMoment('soot',{...quiet},'en'),null)
});

test('Do not clamp future suspension failure or impact to the final frame',()=>{
 const run=simulate(NIGHT);
 const late=(tick:number):Run=>({...run,events:run.events.map(e=>
  e.kind==='lost'&&e.zone==='roof'?{...e,tick}:e)});
 const partial=late(LAST_TICK-FPS);
 const f=fractureAt(partial,LAST_TICK),release=moment(partial,'lamp');
 assert.ok(f.lampRelease!<LAST_TICK&&f.lampBenchContact!>LAST_TICK);
 assert.match(release.title,/suspension/);
 assert.equal(release.tick,Math.ceil(f.lampRelease!));
 assert.equal(release.end,LAST_TICK);
 assert.ok(release.end-release.start>=5*FPS);
 const last=moment(late(LAST_TICK-1),'lamp');
 assert.match(last.title,/Roof collapse/);
 assert.equal(last.tick,LAST_TICK-1)
});

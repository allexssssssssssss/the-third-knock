import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Group,InstancedMesh,Matrix4} from 'three';
import {EMPTY_VIEW,NIGHT,LAST_TICK} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {benchReading} from '../../src/finish/benchLight';
import {Parterre,benchPose,benchCells} from '../../src/finish/parterre';
import {seats} from '../../src/finish/survey';
import {viewFor} from '../../src/app/experiment';
import {historyView,fallTime} from '../../src/director/score';
import {flowAt,chronicleSource} from '../../src/director/transport';
import {sampleBenchHeat} from '../../src/benchheat';

const fresh=()=>new Float32Array(4*seats.length);
function history(t:number){
 const v=historyView(t);
 return benchReading(fresh(),v,flowAt(v))
}

test('Prisms and the lamp play over the very same frozen, then reversing, fire field',()=>{
 const forward=fallTime(3.8);
 assert.deepEqual(history(3.8),history(forward));
 const peak=history(2.8)!;
 assert.ok(peak.some((s,k)=>k%4===0&&s>.2));
 assert.deepEqual(history(155),history(141));
 assert.deepEqual(history(2.8),peak);
 assert.ok(history(4.729)!.every(s=>s<.0001));
 for(const t of [4.73,5.6,22.53,39,69.53,107])assert.equal(history(t),undefined);
 const dawn=history(146)!;
 assert.ok(dawn.some(s=>s>.5));
 const cooled=sampleBenchHeat(chronicleSource(),LAST_TICK,fresh());
 for(let i=0;i<cooled.length;i++)assert.equal(dawn[i],i%4===2?cooled[i]:0)
});

test('Local char survives a plate, fire and warming do not. Preparation cannot change a choice',()=>{
 const a=simulate(NIGHT),b=simulate({...NIGHT,store:'depot'}),out=fresh();
 for(const run of [a,b,a]){
  const t=1482,v=viewFor(run,t),frame=run.at(t),heat=sampleBenchHeat(run,t,fresh());
  const live=flowAt(v,run,frame);
  assert.deepEqual(benchReading(out,v,live,run,frame),heat);
  if(run===a)assert.ok(out[331*4+2]>.5);else assert.equal(out[331*4+2],0);
  const plate=flowAt(v,run,frame,true);
  assert.equal(plate,undefined);
  assert.equal(benchReading(out,v,plate,run,frame),out);
  for(let i=0;i<out.length;i++)assert.equal(out[i],i%4===2?heat[i]:0);
  assert.deepEqual(benchReading(out,v,live,run,frame),heat)
 }
});

for(const q of ['low','high'] as const)test('The exact surveyed sections carry their own heat independently of pose '+q,()=>{
 const scene=new Group(),wood=new Matrix4(),pad=new Matrix4();
 for(const name of ['stalls_seat_frames','stalls_seat_cushions','broken_seats']){
  const g=new Group();g.name=name;scene.add(g)
 }
 const set=new Parterre(scene,q),out=fresh();
 try{
  const v={...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,lamp:.988,hall:.47}};
  for(const z of [1,0,1,-1]){
   for(let j=0;j<out.length;j++)out[j]=(z+2)*.023+j/2900;
   const sample=z<0?undefined:out;
   set.apply(v,sample);
   let count=0;
   for(const split of [true,false]){
    const label=split?'numbered_stalls':'continuous_benches';
    const timber=set.root.getObjectByName(label+'_joinery') as InstancedMesh;
    const wool=set.root.getObjectByName(label+'_upholstery') as InstancedMesh;
    const live=timber.geometry.getAttribute('benchLive');
    assert.equal(wool.geometry.getAttribute('benchLive'),live);
    const cells=benchCells(split);
    assert.equal(live.count,cells.length);
    for(let i=0;i<cells.length;i++){
     const c=cells[i];count++;
     for(let k=0;k<4;k++)assert.equal(live.array[4*i+k],sample?sample[4*c.id+k]:0);
     benchPose(c,v.fall.lamp,v.fall.hall,wood,pad);
     for(let k=0;k<16;k++){
      assert.equal(timber.instanceMatrix.array[16*i+k],Math.fround(wood.elements[k]));
      assert.equal(wool.instanceMatrix.array[16*i+k],Math.fround(pad.elements[k]))
     }
    }
   }
   assert.equal(count,seats.length)
  }
 }finally{set.dispose()}
});

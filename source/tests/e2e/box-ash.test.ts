import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,MeshStandardMaterial,ShaderLib,Vector3,type WebGLRenderer} from 'three';
import {LAST_TICK,NIGHT,type Run,type View,type Quality} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {sampleTierHeat} from '../../src/tierheat';
import {viewFor,daylight} from '../../src/app/experiment';
import {Fire} from '../../src/director/fire';
import {Cinders} from '../../src/director/cinders';
import {atmosphere} from '../../src/director/air';
import {reading,expose} from '../../src/director/thermal';
import {chronicleSource,flowAt} from '../../src/director/transport';
import {historyView} from '../../src/director/score';

const night=simulate(NIGHT),hire=simulate({...NIGHT,work:'hire'});
const saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
const depot=simulate({...NIGHT,store:'depot'});
const eye=new Vector3(0,5,12);

function rig(quality:Quality){
 const root=new Group(),wood=new MeshStandardMaterial(),rim=new MeshStandardMaterial();
 wood.name='mat_dark_wood';rim.name='mat_device_breach_rim';
 const rail=new Mesh(undefined,wood);
 root.add(rail,new Mesh(rail.geometry,rim));
 const fire=new Fire(quality),fronts=fire.fronts,cinders=new Cinders(root,fronts);
 const shader={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader,
  uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
 wood.onBeforeCompile(shader,{} as WebGLRenderer);
 const u=shader.uniforms;
 assert.equal(u.houseTiers,fronts.uniform);
 assert.equal(u.houseScale,fronts.scale);
 assert.match(shader.fragmentShader,/float ash=frontGlow\.w\*rail/);
 function show(view:View,run?:Run,tick=0,plate=false){
  const frame=run?.at(tick),flow=flowAt(view,run,frame,plate);
  const a=atmosphere(view,frame),q=flow&&reading(flow);
  if(flow&&q)expose(a,flow,q);
  if(plate)a.fire=0;
  fire.apply(a,eye,q,flow,view.fall.hall);
  fronts.retainAsh(view,flow,run,frame,plate);
  cinders.apply(a.t,q);
  assert.equal(u.houseTiers.value.image.data,fronts.field);
  assert.equal(u.frontGlow.value.w,fronts.ashScale);
  return {field:fronts.field.slice(),light:u.loadGlow.value.toArray(),ash:fronts.ashScale,scale:fronts.scale.value,
   energy:[...fronts.live,...fronts.heat,...fronts.peaks],visible:fire.group.children.map(o=>o.visible),
   rim:rim.emissiveIntensity}
 }
 function checkCold(run:Run,tick:number,view=viewFor(run,tick)){
  const story=run===chronicleSource();
  const result=show(view,story?undefined:run,tick,!story);
  const raw=sampleTierHeat(run,tick,new Float32Array(fronts.field.length));
  assert.equal(result.ash,1);
  assert.ok(result.visible.every(x=>!x));
  assert.deepEqual(result.light,[0,0,0,0]);
  assert.equal(result.scale,0);assert.equal(result.rim,0);
  assert.ok(result.energy.every(x=>x===0));
  assert.ok(fronts.values.every(x=>x===0));
  for(let i=0;i<raw.length;i++)assert.equal(result.field[i],i%4===2?raw[i]:0,'channel '+i);
  return result
 }
 return {show,checkCold,fronts,dispose(){fire.dispose();wood.dispose();rim.dispose();rail.geometry.dispose()}}
}

for(const quality of ['low','high'] as const){
 test(quality+' / each still retains only the local B channel and leaves no glow or borrowed fire',()=>{
  const r=rig(quality);
  try{
   assert.ok(saved.saved);
   const still=r.checkCold(hire,LAST_TICK);
   assert.ok(still.field.some(v=>v>.8));
   const version=r.fronts.uniform.value.version;
   assert.deepEqual(r.checkCold(hire,LAST_TICK),still);
   assert.equal(r.fronts.uniform.value.version,version);
   assert.ok(r.checkCold(saved,LAST_TICK).field.every(v=>v===0));
   assert.notDeepEqual(r.checkCold(depot,LAST_TICK).field,still.field);
   const hot=r.show(viewFor(night,1097),night,1097);
   assert.ok(hot.visible.some(Boolean)&&hot.energy.some(v=>v>0));
   const mid=r.checkCold(night,1097);
   assert.ok(mid.field.some(v=>v>0));
   assert.notDeepEqual(mid.field,r.checkCold(night,1800).field);
   assert.ok(r.checkCold(night,0).field.every(v=>v===0));
   r.checkCold(night,1097);
   assert.deepEqual(r.show(viewFor(night,1097),night,1097),hot);
   assert.deepEqual(r.checkCold(hire,LAST_TICK),still);
   assert.ok(r.show(daylight()).field.every(v=>v===0))
  }finally{r.dispose()}
 });
}

test('the last heat fades while the char survives a direct dawn seek, later visits and a rewind',()=>{
 const r=rig('low'),run=chronicleSource();
 try{
  const result=r.checkCold(run,LAST_TICK,historyView(143.8));
  assert.ok(result.field.some(v=>v>.97));
  const before=r.show(historyView(140.9999));
  assert.equal(before.ash,1);assert.ok(before.scale<1e-8);
  assert.deepEqual(before.field.filter((_,i)=>i%4===2),result.field.filter((_,i)=>i%4===2));
  for(const t of [141,143.8,144.13,146.8]){
   r.show(viewFor(night,1290),night,1290);
   assert.deepEqual(r.checkCold(run,LAST_TICK,historyView(t)),result)
  }
  assert.ok(r.show(historyView(41)).field.every(v=>v===0));
  assert.ok(r.show(historyView(108)).field.every((v,i)=>i%4!==2||v===0));
  assert.deepEqual(r.show(historyView(140.9999)),before)
 }finally{r.dispose()}
});

test('the opening erases the scar smoothly through 4.73 without exposing a later cold texture',()=>{
 const r=rig('low');
 try{
  const samples=[4.09,4.24,4.41,4.55,4.7,4.7299,4.73,5.057,6.85,8,42].map(t=>({t,result:r.show(historyView(t))}));
  assert.equal(samples[0].result.ash,1);
  for(let i=1;i<samples.length;i++){
   const {t,result}=samples[i];
   assert.ok(result.ash<=samples[i-1].result.ash);
   assert.equal(result.ash,result.scale);
   if(t>=4.73)assert.ok(result.field.every(v=>v===0))
  }
  const last=samples[5].result;
  assert.ok(last.field.some((x,i)=>i%4===2&&x>.5));
  assert.ok(last.ash>0&&last.ash<1e-6);
  for(const {t,result} of samples.reverse()){
   r.checkCold(chronicleSource(),LAST_TICK,historyView(146.8));
   assert.deepEqual(r.show(historyView(t)),result)
  }
 }finally{r.dispose()}
});

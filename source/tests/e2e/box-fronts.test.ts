import test from 'node:test';
import assert from 'node:assert/strict';
import {BackSide,FrontSide,Mesh,Vector3,type ShaderMaterial} from 'three';
import {NIGHT,LAST_TICK,FPS,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {LINE_CELLS,LINE_NEAR,LINE_FAR,lineCellZ,sampleFireline} from '../../src/fireline';
import {decodeReceipt} from '../../src/engineering/receipt';
import {type Flow,flowAt} from '../../src/director/transport';
import {reading} from '../../src/director/thermal';
import {atmosphere} from '../../src/director/air';
import {historyView} from '../../src/director/score';
import {TIER_COUNT,sampleTierHeat} from '../../src/tierheat';
import {BoxFronts} from '../../src/director/boxFronts';
import {Fire} from '../../src/director/fire';

const night=simulate(NIGHT),depot=simulate({...NIGHT,store:'depot'});
const saved=simulate({...NIGHT,initialFit:1,care:'repair',fabric:'treated'});
const at=(run:Run,tick:number,scale=1):Flow=>({run,frame:run.at(tick),phase:tick/FPS,scale});
const eye=new Vector3(0,6,17);
const weather=atmosphere(historyView(119));

test('two banks in a single stable uniform, cell-centred, no borrowing between exposures',()=>{
 const state=new BoxFronts(),scratch=new Float32Array(8*LINE_CELLS);
 const tiers=new Float32Array(TIER_COUNT*scratch.length);
 assert.equal(state.uniform.value.image.data,state.field);
 assert.equal(state.uniform.value.image.width,LINE_CELLS);
 assert.equal(state.uniform.value.image.height,TIER_COUNT*2);
 for(let i=0;i<2;i++){
  assert.equal(state.sides[i].buffer,state.values.buffer);
  assert.equal(state.sides[i].byteOffset,i*LINE_CELLS*4*4);
 }
 for(const run of [night,depot,saved])for(let tick=0;tick<=LAST_TICK;tick+=3){
  state.apply(at(run,tick));sampleFireline(run,tick,scratch);
  assert.deepEqual(state.values,scratch);
  sampleTierHeat(run,tick,tiers);
  for(let i=0;i<2;i++){
   const bank=state.sides[i];
   let flame=0,ember=0,mass=0,first=0;
   for(let layer=0;layer<TIER_COUNT;layer++)for(let j=0;j<LINE_CELLS;j++){
    const index=4*((i*TIER_COUNT+layer)*LINE_CELLS+j);
    const f=Math.fround(bank[j*4]*tiers[index]),e=Math.fround(bank[j*4+1]*tiers[index+1]),w=f*f+.26*e*e;
    assert.equal(state.field[index],f);
    assert.equal(state.field[index+1],e);
    assert.equal(state.field[index+2],tiers[index+2]);
    assert.equal(state.field[index+3],tiers[index+3]);
    flame=Math.max(flame,f);ember=Math.max(ember,e);
    first+=w*lineCellZ(j);mass+=w;
   }
   assert.equal(state.peaks[i],flame);assert.equal(state.heat[i],ember);
   assert.ok(state.focus[i]>LINE_NEAR&&state.focus[i]<LINE_FAR);
   assert.ok(Math.abs(state.focus[i]-(mass?first/mass:lineCellZ(0)))<1e-6);
   assert.ok(state.height[i]>=.89999&&state.height[i]<=13.30001);
   if(run===saved)assert.equal(flame,0);
  }
 }
 assert.ok(saved.saved);
 state.apply(at(night,430));
 assert.ok(state.peaks[0]>.02);assert.equal(state.peaks[1],0);
 state.apply(at(night,1097));
 const fields=state.values.slice(),image=state.field.slice(),peaks=state.peaks.slice();
 const version=state.uniform.value.version;
 state.apply(at(night,1097,.5));
 assert.equal(state.uniform.value.version,version);
 state.apply(at(depot,1595));
 assert.notDeepEqual(state.values,fields);
 state.apply(at(night,1097,.25));
 assert.deepEqual(state.values,fields);assert.deepEqual(state.field,image);
 assert.deepEqual(state.peaks,peaks.map(x=>x/4));
 state.apply();
 assert.ok(state.values.every(v=>v===0));assert.ok(state.live.every(v=>v===0));assert.ok(state.field.every(v=>v===0));state.dispose();
});

test('upper boxes stop lighting a void when their supports fall',()=>{
 const s=new BoxFronts(),flow=at(night,1562);
 s.apply(flow);
 const glow=s.heat.slice(),reference=s.field.slice(),height=s.height.slice(),v=s.uniform.value.version;
 assert.equal(s.upper.value,1);
 s.apply(flow,.36);assert.ok(Math.abs(s.upper.value-.5)<1e-6);
 s.apply(flow,1);assert.equal(s.upper.value,0);
 for(let i=0;i<2;i++){
  assert.ok(s.height[i]<height[i]-1.6);
  assert.ok(s.height[i]<=7.15);assert.ok(s.heat[i]<=glow[i])
 }
 assert.deepEqual(s.field,reference);assert.equal(s.uniform.value.version,v);
 s.apply(flow,0);assert.deepEqual(s.height,height);
 s.dispose()
});

test('an ending stage fire cannot hide a measured fire in a box, nor can char keep it burning',()=>{
 const receipt=decodeReceipt('ttk4-aro100-1_2-12-1873-1800-m-500-bird');
 assert.ok(receipt);
 const residual=simulate(receipt.input);
 const flow=at(residual,1097),q=reading(flow);
 assert.ok(q.burn<.018);
 for(const quality of ['high','low'] as const){
  const fire=new Fire(quality);
  const sides=fire.group.children.slice(1) as Mesh[];
  assert.equal(sides.length,2);
  for(const obj of sides){
   const shader=obj.material as ShaderMaterial;
   assert.ok(shader.defines.BOX_FRONT);
   assert.equal(shader.uniforms.houseTiers,fire.fronts.uniform);
   assert.equal(shader.uniforms.houseScale,fire.fronts.scale);
   assert.ok(obj.scale.y>13.3);
   assert.ok(Math.abs(obj.position.z-(LINE_FAR+LINE_NEAR)/2)<1e-6);
  }
  fire.apply(weather,eye,q,flow);
  assert.ok(sides.every(s=>s.visible));
  assert.ok(fire.fronts.peaks[0]>.4&&fire.fronts.peaks[1]>.34);
  fire.apply(weather,new Vector3(-7,5,7),undefined,at(night,612));
  assert.equal((sides[0].material as ShaderMaterial).side,BackSide);
  assert.equal((sides[1].material as ShaderMaterial).side,FrontSide);
  fire.apply(weather,eye,undefined,at(night,430));
  assert.deepEqual(sides.map(o=>o.visible),[true,false]);
  fire.apply(weather,eye,undefined,at(night,LAST_TICK));
  assert.ok(sides.every(s=>!s.visible));
  assert.ok(fire.fronts.values.some((v,i)=>i%4===2&&v>.4));
  assert.ok(fire.fronts.heat.some(v=>v>0));
  fire.apply(weather,eye,undefined,at(saved,1097));
  assert.ok(sides.every(s=>!s.visible));
  fire.apply(weather,eye);
  assert.ok(fire.fronts.values.every(v=>v===0));
  let cleared=0;
  fire.fronts.uniform.value.addEventListener('dispose',()=>cleared++);
  fire.dispose();assert.equal(cleared,1);
 }
});

test('opening, reverse, later chronicle and inspection plate can share a renderer',()=>{
 const boxes=new BoxFronts();
 const capture=(t:number)=>{
  const v=historyView(t);
  boxes.apply(flowAt(v));
  return [boxes.scale.value,...boxes.values,...boxes.field,...boxes.focus,...boxes.peaks,...boxes.heat];
 };
 const forward=[.2,1.88,2.13,3.37,4.31,5,43,112,114,115.86,119,123,133,141].map(t=>({t,b:capture(t)}));
 assert.ok(forward[0].b.some((n,i)=>i>0&&i<129&&n>0));
 assert.equal(forward[5].b[0],0);
 assert.equal(forward[6].b[0],0);
 for(const {t,b} of forward.reverse()){
  boxes.apply(at(depot,900));
  assert.deepEqual(capture(t),b);
  boxes.apply(flowAt(historyView(t),night,night.at(1097),true));
  assert.ok(boxes.values.every(n=>n===0));
 }
});

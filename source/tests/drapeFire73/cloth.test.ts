import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createHash} from 'node:crypto';
import {NIGHT,LAST_TICK,EMPTY_VIEW} from '../../src/contracts';
import {DOSE_REPAIRABLE,HEAT_DAMAGE_ONSET,CONTAIN_FIRE_THRESHOLD} from '../../src/sim/constants';
import {simulate,getRunTelemetry} from '../../src/sim';
import {createTheatre} from '../../src/theatre';
import {createBackstage} from '../../src/backstage';
import {viewFor} from '../../src/app/experiment';
import {chronicleSource,flowAt,openFlow} from '../../src/director/transport';
import {historyView} from '../../src/director/score';
import {createDrape} from '../../src/drape';
import {RoomSet} from '../../src/finish/room';
import {threadReading} from '../../src/drape/fire';

const base=simulate(NIGHT),saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
const signal=new T.Vector4();

test('C73 · only the measured accumulated dose removes cloth, cooling cannot grow it back',()=>{
 for(const run of [chronicleSource(),base,saved]){
  const source=getRunTelemetry(run)!.fire;
  let onset=-1,prev=0;
  for(let tick=0;tick<=LAST_TICK;tick++){
   const v=viewFor(run,tick),frame=run.at(tick),stage=frame.zones.stage;
   const loss=threadReading(signal,v,flowAt(v,run,frame));
   assert.equal(loss,Math.max(0,stage.dose-DOSE_REPAIRABLE.stage));
   assert(loss>=prev);prev=loss;
   if(loss>0&&onset===-1)onset=tick;
   if(stage.heat<=HEAT_DAMAGE_ONSET.stage||source[tick]<=CONTAIN_FIRE_THRESHOLD||!loss)assert.equal(signal.y,0);
   assert.equal(threadReading(signal,v,undefined,frame),loss);
   assert.equal(signal.y,0);assert.equal(signal.z,0)
  }
  assert.equal(onset,run===base?281:run===saved?280:284)
 }
 const pristine=historyView(114.15),onset=historyView(114.18);
 assert.equal(threadReading(signal,pristine,openFlow(pristine)),0);
 assert(threadReading(signal,onset,openFlow(onset))>0);
 const hot=historyView(1.8),flow=openFlow(hot)!;
 const full=threadReading(signal,hot,flow);
 assert(full>17&&signal.y>0);
 const fading=historyView(4.42);
 assert(threadReading(signal,fading,openFlow(fading))<full);
 assert.equal(threadReading(signal,EMPTY_VIEW,flow),-1);
 assert.deepEqual(signal.toArray(),[0,0,0,0]);
 assert.equal(threadReading(signal,{...hot,era:'repaired'},flow),-1)
});

type Face=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const compile=(m:T.MeshStandardMaterial)=>{
 const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,{} as T.WebGLRenderer);
 return shader
};
for(const q of ['low','high'] as const)test('C73 · cloth front, lining, lift, cold plate and ownership · '+q,()=>{
 const scene=new T.Scene(),house=createTheatre(q),drape=createDrape(q,'cached',house.root);
 scene.add(house.root,drape.root);
 const backing=createBackstage(q,house.root);scene.add(backing.root);
 const get=(k:string)=>scene.getObjectByName(k) as Face;
 const wing=get('stage_left_wings_canvas'),rear=get('wings_left_canvas'),cloth=get('grand_pleated_drop_and_fixed_returns');
 const bar=get('device_bottom_beam'),barHook=bar.material.onBeforeCompile;
 const orig=[wing,rear].map(m=>[m.material.onBeforeCompile,m.material.customProgramCacheKey]);
 const sheet=get('device_sheet'),deviceHook=sheet.material.onBeforeCompile;
 const apply=(run:typeof base,tick:number,cold=false)=>{
  const v=viewFor(run,tick),frame=run.at(tick);
  house.apply(v);
  drape.apply(v,'grand',1,flowAt(v,run,frame,cold),frame);
  backing.apply(v,1);
  const heat=compile(wing.material).uniforms.threadDose.value;
  const hash=createHash('sha256');
  hash.update(JSON.stringify([drape.root.visible,heat.toArray()]));
  for(const mesh of [cloth,get('grand_hanging_fringe'),wing,rear]){
   for(const attr of Object.values(mesh.geometry.attributes)){
    assert(attr.array.every(Number.isFinite));hash.update(new Uint8Array(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength))
   }
  }
  return hash.digest('hex')
 };
 try{
  const initial=apply(base,0),f=wing.geometry.attributes.loomRest,b=rear.geometry.attributes.loomRest;
  const extent=(a:T.BufferAttribute|T.InterleavedBufferAttribute,first:number,n:number)=>{
   const box=new T.Box3(),v=new T.Vector3();
   for(let i=first;i<first+n;i++){assert.equal(a.getW(i),1);box.expandByPoint(v.fromBufferAttribute(a,i))}
   return box
  };
  for(let r=0;r<4;r++){
   const p=extent(f,r*f.count/4,f.count/4),a=extent(b,r*b.count/4,b.count/4);
   assert(p.getCenter(new T.Vector3()).distanceTo(a.getCenter(new T.Vector3()))<.00001);
   assert(Math.abs((p.max.x-a.max.x)-.04)<.00001&&Math.abs((p.max.y-a.max.y)-.04)<.00001)
  }
  for(const name of ['rig_piece_back',q==='high'?'backdrop_back_canvas':'backdrop_back']){
   const chart=get(name).geometry.attributes.loomRest;
   assert(chart.count>=6);
   for(let i=0;i<chart.count;i++)assert.equal(chart.getW(i)>0,i<6,'A low batten survives its linen')
  }
  const fire=apply(base,604),hot=compile(wing.material).uniforms.threadDose.value;
  assert(hot.x>0&&hot.y>0);assert.notEqual(fire,initial);
  drape.resetFire();
  assert(hot.toArray().every((v:number)=>v===0));
  assert.equal(apply(base,604),fire);
  const cut=compile(cloth.material);
  assert(cut.uniforms.threadDose.value===hot&&cut.fragmentShader.includes('discard;'));
  assert(compile(rear.material).uniforms.threadDose.value===hot);
  const stageRest=f.array.slice();
  const other=apply(saved,604);
  assert.notEqual(fire,other);
  assert.equal(apply(base,604),fire);
  const cold=apply(saved,1800,true);
  assert(hot.x>0&&hot.y===0);
  assert.notEqual(apply(base,1800,true),cold);
  assert.equal(apply(saved,1800,true),cold);assert.equal(apply(base,0),initial);
  assert.deepEqual(f.array,stageRest);
  assert(sheet.material.onBeforeCompile===deviceHook&&bar.material.onBeforeCompile===barHook)
 }finally{
  drape.dispose();drape.dispose();
  [wing,rear].forEach((m,i)=>{
   assert(m.material.onBeforeCompile===orig[i][0]);assert(m.material.customProgramCacheKey===orig[i][1]);
   assert(!m.geometry.attributes.loomRest)
  });
  backing.dispose();house.dispose()
 }
});
test('C73 · changing to an independent unbound exhibition clears both surfaces and cached returns',()=>{
 const scene=new T.Scene(),house=createTheatre('low');
 scene.add(house.root);
 const room=new RoomSet(scene,house.root,'low');
 const wing=scene.getObjectByName('stage_right_wings_canvas') as Face;
 const cloth=scene.getObjectByName('grand_pleated_drop_and_fixed_returns') as Face;
 const v=viewFor(base,534),f=base.at(534);
 const show=()=>{
  house.apply(v);
  room.apply(v,base.input,base,f,1,false,flowAt(v,base,f));
  assert(room.draperyVisible);
  return compile(wing.material).uniforms.threadDose.value as T.Vector4
 };
 try{
  const state=show(),recorded=state.clone();
  assert(state.x>0&&state.y>0);
  const position=cloth.geometry.attributes.position as T.BufferAttribute;
  const version=position.version;
  house.apply(EMPTY_VIEW);room.apply(EMPTY_VIEW);
  assert(!room.draperyVisible);
  assert.deepEqual(state.toArray(),[0,0,0,0]);
  assert(show().equals(recorded));assert.equal(position.version,version);
  assert(compile(cloth.material).uniforms.threadDose.value===state)
 }finally{room.dispose();house.dispose()}
});

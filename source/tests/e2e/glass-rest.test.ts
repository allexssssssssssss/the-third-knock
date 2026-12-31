import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {InstancedMesh,Scene} from 'three';
import {createTheatre} from '../../src/theatre';
import {Parterre} from '../../src/finish/parterre';
import {LampWreck} from '../../src/director/lampWreck';
import {historyView} from '../../src/director/score';
import type {Quality} from '../../src/contracts';

function setup(q:Quality){
 const theatre=createTheatre(q),room=new Parterre(theatre.root,q);
 new Scene().add(theatre.root,room.root);
 const lamp=new LampWreck(theatre.root);
 const nodes=['lamp_crystal_prisms','lamp_gas_globes','lamp_scattered_crystals']
  .map(k=>theatre.root.getObjectByName(k) as InstancedMesh);
 const read=()=>{
  const h=createHash('sha256');
  for(const node of nodes){
   h.update(String(node.visible));
   if(node.visible)h.update(node.instanceMatrix.array)
  }
  return h.digest('hex')
 };
 const draw=(hall:number,t=2)=>{
  const v=historyView(124);
  v.fall.lamp=t>0?1:0;v.fall.hall=hall;
  theatre.apply(v);room.apply(v);lamp.apply(v,t);
  return read()
 };
 return {lamp,draw,read,dispose(){lamp.dispose();room.dispose();theatre.dispose()}}
}

function idleQueue(){
 const before=Object.getOwnPropertyDescriptors(globalThis);
 const tasks=new Map<number,()=>void>();let serial=0;
 Object.assign(globalThis,{
  requestIdleCallback(callback:()=>void){tasks.set(++serial,callback);return serial},
  cancelIdleCallback(id:number){tasks.delete(id)}
 });
 function tick(){
  const item=tasks.entries().next().value;
  if(!item)throw new Error('Empty queue');
  tasks.delete(item[0]);item[1]()
 }
 function drain(){
  for(let i=0;i<1400&&tasks.size;i++)tick();
  assert.equal(tasks.size,0,'Warmup did not finish')
 }
 return {tasks,tick,drain,restore(){
  for(const key of ['requestIdleCallback','cancelIdleCallback']){
   const desc=before[key as keyof typeof before];
   if(desc)Object.defineProperty(globalThis,key,desc);else Reflect.deleteProperty(globalThis,key)
  }
 }}
}

for(const q of ['high','low'] as const){
 test(q+' / seeking mid-preparation never changes the visible glass or a later landing',()=>{
  const cold=setup(q);
  const route:[[number,number],...[number,number][]]=[[0,-1],[0,.24],[0,2],[1,2],[.44,2],[0,.31],[1,.31],[.82,1],[0,2],[0,-1],[1,2]];
  const reference=route.map(p=>cold.draw(...p));
  cold.dispose();
  assert.notEqual(reference[2],reference[3]);
  assert.equal(reference[0],reference[9]);assert.equal(reference[3],reference.at(-1));
  const idle=idleQueue(),warm=setup(q);
  try{
   assert.equal(warm.draw(...route[0]),reference[0]);
   warm.lamp.plan(0);warm.lamp.plan(0);assert.equal(idle.tasks.size,1);
   idle.tick();idle.tick();
   assert.equal(warm.read(),reference[0]);
   assert.equal(warm.draw(...route[1]),reference[1]);
   warm.lamp.plan(1);warm.lamp.plan(1);assert.equal(idle.tasks.size,1);
   idle.drain();
   assert.equal(warm.read(),reference[1]);
   for(const i of [1,2,3,4,0,9,10,8,7,5,6,3,1,0])assert.equal(warm.draw(...route[i]),reference[i],'position '+i);
   warm.lamp.plan(1);warm.lamp.plan(0);assert.equal(idle.tasks.size,0)
  }finally{warm.dispose();idle.restore()}
 });

 test(q+' / discarding a quality cancels a warmup even after it started',()=>{
  const idle=idleQueue(),rig=setup(q);
  try{
   rig.lamp.plan(1);rig.lamp.plan(0);
   idle.tick();assert.equal(idle.tasks.size,1);
   rig.dispose();assert.equal(idle.tasks.size,0)
  }finally{idle.restore()}
 })
}

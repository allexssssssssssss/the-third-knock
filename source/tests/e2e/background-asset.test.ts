import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BackgroundAsset} from '../../src/director/backgroundAsset';
import {prepareLibrary,validLibraryData,libraryTransfers} from '../../src/libraryroom/prepare';
import {LibraryStage} from '../../src/director/libraryStage';
import {Mesh} from 'three';
import type {Quality} from '../../src/contracts';

class Source{
 sends:Quality[]=[];closed=0;
 onmessage?:Worker['onmessage'];
 onerror?:Worker['onerror'];
 onmessageerror?:Worker['onmessageerror'];
 postMessage(q:Quality){this.sends.push(q)}
 terminate(){this.closed++}
 send(data:unknown){this.onmessage?.call(this.asWorker(),{data} as MessageEvent)}
 asWorker=()=>this as unknown as Worker;
}
const isSize=(q:Quality,v:unknown):v is number=>v===(q==='high'?512:256);
test('Immediate seek or renderer replacement wins a race against a late worker',()=>{
 const task=new BackgroundAsset<number>(),a=new Source(),b=new Source(),fail=()=>assert.fail('stale callback');
 task.start('high',a.asWorker,isSize,fail);
 task.start('high',a.asWorker,isSize,fail);
 assert.deepEqual(a.sends,['high']);
 const late=a.onmessage!.bind(a.asWorker());
 assert.equal(task.take(),undefined);assert.equal(a.closed,1);
 task.start('high',a.asWorker,isSize,fail);assert.equal(a.sends.length,1);
 task.reset();task.start('low',b.asWorker,isSize,fail);
 late({data:512} as MessageEvent);assert.equal(task.state,'pending');
 b.send(256);
 assert.equal(b.closed,1);assert.equal(task.state,'ready');
 assert.equal(task.take(),256);assert.equal(task.take(),undefined);
 task.reset();task.reset();assert.equal(task.state,'idle');assert.equal(b.closed,1)
});
test('Constructor, message, quality and transfer failures allow a single synchronous fallback',()=>{
 for(const path of ['blocked','send','decode','error','invalid']){
  const task=new BackgroundAsset<number>(),w=new Source();
  let creates=0;
  if(path==='send')w.postMessage=()=>{throw new Error('transfer')};
  const go=()=>task.start('low',()=>{
   creates++;if(path==='blocked')throw new Error('no worker');return w.asWorker()
  },isSize,()=>assert.fail('invalid payload'));
  go();
  if(path==='decode')w.onmessageerror!.call(w.asWorker(),{} as MessageEvent);
  if(path==='error')w.onerror!.call(w.asWorker(),{preventDefault(){}} as ErrorEvent);
  if(path==='invalid')w.send(512);
  assert.equal(task.state,'failed');go();assert.equal(creates,1);
  assert.equal(w.closed,Number(path!=='blocked'));assert.equal(task.take(),undefined)
 }
});
test('Prepared data can be consumed by an idle callback exactly once',async()=>{
 const w=new Source(),task=new BackgroundAsset<number>();
 const value=new Promise<number|undefined>(resolve=>{
  task.start('low',w.asWorker,isSize,()=>resolve(task.take()))
 });
 w.send(256);assert.equal(w.closed,1);assert.equal(await value,256);
 assert.equal(task.state,'consumed');assert.equal(task.take(),undefined)
});
for(const q of ['low','high'] as const)test(q+' transferred library binds the existing arrays and retains its real day/night motion',()=>{
 const source=prepareLibrary(q);
 assert.equal(validLibraryData(q,source),true);
 assert.equal(validLibraryData(q==='high'?'low':'high',source),false);
 const buffers=libraryTransfers(source);assert.equal(new Set(buffers).size,buffers.length);
 const received=structuredClone(source,{transfer:buffers});
 assert.ok(buffers.every(b=>b.byteLength===0));
 assert.equal(validLibraryData(q,source),false);
 assert.equal(validLibraryData(q,received),true);
 assert.equal(validLibraryData(q,{...received,meshes:[null,...received.meshes.slice(1)]}),false);
 assert.equal(validLibraryData(q,{...received,maps:received.maps.slice(1)}),false);
 const unit=new LibraryStage(q,received);
 try{
  const room=unit.scene.getObjectByName('library_room')!;
  assert.ok(room);
  for(const [i,g] of received.meshes.entries()){
   const mesh=room.children[i] as Mesh;
   assert.equal(mesh.geometry.getAttribute('position').array,g.position);
   assert.equal(mesh.geometry.getAttribute('normal').array,g.normal)
  }
  const lamp=room.getObjectByName('lib_desk_lamp_light')!;
  unit.apply(1,2.1);const day=lamp.toJSON().object;
  unit.apply(0,.15);assert.notDeepEqual(lamp.toJSON().object,day);
  unit.apply(1,2.1);assert.deepEqual(lamp.toJSON().object,day)
 }finally{
  unit.dispose();unit.dispose();assert.equal(unit.scene.children.length,0)
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,type WebGLRenderer} from 'three';
import {openingList,linking} from '../../src/director/entrance';
import {historyView} from '../../src/director/score';
import {Evening} from '../../src/finish/evening';
import {paintArch,paintDrop} from '../../src/finish/sceneryPaint';
import {sheetPixels,startPainting} from '../../src/finish/paintBatch';
import {benchTextiles} from '../../src/stalls/weave';

const hash=(v:ArrayBufferView)=>createHash('sha256').update(new Uint8Array(v.buffer,v.byteOffset,v.byteLength)).digest('hex');
const sheets={
 low:['69bf15fb556a9bf8997be1491a896cd862506a70b8edc0ce7419d233e861abd9','f4c012588b3677b0a37996fff4f189a14a4e5c2a7bcc71f653f17ba375663c4e'],
 high:['8acdc82d58c9c7c22757b364e4a1248b892d7af340dd4a7c73d9929b0fc51412','e98e66dfec50afb255cd24979c08199d835f23b37af45f0ba7bd3353cc8dc9aa']
};
for(const q of ['low','high'] as const){
 test(q+' the C39 moon stays clear of the divider while the C36 drop, bench and velvet are unchanged',()=>{
  const n=q==='high'?512:256;
  const arch=paintArch(n);
  assert.deepEqual([hash(arch),hash(paintDrop(n))],sheets[q]);
  // The moon on the smaller painted arch and its light on the lake
  // move together. All three sampled points lie inside the disc.
  for(const u of [.345,.405,.465]){
   const i=(Math.floor(.694*n)*n+Math.floor(n*u))*4;
   assert.ok(arch[i]>205&&arch[i+1]>199,'moon lost on the painted front')
  }
  const panel=benchTextiles(q==='high');
  assert.deepEqual(Object.keys(panel).sort(),['shade','velvet','wood']);
  const colors=Object.values(panel).map(t=>{const v=hash(t.image.data as Uint8Array);t.dispose();return v});
  assert.deepEqual(colors,['17c10198d4996bf8c8de2ce3d1c6c0c8e4e9234943ef5a650054c140c51c0d6d',
   q==='high'?'c5573ce91ef7d60a833b0655bbbff0dc3d65ccc67ad669b82ed861f939a341a9':'b5246156d899c711446421a9a2bddd27ba0f58b5768cb5aa54539b47d7148c47',
   'f61804305fc6c0f75a6bfaa19a3b623c244685319af0474a764e71e49462d70b'])
 });
 test(q+' direct seek to the first performance works before the idle task and never duplicates spectators',()=>{
  const audience=new Evening(new Group(),q,true),v=historyView(43);
  audience.apply(historyView(0),true);
  assert.equal(audience.root.children.length,0);
  audience.plan();audience.apply(v,true);
  assert.ok(audience.root.visible);
  const children=audience.root.children.slice();assert.ok(children.length);
  audience.apply(v,false);assert.equal(audience.root.visible,false);
  audience.apply(v,true);assert.deepEqual(audience.root.children,children);
  audience.dispose()
 })
}

class Painter {
 onmessage?:(e:{data:unknown})=>void;
 onmessageerror?:()=>void;
 stopped=0;size=0;
 postMessage(n:number){this.size=n}
 terminate(){this.stopped++}
 send(pixel:number){
  const fill=()=>new Uint8Array(4*this.size*this.size).fill(pixel);
  this.onmessage?.({data:{arch:fill(),drop:fill()}})
 }
 open=()=>this as unknown as Worker
}
test('either paint order populates the same arrays, and a stale message cannot cross over',async()=>{
 const early=new Painter(),ready=startPainting(256,early.open);
 early.send(7);assert.equal(await ready,'worker');
 assert.equal(sheetPixels('drop',256)[19],7);
 assert.equal(sheetPixels('arch',256)[29],7);
 const late=new Painter(),working=startPainting(256,late.open);
 const arch=sheetPixels('arch',256),drop=sheetPixels('drop',256);
 assert.equal(arch[15],0);assert.equal(drop[23],0);
 early.send(12);assert.equal(drop[23],0);
 late.send(123);assert.equal(await working,'worker');
 late.send(14);assert.equal(arch[15],123);assert.equal(drop[23],123);
 assert.equal(early.stopped,1);assert.equal(late.stopped,1)
});
test('disabled, blocked, malformed or failed workers fall back to exact original paint',async()=>{
 assert.equal(await startPainting(256),'serial');
 assert.equal(await startPainting(256,()=>{throw Error('No worker')}),'serial');
 for(const fail of ['error','invalid']){
  const p=new Painter(),ready=startPainting(256,p.open);
  const a=sheetPixels('arch',256),b=sheetPixels('drop',256);
  if(fail==='error')p.onmessageerror?.();else p.onmessage?.({data:{arch:new Uint8Array(4),drop:null}});
  assert.equal(await ready,'fallback');assert.equal(p.stopped,1);
  assert.deepEqual([hash(a),hash(b)],sheets.low)
 }
});
test('opening list does not reparent the set or include off-camera or concealed leaves',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,100);
 const group=new Group(),hidden=new Group();hidden.visible=false;
 const geometry=new BoxGeometry(),visible=new MeshBasicMaterial(),invisible=new MeshBasicMaterial();invisible.visible=false;
 const main=new Mesh(geometry,visible),out=new Mesh(geometry,visible),culled=new Mesh(geometry,visible);
 out.position.x=10;culled.layers.set(2);
 group.add(main,out,culled,new Mesh(geometry,invisible));hidden.add(new Mesh(geometry,visible));
 group.add(hidden);scene.add(group);group.position.z=-4;
 assert.deepEqual(openingList(scene,camera).children,[main]);
 assert.equal(main.parent,group);assert.equal(group.children.length,5);
 geometry.dispose();visible.dispose();invisible.dispose()
});
test('link polling is optional and stops on context loss without querying a dead program',async()=>{
 for(const lost of [true,false]){
  const r={getContext:()=>({getExtension:()=>lost?{COMPLETION_STATUS_KHR:1}:null,isContextLost:()=>lost,
   getProgramParameter:()=>assert.fail('unavailable driver')}),info:{programs:[{program:{}}]}};
  await linking(r as unknown as WebGLRenderer)
 }
});

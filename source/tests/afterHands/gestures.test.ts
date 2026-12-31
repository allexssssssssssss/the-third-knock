import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,PerspectiveCamera,Vector3} from 'three';
import type {Quality} from '../../src/contracts';
import {createAfterHands} from '../../src/afterHands';
import {Lens,returnToRail} from '../../src/director/camera';
import {deck,inspect} from '../../tools/afterHands/support';
import {ease} from '../../src/director/math';

function proof(q:Quality){
 const rail=deck(q),layer=createAfterHands(q),camera=new PerspectiveCamera();
 const [right,left]=layer.root.children;
 let count=0,supported=0,minSeparation=Infinity,minClearance=Infinity,worstSeat=0;
 function frame(t:number,u:number){
  layer.apply(camera,t,u,true);layer.root.updateMatrixWorld(true);
  const a=inspect(right,rail),b=inspect(left,rail);
  count++;
  minSeparation=Math.min(minSeparation,b.minZ-a.maxZ);
  minClearance=Math.min(minClearance,a.clearance,b.clearance);
  function bearing(hand:typeof a){
   assert.ok(hand.part.endsWith('.index'),JSON.stringify({t,u,hand}));
   supported++;worstSeat=Math.max(worstSeat,hand.clearance);
   assert.ok(hand.clearance>=-.000001&&hand.clearance<.000012,JSON.stringify({t,u,hand}))
  }
  if(u===0||u===1)bearing(a);
  if(t>10.65&&(u===0||u===1)){
   bearing(b);
   assert.equal(a.material,u?'scarf':'crown');
   // The lip is shared by two polygons. Check the actual cut directly
   // even when the crown wins their floating-point tie.
   assert.ok(b.bySurface[u?'groove':'crown']<.000012,JSON.stringify({t,u,b}));
  }
 }
 try{
  for(let i=0;i<=88;i++)frame(6+8.5*i/88,0);
  for(const start of [10,11.93,13.8]){
   for(let i=0;i<=36;i++){
    const t=start+.68*i/36;
    frame(t,ease(start,start+.68,t))
   }
  }
  for(const t of [12,22])for(let i=0;i<=25;i++)frame(t,1-.001*i);
  for(let i=0;i<=32;i++)for(const u of [0,1])frame(21+3*i/32,u);
  console.log({q,count,supported,minSeparation,minClearance,worstSeat});
  assert.ok(minSeparation>.02);assert.ok(minClearance>=-.000001);
 }finally{layer.dispose()}
}
for(const q of ['high','low'] as const){
 test('Wood, repair, V and independent hand clearance '+q,()=>proof(q));
 test('Two camera formats, seek and lifecycle '+q,()=>{
  const parent=new Group(),lens=new Lens();
  for(let round=0;round<2;round++){
   const layer=createAfterHands(q);
   parent.add(layer.root);
   assert.equal(layer.root.visible,false);
   const shapes:Mesh[]=[];let freed=0;
   layer.root.traverse(n=>{
    if(n instanceof Mesh){
     shapes.push(n);
     n.geometry.addEventListener('dispose',()=>freed++);
     n.material.addEventListener('dispose',()=>freed++);
     for(const attr of Object.values(n.geometry.attributes) as {array:Float32Array}[])
      assert.ok(attr.array.every(Number.isFinite));
    }
   });
   assert.equal(shapes.length,7);
   const tri=shapes.reduce((n,m)=>n+m.geometry.index!.count/3,0);
   assert.ok(tri<=(q==='high'?33000:15500));
   const pose=(t:number,u:number)=>{
    layer.apply(lens.camera,t,u,true);parent.updateMatrixWorld(true);
    return JSON.stringify(shapes.map(n=>[n.matrixWorld.elements,n.morphTargetInfluences,n.parent!.parent!.visible]))
   };
   for(const [w,h] of [[1280,720],[390,844]]){
    lens.set({...returnToRail(3.8),pos:[7.54,4.613,5.576],look:[7.211,4.064,5.28],fov:38},w,h);
    const cameraBefore=lens.camera.matrixWorld.clone();
    const near=pose(12.6,0),yielded=pose(12.6,1);
    assert.notEqual(near,yielded);
    const p=new Vector3();
    for(const t of [10,11.4,14.4,21,23.9])for(const u of [0,1]){
     pose(t,u);
     for(const n of layer.root.children.slice(0,2)){
      n.getWorldPosition(p).project(lens.camera);
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.8)
     }
    }
    pose(6,1);assert.equal(layer.root.children[1].visible,false);
    pose(8.7,0);assert.equal(layer.root.children[1].visible,true);
    layer.apply(lens.camera,19,1,false);assert.equal(layer.root.visible,false);
    pose(22.5,1);assert.equal(pose(12.6,0),near);
    pose(8,0);assert.equal(pose(12.6,1),yielded);
    assert.deepEqual(lens.camera.matrixWorld.elements,cameraBefore.elements)
   }
   layer.dispose();layer.dispose();layer.apply(lens.camera,12,0,true);
   assert.equal(freed,14);assert.equal(layer.root.visible,false);
   assert.equal(parent.children.length,0);assert.equal(layer.root.children.length,0)
  }
 })
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStreet,type StreetState} from '../../src/street';
import {Mesh,MeshStandardMaterial} from 'three';
import {inspect} from './inspect';

test('all original locations remain solid on the actual pavement with room to pass',()=>{
 const high=inspect('high'),low=inspect('low');
 for(const r of [high,low]){
  assert.equal(r.anchors.length,80);
  assert.ok(r.reserve>.27);
  assert.ok(r.largestGap<1e-6);
  assert.ok(r.separation>.002);
  assert.ok(r.bodies>=180&&r.shadowed>90&&r.toes>1000);
  assert.equal(r.carried,30);
  assert.equal(r.fittings,35);
  assert.ok(r.smallestSeat>.0025);
  assert.ok(r.canopyTriangles<=2500);
  assert.ok(r.triangles-r.canopyTriangles<=(r.q==='high'?9200:7500));
  assert.ok(r.geomBytes<=(r.q==='high'?1024*1024:840*1024))
 }
 for(const [i,y] of high.anchors.entries())assert.ok(Math.abs(y-low.anchors[i])<1e-6,'changed bearing '+i);
 assert.ok(high.bodies>low.bodies&&high.shadowed===low.shadowed)
});

const z={stage:0,hall:0,roof:0};
const intact:StreetState={age:1,build:1,heat:z,soot:z,smoke:z,fall:z,day:.93,time:0,
 attack:0,lamps:0,foyer:{heat:0,soot:0,fall:0}};
for(const q of ['low','high'] as const)test(q+' one persistent batch, deterministic geometry and disposal',()=>{
 const a=createStreet(q),b=createStreet(q);
 const first=a.root.getObjectByName('gallery_remains') as Mesh,second=b.root.getObjectByName('gallery_remains') as Mesh;
 const g=first.geometry,mat=first.material;
 assert.ok(mat instanceof MeshStandardMaterial&&mat.vertexColors);
 assert.ok(first.castShadow&&first.receiveShadow&&g.groups.length===0);
 assert.equal(mat,batch('torn_shelter').material);
 function batch(name:string){return a.root.getObjectByName(name) as Mesh}
 let disposed=0,freed=0;
 g.addEventListener('dispose',()=>disposed++);mat.addEventListener('dispose',()=>freed++);
 try{
  for(const fall of [0,.67999,.68,1,0,1,.345,1]){
   a.apply({...intact,time:100*fall,foyer:{heat:.5,soot:.83,fall}});
   assert.equal(first.visible,fall>=.68);
   assert.equal(first.geometry,g);
   assert.equal(first.material,mat);
   assert.equal(a.root.children.filter(c=>c.name===first.name).length,1)
  }
  assert.deepEqual(g.index!.array,second.geometry.index!.array);
  for(const id of ['position','color','normal','uv']){
   const attr=g.getAttribute(id);
   assert.ok(attr.array.every(Number.isFinite));
   assert.deepEqual(attr.array,second.geometry.getAttribute(id).array)
  }
  const normals=g.getAttribute('normal');
  for(let i=0;i<normals.count;i++)assert.ok(Math.abs(1-Math.hypot(normals.getX(i),normals.getY(i),normals.getZ(i)))<1e-5)
 }finally{a.dispose();b.dispose();a.dispose()}
 assert.equal(disposed,1);assert.equal(freed,1)
});

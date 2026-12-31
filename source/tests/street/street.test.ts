import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet,type StreetState} from '../../src/street';
const zero={stage:0,roof:0,hall:0},one={stage:1,hall:1,roof:1};
const normal:StreetState={time:0,build:1,age:1,day:1,lamps:0,attack:0,fall:zero,smoke:zero,heat:zero,soot:zero,
  foyer:{heat:0,soot:0,fall:0}};
const ruin={...normal,attack:1,fall:one,soot:one,foyer:{...normal.foyer,fall:1,soot:1}};
for(const q of ['high','low'] as const)test(q+' / street',async t=>{
  const {root,apply,dispose,ports,views,jets}=createStreet(q);
  const part=(id:string)=>root.getObjectByName(id) as T.InstancedMesh;
  const hit=(x:number,y:number,z:number,dy:number,dz:number,target=root.children,far=7)=>
    new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,dy,dz),0,far)
      .intersectObjects(target.filter(m=>m.visible),false);
  await t.test('open central doors, arch voussoirs and springing',()=>{
    assert.equal(views.length,5);assert.equal(jets.length,3);assert.equal(ports.length,6);
    assert.ok(views[0].look[0]>views[0].pos[0]&&views[0].pos[2]>0);
    apply(normal);
    const arches=part('seven_arcades');
    assert.equal(arches.count,7);assert.equal(part('nine_upper_archivolts').count,9);
    for(let j=-3;j<=3;j++){
      const x=5.2*j;
      assert.equal(hit(x,5.48,2,0,-1,[arches]).length,0);
      assert.ok(hit(x,5.61,2,0,-1,[arches]).length);
      assert.ok(hit(x+1.93,1,2,0,-1,[arches]).length);
      const top=hit(x,4,-.52,1,0,[arches])[0];
      assert.ok(Math.abs(top.point.y-5.55)<.015&&top.face!.normal.y<-.95);
      if(Math.abs(j)<=1)for(const u of [-1,0,1])for(const y of [.6,1.61,2.52]){
        const h=hit(x+u,y,2,0,-1);assert.equal(h.length,0,h[0]?.object.name);
        assert.ok(hit(x+u,1,-3,-1,0).length);
      }
    }
  });
  const nodes=[...root.children] as T.Mesh[];
  function sample(s:StreetState){
    apply(s);let triangles=0,calls=0;
    for(const m of nodes){
      assert.ok(m.matrixWorld.elements.every(Number.isFinite));
      assert.ok(m.name&&m.userData.evidence&&m.userData.basis);
      if(!m.visible)continue;
      calls++;triangles+=Math.min(m.geometry.getIndex()!.count,m.geometry.drawRange.count)/3*(m instanceof T.InstancedMesh?m.count:1);
      if(m instanceof T.InstancedMesh)assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    }
    assert.ok(calls<=(q==='high'?100:55)&&triangles<=(q==='high'?280000:110000),calls+' / '+triangles);
    return nodes.map(m=>[m.visible,m.geometry.drawRange.count,...m.matrixWorld.elements,...(m instanceof T.InstancedMesh?[m.count,...m.instanceMatrix.array]:[])]);
  }
  await t.test('support at both bearings, tackle, reversible build and collapse',()=>{
    const counts=new Set<number>();
    for(let i=0;i<=200;i++){
      const build=i/200;
      counts.add(sample({...normal,build}).filter(m=>m[0]).length);
      for(const key of ['stage','hall']){
        const tr=part(key+'_tied_trusses'),wall=part(key+'_shell');
        if(tr.visible)for(let j=0;j<tr.count;j++){
          const mat=new T.Matrix4();tr.getMatrixAt(j,mat);
          const [,y,z]=new T.Vector3().setFromMatrixPosition(mat).toArray();
          for(const x of [-14.17,14.17])assert.ok(hit(x,y+.15,z,-1,0,[wall],.32).length);
        }
      }
      const last=part('last_truss');
      assert.equal(last.visible,part('hoisting_tackle').visible);
      if(last.visible)assert.ok(part('gin_poles').visible&&last.rotation.x>=0&&last.rotation.x<=Math.PI/2);
    }
    assert.ok(counts.size>12);
    const a=sample(normal);for(const n of ['last_truss','site_palisade','gin_poles','scaffolding_bents','hoisting_tackle'])assert.ok(!part(n).visible);
    assert.deepEqual(sample({...normal,time:800000}),a);
    const b=sample(ruin);assert.notDeepEqual(b,a);
    for(const x of [-13.274,13.274,19.83])assert.ok(hit(x,x>14?7.42:13.58,13,0,-1,[part(x>14?'pierced_balustrades':'frieze_and_parapet')],13).some(h=>Math.abs(h.point.z-(x>14?7.39:.604))<.05));
    const c=sample({...normal,build:.6});
    assert.deepEqual(sample(normal),a);assert.deepEqual(sample(ruin),b);
    assert.deepEqual(sample({...normal,build:.6}),c);assert.deepEqual(root.children,nodes);
  });
  await t.test('release once',()=>{
    const owned=new Set<T.EventDispatcher<{dispose:{}}>>();
    for(const m of nodes){
      owned.add(m.geometry);owned.add(m.material as T.Material);
      if(m instanceof T.InstancedMesh)owned.add(m);
    }
    let n=0;for(const o of owned)o.addEventListener('dispose',()=>n++);
    dispose();dispose();assert.equal(n,owned.size);assert.equal(root.children.length,0);
    const copy=createStreet(q);assert.equal(copy.root.children.length,nodes.length);copy.dispose();
  });
});

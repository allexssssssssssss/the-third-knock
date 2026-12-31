import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import type { Quality } from '../../src/contracts';
import { inspectStock } from '../../tools/worksite/inspect';
import { historyView } from '../../src/director/score';
import { SectionHouse } from '../../src/finish/sectionHouse';
import { createWorksite } from '../../src/worksite';

type Surface=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial|T.MeshBasicMaterial>;
function fixture(q:Quality) {
  const root=new T.Group(), other=new T.Group();
  root.add(other);
  const api=createWorksite(root,q);
  const site=root.getObjectByName('worksite_1821')!;
  const meshes=site.children as Surface[];
  const by=(id:string)=>site.getObjectByName('worksite_'+id) as Surface;
  return {root,other,api,site,meshes,base:by('bearings'),tools:by('joiner'),shadows:by('contact')};
}

for(const q of ['high','low'] as const){
  test(q+' | indexed, finite, non-degenerate triangles within budget',()=>{
    const {api,meshes}=fixture(q);
    let tris=0;
    try{
      assert(meshes.length<=(q==='high'?5:3));
      const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
      for(const {geometry:g,material:m,castShadow} of meshes){
        assert(!castShadow);
        assert(!m.transparent||m.side===T.FrontSide||m.forceSinglePass);
        assert.equal(g.groups.length,0);
        const p=g.getAttribute('position'),idx=g.getIndex()!;
        assert(idx&&idx.count%3===0);
        tris+=idx.count/3;
        for(const attr of Object.values(g.attributes)){
          assert.equal(attr.count,p.count);
          assert(attr.array.every(Number.isFinite));
        }
        for(let i=0;i<idx.count;i+=3){
          a.fromBufferAttribute(p,idx.getX(i));
          b.fromBufferAttribute(p,idx.getX(i+1));
          c.fromBufferAttribute(p,idx.getX(i+2));
          assert(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18);
        }
      }
      assert(tris<=(q==='high'?18000:9000),'triangle count '+tris);
    }finally{api.dispose()}
  });

  test(q+' | no stock interpenetrates, each beam has two seats, all pads bear on timber or deck',()=>{
    const result=inspectStock(q);
    assert.deepEqual(result.stalls.collisions,[]);
    assert.deepEqual(result.deckStock.collisions,[]);
    assert.equal(result.stalls.contacts,34);
    assert.equal(result.deckStock.contacts,14);
    assert.equal(result.unchangedTower,7);
    assert(Math.abs(result.originalStageLength-7.6)<1e-5);
  });

  test(q+' | all trestle feet, the plane and the leaning ladder meet the deck',()=>{
    const {api,base,tools}=fixture(q);
    try{
      api.apply(historyView(14));
      const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,.00025);
      const foot=(x:number,z:number)=>{
        ray.ray.origin.set(x,-z/24+.00012,z);
        assert(ray.intersectObject(tools,false).length>0);
      };
      for(const end of [-1,1])for(const leg of [-1,1])for(const side of [-1,1]){
        const u=.875*end+.267*leg, s=.371*side, a=-.24;
        foot(5.29+u*Math.cos(a)+s*Math.sin(a),-3.26+s*Math.cos(a)-u*Math.sin(a));
      }
      foot(6.03,-1.79);
      // Sideways rays at the upper corner must strike the stile and
      // the front plank without an air gap (their slopes differ).
      for(const z of [-8.28,-7.75]){
        const x=9.6765,y=3.19-z/24;
        const horizontal=new T.Raycaster(new T.Vector3(x-.002,y,z),new T.Vector3(1,0,0),0,.003);
        const hits=horizontal.intersectObject(base,false);
        assert(hits.length>=2);
        assert(Math.abs(hits[0].point.x-hits.at(-1)!.point.x)<.00025);
        ray.ray.origin.set(8.27,-z/24+.00012,z);
        assert(ray.intersectObject(base,false).length>0);
      }
    }finally{api.dispose()}
  });

  test(q+' | arbitrary seeks, no geometry churn, disposal and deterministic reinstall',()=>{
    const {root,other,api,site,meshes,tools,shadows}=fixture(q);
    assert(!site.visible);
    const saved=meshes.map(o=>o.geometry.getAttribute('position').array);
    const geometry=meshes.map(o=>o.geometry);
    const material=meshes.map(o=>o.material), map=material[0].map!;
    assert.equal(material[1].map,map);
    let freed=0;
    for(const obj of [...geometry,...material,map])obj.addEventListener('dispose',()=>{freed++});
    for(const t of [9.82,14,31.9,34.9,22,101,12,36.55,0,120,31.9,11.45]){
      const v=historyView(t);
      api.apply(v);
      assert.equal(site.visible,v.era==='timber');
      if(!site.visible)continue;
      assert.equal(tools.material.opacity,shadows.material.opacity);
      assert.equal(tools.visible,v.build<.73);
      if(v.build<=.37)assert.equal(tools.material.opacity,1);
      if(v.build>=.73)assert.equal(tools.material.opacity,0);
      assert.equal(tools.visible,shadows.visible);
      for(const [i,o] of meshes.entries()){
        assert.equal(o.geometry,geometry[i]);
        assert.equal(o.material,material[i]);
      }
    }
    api.dispose();
    api.dispose();
    api.apply(historyView(14));
    assert(!site.visible);
    assert.equal(freed,geometry.length+material.length+1);
    assert.equal(root.children.length,1);assert.equal(root.children[0],other);
    const next=createWorksite(root,q);
    try{
      next.apply(historyView(14));
      const group=root.getObjectByName('worksite_1821')!;
      assert(group.visible&&group!==site);
      for(const [i,m] of group.children.entries())
        assert.deepEqual((m as Surface).geometry.getAttribute('position').array,saved[i]);
    }finally{next.dispose()}
  });
}
